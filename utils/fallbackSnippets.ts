import { ContentType, SnippetLength, SnippetLevel } from '../types';

export interface FallbackSnippet {
  id: string;
  code: string;
  length?: SnippetLength;
}

const CODE_FALLBACKS: Record<string, FallbackSnippet[]> = {
  python: [
    {
      id: 'fallback-python-1',
      length: 'short',
      code: [
        'def filter_active(users):',
        '\tactive = []',
        '\tfor user in users:',
        '\t\tif user.get("active", False):',
        '\t\t\tactive.append(user["name"].strip())',
        '\treturn sorted(active)',
      ].join('\n'),
    },
    {
      id: 'fallback-python-2',
      length: 'short',
      code: [
        'def word_frequency(text):',
        '\tcounts = {}',
        '\tfor word in text.lower().split():',
        '\t\tclean = word.strip(".,!?;:")',
        '\t\tif clean:',
        '\t\t\tcounts[clean] = counts.get(clean, 0) + 1',
        '\treturn counts',
      ].join('\n'),
    },
    {
      id: 'fallback-python-med-1',
      length: 'medium',
      code: [
        'class ExpenseTracker:',
        '\tdef __init__(self, budget):',
        '\t\tself.budget = budget',
        '\t\tself.entries = []',
        '',
        '\tdef add(self, label, amount):',
        '\t\tif amount <= 0:',
        '\t\t\traise ValueError("Amount must be positive")',
        '\t\tself.entries.append({"label": label, "amount": amount})',
        '',
        '\tdef total_spent(self):',
        '\t\treturn sum(item["amount"] for item in self.entries)',
        '',
        '\tdef remaining(self):',
        '\t\treturn round(self.budget - self.total_spent(), 2)',
        '',
        '\tdef summary(self):',
        '\t\treturn f"Spent {self.total_spent()} of {self.budget}"',
      ].join('\n'),
    },
    {
      id: 'fallback-python-long-1',
      length: 'long',
      code: [
        'class TaskQueue:',
        '\tdef __init__(self):',
        '\t\tself.pending = []',
        '\t\tself.completed = []',
        '',
        '\tdef enqueue(self, name, priority=1):',
        '\t\titem = {"name": name, "priority": priority, "done": False}',
        '\t\tself.pending.append(item)',
        '\t\tself.pending.sort(key=lambda x: x["priority"], reverse=True)',
        '',
        '\tdef run_next(self):',
        '\t\tif not self.pending:',
        '\t\t\treturn None',
        '\t\tcurrent = self.pending.pop(0)',
        '\t\tcurrent["done"] = True',
        '\t\tself.completed.append(current)',
        '\t\treturn current["name"]',
        '',
        '\tdef run_all(self):',
        '\t\tresults = []',
        '\t\twhile self.pending:',
        '\t\t\tname = self.run_next()',
        '\t\t\tif name is not None:',
        '\t\t\t\tresults.append(name)',
        '\t\treturn results',
        '',
        '\tdef stats(self):',
        '\t\treturn {"pending": len(self.pending), "done": len(self.completed)}',
      ].join('\n'),
    },
  ],
  javascript: [
    {
      id: 'fallback-js-1',
      length: 'short',
      code: [
        'function groupByRole(users) {',
        '\treturn users.reduce((acc, user) => {',
        '\t\tconst role = user.role || "member";',
        '\t\tacc[role] = acc[role] ? [...acc[role], user.name] : [user.name];',
        '\t\treturn acc;',
        '\t}, {});',
        '}',
      ].join('\n'),
    },
    {
      id: 'fallback-js-2',
      length: 'short',
      code: [
        'function debounce(fn, delay = 200) {',
        '\tlet timerId = null;',
        '\treturn (...args) => {',
        '\t\tif (timerId) clearTimeout(timerId);',
        '\t\ttimerId = setTimeout(() => fn(...args), delay);',
        '\t};',
        '}',
      ].join('\n'),
    },
    {
      id: 'fallback-js-med-1',
      length: 'medium',
      code: [
        'function summarizeOrders(orders) {',
        '\tlet revenue = 0;',
        '\tconst byStatus = {};',
        '',
        '\tfor (const order of orders) {',
        '\t\tif (!order || typeof order.total !== "number") continue;',
        '\t\trevenue += order.total;',
        '\t\tconst status = order.status || "pending";',
        '\t\tbyStatus[status] = (byStatus[status] || 0) + 1;',
        '\t}',
        '',
        '\tconst average = orders.length > 0 ? revenue / orders.length : 0;',
        '\treturn {',
        '\t\tcount: orders.length,',
        '\t\trevenue: Number(revenue.toFixed(2)),',
        '\t\taverage: Number(average.toFixed(2)),',
        '\t\tbyStatus,',
        '\t};',
        '}',
      ].join('\n'),
    },
    {
      id: 'fallback-js-long-1',
      length: 'long',
      code: [
        'class CacheStore {',
        '\tconstructor(maxEntries = 50) {',
        '\t\tthis.maxEntries = maxEntries;',
        '\t\tthis.map = new Map();',
        '\t}',
        '',
        '\tget(key) {',
        '\t\tif (!this.map.has(key)) return null;',
        '\t\tconst value = this.map.get(key);',
        '\t\tthis.map.delete(key);',
        '\t\tthis.map.set(key, value);',
        '\t\treturn value;',
        '\t}',
        '',
        '\tset(key, value) {',
        '\t\tif (this.map.has(key)) {',
        '\t\t\tthis.map.delete(key);',
        '\t\t} else if (this.map.size >= this.maxEntries) {',
        '\t\t\tconst oldestKey = this.map.keys().next().value;',
        '\t\t\tthis.map.delete(oldestKey);',
        '\t\t}',
        '\t\tthis.map.set(key, value);',
        '\t}',
        '',
        '\tclear() {',
        '\t\tthis.map.clear();',
        '\t}',
        '}',
      ].join('\n'),
    },
  ],
  typescript: [
    {
      id: 'fallback-ts-1',
      length: 'short',
      code: [
        'interface Task {',
        '\tid: string;',
        '\ttitle: string;',
        '\tdone: boolean;',
        '}',
        '',
        'export function pendingCount(tasks: Task[]): number {',
        '\treturn tasks.filter((task) => !task.done).length;',
        '}',
      ].join('\n'),
    },
    {
      id: 'fallback-ts-2',
      length: 'short',
      code: [
        'export function clamp(value: number, min: number, max: number): number {',
        '\tif (value < min) return min;',
        '\tif (value > max) return max;',
        '\treturn value;',
        '}',
      ].join('\n'),
    },
    {
      id: 'fallback-ts-med-1',
      length: 'medium',
      code: [
        'interface SessionRecord {',
        '\tid: string;',
        '\twpm: number;',
        '\taccuracy: number;',
        '\tlanguage: string;',
        '}',
        '',
        'export function averageStats(items: SessionRecord[]) {',
        '\tif (items.length === 0) {',
        '\t\treturn { wpm: 0, accuracy: 0 };',
        '\t}',
        '\tlet totalWpm = 0;',
        '\tlet totalAcc = 0;',
        '\tfor (const item of items) {',
        '\t\ttotalWpm += item.wpm;',
        '\t\ttotalAcc += item.accuracy;',
        '\t}',
        '\treturn {',
        '\t\twpm: Math.round(totalWpm / items.length),',
        '\t\taccuracy: Math.round((totalAcc / items.length) * 10) / 10,',
        '\t};',
        '}',
      ].join('\n'),
    },
  ],
  java: [
    {
      id: 'fallback-java-1',
      code: [
        'public class ScoreTracker {',
        '\tpublic static int maxScore(int[] scores) {',
        '\t\tint best = scores[0];',
        '\t\tfor (int score : scores) {',
        '\t\t\tif (score > best) {',
        '\t\t\t\tbest = score;',
        '\t\t\t}',
        '\t\t}',
        '\t\treturn best;',
        '\t}',
        '}',
      ].join('\n'),
    },
  ],
  cpp: [
    {
      id: 'fallback-cpp-1',
      code: [
        '#include <vector>',
        '',
        'int sumPositive(const std::vector<int>& values) {',
        '\tint total = 0;',
        '\tfor (int v : values) {',
        '\t\tif (v > 0) {',
        '\t\t\ttotal += v;',
        '\t\t}',
        '\t}',
        '\treturn total;',
        '}',
      ].join('\n'),
    },
  ],
  c: [
    {
      id: 'fallback-c-1',
      code: [
        'int find_max(const int arr[], int size) {',
        '\tint max_val = arr[0];',
        '\tfor (int i = 1; i < size; i++) {',
        '\t\tif (arr[i] > max_val) {',
        '\t\t\tmax_val = arr[i];',
        '\t\t}',
        '\t}',
        '\treturn max_val;',
        '}',
      ].join('\n'),
    },
  ],
  go: [
    {
      id: 'fallback-go-1',
      code: [
        'package main',
        '',
        'func filterEven(nums []int) []int {',
        '\tvar out []int',
        '\tfor _, n := range nums {',
        '\t\tif n%2 == 0 {',
        '\t\t\tout = append(out, n)',
        '\t\t}',
        '\t}',
        '\treturn out',
        '}',
      ].join('\n'),
    },
  ],
  rust: [
    {
      id: 'fallback-rust-1',
      code: [
        'pub fn count_vowels(text: &str) -> usize {',
        '\ttext.chars()',
        '\t\t.filter(|c| "aeiouAEIOU".contains(*c))',
        '\t\t.count()',
        '}',
      ].join('\n'),
    },
  ],
  csharp: [
    {
      id: 'fallback-csharp-1',
      code: [
        'public static class MathHelper {',
        '\tpublic static int Clamp(int value, int min, int max) {',
        '\t\tif (value < min) return min;',
        '\t\tif (value > max) return max;',
        '\t\treturn value;',
        '\t}',
        '}',
      ].join('\n'),
    },
  ],
  php: [
    {
      id: 'fallback-php-1',
      code: [
        '<?php',
        'function averageScore(array $scores): float {',
        '\tif (count($scores) === 0) {',
        '\t\treturn 0.0;',
        '\t}',
        '\treturn array_sum($scores) / count($scores);',
        '}',
      ].join('\n'),
    },
  ],
  ruby: [
    {
      id: 'fallback-ruby-1',
      code: [
        'def count_by_length(words)',
        '\tresult = Hash.new(0)',
        '\twords.each do |word|',
        '\t\tresult[word.length] += 1',
        '\tend',
        '\tresult',
        'end',
      ].join('\n'),
    },
  ],
  swift: [
    {
      id: 'fallback-swift-1',
      code: [
        'func uniqueSorted(_ items: [String]) -> [String] {',
        '\tlet unique = Set(items)',
        '\treturn unique.sorted()',
        '}',
      ].join('\n'),
    },
  ],
  kotlin: [
    {
      id: 'fallback-kotlin-1',
      code: [
        'fun sumAbove(numbers: List<Int>, limit: Int): Int {',
        '\treturn numbers',
        '\t\t.filter { it > limit }',
        '\t\t.sum()',
        '}',
      ].join('\n'),
    },
  ],
  html: [
    {
      id: 'fallback-html-1',
      code: [
        '<article class="card">',
        '\t<header class="card-header">',
        '\t\t<h2>Typing Practice</h2>',
        '\t\t<p>Build steady speed and accuracy.</p>',
        '\t</header>',
        '\t<button type="button">Start</button>',
        '</article>',
      ].join('\n'),
    },
  ],
  css: [
    {
      id: 'fallback-css-1',
      code: [
        '.panel {',
        '\tdisplay: flex;',
        '\tflex-direction: column;',
        '\tgap: 12px;',
        '\tpadding: 16px;',
        '\tborder-radius: 8px;',
        '\tborder: 1px solid #d4d4d8;',
        '}',
      ].join('\n'),
    },
  ],
  sql: [
    {
      id: 'fallback-sql-1',
      code: [
        'SELECT language, COUNT(*) AS sessions, AVG(wpm) AS avg_wpm',
        'FROM practice_sessions',
        'WHERE accuracy >= 90',
        'GROUP BY language',
        'ORDER BY avg_wpm DESC',
        'LIMIT 10;',
      ].join('\n'),
    },
  ],
};

const GENERAL_FALLBACKS: Record<string, FallbackSnippet[]> = {
  characters: [
    {
      id: 'fallback-gen-char-1',
      code: [
        'Steady rhythm matters far more than rushing through a line.',
        'Keep your shoulders relaxed and let each finger return home.',
        'Small daily sessions build reliable muscle memory over time.',
        'Focus on accuracy first, and speed will follow naturally.',
      ].join('\n'),
    },
    {
      id: 'fallback-gen-char-2',
      code: [
        'Clear code is read far more often than it is written.',
        'Consistent spacing and simple names save hours of debugging.',
        'Take a breath before difficult brackets and keep moving smoothly.',
        'Every accurate keystroke reinforces a calmer typing pace.',
      ].join('\n'),
    },
  ],
  'characters,numbers': [
    {
      id: 'fallback-gen-cn-1',
      code: [
        'Flight 408 departed Gate 12 at 08:45 with 164 passengers.',
        'The backup completed in 32 seconds after checking 940 files.',
        'Room 205 holds 18 desks, and each monitor uses 24 watts.',
        'By 2026, version 3.14 reached 12500 active learners worldwide.',
      ].join('\n'),
    },
  ],
  'characters,symbols': [
    {
      id: 'fallback-gen-cs-1',
      code: [
        'Ready (almost)! Check the notes: [draft] -> {final}.',
        'Wait... did you save the link? Search #typing & @notes!',
        'Note: keep lines crisp; avoid rushing through symbols.',
        'Status: "verified" — review complete, moving forward!',
      ].join('\n'),
    },
  ],
  'characters,numbers,symbols': [
    {
      id: 'fallback-gen-all-1',
      code: [
        'User_ID: #4928 @ 10:45AM (Status: 99% Verified!)',
        'Build #1042 -> 18/18 checks passed in 4.2s [OK].',
        'Order $249.50 applied 15% discount; total = $212.08!',
        'Cache hit ratio: 92.4% (node-03) -> {latency: 48ms}.',
      ].join('\n'),
    },
  ],
};

// Track last served fallback ID per bucket so retries rotate cleanly
const lastFallbackIdByKey = new Map<string, string>();

const pickRotated = (
  bucketKey: string,
  items: FallbackSnippet[],
  preferredLength?: SnippetLength
): FallbackSnippet => {
  const lengthMatches = preferredLength
    ? items.filter(i => i.length === preferredLength)
    : [];
  const pool = lengthMatches.length > 0 ? lengthMatches : items;
  if (pool.length === 1) return pool[0];
  const lastId = lastFallbackIdByKey.get(bucketKey);
  const candidates = lastId ? pool.filter(i => i.id !== lastId) : pool;
  const chosen = candidates[Math.floor(Math.random() * candidates.length)] || pool[0];
  lastFallbackIdByKey.set(bucketKey, chosen.id);
  return chosen;
};

/**
 * Returns a curated, verified starter/fallback snippet for instant display
 * when the AI proxy times out, fails, or the user clicks "Use instant snippet".
 */
export const getFallbackCodeSnippet = (
  languageId: string,
  length?: SnippetLength,
  _level?: SnippetLevel
): FallbackSnippet => {
  const key = languageId.toLowerCase();
  const pool = CODE_FALLBACKS[key] || CODE_FALLBACKS.python;
  return pickRotated(`code:${key}:${length || 'any'}`, pool, length);
};

export const getFallbackGeneralSnippet = (
  contentTypes: ContentType[] = ['characters'],
  length?: SnippetLength,
  _level?: SnippetLevel
): FallbackSnippet => {
  const sorted = [...new Set(contentTypes)].sort().join(',');
  const pool = GENERAL_FALLBACKS[sorted] || GENERAL_FALLBACKS.characters;
  return pickRotated(`general:${sorted}:${length || 'any'}`, pool, length);
};
