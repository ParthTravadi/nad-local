# ADR 0001: Single-Threaded WASM & Local-First Hybrid Routing

## Context
GitHub Pages does not allow custom `COOP`/`COEP` HTTP response headers required for `SharedArrayBuffer` multi-threaded WebAssembly. Shipping `coi-serviceworker.js` triggers a forced reload on first visit and conflicts with our single offline PWA service worker.

## Decision
1. Default to **single-threaded WASM SIMD128** (zero reload, clean `sw.js` ownership, compatible with Hugging Face fetches).
2. Abstract speech recognition behind a pluggable `AsrEngine` registry (`web-speech`, `tinyasr-wasm`, `byok-cloud`) so Nād.local never depends on a single upstream model or license.
3. Keep **BYOK cloud mode** strictly opt-in with session-only API key storage by default.

## Consequences
- Zero backend infrastructure cost ($0/month on GitHub Pages).
- Lower peak accuracy on noisy far-field Hinglish/Gujlish in local mode; mitigated transparently via opt-in BYOK enhancement.
