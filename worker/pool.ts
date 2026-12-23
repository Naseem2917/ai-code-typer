/**
 * Cloudflare D1 Shared Global Snippet Pool (v3.2 Final Locked Spec)
 *
 * Guarantees implemented:
 * - Insert-first selection claim for authenticated users (prevents serve_count overcounting).
 * - Mode-aware SHA-256 content_hash (preserves leading indentation for `code`).
 * - Lock-then-coordinated-batch-quota execution order (lock contention consumes 0 quota).
 * - Uncertain upstream timeouts keep quota counted (refund only on pre-send failures).
 * - 10-minute reuse cooldown updating `served_at` on reuse.
 * - Oldest -> newest guest excludeIds ring-buffer handling (best-effort caveat).
 */

export interface D1PreparedStatementLike {
	bind(...values: unknown[]): D1PreparedStatementLike
	run(): Promise<{ success: boolean; meta: { changes?: number; last_row_id?: number } }>
	first<T = Record<string, unknown>>(): Promise<T | null>
	all<T = Record<string, unknown>>(): Promise<{ results: T[] }>
}

export interface D1DatabaseLike {
	prepare(query: string): D1PreparedStatementLike
	batch(statements: D1PreparedStatementLike[]): Promise<{ success: boolean; meta?: { changes?: number } }[]>
}

export interface PoolMetaInput {
	mode: 'code' | 'general'
	language?: string | null
	length: 'short' | 'medium' | 'long'
	level: 'easy' | 'medium' | 'hard'
	contentTypes?: string[] | null
}

// ── Locked v3.2 Constants ──────────────────────────────────────────────────────

export const GLOBAL_DAILY_BUDGET = 200
export const PER_COMBO_DAILY_CAP = 10          // Successful new AI inserts per combo/day (locked)
export const PER_COMBO_ATTEMPT_GUARD = 30      // Hard runaway safety cap on attempts per combo/day
export const DEFAULT_MAX_POOL_SIZE = 50        // Kept at 50/100 until real usage data supports expansion
export const TOP_LANG_MAX_POOL_SIZE = 100
export const TOP_LANGUAGES = new Set(['python', 'javascript', 'typescript', 'java', 'cpp', 'c', 'go', 'rust'])
export const ALLOWED_LANGUAGES = new Set([
	'python', 'javascript', 'typescript', 'cpp', 'java', 'csharp', 'c', 'go',
	'rust', 'php', 'ruby', 'swift', 'kotlin', 'html', 'css', 'sql',
])
export const ALLOWED_LENGTHS = new Set(['short', 'medium', 'long'])
export const ALLOWED_LEVELS = new Set(['easy', 'medium', 'hard'])
export const ALLOWED_CONTENT_TYPES = new Set(['characters', 'numbers', 'symbols'])

export const LIVE_LOCK_TTL_MS = 25_000
export const REFILL_LOCK_TTL_MS = 45_000
export const REUSE_COOLDOWN_MS = 10 * 60_000
export const MAX_EXCLUDE_IDS = 100
export const CANDIDATE_BATCH_LIMIT = 25
export const MIN_UNSEEN_REFILL_THRESHOLD = 3
export const PROMPT_VERSION = 1

export const MIN_SNIPPET_LEN = 40
export const MAX_SNIPPET_LEN = 6000

const REFUSAL_PATTERNS = [
	/\bas an ai\b/i,
	/\bi cannot fulfill\b/i,
	/\bi'm unable to\b/i,
	/\brate limit exceeded\b/i,
	/<html[\s>]/i,
	/<!doctype html/i,
]

// ── Helpers ────────────────────────────────────────────────────────────────────

export function getUtcDateKey(nowMs = Date.now()): string {
	return new Date(nowMs).toISOString().slice(0, 10)
}

export function getMaxPoolSize(meta: PoolMetaInput): number {
	if (meta.mode === 'code' && meta.language && TOP_LANGUAGES.has(meta.language)) {
		return TOP_LANG_MAX_POOL_SIZE
	}
	return DEFAULT_MAX_POOL_SIZE
}

/**
 * Validates and canonicalizes pool metadata. Returns null if invalid / not poolable.
 */
export function normalizePoolMeta(raw: unknown): (PoolMetaInput & { comboKey: string; contentTypesCsv: string | null }) | null {
	if (!raw || typeof raw !== 'object') return null
	const input = raw as Record<string, unknown>

	const mode = input.mode
	const length = input.length
	const level = input.level

	if (mode !== 'code' && mode !== 'general') return null
	if (typeof length !== 'string' || !ALLOWED_LENGTHS.has(length)) return null
	if (typeof level !== 'string' || !ALLOWED_LEVELS.has(level)) return null

	if (mode === 'code') {
		const lang = typeof input.language === 'string' ? input.language.trim().toLowerCase() : ''
		if (!ALLOWED_LANGUAGES.has(lang)) return null
		return {
			mode: 'code',
			language: lang,
			length: length as PoolMetaInput['length'],
			level: level as PoolMetaInput['level'],
			contentTypes: null,
			contentTypesCsv: null,
			comboKey: `code|${lang}|${length}|${level}|`,
		}
	}

	const rawTypes = Array.isArray(input.contentTypes) ? input.contentTypes : ['characters']
	const validTypes = [...new Set(
		rawTypes
			.filter((t): t is string => typeof t === 'string')
			.map((t) => t.trim().toLowerCase())
			.filter((t) => ALLOWED_CONTENT_TYPES.has(t)),
	)].sort()

	if (validTypes.length === 0) return null
	// Deterministic modes are generated client-side; never store them in D1
	if (!validTypes.includes('characters')) return null

	const csv = validTypes.join(',')
	return {
		mode: 'general',
		language: null,
		length: length as PoolMetaInput['length'],
		level: level as PoolMetaInput['level'],
		contentTypes: validTypes,
		contentTypesCsv: csv,
		comboKey: `general||${length}|${level}|${csv}`,
	}
}

/**
 * Sanitizes guest excludeIds strictly preserving oldest -> newest order.
 */
export function sanitizeExcludeIds(raw: unknown): number[] {
	if (!Array.isArray(raw)) return []
	const out: number[] = []
	const seen = new Set<number>()
	for (const item of raw) {
		const num = typeof item === 'number' ? item : typeof item === 'string' && /^\d+$/.test(item) ? Number(item) : NaN
		if (Number.isInteger(num) && num > 0 && !seen.has(num)) {
			seen.add(num)
			out.push(num)
		}
	}
	return out.slice(-MAX_EXCLUDE_IDS)
}

/**
 * Mode-aware SHA-256 content hash:
 * - `code`: normalizes \r\n -> \n and trims trailing spaces per line ONLY,
 *           strictly preserving leading indentation (\t/spaces) & internal whitespace.
 * - `general`: normalizes \r\n -> \n, trims outer whitespace, collapses space/blank runs.
 */
export async function computeContentHash(content: string, mode: 'code' | 'general'): Promise<string> {
	const normalized = mode === 'code'
		? content.replace(/\r\n/g, '\n').split('\n').map((line) => line.trimEnd()).join('\n')
		: content.replace(/\r\n/g, '\n').trim().replace(/[ \t]+/g, ' ').replace(/\n{2,}/g, '\n')

	const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(normalized))
	return Array.from(new Uint8Array(digest))
		.map((b) => b.toString(16).padStart(2, '0'))
		.join('')
}

/**
 * Configuration-aware quality gate before any snippet enters D1.
 */
export function validateSnippetForPool(content: string): { ok: true; cleaned: string } | { ok: false; reason: string } {
	const cleaned = content
		.replace(/^```(?:\w+\n)?/i, '')
		.replace(/\s*```\s*$/, '')
		.replace(/\r\n/g, '\n')
		.trim()

	if (cleaned.length < MIN_SNIPPET_LEN) {
		return { ok: false, reason: 'too_short' }
	}
	if (cleaned.length > MAX_SNIPPET_LEN) {
		return { ok: false, reason: 'too_long' }
	}
	for (const pattern of REFUSAL_PATTERNS) {
		if (pattern.test(cleaned)) {
			return { ok: false, reason: 'refusal_or_html' }
		}
	}
	return { ok: true, cleaned }
}

// ── Lock Management (Ownership-Verified) ───────────────────────────────────────

export async function acquireComboLock(
	db: D1DatabaseLike,
	comboKey: string,
	ttlMs: number,
): Promise<string | null> {
	const now = Date.now()
	const owner = crypto.randomUUID()
	const res = await db
		.prepare(
			`INSERT INTO combo_refill_locks (combo_key, locked_until, lock_owner)
			 VALUES (?, ?, ?)
			 ON CONFLICT(combo_key) DO UPDATE SET
			   locked_until = excluded.locked_until,
			   lock_owner = excluded.lock_owner
			 WHERE combo_refill_locks.locked_until < ?`,
		)
		.bind(comboKey, now + ttlMs, owner, now)
		.run()

	return res.meta.changes === 1 ? owner : null
}

export async function releaseComboLock(
	db: D1DatabaseLike,
	comboKey: string,
	owner: string,
): Promise<void> {
	await db
		.prepare(`DELETE FROM combo_refill_locks WHERE combo_key = ? AND lock_owner = ?`)
		.bind(comboKey, owner)
		.run()
}

// ── Coordinated Quota Reservation (Global + Per-Combo) ─────────────────────────

export interface QuotaReservation {
	globalBucket: string
	comboAttemptBucket: string
	comboSuccessBucket: string
}

/**
 * Reserves 1 global attempt AND 1 combo attempt inside a coordinated D1 batch,
 * while also verifying the combo has NOT reached its daily cap of successful inserts (10/day).
 * Must ONLY be called AFTER acquiring the combo lock (so lock contention consumes 0 quota).
 *
 * Separating attempt guard (30/day) from successful insert cap (10/day) prevents
 * temporary upstream timeouts from permanently locking out a combo for the entire day.
 */
export async function reserveGenerationQuota(
	db: D1DatabaseLike,
	comboKey: string,
	nowMs = Date.now(),
): Promise<QuotaReservation | null> {
	const dateKey = getUtcDateKey(nowMs)
	const globalBucket = `global|${dateKey}`
	const comboAttemptBucket = `combo_attempts|${comboKey}|${dateKey}`
	const comboSuccessBucket = `combo|${comboKey}|${dateKey}`

	// Check daily successful insert cap first (read-only)
	const successRow = await db
		.prepare(`SELECT count FROM generation_counters WHERE bucket_key = ?`)
		.bind(comboSuccessBucket)
		.first<{ count: number }>()
	if ((successRow?.count ?? 0) >= PER_COMBO_DAILY_CAP) {
		return null
	}

	const sql = `
		INSERT INTO generation_counters (bucket_key, count, updated_at)
		VALUES (?, 1, ?)
		ON CONFLICT(bucket_key) DO UPDATE SET
		  count = generation_counters.count + 1,
		  updated_at = excluded.updated_at
		WHERE generation_counters.count < ?
	`

	const results = await db.batch([
		db.prepare(sql).bind(globalBucket, nowMs, GLOBAL_DAILY_BUDGET),
		db.prepare(sql).bind(comboAttemptBucket, nowMs, PER_COMBO_ATTEMPT_GUARD),
	])

	const globalOk = results[0]?.meta?.changes === 1
	const comboOk = results[1]?.meta?.changes === 1

	if (globalOk && comboOk) {
		return { globalBucket, comboAttemptBucket, comboSuccessBucket }
	}

	// Roll back whichever single bucket incremented if the other hit its cap
	const rollbacks: D1PreparedStatementLike[] = []
	if (globalOk) {
		rollbacks.push(
			db.prepare(`UPDATE generation_counters SET count = MAX(0, count - 1), updated_at = ? WHERE bucket_key = ?`).bind(nowMs, globalBucket),
		)
	}
	if (comboOk) {
		rollbacks.push(
			db.prepare(`UPDATE generation_counters SET count = MAX(0, count - 1), updated_at = ? WHERE bucket_key = ?`).bind(nowMs, comboAttemptBucket),
		)
	}
	if (rollbacks.length > 0) {
		await db.batch(rollbacks)
	}
	return null
}

/**
 * Records a successful new D1 snippet insert against the per-combo daily cap (10/day).
 */
export async function recordSuccessfulGeneration(
	db: D1DatabaseLike,
	comboSuccessBucket: string,
	nowMs = Date.now(),
): Promise<void> {
	await db
		.prepare(
			`INSERT INTO generation_counters (bucket_key, count, updated_at)
			 VALUES (?, 1, ?)
			 ON CONFLICT(bucket_key) DO UPDATE SET
			   count = generation_counters.count + 1,
			   updated_at = excluded.updated_at`,
		)
		.bind(comboSuccessBucket, nowMs)
		.run()
}

/**
 * Releases quota reservation. MUST ONLY be called when the request failed
 * BEFORE reaching the upstream AI provider (never on uncertain timeouts/5xx).
 */
export async function releasePreSendQuota(
	db: D1DatabaseLike,
	reservation: QuotaReservation,
): Promise<void> {
	const now = Date.now()
	await db.batch([
		db.prepare(`UPDATE generation_counters SET count = MAX(0, count - 1), updated_at = ? WHERE bucket_key = ?`).bind(now, reservation.globalBucket),
		db.prepare(`UPDATE generation_counters SET count = MAX(0, count - 1), updated_at = ? WHERE bucket_key = ?`).bind(now, reservation.comboAttemptBucket),
	])
}

// ── Unseen Selection (Insert-First Claim for Authenticated Users) ──────────────

export interface SelectedSnippet {
	id: number
	content: string
}

export async function selectUnseenSnippet(
	db: D1DatabaseLike,
	comboKey: string,
	verifiedUserId: string | null,
	guestExcludeIds: number[],
): Promise<{ snippet: SelectedSnippet; remainingUnseenEstimate: number } | null> {
	let candidates: SelectedSnippet[] = []

	if (verifiedUserId) {
		const res = await db
			.prepare(
				`SELECT s.id, s.content
				 FROM snippets s
				 WHERE s.combo_key = ?
				   AND s.status = 'active'
				   AND NOT EXISTS (
				     SELECT 1 FROM user_seen_snippets u
				     WHERE u.user_id = ? AND u.snippet_id = s.id
				   )
				 ORDER BY s.serve_count ASC, s.id ASC
				 LIMIT ?`,
			)
			.bind(comboKey, verifiedUserId, CANDIDATE_BATCH_LIMIT)
			.all<SelectedSnippet>()
		candidates = res.results || []
	} else if (guestExcludeIds.length > 0) {
		const placeholders = guestExcludeIds.map(() => '?').join(', ')
		const res = await db
			.prepare(
				`SELECT s.id, s.content
				 FROM snippets s
				 WHERE s.combo_key = ?
				   AND s.status = 'active'
				   AND s.id NOT IN (${placeholders})
				 ORDER BY s.serve_count ASC, s.id ASC
				 LIMIT ?`,
			)
			.bind(comboKey, ...guestExcludeIds, CANDIDATE_BATCH_LIMIT)
			.all<SelectedSnippet>()
		candidates = res.results || []
	} else {
		const res = await db
			.prepare(
				`SELECT s.id, s.content
				 FROM snippets s
				 WHERE s.combo_key = ?
				   AND s.status = 'active'
				 ORDER BY s.serve_count ASC, s.id ASC
				 LIMIT ?`,
			)
			.bind(comboKey, CANDIDATE_BATCH_LIMIT)
			.all<SelectedSnippet>()
		candidates = res.results || []
	}

	if (candidates.length === 0) return null

	// Authenticated: INSERT user_seen_snippets FIRST; only increment serve_count on changes === 1
	if (verifiedUserId) {
		const remaining = [...candidates]
		while (remaining.length > 0) {
			const idx = Math.floor(Math.random() * remaining.length)
			const chosen = remaining.splice(idx, 1)[0]

			const claim = await db
				.prepare(
					`INSERT OR IGNORE INTO user_seen_snippets (user_id, snippet_id, state, served_at)
					 VALUES (?, ?, 'served', ?)`,
				)
				.bind(verifiedUserId, chosen.id, Date.now())
				.run()

			if (claim.meta.changes === 1) {
				await db
					.prepare(`UPDATE snippets SET serve_count = serve_count + 1 WHERE id = ?`)
					.bind(chosen.id)
					.run()
				return { snippet: chosen, remainingUnseenEstimate: remaining.length }
			}
			// Concurrent claim won this candidate; loop tries next candidate without overcounting
		}
		return null
	}

	// Guest (best-effort multi-tab uniqueness)
	const chosen = candidates[Math.floor(Math.random() * candidates.length)]
	await db
		.prepare(`UPDATE snippets SET serve_count = serve_count + 1 WHERE id = ?`)
		.bind(chosen.id)
		.run()
	return { snippet: chosen, remainingUnseenEstimate: Math.max(0, candidates.length - 1) }
}

// ── Pool Exhaustion Reuse (Step 3 with 10-min Cooldown) ────────────────────────

export async function selectOldestReusableSnippet(
	db: D1DatabaseLike,
	comboKey: string,
	verifiedUserId: string | null,
	guestExcludeIds: number[],
	avoidSnippetId: number | null = null,
): Promise<SelectedSnippet | null> {
	const now = Date.now()
	const cooldownCutoff = now - REUSE_COOLDOWN_MS

	if (verifiedUserId) {
		const avoidClause = avoidSnippetId ? ` AND s.id != ${Number(avoidSnippetId)}` : ''

		// Prefer skipped ('served') before 'practiced', respecting 10-min cooldown when possible
		const preferred = await db
			.prepare(
				`SELECT s.id, s.content
				 FROM snippets s
				 INNER JOIN user_seen_snippets u ON u.snippet_id = s.id AND u.user_id = ?
				 WHERE s.combo_key = ?
				   AND s.status = 'active'
				   AND u.served_at < ?${avoidClause}
				 ORDER BY CASE WHEN u.state = 'served' THEN 0 ELSE 1 END ASC, u.served_at ASC
				 LIMIT 1`,
			)
			.bind(verifiedUserId, comboKey, cooldownCutoff)
			.first<SelectedSnippet>()

		const chosen = preferred || await db
			.prepare(
				`SELECT s.id, s.content
				 FROM snippets s
				 INNER JOIN user_seen_snippets u ON u.snippet_id = s.id AND u.user_id = ?
				 WHERE s.combo_key = ?
				   AND s.status = 'active'${avoidClause}
				 ORDER BY CASE WHEN u.state = 'served' THEN 0 ELSE 1 END ASC, u.served_at ASC
				 LIMIT 1`,
			)
			.bind(verifiedUserId, comboKey)
			.first<SelectedSnippet>()

		if (!chosen) return null

		// Update served_at = now so the 10-min cooldown tracks the latest serving time
		await db.batch([
			db.prepare(`UPDATE user_seen_snippets SET served_at = ? WHERE user_id = ? AND snippet_id = ?`).bind(now, verifiedUserId, chosen.id),
			db.prepare(`UPDATE snippets SET serve_count = serve_count + 1 WHERE id = ?`).bind(chosen.id),
		])
		return chosen
	}

	// Guest reuse: excludeIds is strictly oldest -> newest; avoid immediately preceding (newest) ID & on-screen ID
	const newestId = avoidSnippetId ?? (guestExcludeIds.length > 0 ? guestExcludeIds[guestExcludeIds.length - 1] : null)
	if (guestExcludeIds.length > 1) {
		const earliestCandidates = guestExcludeIds
			.filter((id) => id !== newestId)
			.slice(0, 10)
		if (earliestCandidates.length > 0) {
			const placeholders = earliestCandidates.map(() => '?').join(', ')
			const found = await db
				.prepare(
					`SELECT id, content FROM snippets
					 WHERE combo_key = ? AND status = 'active' AND id IN (${placeholders})
					 ORDER BY serve_count ASC, id ASC
					 LIMIT 1`,
				)
				.bind(comboKey, ...earliestCandidates)
				.first<SelectedSnippet>()
			if (found) {
				await db.prepare(`UPDATE snippets SET serve_count = serve_count + 1 WHERE id = ?`).bind(found.id).run()
				return found
			}
		}
	}

	// Final guest fallback: any active snippet except immediately preceding / on-screen ID
	const anyRow = newestId
		? await db
				.prepare(`SELECT id, content FROM snippets WHERE combo_key = ? AND status = 'active' AND id != ? ORDER BY serve_count ASC, id ASC LIMIT 1`)
				.bind(comboKey, newestId)
				.first<SelectedSnippet>()
		: await db
				.prepare(`SELECT id, content FROM snippets WHERE combo_key = ? AND status = 'active' ORDER BY serve_count ASC, id ASC LIMIT 1`)
				.bind(comboKey)
				.first<SelectedSnippet>()

	if (!anyRow) return null
	await db.prepare(`UPDATE snippets SET serve_count = serve_count + 1 WHERE id = ?`).bind(anyRow.id).run()
	return anyRow
}

// ── Insert Validated AI Snippet into Pool ──────────────────────────────────────

export async function insertSnippetIntoPool(
	db: D1DatabaseLike,
	meta: PoolMetaInput & { comboKey: string; contentTypesCsv: string | null },
	content: string,
): Promise<{ inserted: boolean; snippetId: number | null; contentHash: string }> {
	const contentHash = await computeContentHash(content, meta.mode)
	const now = Date.now()

	const res = await db
		.prepare(
			`INSERT OR IGNORE INTO snippets
			   (combo_key, mode, language, length, level, content_types, content, content_hash, prompt_version, created_at)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		)
		.bind(
			meta.comboKey,
			meta.mode,
			meta.language ?? null,
			meta.length,
			meta.level,
			meta.contentTypesCsv,
			content,
			contentHash,
			PROMPT_VERSION,
			now,
		)
		.run()

	if (res.meta.changes === 1 && res.meta.last_row_id) {
		return { inserted: true, snippetId: res.meta.last_row_id, contentHash }
	}

	// Duplicate already exists — look up existing row ID
	const existing = await db
		.prepare(`SELECT id FROM snippets WHERE combo_key = ? AND content_hash = ?`)
		.bind(meta.comboKey, contentHash)
		.first<{ id: number }>()

	return { inserted: false, snippetId: existing?.id ?? null, contentHash }
}

export async function getActivePoolCount(db: D1DatabaseLike, comboKey: string): Promise<number> {
	const row = await db
		.prepare(`SELECT COUNT(*) AS cnt FROM snippets WHERE combo_key = ? AND status = 'active'`)
		.bind(comboKey)
		.first<{ cnt: number }>()
	return row?.cnt ?? 0
}
