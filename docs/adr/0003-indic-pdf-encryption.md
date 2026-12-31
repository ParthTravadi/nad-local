# ADR 0003: Indic-Safe Password-Protected PDF Rendering

## Context
Standard client-side PDF generators break Devanagari (Hindi) and Gujarati complex script shaping (detached vowel marks, wrong conjunct order).

## Decision
Render meeting minutes onto 2× DPI A4 `<canvas>` elements using browser HarfBuzz text shaping (`Noto Sans Devanagari` + `Noto Sans Gujarati` + `DM Sans` / `Plus Jakarta Sans`), then assemble encrypted pages via `jsPDF` with optional user/owner passwords.

## Consequences
- Hindi and Gujarati scripts render cleanly in WhatsApp, Gmail, iOS Files, and Adobe viewers.
- Trade-off: rasterized pages are non-selectable images; portable `.txt`, `.md`, and `.srt` exports ship alongside for copyable text and search.
