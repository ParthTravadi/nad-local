# Nād.local — Private Offline Meeting Minutes

**ML & MLOps Portfolio Project** · Open-source, privacy-first Progressive Web App (PWA) for **English (`en`), Hindi (`हिन्दी`), and Gujarati (`ગુજરાતી`)** business meetings.

Record in-person meetings, import WhatsApp voice notes (`.opus`, `.m4a`, `.mp3`, `.wav`, `.ogg`, `.webm`), or paste rough notes and turn them into **speaker-labeled minutes, bold business action-word highlights, decisions, action items, WhatsApp/Email/Chat exports, and password-protected Indic-safe PDFs** — locally in the browser with **$0 backend cost**.

---

## System Architecture (Hybrid Local-First NLP + HITL)

```text
Audio / Voice Note / Pasted Transcript
        │
        ▼
┌──────────────────────────────────────────────────────────┐
│  1. Browser Ingestion Layer (Zero Backend Uploads)       │
│     • MediaRecorder chunked capture + DOM-ref mic meter  │
│     • 16 kHz PCM mono resampler (src/utils/audio-resampler)│
│     • IndexedDB local persistence + JSON backup/restore  │
└──────────────────────────────────────────────────────────┘
        │
        ▼
┌──────────────────────────────────────────────────────────┐
│  2. Pluggable Inference Adapter (No Single-Vendor Lock-In)│
│     • Active: Browser SpeechRecognition (en-IN/hi-IN/gu-IN)│
│     • Opt-In: BYOK Cloud LLM (Gemini / OpenAI-compatible)│
│     • Note: TinyASR weights are NOT bundled in runtime   │
└──────────────────────────────────────────────────────────┘
        │
        ▼
┌──────────────────────────────────────────────────────────┐
│  3. Deterministic Multilingual NLP Pipeline              │
│     • Unicode-safe EN/HI/GU glossary normalization       │
│     • 8-category business action keyword highlighter:    │
│       cost · decision · finance · accounts · sales ·     │
│       stock · critical · escalate                        │
│     • Decision, action item, ₹ currency & date extraction│
│     • Summary refresh preserving completed/manual tasks  │
└──────────────────────────────────────────────────────────┘
        │
        ▼
┌──────────────────────────────────────────────────────────┐
│  4. Human-in-the-Loop (HITL) Review Gate                 │
│     • Manual diarization: add/rename/merge speakers,     │
│       per-line reassignment, cursor-based turn splitting │
│     • Pre-share review modal blocks accidental unverified│
│       external shares until manually confirmed           │
└──────────────────────────────────────────────────────────┘
        │
        ▼
┌──────────────────────────────────────────────────────────┐
│  5. Encrypted & Channel-Ready Distribution               │
│     • Client-side password-protected A4 PDF (2x DPI      │
│       canvas shaping for crisp Devanagari & Gujarati)    │
│     • WhatsApp (*bold*), Email (mailto), Google Chat,    │
│       Zoho Cliq, .TXT, and .MD exports                   │
└──────────────────────────────────────────────────────────┘
```

---

## ML & MLOps Engineering Highlights

- **Decoupled Model & Engine Interface (`src/utils/engines.ts`):** Separates speech/LLM inference behind an adapter interface so the product never depends on a single upstream model, API, or license. *(TinyASR is intentionally **not** used in the live runtime; `.github/workflows/build-wasm.yml` is kept strictly as a reproducible CI/CD reference for optional future WASM builds with SHA-256 checksum verification.)*
- **Deterministic NLP Evaluation Suite:** 22 automated unit tests via `node:test` covering EN/HI/GU keyword precision (avoiding substring false positives like `wholesale` → `sale` or `accosted` → `cost`), summary extraction, task preservation across edits, 48 kHz → 16 kHz resampling, and export formatting.
- **Human-in-the-Loop (HITL) Safety:** Every transcript edit, speaker reassignment, or BYOK refinement resets review state and re-triggers an inline verification modal highlighting urgent `critical`/`escalate` flags and `₹` figures before outbound sharing.
- **Hybrid FinOps / Cost Control Plane:** Interactive INR estimator inside **Settings → Savings Estimator & Device Readiness** benchmarking local-first routing against Fireflies.ai, Otter.ai, and Sarvam AI per-minute diarization rates.
- **Low-Resource Edge Optimization:** Zero-re-render DOM-ref microphone level meter (eliminating 60fps React updates on budget Android phones), single-worker PWA shell caching (`public/sw.js`), and zero external analytics/telemetry.

---

## Tech Stack

- **Frontend / PWA:** React 19, TypeScript, Vite, Tailwind CSS v4, Service Worker, IndexedDB
- **Client-Side Audio & PDF:** Web Audio API, MediaRecorder, jsPDF + 2× DPI Indic Canvas Shaping
- **Testing & Quality:** `node:test` + `tsx`, strict `tsc --noEmit`, Vite production build
- **Deployment:** Static build — **$0/month** on GitHub Pages, Cloudflare Pages, or Vercel

---

## Local Development & Verification

```bash
npm ci
npm run lint
npx tsx --test src/utils/minutes.test.ts src/utils/exporters.test.ts src/utils/audio-resampler.test.ts src/utils/highlights.test.ts
npm run build
```

---

## Honest Limitations & Error Modes

- **No bundled on-device neural ASR weights:** Live transcription relies on browser-native `SpeechRecognition` (which may use OS/cloud services depending on the browser). Code-switched Hinglish/Gujlish accuracy improves when enabling the opt-in **BYOK** cloud adapter.
- **Manual speaker identification in v1:** Acoustic voiceprint diarization is not bundled; speakers are verified manually via timestamp playback, per-line dropdowns, turn splitting, and rename/merge tools.
- **Mobile browser constraints:** Tabs pause microphone capture when a phone screen is locked or a call arrives. iOS Safari is Tier 2 (best-effort) — add to Home Screen to avoid 7-day storage eviction.
- **PDF text selectability:** Canvas-rendered Hindi/Gujarati PDFs preserve exact script ligatures reliably but are non-selectable images (use `.md` or `.txt` for copyable text).
- **Webhook CORS:** Direct browser POSTs to Google Chat / Zoho Cliq webhooks are blocked by CORS; use copy cards or deploy `/extras/webhook-relay.js`.

---

## How to Pitch This Project

Frame **Nād.local** as a **Local-First Applied AI & MLOps Engineering** project focused on *inference abstraction, client-side audio preprocessing, deterministic NLP guardrails, human-in-the-loop safety, edge cost optimization, and CI/CD packaging* — rather than a model-training project.

- **One-line pitch:** *"I built a zero-backend multilingual meeting minutes PWA that abstracts speech and LLM inference behind a single adapter, pairs deterministic EN/HI/GU NLP guardrails with a human-in-the-loop review gate, and optimizes per-minute transcription costs via local-first routing."*
- **What to highlight (what is built):**
  - Decoupled inference adapter (`src/utils/engines.ts`) supporting browser `SpeechRecognition`, optional opt-in BYOK LLMs (Gemini / OpenAI-compatible with structured JSON output), and a pluggable local-WASM contract.
  - Client-side audio resampling pipeline (`48 kHz → 16 kHz` mono PCM), hardware capability probing (`WASM SIMD`, `OPFS`, `WebGPU`, `WakeLock`), and SHA-256 verification helper for model packs.
  - Deterministic multilingual NLP (`en`/`hi`/`gu`) with boundary-safe 8-category business action highlighting and heuristic decision/action/`₹` amount/date extraction.
  - Human-in-the-loop (HITL) verification gate: manual speaker diarization, edit-safe summary refreshes, and mandatory pre-share confirmation modal.
  - Automated regression tests (`node:test`), strict TypeScript checking, GitHub Actions CI workflows, and an INR FinOps savings estimator.
- **What to clarify upfront (what is intentionally out of scope):**
  - No custom model training, fine-tuning, experiment tracking (MLflow/W&B), or dataset versioning.
  - No bundled neural ASR weights in the live build (TinyASR is excluded from runtime; `.github/workflows/build-wasm.yml` is a reproducible reference).
  - No live hosted model serving, drift telemetry, or acoustic voiceprint diarization (manual diarization in v1).

---

## Architecture Decision Records (ADRs)

- [ADR 0001: Single-Threaded WASM & Hybrid Local-First Routing](docs/adr/0001-hybrid-local-first.md)
- [ADR 0002: Post-Meeting Speaker Diarization & Chunked Audio](docs/adr/0002-post-meeting-diarization.md)
- [ADR 0003: Indic-Safe Password-Protected PDF Rendering](docs/adr/0003-indic-pdf-encryption.md)

---

## License

Licensed under **GPL-3.0-or-later**. See [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).

---

## Built By — Portfolio & Contact

> **Before publishing:** Replace the two placeholder links below with your real profile URLs.

- **LinkedIn:** [linkedin.com/in/YOUR-LINKEDIN-HANDLE](https://www.linkedin.com/in/YOUR-LINKEDIN-HANDLE)
- **GitHub:** [github.com/YOUR-GITHUB-HANDLE](https://github.com/YOUR-GITHUB-HANDLE)
- **Focus:** Applied ML · MLOps · Edge / Local-First AI Cost Optimization · Private SMB Workflow Automation
