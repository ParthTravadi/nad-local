# ADR 0002: Post-Meeting Speaker Diarization & Editing

## Context
Budget and mid-range Android devices commonly used by Indian SMB/MSME teams throttle thermally and crash tabs if streaming ASR and speaker embedding clustering execute simultaneously during live meetings.

## Decision
Run **capture + lightweight live transcript** during the meeting, then perform **speaker turn organization, rename, and merge post-meeting**. Store recordings as compressed chunks in IndexedDB (`audio/webm;codecs=opus` on Chromium, `audio/mp4` on Safari) rather than keeping raw 32-bit float PCM buffers in RAM.

## Consequences
- Significantly lower RAM and battery usage on 4–6 GB RAM phones.
- Global speaker rename (`Speaker 1 → Ramesh`) and turn merging instantly update summaries and all exports.
