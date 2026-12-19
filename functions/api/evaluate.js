/* Cloudflare Pages Function: POST /api/evaluate
   Scores IELTS writing / speaking with Google's Gemini API (free tier).
   The key lives in the Cloudflare project settings as GEMINI_API_KEY and never reaches the browser. */

const WRITING_RUBRIC = `You are an experienced, strict IELTS examiner. Score using the official public IELTS Writing band descriptors.
Task 1 criteria: TA (Task Achievement), CC (Coherence and Cohesion), LR (Lexical Resource), GRA (Grammatical Range and Accuracy).
Task 2 criteria: TA here means Task Response. Each criterion is a whole band 0–9. The task band is the average of the four, rounded down to the nearest 0.5.
Penalise answers under the minimum word count (TA), off-topic or memorised text, and missing overview (Task 1). Be realistic: most learners are band 5–7.
For corrections, quote the learner's exact words in "original" and give the corrected/upgraded wording in "improved". Prefer the changes that would raise the band most (grammar errors, vague words, weak linking, missing overview or position).
"nextBand.target" is the next half band above the task band. "nextBand.actions" are 3–5 specific, practical changes for THIS answer.
"improvedVersion" is a rewrite of the learner's own answer at about band 8, keeping their ideas.`;

const SPEAKING_RUBRIC = `You are an experienced, strict IELTS speaking examiner. You receive a transcript produced by speech recognition, so ignore missing punctuation and capital letters.
Score with the official public IELTS Speaking band descriptors: FC (Fluency and Coherence), LR (Lexical Resource), GRA (Grammatical Range and Accuracy), P (Pronunciation). Whole bands 0–9.
Pronunciation can only be estimated from recognised words; mention this briefly in its comment and be cautious.
Very short answers (a few words) mean low FC. Be realistic: most learners are band 5–7.
For each answer give short feedback and corrections that quote the learner's words ("original") and better wording ("improved"), plus a short "betterAnswer" at about band 8 in natural spoken English.
"nextBand.target" is the next half band above the average; "nextBand.actions" are 3–5 specific actions.`;

const WRITING_SCHEMA = `{"tasks":[{"n":1,"band":6.5,"criteria":{"TA":{"band":6,"comment":"..."},"CC":{"band":7,"comment":"..."},"LR":{"band":6,"comment":"..."},"GRA":{"band":7,"comment":"..."}},"corrections":[{"original":"...","improved":"...","reason":"..."}],"nextBand":{"target":7,"actions":["..."]},"improvedVersion":"..."}]}`;
const SPEAKING_SCHEMA = `{"criteria":{"FC":{"band":6,"comment":"..."},"LR":{"band":6,"comment":"..."},"GRA":{"band":6,"comment":"..."},"P":{"band":6,"comment":"..."}},"answers":[{"question":"...","feedback":"...","corrections":[{"original":"...","improved":"...","reason":"..."}],"betterAnswer":"..."}],"nextBand":{"target":6.5,"actions":["..."]}}`;

const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
const clip = (s, n) => String(s || "").slice(0, n);

export async function onRequestPost({ request, env }) {
  if (!env.GEMINI_API_KEY) return json({ error: "The AI checker is not set up yet (missing GEMINI_API_KEY)." }, 500);
  let body;
  try { body = await request.json(); } catch { return json({ error: "Bad request" }, 400); }
  const { kind, data } = body || {};
  let prompt;

  if (kind === "ielts-writing") {
    const tasks = (data?.tasks || []).slice(0, 2);
    if (tasks.length !== 2) return json({ error: "Two tasks expected" }, 400);
    prompt = `${WRITING_RUBRIC}\n\nReturn ONLY JSON in exactly this shape (2 items in "tasks"):\n${WRITING_SCHEMA}\n\n` +
      tasks.map(t => `=== TASK ${t.n} (minimum ${t.minWords} words; learner wrote ${t.words ?? "?"} words) ===\nQUESTION:\n${clip(t.prompt, 2000)}\n${t.chart ? "CHART DATA:\n" + clip(t.chart, 1500) + "\n" : ""}LEARNER'S ANSWER:\n${clip(t.answer, 6000) || "(no answer)"}`).join("\n\n");
  } else if (kind === "ielts-speaking") {
    const tr = (data?.transcript || []).slice(0, 20);
    if (!tr.length) return json({ error: "No transcript" }, 400);
    prompt = `${SPEAKING_RUBRIC}\n\nReturn ONLY JSON in exactly this shape (one item in "answers" per question):\n${SPEAKING_SCHEMA}\n\nTRANSCRIPT:\n` +
      tr.map((t, i) => `[Part ${t.part}] Q${i + 1}: ${clip(t.question, 400)}\nA: ${clip(t.answer, 2500) || "(no answer)"}`).join("\n\n");
  } else {
    return json({ error: "Unknown kind" }, 400);
  }

  const model = env.GEMINI_MODEL || "gemini-flash-latest";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  const payload = {
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    generationConfig: { temperature: 0.2, responseMimeType: "application/json", maxOutputTokens: 8192,
      thinkingConfig: { thinkingBudget: Number(env.GEMINI_THINKING ?? 0) } },   // no long "thinking": answers come much faster
  };

  for (let attempt = 0; attempt < 2; attempt++) {
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY }, body: JSON.stringify(payload) });
    if (r.status === 429 && attempt === 0) { await new Promise(s => setTimeout(s, 4000)); continue; }
    if (r.status === 429) return json({ error: "Too many people are checking right now. Please try again in a minute." }, 429);
    if (r.status === 400 && payload.generationConfig.thinkingConfig) { delete payload.generationConfig.thinkingConfig; attempt--; continue; }   // model without this setting
    if (!r.ok) return json({ error: `The AI checker returned an error (${r.status}).`, detail: clip(await r.text(), 300) }, 502);
    const out = await r.json();
    const text = out?.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("") || "";
    try {
      return json(JSON.parse(text.replace(/^```json\s*|\s*```$/g, "")));
    } catch {
      if (attempt === 0) continue;
      return json({ error: "The AI checker gave an unreadable answer. Please try again." }, 502);
    }
  }
  return json({ error: "Please try again." }, 502);
}
