import { verifyFirebaseIdToken } from './auth'
import {
	D1DatabaseLike,
	LIVE_LOCK_TTL_MS,
	MIN_UNSEEN_REFILL_THRESHOLD,
	REFILL_LOCK_TTL_MS,
	acquireComboLock,
	getActivePoolCount,
	getMaxPoolSize,
	insertSnippetIntoPool,
	normalizePoolMeta,
	recordSuccessfulGeneration,
	releaseComboLock,
	reserveGenerationQuota,
	sanitizeExcludeIds,
	selectOldestReusableSnippet,
	selectUnseenSnippet,
	validateSnippetForPool,
} from './pool'

export interface Env {
	GEMINI_API_KEY?: string
	GROQ_API_KEY?: string
	FIREBASE_PROJECT_ID?: string
	DB?: D1DatabaseLike
}

// ── CORS Allowlist ─────────────────────────────────────────────────────────────

const ALLOWED_ORIGINS = new Set([
	'https://naseem2917.github.io',
	'https://ai-code-typer.netlify.app',
	'http://localhost:5173',
	'http://127.0.0.1:5173',
])

function buildCorsHeaders(request: Request): Record<string, string> {
	const origin = request.headers.get('Origin') || ''
	const allowOrigin = ALLOWED_ORIGINS.has(origin) ? origin : 'https://naseem2917.github.io'
	return {
		'Access-Control-Allow-Origin': allowOrigin,
		'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
		'Access-Control-Allow-Headers': 'Content-Type, Authorization',
		'Vary': 'Origin',
	}
}

// ── Provider & Model Candidates (Data-Backed from Live Benchmarks) ─────────────

type ProviderAttempt =
	| { provider: 'groq'; model: string }
	| { provider: 'gemini'; model: string; thinkingLevel: 'minimal' | 'low' }

const GROQ_GPT_OSS_20B: ProviderAttempt = { provider: 'groq', model: 'openai/gpt-oss-20b' }
const GROQ_QWEN_27B: ProviderAttempt = { provider: 'groq', model: 'qwen/qwen3.8-27b' }
const GEMINI_FLASH_LITE: ProviderAttempt = { provider: 'gemini', model: 'gemini-3.5-flash-lite', thinkingLevel: 'minimal' }
const GEMINI_HYDROGEN: ProviderAttempt = { provider: 'gemini', model: 'gemini-4-hydrogen', thinkingLevel: 'low' }

const PROVIDER_CHAINS: Record<string, ProviderAttempt[]> = {
	fast: [GROQ_GPT_OSS_20B, GROQ_QWEN_27B, GEMINI_FLASH_LITE],
	medium: [GROQ_GPT_OSS_20B, GROQ_QWEN_27B, GEMINI_FLASH_LITE],
	hard: [GROQ_GPT_OSS_20B, GROQ_QWEN_27B, GEMINI_HYDROGEN],
}

// ── Shared Deadline Budgets (Divided Across Sequential Attempts) ───────────────

type BudgetKind = 'manual' | 'prefetch' | 'refill'

const SHARED_BUDGETS: Record<BudgetKind, { totalMs: number; attemptCaps: number[] }> = {
	manual: { totalMs: 11_000, attemptCaps: [4_500, 4_500, 2_000] },
	prefetch: { totalMs: 13_000, attemptCaps: [6_000, 7_000] },
	refill: { totalMs: 15_000, attemptCaps: [8_000, 7_000] },
}

// In-isolate single-flight map & lightweight refill circuit breaker
const inFlightMisses = new Map<string, Promise<{ snippetId: number | null; text: string; inserted: boolean; providerUsed: string; modelUsed: string }>>()
let refillFailStreak = 0
let refillPausedUntil = 0

function isRetryableStatus(status: number): boolean {
	return [408, 429, 500, 502, 503, 504].includes(status)
}

function cleanCodeFence(raw: string): string {
	return raw
		.replace(/<think>[\s\S]*?<\/think>/gi, '')
		.replace(/^```(?:\w+\n)?/i, '')
		.replace(/\s*```\s*$/, '')
		.trim()
}

function sleep(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms))
}

function resolveGeminiKey(env: Env): string | undefined {
	const envAny = env as unknown as Record<string, string | undefined>
	return env.GEMINI_API_KEY || envAny.API_KEY || envAny.GOOGLE_API_KEY || envAny.GEMINI_KEY
}

// ── Provider Callers ───────────────────────────────────────────────────────────

async function callGroq(
	apiKey: string,
	model: string,
	userPrompt: string,
	systemPrompt: string | undefined,
	timeoutMs: number,
): Promise<string> {
	const controller = new AbortController()
	const timer = setTimeout(() => controller.abort(), Math.max(500, timeoutMs))

	let response: Response
	try {
		const messages: { role: string; content: string }[] = []
		if (systemPrompt && systemPrompt.trim().length > 0) {
			messages.push({ role: 'system', content: systemPrompt })
		}
		messages.push({ role: 'user', content: userPrompt })

		response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
			method: 'POST',
			headers: {
				'Content-Type': 'application/json',
				Authorization: `Bearer ${apiKey}`,
			},
			body: JSON.stringify({
				model,
				temperature: 0.2,
				messages,
			}),
			signal: controller.signal,
		})
	} finally {
		clearTimeout(timer)
	}

	if (!response.ok) {
		const errBody = await response.text().catch(() => response.statusText)
		const err = new Error(`Groq ${response.status}: ${errBody.slice(0, 180)}`) as Error & { status: number }
		err.status = response.status
		throw err
	}

	const data = (await response.json()) as {
		choices?: { message?: { content?: string } }[]
		error?: { message?: string }
	}
	if (data.error?.message) {
		throw new Error(data.error.message)
	}
	const text = data?.choices?.[0]?.message?.content
	if (!text) {
		throw new Error('Groq returned an empty response')
	}
	return text
}

async function callGemini(
	apiKey: string,
	model: string,
	thinkingLevel: 'minimal' | 'low',
	userPrompt: string,
	systemPrompt: string | undefined,
	timeoutMs: number,
): Promise<string> {
	const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`
	const controller = new AbortController()
	const timer = setTimeout(() => controller.abort(), Math.max(500, timeoutMs))

	let response: Response
	try {
		const payload: Record<string, unknown> = {
			contents: [{ parts: [{ text: userPrompt }] }],
			generationConfig: {
				temperature: 0.2,
				thinkingConfig: { thinkingLevel },
			},
		}
		if (systemPrompt && systemPrompt.trim().length > 0) {
			payload.systemInstruction = { parts: [{ text: systemPrompt }] }
		}

		response = await fetch(url, {
			method: 'POST',
			headers: {
				'Content-Type': 'application/json',
				'x-goog-api-key': apiKey,
			},
			body: JSON.stringify(payload),
			signal: controller.signal,
		})
	} finally {
		clearTimeout(timer)
	}

	if (!response.ok) {
		const errBody = await response.text().catch(() => response.statusText)
		const err = new Error(`Gemini ${response.status}: ${errBody.slice(0, 180)}`) as Error & { status: number }
		err.status = response.status
		throw err
	}

	const data = (await response.json()) as {
		candidates?: { content?: { parts?: { text?: string }[] } }[]
		error?: { message?: string; code?: number }
	}
	if (data.error) {
		const err = new Error(data.error.message || 'Gemini error') as Error & { status: number }
		err.status = data.error.code || response.status
		throw err
	}

	const text = data?.candidates?.[0]?.content?.parts?.[0]?.text
	if (!text) {
		throw new Error('Gemini returned an empty candidate response')
	}
	return text
}

interface GenerationResult {
	text: string
	providerUsed: 'groq' | 'gemini'
	modelUsed: string
	latencyMs: number
}

async function callWithSharedDeadline(
	env: Env,
	attempts: ProviderAttempt[],
	userPrompt: string,
	systemPrompt: string | undefined,
	budgetKind: BudgetKind,
): Promise<GenerationResult> {
	const budget = SHARED_BUDGETS[budgetKind]
	const deadline = Date.now() + budget.totalMs
	const groqKey = env.GROQ_API_KEY?.trim()
	const geminiKey = resolveGeminiKey(env)?.trim()

	let lastError: Error = new Error('No AI providers available')
	let attemptIndex = 0

	for (const attempt of attempts) {
		if (attempt.provider === 'groq' && !groqKey) continue
		if (attempt.provider === 'gemini' && !geminiKey) continue

		const remaining = deadline - Date.now()
		if (remaining < 700) {
			const timeoutErr = new Error('upstream_timeout') as Error & { status: number }
			timeoutErr.status = 504
			throw timeoutErr
		}

		const cap = budget.attemptCaps[attemptIndex] ?? remaining
		const allocatedMs = Math.min(remaining, cap)
		attemptIndex += 1

		const start = Date.now()
		try {
			const rawText = attempt.provider === 'groq'
				? await callGroq(groqKey!, attempt.model, userPrompt, systemPrompt, allocatedMs)
				: await callGemini(geminiKey!, attempt.model, attempt.thinkingLevel, userPrompt, systemPrompt, allocatedMs)

			const text = cleanCodeFence(rawText)
			if (!text) {
				console.warn(`[ai] ${attempt.provider}/${attempt.model} returned empty output. Trying next…`)
				continue
			}

			return {
				text,
				providerUsed: attempt.provider,
				modelUsed: attempt.model,
				latencyMs: Date.now() - start,
			}
		} catch (err: unknown) {
			const e = err as Error & { status?: number }
			lastError = e

			if (e.name === 'AbortError') {
				console.warn(`[ai] ${attempt.provider}/${attempt.model} timed out (${allocatedMs}ms).`)
				continue
			}
			if (e.status !== undefined && isRetryableStatus(e.status)) {
				console.warn(`[ai] ${attempt.provider}/${attempt.model} returned ${e.status}. Trying next…`)
				continue
			}
			// On auth/config errors for one provider (e.g. bad Groq key), still try the other provider
			console.error(`[ai] ${attempt.provider}/${attempt.model} error ${e.status ?? 'unknown'}: ${e.message}`)
			continue
		}
	}

	throw lastError
}

function buildJsonResponse(
	text: string,
	corsHeaders: Record<string, string>,
	extra: Record<string, unknown> = {},
	status = 200,
): Response {
	return Response.json(
		{
			success: true,
			text,
			...extra,
			candidates: [{ content: { parts: [{ text }] } }],
		},
		{ status, headers: corsHeaders },
	)
}

// ── Background Refill (Lock -> Quota -> AI -> Validate -> Insert -> Release) ───

async function runBackgroundRefill(
	env: Env,
	db: D1DatabaseLike,
	meta: NonNullable<ReturnType<typeof normalizePoolMeta>>,
	prompt: string,
	systemInstruction: string | undefined,
	attempts: ProviderAttempt[],
): Promise<void> {
	if (Date.now() < refillPausedUntil) return

	const poolCount = await getActivePoolCount(db, meta.comboKey)
	if (poolCount >= getMaxPoolSize(meta)) return

	// 1. Acquire lock FIRST (0 quota consumed if busy)
	const lockOwner = await acquireComboLock(db, meta.comboKey, REFILL_LOCK_TTL_MS)
	if (!lockOwner) return

	try {
		// 2. Coordinated global + per-combo attempt reservation (checks 10/day success cap)
		const reservation = await reserveGenerationQuota(db, meta.comboKey)
		if (!reservation) return

		// 3. Call upstream AI with shared refill deadline
		const { text, providerUsed, modelUsed, latencyMs } = await callWithSharedDeadline(
			env,
			attempts,
			prompt,
			systemInstruction,
			'refill',
		)

		// 4. Quality Gate & D1 insert
		const check = validateSnippetForPool(text)
		if (check.ok === false) {
			console.warn(`[refill] rejected combo=${meta.comboKey} reason=${check.reason}`)
			return
		}

		const result = await insertSnippetIntoPool(db, meta, check.cleaned)
		if (result.inserted) {
			await recordSuccessfulGeneration(db, reservation.comboSuccessBucket)
		}
		refillFailStreak = 0
		console.log(JSON.stringify({
			event: 'refill_complete',
			comboKey: meta.comboKey,
			inserted: result.inserted,
			snippetId: result.snippetId,
			providerUsed,
			modelUsed,
			latencyMs,
		}))
	} catch (err) {
		refillFailStreak += 1
		if (refillFailStreak >= 2) {
			refillPausedUntil = Date.now() + 60_000
			refillFailStreak = 0
		}
		console.warn(`[refill] failed combo=${meta.comboKey}:`, (err as Error).message)
	} finally {
		// 5. Ownership-verified lock release
		await releaseComboLock(db, meta.comboKey, lockOwner).catch(() => {})
	}
}

// ── Main Handler ───────────────────────────────────────────────────────────────

export default {
	async fetch(
		request: Request,
		env: Env,
		ctx: { waitUntil(promise: Promise<unknown>): void },
	): Promise<Response> {
		const url = new URL(request.url)
		const corsHeaders = buildCorsHeaders(request)

		if (request.method === 'OPTIONS') {
			return new Response(null, { headers: corsHeaders })
		}

		if (url.pathname === '/health' || url.pathname === '/api/health') {
			return Response.json(
				{
					success: true,
					message: 'AI Code Typer Proxy is healthy',
					poolEnabled: Boolean(env.DB),
					providers: {
						groq: Boolean(env.GROQ_API_KEY),
						gemini: Boolean(resolveGeminiKey(env)),
					},
				},
				{ headers: corsHeaders },
			)
		}

		if (request.method !== 'POST') {
			return Response.json({ error: 'Method Not Allowed' }, { status: 405, headers: corsHeaders })
		}

		const projectId = env.FIREBASE_PROJECT_ID || 'ai-code-typer-db'

		// ── Endpoint: POST /snippets/practiced ────────────────────────────────────
		if (url.pathname === '/snippets/practiced') {
			if (!env.DB) {
				return Response.json({ success: true, skipped: 'no_db' }, { headers: corsHeaders })
			}
			const uid = await verifyFirebaseIdToken(request.headers.get('Authorization'), projectId)
			if (!uid) {
				return Response.json({ error: 'Unauthorized' }, { status: 401, headers: corsHeaders })
			}

			const body = (await request.json().catch(() => ({}))) as { snippetId?: unknown }
			const snippetId = Number(body.snippetId)
			if (!Number.isInteger(snippetId) || snippetId <= 0) {
				return Response.json({ error: 'Invalid snippetId' }, { status: 400, headers: corsHeaders })
			}

			const now = Date.now()
			const updated = await env.DB
				.prepare(
					`UPDATE user_seen_snippets
					 SET state = 'practiced', practiced_at = COALESCE(practiced_at, ?)
					 WHERE user_id = ? AND snippet_id = ? AND state = 'served'`,
				)
				.bind(now, uid, snippetId)
				.run()

			if (updated.meta.changes === 1) {
				await env.DB
					.prepare(`UPDATE snippets SET practice_count = practice_count + 1 WHERE id = ?`)
					.bind(snippetId)
					.run()
			}

			return Response.json({ success: true, transitioned: updated.meta.changes === 1 }, { headers: corsHeaders })
		}

		// ── Endpoint: POST /snippets/merge-seen ───────────────────────────────────
		if (url.pathname === '/snippets/merge-seen') {
			if (!env.DB) {
				return Response.json({ success: true, skipped: 'no_db' }, { headers: corsHeaders })
			}
			const uid = await verifyFirebaseIdToken(request.headers.get('Authorization'), projectId)
			if (!uid) {
				return Response.json({ error: 'Unauthorized' }, { status: 401, headers: corsHeaders })
			}

			const body = (await request.json().catch(() => ({}))) as {
				servedIds?: unknown
				practicedIds?: unknown
			}
			const servedIds = sanitizeExcludeIds(body.servedIds)
			const practicedSet = new Set(sanitizeExcludeIds(body.practicedIds))
			const now = Date.now()

			const stmts = servedIds.map((id) => {
				const state = practicedSet.has(id) ? 'practiced' : 'served'
				const practicedAt = practicedSet.has(id) ? now : null
				return env.DB!
					.prepare(
						`INSERT OR IGNORE INTO user_seen_snippets (user_id, snippet_id, state, served_at, practiced_at)
						 VALUES (?, ?, ?, ?, ?)`,
					)
					.bind(uid, id, state, now, practicedAt)
			})

			if (stmts.length > 0) {
				await env.DB.batch(stmts)
			}

			return Response.json({ success: true, mergedCount: stmts.length }, { headers: corsHeaders })
		}

		// ── Endpoint: POST / (Primary snippet generation + D1 pool) ───────────────
		try {
			const body = (await request.json().catch(() => ({}))) as {
				prompt?: string
				systemInstruction?: string
				mode?: string
				cacheable?: boolean
				requestKind?: 'manual' | 'prefetch'
				currentSnippetId?: unknown
				excludeIds?: unknown
				meta?: unknown
			}

			const prompt = body.prompt?.trim()
			if (!prompt) {
				return Response.json({ error: 'Prompt is required' }, { status: 400, headers: corsHeaders })
			}

			if (!env.GROQ_API_KEY && !resolveGeminiKey(env)) {
				return Response.json(
					{ error: 'Configuration Error: No AI provider API keys configured in worker environment.' },
					{ status: 500, headers: corsHeaders },
				)
			}

			const requestedMode = (body.mode ?? 'medium').toLowerCase()
			const attempts = PROVIDER_CHAINS[requestedMode] ?? PROVIDER_CHAINS.medium
			const budgetKind: BudgetKind = body.requestKind === 'prefetch' ? 'prefetch' : 'manual'
			const avoidIdNum = Number(body.currentSnippetId)
			const avoidSnippetId = Number.isInteger(avoidIdNum) && avoidIdNum > 0 ? avoidIdNum : null

			// Direct path: non-cacheable (targeted / error-training / legacy) or no D1 binding
			const poolMeta = body.cacheable === true && env.DB ? normalizePoolMeta(body.meta) : null
			if (!poolMeta || !env.DB) {
				const { text, providerUsed, modelUsed, latencyMs } = await callWithSharedDeadline(
					env,
					attempts,
					prompt,
					body.systemInstruction,
					budgetKind,
				)
				console.log(JSON.stringify({ event: 'direct_generate', mode: requestedMode, providerUsed, modelUsed, latencyMs }))
				return buildJsonResponse(text, corsHeaders, { source: 'ai', providerUsed, modelUsed, latencyMs })
			}

			const db = env.DB
			const verifiedUserId = await verifyFirebaseIdToken(request.headers.get('Authorization'), projectId)
			const guestExcludeIds = verifiedUserId ? [] : sanitizeExcludeIds(body.excludeIds)

			// ── STEP 1: Serve unseen active snippet from D1 pool ──────────────────
			const unseenHit = await selectUnseenSnippet(db, poolMeta.comboKey, verifiedUserId, guestExcludeIds)
			if (unseenHit) {
				if (unseenHit.remainingUnseenEstimate < MIN_UNSEEN_REFILL_THRESHOLD) {
					ctx.waitUntil(
						runBackgroundRefill(env, db, poolMeta, prompt, body.systemInstruction, attempts),
					)
				}
				return buildJsonResponse(unseenHit.snippet.content, corsHeaders, {
					source: 'pool',
					snippetId: String(unseenHit.snippet.id),
				})
			}

			// ── STEP 2: Cache miss -> single-flight live generation ───────────────
			const existingInFlight = inFlightMisses.get(poolMeta.comboKey)
			if (existingInFlight) {
				try {
					await existingInFlight
				} catch {
					// Winner failed; fall through to re-check / reuse
				}
				const retryUnseen = await selectUnseenSnippet(db, poolMeta.comboKey, verifiedUserId, guestExcludeIds)
				if (retryUnseen) {
					return buildJsonResponse(retryUnseen.snippet.content, corsHeaders, {
						source: 'pool',
						snippetId: String(retryUnseen.snippet.id),
					})
				}
			} else {
				const lockOwner = await acquireComboLock(db, poolMeta.comboKey, LIVE_LOCK_TTL_MS)
				if (lockOwner) {
					const missPromise = (async () => {
						try {
							const reservation = await reserveGenerationQuota(db, poolMeta.comboKey)
							if (!reservation) {
								throw Object.assign(new Error('quota_exhausted'), { status: 429 })
							}

							const { text, providerUsed, modelUsed } = await callWithSharedDeadline(
								env,
								attempts,
								prompt,
								body.systemInstruction,
								budgetKind,
							)

							const check = validateSnippetForPool(text)
							if (check.ok === false) {
								throw Object.assign(new Error(`invalid_output:${check.reason}`), { status: 502 })
							}

							const inserted = await insertSnippetIntoPool(db, poolMeta, check.cleaned)
							if (inserted.inserted) {
								await recordSuccessfulGeneration(db, reservation.comboSuccessBucket)
							}
							return {
								snippetId: inserted.snippetId,
								text: check.cleaned,
								inserted: inserted.inserted,
								providerUsed,
								modelUsed,
							}
						} finally {
							await releaseComboLock(db, poolMeta.comboKey, lockOwner).catch(() => {})
						}
					})()

					inFlightMisses.set(poolMeta.comboKey, missPromise)
					try {
						const live = await missPromise
						if (live.snippetId !== null) {
							if (verifiedUserId) {
								const claim = await db
									.prepare(
										`INSERT OR IGNORE INTO user_seen_snippets (user_id, snippet_id, state, served_at)
										 VALUES (?, ?, 'served', ?)`,
									)
									.bind(verifiedUserId, live.snippetId, Date.now())
									.run()
								if (claim.meta.changes === 1) {
									await db.prepare(`UPDATE snippets SET serve_count = serve_count + 1 WHERE id = ?`).bind(live.snippetId).run()
									return buildJsonResponse(live.text, corsHeaders, {
										source: live.inserted ? 'ai' : 'pool',
										snippetId: String(live.snippetId),
										providerUsed: live.providerUsed,
										modelUsed: live.modelUsed,
									})
								}
							} else {
								await db.prepare(`UPDATE snippets SET serve_count = serve_count + 1 WHERE id = ?`).bind(live.snippetId).run()
								return buildJsonResponse(live.text, corsHeaders, {
									source: live.inserted ? 'ai' : 'pool',
									snippetId: String(live.snippetId),
									providerUsed: live.providerUsed,
									modelUsed: live.modelUsed,
								})
							}
						}
					} catch (err) {
						console.warn(`[miss] live generation failed combo=${poolMeta.comboKey}:`, (err as Error).message)
					} finally {
						if (inFlightMisses.get(poolMeta.comboKey) === missPromise) {
							inFlightMisses.delete(poolMeta.comboKey)
						}
					}
				} else {
					// Another isolate owns the lock -> brief wait & single re-check
					await sleep(1500)
					const delayedUnseen = await selectUnseenSnippet(db, poolMeta.comboKey, verifiedUserId, guestExcludeIds)
					if (delayedUnseen) {
						return buildJsonResponse(delayedUnseen.snippet.content, corsHeaders, {
							source: 'pool',
							snippetId: String(delayedUnseen.snippet.id),
						})
					}
				}
			}

			// ── STEP 3: Reuse oldest-eligible seen snippet (never repeat on-screen snippet!) ──
			const reused = await selectOldestReusableSnippet(
				db,
				poolMeta.comboKey,
				verifiedUserId,
				guestExcludeIds,
				avoidSnippetId,
			)
			if (reused) {
				return buildJsonResponse(reused.content, corsHeaders, {
					source: 'pool',
					snippetId: String(reused.id),
					reused: true,
				})
			}

			// ── STEP 4: No distinct snippet available -> trigger client length-matched fallback ──
			return Response.json(
				{ error: 'pool_empty_fallback', retryable: true },
				{ status: 503, headers: corsHeaders },
			)
		} catch (err: unknown) {
			const msg = (err as Error).message ?? String(err)
			const status = (err as Error & { status?: number }).status ?? 500
			console.error('Worker error:', msg)

			return Response.json(
				{ error: `Could not generate snippet. (${msg})` },
				{ status: status >= 400 && status < 600 ? status : 500, headers: corsHeaders },
			)
		}
	},
}
