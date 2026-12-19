/* TestPath: pages and navigation. */
import { $, $$, esc, loadJSON, store, fmtBand, roundBand, uid, Voice, toast, evaluate } from "./core.js";
import { runObjective, objectiveResultHTML } from "./objective.js";
import { runWriting, writingResultHTML } from "./writing.js";
import { runSpeaking, speakingResultHTML } from "./speaking.js";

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
    <div class="section-info">${INFO[ui.exam][ui.section] || ""}${ui.exam === "goethe" ? `<br><br>Goethe tests for level <b>${ui.level}</b> are being prepared and will appear here soon.` : ""}</div>
    <div class="grid">${Array.from({ length: sec.total }, (_, i) => i + 1).map(n => {
      const ready = ui.exam === "ielts" && sec.ready.includes(n);
      const testId = ui.section === "full" ? `${prefix}-full-${n}` : `${prefix}-${ui.section}-${n}`;
      const best = ready && store.best(testId);
      return `<a class="tcard ${ready ? "" : "soon"}" href="${ready ? `#/run/${ui.exam}/${ui.section}/${n}` : "#/"}">
        <span class="num">${ready ? "Test " + n : "Coming soon"}</span>
        <h3>${esc(sec.label.split(" · ")[0])} ${n}</h3>
        <span class="meta">${ready ? "Real exam timing" : "Being prepared"}</span>
        ${best ? `<span class="score">Best: band ${fmtBand(best.band)}</span>` : ""}</a>`;
    }).join("")}</div>
    <p class="notice">TestPath is an independent practice tool. It is not connected to or endorsed by IELTS (British Council, IDP, Cambridge) or the Goethe-Institut. Scores are estimates to guide your practice, not official results.</p>`;
  $$(".exam-tab").forEach(b => b.onclick = () => { ui.exam = b.dataset.exam; ui.section = cat[ui.exam].sections[0].key; saveUI(); home(); });
  $$(".levels button").forEach(b => b.onclick = () => { ui.level = b.dataset.level; saveUI(); home(); });
  $$(".subtabs button").forEach(b => b.onclick = () => { ui.section = b.dataset.sec; saveUI(); home(); });
}

const testPath = (exam, section, n) => `/data/${exam}/${section}/${n}.json`;

async function run(exam, section, n) {
  if (section === "full") return runFull(exam, n);
  let test;
  try { test = await loadJSON(testPath(exam, section, n)); } catch { view.innerHTML = `<div class="empty">This test is not available yet.</div>`; return; }
  const onDone = r => { location.hash = `#/result/${r.id}`; };
  if (section === "listening" || section === "reading") return runObjective(view, test, { onDone });
  if (section === "writing") return runWriting(view, test, { onDone });
  if (section === "speaking") return runSpeaking(view, test, { onDone });
}

/* full IELTS: the four sections in the official order */
async function runFull(exam, n) {
  const order = ["listening", "reading", "writing", "speaking"];
  const tests = await Promise.all(order.map(s => loadJSON(testPath(exam, s, n))));
  const parts = {};
  for (let i = 0; i < order.length; i++) {
    const s = order[i], t = tests[i];
    if (i > 0) {
      view.innerHTML = `<div class="center"><div class="startbox"><h2>${esc(order[i - 1][0].toUpperCase() + order[i - 1].slice(1))} finished</h2>
        <p>Next: <b>${esc(t.title)}</b>. In the real exam there is no break between Listening, Reading and Writing; Speaking may be on the same day or another day.</p>
        <button class="btn primary lg" id="next">Continue</button></div></div>`;
      await new Promise(r => $("#next").onclick = r);
    }
    const runner = s === "writing" ? runWriting : s === "speaking" ? runSpeaking : runObjective;
    parts[s] = await new Promise(res => runner(view, t, { inFull: true, onDone: res }));
  }
  const bands = order.map(s => parts[s].band);
  const band = bands.every(b => typeof b === "number" && !isNaN(b)) ? roundBand(bands.reduce((a, b) => a + b, 0) / 4) : null;
  const r = store.add({ id: uid(), testId: `${exam}-full-${n}`, exam, section: "full", title: `Full IELTS test ${n}`, date: Date.now(), band, parts });
  location.hash = `#/result/${r.id}`;
}

async function result(id) {
  const r = store.get(id);
  if (!r) { view.innerHTML = `<div class="empty">Result not found on this device.</div>`; return; }
  const sec = r.section;
  const sub = sec === "listening" || sec === "reading" ? `${r.raw} / ${r.total} correct` : sec === "full" ? "Overall band (average of the four sections)" : r.band != null ? "Estimated band" : "Not scored";
  document.title = `${r.title} – band ${fmtBand(r.band)} – TestPath`;
  let body = "";
  const testOf = async s => { try { return await loadJSON(testPath(r.exam, s, r.testId.split("-").pop())); } catch { return null; } };
  if (sec === "listening" || sec === "reading") body = objectiveResultHTML(r, await testOf(sec));
  else if (sec === "writing") body = writingResultHTML(r);
  else if (sec === "speaking") body = speakingResultHTML(r);
  else if (sec === "full") {
    const order = ["listening", "reading", "writing", "speaking"];
    body = `<div class="crit">${order.map(s => `<div><h5>${s[0].toUpperCase() + s.slice(1)}</h5><b>${fmtBand(r.parts[s].band)}</b>${r.parts[s].raw != null ? `<p>${r.parts[s].raw}/${r.parts[s].total} correct</p>` : ""}</div>`).join("")}</div>`;
    for (const s of order) {
      const p = r.parts[s];
      body += `<h2 style="margin:26px 0 12px">${s[0].toUpperCase() + s.slice(1)}: band ${fmtBand(p.band)}</h2>`;
      body += s === "writing" ? writingResultHTML(p) : s === "speaking" ? speakingResultHTML(p) : objectiveResultHTML(p, await testOf(s));
    }
  }
  const pct = r.band ? r.band / 9 * 100 : 0;
  view.innerHTML = `
    <div class="result-head">
      <div class="bandbig" style="--p:${pct}"><div><span>Band</span><b>${fmtBand(r.band)}</b><span>${sec === "full" ? "overall" : sec}</span></div></div>
      <div><h2>${esc(r.title)}</h2><div class="sub">${esc(sub)} · ${new Date(r.date).toLocaleString()}</div></div>
      <div class="actions">
        <button class="btn primary" id="pdf">Download PDF</button>
        ${(sec === "writing" || sec === "speaking") && !r.feedback ? `<button class="btn" id="again">Check again</button>` : ""}
        <a class="btn" href="#/run/${r.exam}/${sec}/${r.testId.split("-").pop()}">Retake</a>
        <a class="btn ghost" href="#/">All tests</a>
      </div>
    </div>${body}`;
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
      const all = store.all().map(x => x.id === r.id ? r : x);
      try { localStorage.setItem("testpath.results.v1", JSON.stringify(all)); } catch {}
      result(r.id);
    } catch (e) { toast(e.message, 5000); again.disabled = false; again.textContent = "Check again"; }
  };
}

function history() {
  const list = store.all();
  view.innerHTML = `<h2>My results</h2><p class="why">Saved on this device only.</p>` + (list.length ? `
    <table class="hist"><thead><tr><th>Test</th><th>Band</th><th>Date</th><th></th></tr></thead><tbody>
    ${list.map(r => `<tr><td>${esc(r.title)}</td><td><b>${fmtBand(r.band)}</b></td><td>${new Date(r.date).toLocaleDateString()}</td><td><a href="#/result/${r.id}">Open</a></td></tr>`).join("")}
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
