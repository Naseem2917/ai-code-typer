/**
 * Server-side Firebase ID Token Verification using Web Crypto (RS256).
 * Zero external dependencies — runs natively on Cloudflare Workers.
 *
 * Security rules:
 * - Never trust a raw `uid` sent in the request body.
 * - Always verify signature against Google's Firebase JWKS public keys.
 * - Strictly validate `aud`, `iss`, `exp`, `iat`, and non-empty `sub`.
 */

const FIREBASE_JWKS_URL =
	'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'

interface JwkKey extends JsonWebKey {
	kid?: string
}

interface JwtHeader {
	alg?: string
	kid?: string
	typ?: string
}

interface FirebaseJwtPayload {
	aud?: string
	iss?: string
	sub?: string
	exp?: number
	iat?: number
}

// Isolate-level JWKS cache (respects Google's Cache-Control max-age)
let cachedJwks: { keys: JwkKey[]; expiresAt: number } | null = null

function base64UrlToUint8Array(input: string): Uint8Array {
	const base64 = input.replace(/-/g, '+').replace(/_/g, '/')
	const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4)
	const binary = atob(padded)
	const bytes = new Uint8Array(binary.length)
	for (let i = 0; i < binary.length; i++) {
		bytes[i] = binary.charCodeAt(i)
	}
	return bytes
}

function decodeJsonSegment<T>(segment: string): T | null {
	try {
		const bytes = base64UrlToUint8Array(segment)
		return JSON.parse(new TextDecoder().decode(bytes)) as T
	} catch {
		return null
	}
}

async function getFirebaseJwks(): Promise<JwkKey[]> {
	const now = Date.now()
	if (cachedJwks && now < cachedJwks.expiresAt) {
		return cachedJwks.keys
	}

	const res = await fetch(FIREBASE_JWKS_URL)
	if (!res.ok) {
		throw new Error(`Failed to fetch Firebase JWKS: ${res.status}`)
	}

	const cacheControl = res.headers.get('cache-control') || ''
	const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i)
	const ttlMs = maxAgeMatch ? Math.min(Number(maxAgeMatch[1]) * 1000, 6 * 3600_000) : 3600_000

	const data = (await res.json()) as { keys?: JwkKey[] }
	const keys = Array.isArray(data.keys) ? data.keys : []
	cachedJwks = { keys, expiresAt: now + ttlMs }
	return keys
}

/**
 * Verifies a Firebase ID token from the Authorization header.
 * Returns the verified Firebase UID (`sub`), or `null` if missing/invalid.
 */
export async function verifyFirebaseIdToken(
	authHeader: string | null,
	projectId: string,
): Promise<string | null> {
	if (!authHeader || !projectId) return null
	const match = authHeader.match(/^Bearer\s+(.+)$/i)
	if (!match) return null

	const token = match[1].trim()
	const parts = token.split('.')
	if (parts.length !== 3) return null

	const [headerB64, payloadB64, sigB64] = parts
	const header = decodeJsonSegment<JwtHeader>(headerB64)
	const payload = decodeJsonSegment<FirebaseJwtPayload>(payloadB64)

	if (!header || !payload) return null
	if (header.alg !== 'RS256' || !header.kid) return null

	const nowSec = Math.floor(Date.now() / 1000)
	const expectedIss = `https://securetoken.google.com/${projectId}`

	if (payload.aud !== projectId) return null
	if (payload.iss !== expectedIss) return null
	if (typeof payload.sub !== 'string' || payload.sub.length === 0 || payload.sub.length > 128) {
		return null
	}
	if (typeof payload.exp !== 'number' || payload.exp <= nowSec) return null
	if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) return null

	try {
		const keys = await getFirebaseJwks()
		const jwk = keys.find((k) => k.kid === header.kid)
		if (!jwk) return null

		const cryptoKey = await crypto.subtle.importKey(
			'jwk',
			jwk,
			{ name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
			false,
			['verify'],
		)

		const signingInput = new TextEncoder().encode(`${headerB64}.${payloadB64}`)
		const signature = base64UrlToUint8Array(sigB64)

		const valid = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', cryptoKey, signature, signingInput)
		return valid ? payload.sub : null
	} catch (err) {
		console.warn('[auth] Firebase token verification failed:', (err as Error).message)
		return null
	}
}
