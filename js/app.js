/* TestPath: pages and navigation. */
import { $, $$, esc, loadJSON, store, fmtBand, roundBand, uid, Voice, toast, evaluate, isGoethe, praedikat, prefs } from "./core.js";
import { runObjective, objectiveResultHTML } from "./objective.js";
import { runWriting, writingResultHTML, goetheWritingResultHTML } from "./writing.js";
import { runSpeaking, speakingResultHTML, goetheSpeakingResultHTML } from "./speaking.js";

const KIND = { listening: "objective", reading: "objective", hoeren: "objective", lesen: "objective", writing: "writing", schreiben: "writing", speaking: "speaking", sprechen: "speaking" };
const ORDER = exam => isGoethe(exam) ? ["hoeren", "lesen", "schreiben", "sprechen"] : ["listening", "reading", "writing", "speaking"];
const LABEL = { listening: "Listening", reading: "Reading", writing: "Writing", speaking: "Speaking", hoeren: "Hören", lesen: "Lesen", schreiben: "Schreiben", sprechen: "Sprechen" };

const view = $("#view");
const ui = { exam: "ielts", section: "listening", level: "A1" };
try { Object.assign(ui, JSON.parse(sessionStorage.getItem("tp.ui") || "{}")); } catch {}
const saveUI = () => { try { sessionStorage.setItem("tp.ui", JSON.stringify(ui)); } catch {} };

const INFO = {
  ielts: {
    listening: "<b>Listening</b> · 4 parts · 40 questions · about 30 minutes, plus 2 minutes to check answers. The recording plays once.",
    reading: "<b>Academic Reading</b> · 3 passages · 40 questions · 60 minutes. True/False/Not Given, matching headings, multiple choice and gap-fill.",
    writing: "<b>Academic Writing</b> · Task 1 (describe a chart, 150+ words) and Task 2 (essay, 250+ words) · 60 minutes. Scored on the four official criteria.",
    speaking: "<b>Speaking</b> · 3 parts · 11–14 minutes. Interview, a 2-minute talk from a cue card, then a discussion. Answer with your voice.",
    full: "<b>Full IELTS test</b> · Listening → Reading → Writing → Speaking in one go, about 2 hours 45 minutes, with an overall band score.",
  },
  goethe: {
    hoeren: "<b>Hören</b> · listening to everyday conversations, announcements and radio, with tasks for each part.",
    lesen: "<b>Lesen</b> · reading notes, ads, emails and articles; the number of texts grows with the level.",
    schreiben: "<b>Schreiben</b> · from filling in a form (A1) to forum posts and formal messages (B2).",
    sprechen: "<b>Sprechen</b> · speaking in a group or pair: introducing yourself, asking and answering, presenting and discussing.",
    full: "<b>Full exam</b> · all four modules in the official order and timing for the chosen level.",
  },
};

async function home() {
  const cat = await loadJSON("/data/catalog.json");
  const exam = cat[ui.exam];
  if (!exam.sections.some(s => s.key === ui.section)) ui.section = exam.sections[0].key;
  const sec = exam.sections.find(s => s.key === ui.section);
  const prefix = ui.exam === "ielts" ? "ielts" : `goethe-${ui.level.toLowerCase()}`;
  const readyList = ui.exam === "ielts" ? sec.ready : ((exam.ready || {})[ui.level] || {})[ui.section] || [];
  view.innerHTML = `
    <section class="hero">
      <h1>Practise <span>IELTS</span> and <span>Goethe</span> like the real exam</h1>
      <p>Real exam format, timing and marking. Listening plays once, speaking is answered with your voice, and every test ends with your score, the answer key and tips to reach the next band.</p>
    </section>
    <div class="exam-tabs">
      <button class="exam-tab ${ui.exam === "ielts" ? "on" : ""}" data-exam="ielts"><b>IELTS</b><span>Academic · band 1–9</span></button>
      <button class="exam-tab ${ui.exam === "goethe" ? "on" : ""}" data-exam="goethe"><b>Goethe-Zertifikat</b><span>German · A1, A2, B1, B2</span></button>
    </div>
    ${ui.exam === "goethe" ? `<div class="levels">${exam.levels.map(l => `<button data-level="${l}" class="${ui.level === l ? "on" : ""}">${l}</button>`).join("")}</div>` : ""}
    <div class="subtabs">${exam.sections.map(s => `<button data-sec="${s.key}" class="${s.key === ui.section ? "on" : ""}">${esc(s.label)}</button>`).join("")}</div>
    <div class="section-info">${INFO[ui.exam][ui.section] || ""}${ui.exam === "goethe" && !readyList.length ? `<br><br>Goethe tests for level <b>${ui.level}</b> are being prepared and will appear here soon.` : ui.exam === "goethe" ? `<br><br>Goethe-Zertifikat <b>${ui.level}</b>: each module gives up to 25 points; 60 of 100 points are needed to pass.` : ""}</div>
    <div class="grid">${Array.from({ length: sec.total }, (_, i) => i + 1).map(n => {
      const ready = readyList.includes(n);
      const testId = ui.section === "full" ? `${prefix}-full-${n}` : `${prefix}-${ui.section}-${n}`;
      const best = ready && store.best(testId);
      return `<a class="tcard ${ready ? "" : "soon"}" href="${ready ? `#/run/${prefix}/${ui.section}/${n}` : "#/"}">
        <span class="num">${ready ? "Test " + n : "Coming soon"}</span>
        <h3>${esc(sec.label.split(" · ")[0])} ${n}</h3>
        <span class="meta">${ready ? "Real exam timing" : "Being prepared"}</span>
        ${best ? `<span class="score">Best: ${ui.exam === "ielts" ? "band " + fmtBand(best.band) : best.band + (ui.section === "full" ? " / 100" : " / 25") + " points"}</span>` : ""}</a>`;
    }).join("")}</div>
    <div class="langpick">Feedback language: <button data-lang="english" class="${prefs.lang === "english" ? "on" : ""}">English</button><button data-lang="hinglish" class="${prefs.lang === "hinglish" ? "on" : ""}">Hinglish</button></div>
    <p class="notice">TestPath is an independent practice tool. It is not connected to or endorsed by IELTS (British Council, IDP, Cambridge) or the Goethe-Institut. Scores are estimates to guide your practice, not official results.</p>`;
  $$(".exam-tab").forEach(b => b.onclick = () => { ui.exam = b.dataset.exam; ui.section = cat[ui.exam].sections[0].key; saveUI(); home(); });
  $$(".levels button").forEach(b => b.onclick = () => { ui.level = b.dataset.level; saveUI(); home(); });
  $$(".subtabs button").forEach(b => b.onclick = () => { ui.section = b.dataset.sec; saveUI(); home(); });
  $$(".langpick button").forEach(b => b.onclick = () => { prefs.lang = b.dataset.lang; home(); toast(b.dataset.lang === "hinglish" ? "Feedback ab Hinglish mein aayega." : "Feedback will be in English."); });
}

const testPath = (exam, section, n) => `/data/${exam}/${section}/${n}.json`;

async function run(exam, section, n) {
  if (section === "full") return runFull(exam, n);
  let test;
  try { test = await loadJSON(testPath(exam, section, n)); } catch { view.innerHTML = `<div class="empty">This test is not available yet.</div>`; return; }
  const onDone = r => { location.hash = `#/result/${r.id}`; };
  const kind = KIND[section];
  if (kind === "objective") return runObjective(view, test, { onDone });
  if (kind === "writing") return runWriting(view, test, { onDone });
  if (kind === "speaking") return runSpeaking(view, test, { onDone });
}

/* full exam: the four sections in the official order */
async function runFull(exam, n) {
  const order = ORDER(exam);
  const tests = await Promise.all(order.map(s => loadJSON(testPath(exam, s, n))));
  const parts = {};
  for (let i = 0; i < order.length; i++) {
    const s = order[i], t = tests[i];
    if (i > 0) {
      view.innerHTML = `<div class="center"><div class="startbox"><h2>${esc(LABEL[order[i - 1]])} finished</h2>
        <p>Next: <b>${esc(t.title)}</b>. ${isGoethe(exam) ? "In the real exam the written modules come first, and Sprechen is usually later the same day." : "In the real exam there is no break between Listening, Reading and Writing; Speaking may be on the same day or another day."}</p>
        <button class="btn primary lg" id="next">Continue</button></div></div>`;
      await new Promise(r => $("#next").onclick = r);
    }
    const runner = KIND[s] === "writing" ? runWriting : KIND[s] === "speaking" ? runSpeaking : runObjective;
    parts[s] = await new Promise(res => runner(view, t, { inFull: true, onDone: res }));
  }
  const bands = order.map(s => parts[s].band);
  const ok = bands.every(b => typeof b === "number" && !isNaN(b));
  const band = !ok ? null : isGoethe(exam) ? bands.reduce((a, b) => a + b, 0) : roundBand(bands.reduce((a, b) => a + b, 0) / 4);
  const title = isGoethe(exam) ? `Goethe ${exam.split("-")[1].toUpperCase()} · Full exam ${n}` : `Full IELTS test ${n}`;
  const r = store.add({ id: uid(), testId: `${exam}-full-${n}`, exam, section: "full", title, date: Date.now(), band, parts });
  location.hash = `#/result/${r.id}`;
}

async function result(id) {
  const r = store.get(id);
  if (!r) { view.innerHTML = `<div class="empty">Result not found on this device.</div>`; return; }
  const sec = r.section, de = isGoethe(r.exam), kind = KIND[sec];
  const max = de ? (sec === "full" ? 100 : 25) : 9;
  const shown = r.band == null ? "–" : de ? String(r.band) : fmtBand(r.band);
  let sub;
  if (kind === "objective") sub = `${r.raw} / ${r.total} correct`;
  else if (sec === "full") sub = de ? (r.band != null ? `${r.band} / 100 points · ${praedikat(r.band)}${r.band >= 60 ? " (bestanden)" : ""}` : "Not scored") : "Overall band (average of the four sections)";
  else sub = r.band != null ? (de ? `${r.raw} / ${r.total} raw points` : "Estimated band") : "Not scored";
  if (de && sec !== "full" && r.band != null) sub += ` · ${r.band >= 15 ? "passed (60% or more)" : "below 60%"}`;
  document.title = `${r.title} – ${shown} – TestPath`;
  const num = r.testId.split("-").pop();
  const testOf = async s => { try { return await loadJSON(testPath(r.exam, s, num)); } catch { return null; } };
  const bodyFor = async (s, p) => {
    const k = KIND[s];
    if (k === "objective") return objectiveResultHTML(p, await testOf(s));
    if (k === "writing") return de ? goetheWritingResultHTML(p) : writingResultHTML(p);
    return de ? goetheSpeakingResultHTML(p) : speakingResultHTML(p);
  };
  let body = "";
  if (sec === "full") {
    const order = ORDER(r.exam);
    body = `<div class="crit">${order.map(s => `<div><h5>${LABEL[s]}</h5><b>${r.parts[s].band == null ? "–" : de ? r.parts[s].band + " / 25" : fmtBand(r.parts[s].band)}</b>${r.parts[s].raw != null && KIND[s] === "objective" ? `<p>${r.parts[s].raw}/${r.parts[s].total} correct</p>` : ""}</div>`).join("")}</div>`;
    body += mistakePatternHTML(r);
    for (const s of order) {
      const p = r.parts[s];
      body += `<h2 style="margin:26px 0 12px">${LABEL[s]}: ${p.band == null ? "–" : de ? p.band + " / 25 points" : "band " + fmtBand(p.band)}</h2>` + await bodyFor(s, p);
    }
  } else body = await bodyFor(sec, r);
  body = (sec === "full" ? "" : mistakePatternHTML(r)) + body + planHTML(r);
  const pct = r.band ? r.band / max * 100 : 0;
  view.innerHTML = `
    <div class="result-head">
      <div class="bandbig" style="--p:${pct}"><div><span>${de ? "Punkte" : "Band"}</span><b>${shown}</b><span>${de ? "of " + max : sec === "full" ? "overall" : sec}</span></div></div>
      <div><h2>${esc(r.title)}</h2><div class="sub">${esc(sub)} · ${new Date(r.date).toLocaleString()}</div></div>
      <div class="actions">
        <button class="btn primary" id="pdf">Download PDF</button>
        ${(kind === "writing" || kind === "speaking") && !r.feedback && !de ? `<button class="btn" id="again">Check again</button>` : ""}
        <a class="btn" href="#/run/${r.exam}/${sec}/${num}">Retake</a>
        <a class="btn ghost" href="#/">All tests</a>
      </div>
    </div>${body}`;
  const mk = $("#mkplan");
  if (mk) mk.onclick = async () => {
    mk.disabled = true; mk.textContent = "Making your plan… (up to a minute)";
    try {
      const days = +($("#plandays")?.value || 10);
      r.plan = await evaluate("plan", { exam: de ? `Goethe-Zertifikat ${r.exam.split("-")[1].toUpperCase()}` : "IELTS Academic", days, hours: 3, target: de ? "pass with gut or sehr gut" : "next half band or higher", results: planData(r) });
      if (!Array.isArray(r.plan?.days)) throw new Error("The plan could not be made. Please try again.");
      saveResult(r); result(r.id);
    } catch (e) { toast(e.message, 5000); mk.disabled = false; mk.textContent = "Make my study plan"; }
  };
  $$("[data-plantask]").forEach(c => c.onchange = () => { r.planDone = { ...(r.planDone || {}), [c.dataset.plantask]: c.checked }; saveResult(r); });
  $("#pdf").onclick = () => { toast("Choose “Save as PDF” in the print window.", 3500); setTimeout(() => window.print(), 300); };
  const again = $("#again");
  if (again) again.onclick = async () => {
    again.disabled = true; again.textContent = "Checking…";
    try {
      const test = await testOf(sec);
      r.feedback = sec === "writing"
        ? await evaluate("ielts-writing", { tasks: test.tasks.map((t, i) => ({ n: t.n, prompt: t.prompt, minWords: t.minWords, answer: r.answers[i] })) })
        : await evaluate("ielts-speaking", { transcript: r.transcript });
      if (sec === "writing" && r.feedback.tasks?.length === 2) r.band = roundBand((+r.feedback.tasks[0].band + 2 * +r.feedback.tasks[1].band) / 3);
      if (sec === "speaking" && r.feedback.criteria) r.band = roundBand(["FC", "LR", "GRA", "P"].reduce((a, k) => a + +r.feedback.criteria[k].band, 0) / 4);
      saveResult(r); result(r.id);
    } catch (e) { toast(e.message, 5000); again.disabled = false; again.textContent = "Check again"; }
  };
}

function saveResult(r) {
  const all = store.all().map(x => x.id === r.id ? r : x);
  try { localStorage.setItem("testpath.results.v1", JSON.stringify(all)); } catch {}
}
/* every AI correction in this result (writing and speaking), most useful first */
function corrections(r) {
  const fbs = r.section === "full" ? Object.values(r.parts || {}).map(p => p.feedback).filter(Boolean) : [r.feedback].filter(Boolean);
  const out = [];
  for (const fb of fbs) {
    for (const t of fb.tasks || []) out.push(...(t.corrections || []));
    for (const a of fb.answers || []) out.push(...(a.corrections || []));
    out.push(...(fb.corrections || []));
  }
  return out.filter(c => c && c.original);
}
function mistakePatternHTML(r) {
  const c = corrections(r);
  if (!c.length) return "";
  const count = {};
  c.forEach(x => { const t = (x.type || "other").toLowerCase(); count[t] = (count[t] || 0) + 1; });
  const top = Object.entries(count).sort((a, b) => b[1] - a[1]);
  return `<div class="card"><h3>Your mistake pattern</h3>
    <div class="pattern">${top.map(([t, n]) => `<span><b>${n}</b> ${esc(t)}</span>`).join("")}</div>
    <p class="why">Fix the biggest group first: ${esc(top[0][0])} mistakes cost you the most marks in this test.</p>
    <details open><summary>Mistakes to fix (${c.length})</summary><table class="key mistakes"><thead><tr><th>You wrote / said</th><th>Better</th><th>Why</th></tr></thead><tbody>
    ${c.slice(0, 30).map(x => `<tr><td class="bad">${esc(x.original)}</td><td class="ok">${esc(x.improved)}</td><td class="why">${x.type ? `<span class="tag">${esc(x.type)}</span> ` : ""}${esc(x.reason || "")}</td></tr>`).join("")}
    </tbody></table></details></div>`;
}
function planData(r) {
  const one = (s, p) => {
    const o = { section: s, score: p.band, correct: p.raw, total: p.total };
    if (p.rows) { o.wrong = p.rows.filter(x => !x.ok).map(x => ({ q: x.n, part: x.part, given: x.given || "(blank)", correct: x.correct, spelling: !!x.spell })); }
    if (p.feedback) o.feedback = { criteria: p.feedback.criteria || p.feedback.parts || (p.feedback.tasks || []).map(t => ({ task: t.n, band: t.band, criteria: t.criteria })), mistakes: corrections({ feedback: p.feedback }).slice(0, 15) };
    return o;
  };
  return r.section === "full" ? { overall: r.band, sections: Object.entries(r.parts || {}).map(([s, p]) => one(s, p)) } : one(r.section, r);
}
function planHTML(r) {
  if (!r.plan) return `<div class="card next noprint"><h3>Next step: your study plan</h3><p>Get a day-by-day plan made from the mistakes in this test.</p>
    <div class="row">Days: <select id="plandays"><option>7</option><option selected>10</option><option>14</option></select> <button class="btn primary" id="mkplan">Make my study plan</button></div></div>`;
  return `<div class="card"><h3>Your ${r.plan.days.length}-day study plan</h3><p>${esc(r.plan.focus || "")}</p>
    ${r.plan.days.map((d, i) => `<div class="planday"><h4>Day ${i + 1}: ${esc(d.title || "")}</h4>${(d.tasks || []).map((t, j) => `<label><input type="checkbox" data-plantask="${i}-${j}" ${r.planDone?.[i + "-" + j] ? "checked" : ""}> ${esc(t)}</label>`).join("")}</div>`).join("")}</div>`;
}

function history() {
  const list = store.all();
  view.innerHTML = `<h2>My results</h2><p class="why">Saved on this device only.</p>` + (list.length ? `
    <table class="hist"><thead><tr><th>Test</th><th>Score</th><th>Date</th><th></th></tr></thead><tbody>
    ${list.map(r => `<tr><td>${esc(r.title)}</td><td><b>${isGoethe(r.exam) ? (r.band ?? "–") + (r.section === "full" ? " / 100" : " / 25") : "Band " + fmtBand(r.band)}</b></td><td>${new Date(r.date).toLocaleDateString()}</td><td><a href="#/result/${r.id}">Open</a></td></tr>`).join("")}
    </tbody></table>` : `<div class="empty">No tests taken yet. <a href="#/">Start a test</a></div>`);
}

async function route() {
  Voice.stop();
  document.title = "TestPath: free IELTS and Goethe practice tests";
  window.scrollTo(0, 0);
  const [, page, ...rest] = (location.hash || "#/").slice(1).split("/");
  try {
    if (page === "run") await run(rest[0], rest[1], rest[2]);
    else if (page === "result") await result(rest[0]);
    else if (page === "history") history();
    else await home();
  } catch (e) { console.error(e); view.innerHTML = `<div class="empty">Something went wrong: ${esc(e.message)}</div>`; }
}
window.addEventListener("hashchange", route);
window.addEventListener("beforeunload", e => { if (location.hash.startsWith("#/run/")) { e.preventDefault(); e.returnValue = ""; } });
route();
