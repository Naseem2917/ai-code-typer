# AI Code Typer

<div align="center">

![Status](https://img.shields.io/badge/Status-Active-0f766e?style=for-the-badge)
![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=111827)
![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3-06B6D4?style=for-the-badge&logo=tailwind-css&logoColor=white)
![Firebase](https://img.shields.io/badge/Firebase-12-FFCA28?style=for-the-badge&logo=firebase&logoColor=111827)
![Vite](https://img.shields.io/badge/Vite-Build-646CFF?style=for-the-badge&logo=vite&logoColor=white)

**A focused typing workspace for developers — practice real code with AI-generated snippets, syntax highlighting, keyboard guidance, and progress analytics.**

[Live (GitHub Pages)](https://naseem2917.github.io/ai-code-typer/) · [Preview (Netlify)](https://ai-code-typer.netlify.app) · [Report Issue](https://github.com/naseem2917/ai-code-typer/issues)

</div>

---

## Overview

AI Code Typer is a responsive React + TypeScript web app designed to build coding speed, symbol fluency, and typing accuracy. It combines an editorial developer workspace (separate Light and Dark design systems) with AI-generated snippets, custom code/file uploads, a real-time virtual keyboard guide, synthesized mechanical keyboard audio, and cloud-synced history.

---

## Features

### Practice Workspace
- **16 Programming Languages + General Typing** — Python, JavaScript, TypeScript, C++, Java, C#, C, Go, Rust, PHP, Ruby, Swift, Kotlin, HTML, CSS, SQL, plus a dedicated General Typing mode (letters, numbers, and symbols).
- **AI Snippet Generation & Instant Loading** — Powered by **Groq** (`openai/gpt-oss-20b`, `qwen/qwen3.8-27b`) with **Google Gemini** (`gemini-3.5-flash-lite`, `gemini-4-hydrogen`) fallback via a Cloudflare Worker proxy backed by a **Cloudflare D1 Global Snippet Pool** (`ai-code-typer-snippets`). Includes:
  - **Local `0ms` Generator** for deterministic General Typing modes (`numbers`, `symbols`, `numbers + symbols`) with zero API calls.
  - **Config-Bound Background Prefetching** that silently pre-loads the next matching snippet, auto-cancels on settings change, and enters a `60s` cooldown after 2 consecutive failures.
  - **Shared-Deadline Budgets & Honest Wait UX** — Separate timeouts for manual generation (`13s` client / `11s` Worker shared deadline), background prefetch (`15s` / `13s`), and detached D1 refill (`15s`), with a `3s` slow-response hint, **"Use instant snippet"** button, and subtle header source badge (`Cached`, `AI`, `Local`, `Starter`).
  - **Length-Aware Fallback Bank** — Curated tab-indented starter snippets (`short`, `medium`, `long` variants for top languages) across all 16 languages and General mixes.
  - **Shared Global D1 Pool** — Least-served random selection, `served` vs `practiced` tracking, 10-minute reuse cooldown, mode-aware `SHA-256` deduplication (preserving leading indentation for code), per-combo lease locks, single-flight coalescing, refill circuit breaker, separated attempt guard (`30/day`) vs successful insert cap (`10/day` per combo, `200/day` global), and `50` default / `100` top languages pool cap.
  - **Privacy-First Rules** — Paste/Upload, Targeted Practice, and Error Training snippets are **never** stored in the global pool.
- **Flexible Practice Setup** — Choose between **AI generate** or **Paste or upload** (single or multi-file queue), **Length** (`Short` ~7 lines, `Medium` ~17 lines, `Long` ~27 lines), and **Complexity** (`Basic`, `Standard`, `Complex`).
- **Syntax-Highlighted Code Editor** — Theme-aware Prism highlighting with line numbers, line-change-only vertical auto-scroll (zero mobile last-line jitter), no font ligatures for character accuracy, solid centered pause overlay, touch-accurate input detection (prevents Windows text suggestions popup on narrow desktop windows), and mobile `visualViewport` adaptation.
- **Error-Focused Training** — Tracks per-key errors and attempts to launch targeted drills on your weakest keys.
- **Interactive Home Preview** — Try typing Python, TypeScript, Go, or Rust directly on the landing page before starting a full session.

### Virtual Keyboard & Sound System
- **60-Column CSS Grid Keyboard** — Live `Shift` and `CapsLock` label switching (with Caps indicator dot), high-contrast opposite-hand `Left`/`Right Shift` highlighting in both themes, and soft full-key **finger zone tints** (including `Ctrl` and `Alt`).
- **Zero-Shift Guide Toggle** — Fixed-height bottom bar switches cleanly between the finger color legend (Guide ON) and shortcut hints (Guide OFF) without shifting the editor or keyboard.
- **Instant Wrong-Key Feedback (Desktop & Mobile)** — Flashes the pressed wrong key in red on the virtual keyboard and displays a subtle anchored badge at the exact error position on both desktop `keydown` and mobile soft-keyboard `onChange` (including `Enter` / newline errors).
- **Physically Modeled Typing Audio** — Three auditionable switch profiles (**Tactile**, **Thock**, **Typewriter**) built with filtered noise buffers, pitch/gain micro-variation, key-weight differentiation (`Space`, `Enter`, `Backspace`), optional key-release tick, soft error cue, volume control, and mute toggles.

### Analytics & Session Results
- **Performance Chart** — Theme-aware Recharts line chart tracking WPM and accuracy trends over time with interactive tooltips.
- **Language Focus Donut Chart** — Interactive donut chart with always-visible center readout (shows total duration by default, or hovered slice details on hover) and legend-to-slice highlighting.
- **Error Analysis & History** — Per-key error breakdown, drill-weak-keys action, session history management (delete individual sessions with automatic derived-stat recalculation), and full JSON backup export/import (merge or replace).
- **Compact Session Complete Modal** — Zero-scroll summary with star rating, token-themed circular Accuracy & WPM gauges, errors/duration strip, save status indicator, and full arrow-key navigation.

### Profile, Levels & Badges (After Sign-In)
- **Activity Heatmap** — GitHub-style coding activity calendar showing daily practice consistency (`react-activity-calendar`).
- **Level Progression** — Track milestones by completed sessions: `Novice` (0) → `Script Kiddie` (10) → `Hacker` (50) → `Elite Typer` (100) → `Grandmaster` (250).
- **Achievement Badges** — Unlock **First Step** (1 session), **Speedster** (60 WPM), **Sniper** (98%+ avg accuracy over 5+ sessions), **Dedicated** (50 sessions), **Marathon Runner** (2+ hours total), and **Centurion** (100 WPM).
- **Editable Profile** — Update display name and avatar synced via Firebase Auth.

### Dual Design Systems & Responsive Layout
- **Light Mode ("Drafting Paper & Ink")** — Warm neutral canvas, crisp ink typography, deep teal accent, editorial syntax palette.
- **Dark Mode ("Carbon Editor & Terminal")** — Separately tuned matte carbon surfaces, elevated hairline contrast, mint accent, and distinct dark-mode syntax/zone colors.
- **Responsive (320px → 1920px+)** — Mobile-first layouts, adaptive editor sizing, touch-friendly controls, mobile bottom navigation, and `More` action sheets.

### Storage, Offline Support & Cloud Sync
- **Hybrid Local + Cloud Storage** — Works offline via `localStorage` and syncs session history with Firebase Firestore on Google Sign-In.
- **Safe Sync & Persistence** — Synchronous history updates (prevents empty snapshot overwrites), quota-safe `localStorage` writes, local timezone day keys (`YYYY-MM-DD`) for daily practice tracking, post-write guest cleanup on login merge, legacy session deduplication, and persistent preferences (`showKeyboard`, `blockOnErrorThreshold`, sound settings, theme, goals).
- **Full Data Portability** — Export/import all settings, sound preferences (`appSettings`), history, and derived key stats as JSON.

---

## Tech Stack

| Layer | Technologies |
|-------|--------------|
| **Frontend** | React 19, TypeScript 5.8, Vite, Tailwind CSS 3 (local build), Lucide React |
| **Data Visualization** | Recharts 2 (`LineChart`, `PieChart`), `react-activity-calendar` |
| **Syntax Highlighting** | Prism.js (dynamic language autoloader + custom Light/Dark token palettes) |
| **Audio Engine** | Web Audio API (custom physically modeled noise/filter synthesis) |
| **Backend & Auth** | Firebase 12 (Google Auth + Cloud Firestore) |
| **AI Proxy & Cache** | Groq + Google Gemini API via Cloudflare Worker + Cloudflare D1 (`ai-code-typer-snippets`) |
| **Hosting** | GitHub Pages (production), Netlify (preview deploys) |

---

## Quick Start

### Prerequisites
- Node.js 18+
- npm

### Local Development

```bash
# Clone the repository
git clone https://github.com/naseem2917/ai-code-typer.git
cd ai-code-typer

# Install dependencies
npm install

# Start the dev server
npm run dev
```

No local Gemini API key is required — snippet requests go through the Cloudflare Worker proxy.

### Builds & Deployment

```bash
# Production build for GitHub Pages (uses base: '/ai-code-typer/' from vite.config.ts)
npm run build

# Preview build for root-domain hosting (e.g., Netlify)
npx vite build --base=/
npx --yes netlify-cli deploy --dir=dist --prod --no-build

# Cloudflare Worker & D1 schema (run inside worker/)
cd worker
npx --yes wrangler d1 execute ai-code-typer-snippets --remote --file=schema.sql
npx --yes wrangler deploy
```

---

## Keyboard Shortcuts

### Practice Workspace
| Shortcut | Action |
|----------|--------|
| `Alt + N` | Open Practice Setup (New Snippet) |
| `Alt + R` | Reset current session |
| `Alt + P` | Pause / Resume |
| `Alt + G` | Toggle finger zone guide |
| `Alt + B` | Cycle block-on-error threshold |
| `Alt + C` | Copy current snippet |
| `Alt + E` | End session early |
| `Esc` | Close active modal |

### Practice Setup Modal
| Shortcut | Action |
|----------|--------|
| `Arrow Keys` | Navigate tabs, mode cards, selectors, and buttons (disabled inside paste textarea for normal cursor movement) |
| `Tab` / `Shift + Tab` | Move down / up out of the paste textarea |
| `Alt + A` / `Alt + U` | Switch to **AI generate** / **Paste or upload** |
| `Alt + C` / `Alt + G` | Switch to **Code** / **General typing** |
| `Alt + S` / `M` / `L` | Length: **Short** / **Medium** / **Long** |
| `Alt + B` / `T` / `P` | Complexity: **Basic** / **Standard** / **Complex** |
| `Alt + Enter` | Start practice / Use pasted text |

---

## Project Structure

```text
components/
  ui/                   # Reusable primitives (Button, Card, Modal, Select, SegmentedControl, Keycap, Stat)
  ActivityHeatmap.tsx   # GitHub-style daily practice heatmap
  BadgeDisplay.tsx      # Earned/locked achievement badges grid
  CodeEditor.tsx        # Editor surface, cursor scroll, pause overlay, touch input handling
  CodeSnippet.tsx       # Prism highlighting, fixed-width newlines, anchored wrong-key badge
  DashboardPage.tsx     # KPIs, goals, PerformanceChart, LanguageFocusChart, error analysis, history
  HomePage.tsx          # Editorial landing page + interactive HomePreview
  Keyboard.tsx          # 60-col CSS Grid virtual keyboard with live Shift/Caps & zone tints
  LanguageFocusChart.tsx# Theme-aware interactive donut chart with center readout
  PerformanceChart.tsx  # WPM & Accuracy line chart
  ProfilePage.tsx       # Signed-in profile with level progress, badges, and activity heatmap
  PracticePage.tsx      # Typing workspace, telemetry strip, action bars, legend/shortcut bar
  PracticeSetupModal.tsx# Streamlined setup modal with full keyboard navigation
  ResultsModal.tsx      # Compact Session Complete modal with gauges & star rating
  Settings.tsx          # Sound profile auditions, volume, release tick, keyboard/guide toggles
context/
  AppContext.tsx        # App state, settings, snippet loading, history & Firestore persistence
  AuthContext.tsx       # Google Sign-In & safe local-to-cloud merge sync
services/
  dataService.ts        # Derived stats recalculation, local day keys, quota-safe storage, backup I/O
  geminiService.ts      # AI snippet requests, timeouts, auth header, practiced & guest-merge calls
styles/
  tokens.css            # Separate Light & Dark design tokens, finger zone colors, keyframes
utils/
  audioGenerator.ts     # Web Audio API switch synthesis & release/error cues
  fallbackSnippets.ts   # Curated tab-indented fallback bank (16 languages + General mixes)
  fingerMapping.ts      # Shared 60-col keyboard geometry & opposite-hand Shift mapping
  localSnippetGenerator.ts # 0ms JS generator for numbers/symbols General Typing modes
  profileUtils.ts       # Level thresholds, achievement badges, and heatmap data helpers
  seenSnippets.ts       # Canonical combo keys + oldest->newest guest localStorage ring buffer
  soundManager.ts       # Sound preferences, throttling, previews, persistence
worker/
  auth.ts               # Server-side Firebase ID token verification (Web Crypto RS256 + JWKS)
  index.ts              # Cloudflare Worker handler, CORS allowlist, single-flight & background refill
  pool.ts               # D1 pool engine (locks, quota batch, insert-first claim, cooldown reuse)
  schema.sql            # Cloudflare D1 schema (snippets, user_seen_snippets, locks, counters)
  wrangler.toml         # Worker config, D1 binding, FIREBASE_PROJECT_ID, observability settings
```

---

## Security & Data Notes
- AI provider API keys remain server-side inside Cloudflare Worker secrets (`GROQ_API_KEY` and `GEMINI_API_KEY`).
- Authenticated pool tracking verifies Firebase ID tokens server-side (`RS256` against Google's Firebase JWKS public keys); raw client-supplied UIDs are never trusted.
- Guests use a best-effort `localStorage` ring buffer (`excludeIds`, oldest → newest, capped at `100` IDs/combo) that merges into D1 on sign-in.
- Only the Cloudflare Worker writes validated AI outputs to D1 — there is no direct client write endpoint. Paste/Upload, Targeted Practice, and Error Training snippets are never pooled globally.
- Client-side Firebase configuration follows standard web app practice; ensure Firestore security rules restrict `users/{uid}` reads and writes to `request.auth != null && request.auth.uid == uid`.

---

## License

Open source under the [MIT License](LICENSE).

<div align="center">

Built by [Naseem Khan](https://github.com/naseem2917)

</div>
