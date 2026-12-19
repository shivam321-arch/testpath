# TestPath — free IELTS and Goethe practice tests

Real exam format, timing and marking. Listening is played once by the browser's own voices,
speaking is answered by voice (browser speech recognition), and writing/speaking are scored
by Google's Gemini API (free tier) through a small Cloudflare Pages Function.

## Structure
- `index.html`, `css/`, `js/` – the app (no build step)
- `data/catalog.json` – which tests exist / are ready
- `data/ielts/<section>/<n>.json` – IELTS tests (listening, reading, writing, speaking)
- `data/goethe-a1/<module>/<n>.json` – Goethe tests (hoeren, lesen, schreiben, sprechen); same for a2, b1, b2
- `functions/api/evaluate.js` – POST /api/evaluate, calls Gemini with the secret key

## Hosting (free)
Cloudflare Pages, connected to this GitHub repo. Build command: none. Output directory: `/`.
Environment variable (Settings → Variables and Secrets): `GEMINI_API_KEY` (secret).
Optional: `GEMINI_MODEL` (default `gemini-flash-latest`).

## Adding a test
Add `data/ielts/<section>/<n>.json` in the same format as test 1 and add `n` to `ready` in `data/catalog.json`.
A full test `n` uses listening/reading/writing/speaking test `n`.
