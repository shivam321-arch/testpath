/* IELTS Writing: Task 1 (chart) + Task 2 (essay), 60 minutes, AI band score with corrections. */
import { $, $$, esc, Countdown, wordCount, evaluate, roundBand, uid, store, toast, isGoethe, goethePoints, isCorrect } from "./core.js";

export function chartSVG(c) {
  const W = 640, H = 340, L = 48, B = 42, T = 34, R = 14;
  const plotW = W - L - R, plotH = H - T - B;
  const colors = ["#0e7c86", "#f59e0b", "#6366f1", "#ef4444"];
  const groupW = plotW / c.categories.length, barW = Math.min(34, (groupW - 18) / c.series.length);
  let s = `<svg class="chart" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" font-family="Inter,Arial,sans-serif">`;
  s += `<text x="${W / 2}" y="18" text-anchor="middle" font-size="14" font-weight="700" fill="#0f1b2d">${esc(c.title)}</text>`;
  for (let v = 0; v <= c.yMax; v += c.yMax / 5) {
    const y = T + plotH - v / c.yMax * plotH;
    s += `<line x1="${L}" x2="${W - R}" y1="${y}" y2="${y}" stroke="#e6ebf2"/><text x="${L - 8}" y="${y + 4}" text-anchor="end" font-size="11" fill="#6b7a90">${v}</text>`;
  }
  c.categories.forEach((cat, ci) => {
    const gx = L + ci * groupW + (groupW - barW * c.series.length) / 2;
    c.series.forEach((ser, si) => {
      const v = ser.values[ci], h = v / c.yMax * plotH, x = gx + si * barW, y = T + plotH - h;
      s += `<rect x="${x + 2}" y="${y}" width="${barW - 4}" height="${h}" rx="3" fill="${colors[si]}"/>`;
      s += `<text x="${x + barW / 2}" y="${y - 4}" text-anchor="middle" font-size="10" fill="#3a4a63">${v}</text>`;
    });
    s += `<text x="${L + ci * groupW + groupW / 2}" y="${H - B + 18}" text-anchor="middle" font-size="12.5" fill="#0f1b2d">${esc(cat)}</text>`;
  });
  let lx = W / 2 - c.series.length * 40;
  c.series.forEach((ser, si) => { s += `<rect x="${lx}" y="${H - 14}" width="11" height="11" rx="2" fill="${colors[si]}"/><text x="${lx + 15}" y="${H - 4.5}" font-size="12" fill="#3a4a63">${esc(ser.name)}</text>`; lx += 80; });
  return s + "</svg>";
}

export function chartText(c) {
  return `${c.title}\n` + c.categories.map((cat, i) => `${cat}: ` + c.series.map(s => `${s.name} ${s.values[i]}${c.unit || ""}`).join(", ")).join("\n");
}

export async function runWriting(view, test, opts = {}) {
  if (isGoethe(test.exam)) return runGoetheWriting(view, test, opts);
  const { onDone, inFull } = opts;
  view.innerHTML = `
    <div class="center"><div class="startbox">
      <h2>${esc(test.title)}</h2>
      <ul><li>2 tasks · ${test.minutes} minutes in total</li>
      <li>Task 1: describe a chart (at least 150 words). Task 2: an essay (at least 250 words).</li>
      <li>Task 2 counts twice as much as Task 1 in your writing band.</li>
      <li>When you submit, your writing is checked for the four official criteria and you get a band score, corrections and tips.</li></ul>
      <button class="btn primary lg" id="go">Start test</button></div></div>`;
  await new Promise(r => $("#go").onclick = r);

  view.innerHTML = `
    <div class="runbar"><span class="t">${esc(test.title)}</span><span class="timer" id="timer"></span>
      <button class="btn primary" id="submit">Submit</button></div>
    <div class="parttabs" id="tabs">${test.tasks.map((t, i) => `<button data-i="${i}">${esc(t.title)}</button>`).join("")}</div>
    ${test.tasks.map((t, i) => `
      <div class="task" data-task="${i}" ${i ? "hidden" : ""}>
        <div class="advice">${esc(t.advice)}</div>
        <div class="prompt">${esc(t.prompt)}</div>
        ${t.chart ? chartSVG(t.chart) : ""}
        <textarea class="answer" id="ans${i}" spellcheck="false" placeholder="Write your answer here…"></textarea>
        <div class="wc" id="wc${i}">0 words</div>
      </div>`).join("")}`;
  const show = i => { $$(".task").forEach(d => d.hidden = +d.dataset.task !== i); $$("#tabs button").forEach(b => b.classList.toggle("on", +b.dataset.i === i)); };
  $$("#tabs button").forEach(b => b.onclick = () => show(+b.dataset.i)); show(0);
  test.tasks.forEach((t, i) => {
    const ta = $(`#ans${i}`), wc = $(`#wc${i}`);
    ta.addEventListener("input", () => { const n = wordCount(ta.value); wc.textContent = `${n} words${n < t.minWords ? ` (minimum ${t.minWords})` : ""}`; wc.classList.toggle("short", n < t.minWords); });
  });

  let finished = false;
  const timer = new Countdown($("#timer"), test.minutes * 60, () => { toast("Time is up. Your answers were submitted."); finish(); });
  $("#submit").onclick = () => { if (confirm("Submit both tasks now?")) finish(); };

  async function finish() {
    if (finished) return; finished = true; timer.stop();
    const answers = test.tasks.map((t, i) => $(`#ans${i}`).value);
    view.innerHTML = `<div class="center"><div class="spinner"></div><b>Checking your writing…</b><p class="why">This can take up to a minute. Please keep this page open.</p></div>`;
    let fb = null, error = null;
    try {
      fb = await evaluate("ielts-writing", { tasks: test.tasks.map((t, i) => ({ n: t.n, prompt: t.prompt, chart: t.chart ? chartText(t.chart) : null, minWords: t.minWords, answer: answers[i], words: wordCount(answers[i]) })) });
    } catch (e) { error = e.message; }
    const bands = fb && fb.tasks ? fb.tasks.map(t => Number(t.band)) : [];
    const band = bands.length === 2 ? roundBand((bands[0] + 2 * bands[1]) / 3) : null;
    const result = { id: uid(), testId: test.id, exam: test.exam, section: "writing", title: test.title, date: Date.now(), band, answers, feedback: fb, error };
    if (!inFull) store.add(result);
    onDone(result);
  }
}

const CRIT = { TA: "Task achievement / response", CC: "Coherence & cohesion", LR: "Lexical resource", GRA: "Grammar range & accuracy" };
export function writingResultHTML(r, test) {
  if (!r.feedback) return `<div class="card"><h3>Your writing could not be checked</h3><p>${esc(r.error || "")}</p><p class="why">Your answers are saved below. Try "Check again" in a minute.</p>${r.answers.map((a, i) => `<h4>Task ${i + 1}</h4><div class="model">${esc(a)}</div>`).join("")}</div>`;
  return r.feedback.tasks.map((t, i) => `
    <div class="card"><h3>Task ${t.n}: band ${esc(t.band)}</h3>
      <div class="crit">${Object.keys(CRIT).map(k => t.criteria && t.criteria[k] ? `<div><h5>${CRIT[k]}</h5><b>${esc(t.criteria[k].band)}</b><p>${esc(t.criteria[k].comment)}</p></div>` : "").join("")}</div>
      ${t.corrections && t.corrections.length ? `<h4>Corrections</h4>${t.corrections.map(c => `<div class="fix"><del>${esc(c.original)}</del> → <ins>${esc(c.improved)}</ins><small>${esc(c.reason)}</small></div>`).join("")}` : ""}
      ${t.nextBand ? `<div class="card next" style="margin-top:14px"><h3>To reach band ${esc(t.nextBand.target)}</h3><ul>${(t.nextBand.actions || []).map(a => `<li>${esc(a)}</li>`).join("")}</ul></div>` : ""}
      ${t.improvedVersion ? `<details><summary><b>See an improved version of your answer</b></summary><div class="model">${esc(t.improvedVersion)}</div></details>` : ""}
      <details><summary>Your answer (${(r.answers[i] || "").trim().split(/\s+/).filter(Boolean).length} words)</summary><div class="model">${esc(r.answers[i])}</div></details>
    </div>`).join("");
}

/* ================= Goethe Schreiben: Teil 1 form (auto-marked) + Teil 2 message (AI) ================= */
async function runGoetheWriting(view, test, { onDone, inFull } = {}) {
  const [form, msg] = test.tasks;
  view.innerHTML = `
    <div class="center"><div class="startbox">
      <h2>${esc(test.title)}</h2>
      <ul><li>2 Teile · ${test.minutes} minutes</li>
      <li>Teil 1: fill in a form with information from a short text (5 points).</li>
      <li>Teil 2: write a short message of about ${msg.minWords} words that covers all three points (10 points).</li>
      <li>You get points out of 25, like the real exam, with corrections for your message.</li></ul>
      <button class="btn primary lg" id="go">Start</button></div></div>`;
  await new Promise(r => $("#go").onclick = r);
  view.innerHTML = `
    <div class="runbar"><span class="t">${esc(test.title)}</span><span class="timer" id="timer"></span>
      <button class="btn primary" id="submit">Abgeben</button></div>
    <div class="parttabs" id="tabs">${test.tasks.map((t, i) => `<button data-i="${i}">${esc(t.title)}</button>`).join("")}</div>
    <div class="task" data-task="0">
      <div class="advice">${esc(form.advice)}</div>
      <div class="prompt">${esc(form.prompt)}</div>
      <div class="group"><h4>${esc(form.heading)}</h4>
        ${form.fields.map(f => `<div class="q"><span class="qn">${f.n || "0"}</span><div class="qbody">${esc(f.label)}
          <input type="text" ${f.example ? `value="${esc(f.example)}" disabled` : `name="f${f.n}"`} autocomplete="off" spellcheck="false"></div></div>`).join("")}
      </div>
    </div>
    <div class="task" data-task="1" hidden>
      <div class="advice">${esc(msg.advice)}</div>
      <div class="prompt">${esc(msg.prompt)}</div>
      <textarea class="answer" id="msg" spellcheck="false" placeholder="Liebe Julia, …" style="min-height:220px"></textarea>
      <div class="wc" id="wc">0 Wörter</div>
    </div>`;
  const show = i => { $$(".task").forEach(d => d.hidden = +d.dataset.task !== i); $$("#tabs button").forEach(b => b.classList.toggle("on", +b.dataset.i === i)); };
  $$("#tabs button").forEach(b => b.onclick = () => show(+b.dataset.i)); show(0);
  $("#msg").addEventListener("input", () => { const n = wordCount($("#msg").value); $("#wc").textContent = `${n} Wörter`; $("#wc").classList.toggle("short", n < msg.minWords * 0.7); });

  let finished = false;
  const timer = new Countdown($("#timer"), test.minutes * 60, () => { toast("Time is up. Your answers were submitted."); finish(); });
  $("#submit").onclick = () => { if (confirm("Submit both Teile now?")) finish(); };

  async function finish() {
    if (finished) return; finished = true; timer.stop();
    const fields = form.fields.filter(f => !f.example).map(f => {
      const given = ($(`[name="f${f.n}"]`)?.value || "").trim();
      return { n: f.n, label: f.label, given, correct: f.answer[0], ok: isCorrect(f, given) };
    });
    const text = $("#msg").value;
    view.innerHTML = `<div class="center"><div class="spinner"></div><b>Checking your writing…</b><p class="why">This can take up to a minute. Please keep this page open.</p></div>`;
    let fb = null, error = null;
    if (text.trim()) {
      try { fb = await evaluate("goethe-writing", { level: test.level, prompt: msg.prompt, points: msg.points, minWords: msg.minWords, answer: text, words: wordCount(text) }); }
      catch (e) { error = e.message; }
    } else fb = { score: 0, criteria: [], corrections: [], tips: ["Write something for Teil 2: an empty answer gets 0 points."] };
    const formScore = fields.filter(f => f.ok).length;
    const raw = fb ? formScore + Math.max(0, Math.min(10, Number(fb.score) || 0)) : null;
    const band = raw == null ? null : goethePoints(raw, 15);
    const result = { id: uid(), testId: test.id, exam: test.exam, section: test.section, title: test.title, date: Date.now(), band, raw, total: 15, fields, answers: [text], feedback: fb, error };
    if (!inFull) store.add(result);
    onDone(result);
  }
}

export function goetheWritingResultHTML(r) {
  const fb = r.feedback;
  const formHTML = `<div class="card"><h3>Teil 1 · Formular: ${r.fields.filter(f => f.ok).length} / ${r.fields.length} Punkte</h3>
    <table class="key"><thead><tr><th>#</th><th>Feld</th><th>Ihre Antwort</th><th>Lösung</th><th></th></tr></thead><tbody>
    ${r.fields.map(f => `<tr><td>${f.n}</td><td>${esc(f.label)}</td><td>${esc(f.given || "—")}</td><td><b>${esc(f.correct)}</b></td><td class="${f.ok ? "ok" : "bad"}">${f.ok ? "✓" : "✗"}</td></tr>`).join("")}
    </tbody></table></div>`;
  if (!fb) return formHTML + `<div class="card"><h3>Teil 2 could not be checked</h3><p>${esc(r.error || "")}</p><div class="model">${esc(r.answers[0])}</div></div>`;
  return formHTML + `
    <div class="card"><h3>Teil 2 · Nachricht: ${esc(fb.score)} / 10 Punkte</h3>
      ${(fb.criteria || []).length ? `<div class="crit">${fb.criteria.map(c => `<div><h5>${esc(c.name)}</h5><b>${esc(c.points)} / ${esc(c.max)}</b><p>${esc(c.comment)}</p></div>`).join("")}</div>` : ""}
      ${(fb.corrections || []).length ? `<h4>Korrekturen</h4>${fb.corrections.map(c => `<div class="fix"><del>${esc(c.original)}</del> → <ins>${esc(c.improved)}</ins><small>${esc(c.reason)}</small></div>`).join("")}` : ""}
      ${(fb.tips || []).length ? `<div class="card next" style="margin-top:14px"><h3>So bekommen Sie mehr Punkte</h3><ul>${fb.tips.map(t => `<li>${esc(t)}</li>`).join("")}</ul></div>` : ""}
      ${fb.improvedVersion ? `<details><summary><b>Eine bessere Version Ihrer Nachricht</b></summary><div class="model">${esc(fb.improvedVersion)}</div></details>` : ""}
      <details><summary>Ihre Nachricht</summary><div class="model">${esc(r.answers[0])}</div></details>
    </div>`;
}
