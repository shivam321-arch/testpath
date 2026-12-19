/* IELTS Writing: Task 1 (chart) + Task 2 (essay), 60 minutes, AI band score with corrections. */
import { $, $$, esc, Countdown, wordCount, evaluate, roundBand, uid, store, toast } from "./core.js";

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

export async function runWriting(view, test, { onDone, inFull } = {}) {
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
