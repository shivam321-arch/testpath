/* Listening and Reading: real-exam style runner with automatic marking. */
import { $, $$, esc, Countdown, Voice, sentences, sleep, isCorrect, isSpellingSlip, fmtBand, rawToBand, uid, store, toast, isGoethe, goethePoints } from "./core.js";

function questionHTML(g, q) {
  const id = `q${q.n}`;
  let input;
  if (g.type === "mcq") {
    input = `<div class="opts">${q.options.map(o => {
      const letter = o.split(" ")[0];
      return `<label><input type="radio" name="${id}" value="${esc(letter)}"> <span>${esc(o)}</span></label>`;
    }).join("")}</div>`;
  } else if (g.type === "select") {
    input = `<select name="${id}"><option value="">Choose…</option>${g.options.map(o => {
      const v = /^(TRUE|FALSE|YES|NO|NOT GIVEN)$/.test(o) ? o : o.split(" ")[0];
      return `<option value="${esc(v)}">${esc(o)}</option>`;
    }).join("")}</select>`;
  } else {
    input = `<input type="text" name="${id}" autocomplete="off" spellcheck="false" placeholder="Your answer">`;
  }
  return `<div class="q" id="box-${id}"><span class="qn">${q.n}</span><div class="qbody">${esc(q.text)}${input}</div></div>`;
}

function groupsHTML(part) {
  return part.groups.map(g => `
    <div class="group">
      <div class="ins">${esc(g.instructions)}</div>
      ${g.heading ? `<h4>${esc(g.heading)}</h4>` : ""}
      ${g.type === "select" && !/^(TRUE|YES|Richtig)$/.test(g.options[0]) ? `<div class="optlist">${g.options.map(esc).join("<br>")}</div>` : ""}
      ${g.questions.map(q => questionHTML(g, q)).join("")}
    </div>`).join("");
}

function collect(test) {
  const answers = {};
  for (const p of test.parts) for (const g of p.groups) for (const q of g.questions) {
    const name = `q${q.n}`;
    const el = document.querySelector(`[name="${name}"]:checked`) || document.querySelector(`[name="${name}"]:not([type=radio])`);
    answers[q.n] = el ? el.value.trim() : "";
  }
  return answers;
}

export function mark(test, answers) {
  const rows = [];
  for (const p of test.parts) for (const g of p.groups) for (const q of g.questions) {
    rows.push({ n: q.n, part: p.title, given: answers[q.n] || "", correct: q.answer[0], ok: isCorrect(q, answers[q.n]), why: q.why || "" });
    const last = rows[rows.length - 1]; if (!last.ok) last.spell = g.type === "gap" && isSpellingSlip(q, last.given);
  }
  const raw = rows.filter(r => r.ok).length;
  return { raw, total: rows.length, band: isGoethe(test.exam) ? goethePoints(raw, rows.length) : rawToBand(test.section, raw), rows };
}

/* runs a Listening or Reading test; resolves with a saved result (or calls onDone) */
export async function runObjective(view, test, { onDone, inFull } = {}) {
  const listening = test.section === "listening" || test.section === "hoeren";
  const de = isGoethe(test.exam), lang = test.lang || "en-GB";
  const totalQ = test.parts.reduce((s, p) => s + p.groups.reduce((t, g) => t + g.questions.length, 0), 0);

  view.innerHTML = `
    <div class="center"><div class="startbox">
      <h2>${esc(test.title)}</h2>
      <ul>
        <li>${test.parts.length} ${listening ? "parts" : "passages"} · ${totalQ} questions · ${test.minutes} minutes${listening ? ` + ${test.reviewMinutes} minutes to check answers` : ""}</li>
        ${listening && de ? `<li>Like the real exam, Teil 1 and Teil 3 are played <b>twice</b>, Teil 2 only <b>once</b>. You cannot pause or replay.</li>
        <li>Before each Teil you get time to read the tasks.</li>` : listening ? `<li>The recording plays <b>only once</b>, like the real test. You cannot pause or replay it.</li>
        <li>Before each part you get time to read the questions. Write answers while you listen.</li>` :
        `<li>Read the passages and answer the questions. The test ends automatically when time runs out.</li>
        <li>Answers are marked exactly; check spelling and word limits.</li>`}
        <li>${de ? "Your points (out of 25) are shown instantly, with the full answer key." : "Your band score is shown instantly, with the full answer key."}</li>
      </ul>
      ${listening && !Voice.supported() ? `<div class="warn">Your browser cannot play the recording. Please open this test in Chrome or Edge.</div>` : ""}
      ${listening ? `<div class="warn">Use headphones and turn the volume up. The voices come from your device, so they can sound slightly different on each phone or computer.</div>` : ""}
      <button class="btn primary lg" id="go">Start test</button>
    </div></div>`;
  await new Promise(r => $("#go").onclick = r);

  view.innerHTML = `
    <div class="runbar"><span class="t">${esc(test.title)}</span><span class="timer" id="timer"></span>
      <button class="btn primary" id="submit">Submit answers</button></div>
    ${listening ? `<div class="player"><div class="ico">🎧</div><div class="st"><b id="pstat">Getting ready…</b><span id="psub">Audio plays once</span><div class="bar"><i id="pbar"></i></div></div></div>` : ""}
    <div class="parttabs" id="tabs">${test.parts.map((p, i) => `<button data-i="${i}">${esc(p.title)}</button>`).join("")}</div>
    <div id="partview"></div>`;

  // build every part once, then show/hide (answers stay while switching)
  const pv = $("#partview");
  test.parts.forEach((p, i) => {
    const d = document.createElement("div"); d.dataset.part = i; d.hidden = i !== 0;
    d.innerHTML = listening
      ? `<div class="qpane"><div class="group"><b>${esc(p.title)}</b> · ${esc(p.intro)}</div>${groupsHTML(p)}</div>`
      : `<div class="split"><div class="pane passage"><h2>${esc(p.passageTitle)}</h2>${p.passage.map(t => `<p>${esc(t)}</p>`).join("")}</div><div class="qpane"><div class="group"><b>${esc(p.title)}</b> · ${esc(p.intro)}</div>${groupsHTML(p)}</div></div>`;
    pv.appendChild(d);
  });
  const show = i => {
    $$("#partview > div").forEach(d => d.hidden = +d.dataset.part !== i);
    $$("#tabs button").forEach(b => b.classList.toggle("on", +b.dataset.i === i));
  };
  $$("#tabs button").forEach(b => b.onclick = () => show(+b.dataset.i));
  show(0);

  let finished = false, timer;
  const finish = () => {
    if (finished) return; finished = true;
    timer && timer.stop(); Voice.stop();
    const answers = collect(test), m = mark(test, answers);
    const result = { id: uid(), testId: test.id, exam: test.exam, section: test.section, title: test.title, date: Date.now(), band: m.band, raw: m.raw, total: m.total, answers, rows: m.rows };
    if (!inFull) store.add(result);
    onDone(result);
  };
  $("#submit").onclick = () => { if (confirm("Submit your answers now? You cannot change them afterwards.")) finish(); };

  if (!listening) {
    timer = new Countdown($("#timer"), test.minutes * 60, () => { toast("Time is up. Your answers were submitted."); finish(); });
    return;
  }

  // ---- listening: play each part (some items twice for Goethe), with reading time before it ----
  $("#timer").textContent = "Audio";
  await Voice.load();
  const narrator = Voice.choose(lang, "male", 3);
  const T = de
    ? { read: (a, b) => `Sie haben jetzt Zeit, die Aufgaben ${a} bis ${b} zu lesen.`, again: "Sie hören den Text noch einmal.", endPart: t => `Das ist das Ende von ${t}.`, end: m => `Das ist das Ende des Prüfungsteils Hören. Sie haben jetzt ${m} Minuten Zeit, Ihre Antworten zu kontrollieren.` }
    : { read: (a, b) => `First, you have some time to look at questions ${a} to ${b}.`, again: "Now listen again.", endPart: t => `That is the end of ${t}.`, end: m => `That is the end of the listening test. You now have ${m} minutes to check your answers.` };
  // split a part's script into items: a new item starts at each narrator ("N") line
  const itemsOf = p => p.script.reduce((acc, line) => { if (line[0] === "N" || !acc.length) acc.push([]); acc[acc.length - 1].push(line); return acc; }, []);
  const lines = test.parts.reduce((s, p) => s + p.script.length * (p.plays || 1), 0);
  let done = 0;
  for (let i = 0; i < test.parts.length && !finished; i++) {
    const p = test.parts[i];
    show(i);
    $$("#tabs button").forEach(b => b.classList.toggle("now", +b.dataset.i === i));
    const nums = p.groups.flatMap(g => g.questions.map(q => q.n));
    $("#pstat").textContent = `${p.title}: ${de ? "read the tasks" : "read the questions"}`;
    $("#psub").textContent = `You have ${p.previewSeconds} seconds to look at questions ${nums[0]}–${nums[nums.length - 1]}.`;
    await Voice.say(`${p.title}. ${p.intro} ${T.read(nums[0], nums[nums.length - 1])}`, narrator, 0.95, lang);
    for (let s = p.previewSeconds; s > 0 && !finished; s--) { $("#psub").textContent = `Reading time: ${s} s`; await sleep(1000); }
    if (finished) break;
    $("#pstat").textContent = `${p.title}: now listen carefully`;
    $("#psub").textContent = (p.plays || 1) > 1 ? "Each recording is played twice." : "The recording plays once.";
    const voices = { N: narrator };
    let slot = 0;
    for (const [who, kind] of Object.entries(p.voices || {})) if (who !== "N") voices[who] = Voice.choose(lang, kind, slot++);
    for (const item of itemsOf(p)) {
      for (let k = 0; k < (p.plays || 1) && !finished; k++) {
        if (k > 0) { await sleep(600); await Voice.say(T.again, narrator, 0.95, lang); }
        for (const [who, text] of item) {
          if (finished) break;
          if (k > 0 && who === "N") { done++; continue; }      // don't repeat the item number
          const w = voices[who] || narrator;
          if (Voice.hasClip(text, w)) await Voice.say(text, w, 0.95, lang);     // recorded line: play it whole
          else for (const sTxt of sentences(text)) { if (finished) break; await Voice.say(sTxt, w, 0.95, lang); }
          done++; $("#pbar").style.width = (done / lines * 100) + "%";
          await sleep(250);
        }
      }
      if (finished) break;
      await sleep(de ? 2500 : 0);    // a short pause to mark the answer
    }
    if (!finished && i < test.parts.length - 1) await Voice.say(T.endPart(p.title), narrator, 0.95, lang);
  }
  if (finished) return;
  $$("#tabs button").forEach(b => b.classList.remove("now"));
  $("#pstat").textContent = "The recording has finished";
  $("#psub").textContent = `You now have ${test.reviewMinutes} minutes to check your answers.`;
  await Voice.say(T.end(test.reviewMinutes), narrator, 0.95, lang);
  timer = new Countdown($("#timer"), test.reviewMinutes * 60, () => { toast("Time is up. Your answers were submitted."); finish(); });
}

export function objectiveResultHTML(r, test) {
  const wrong = r.rows.filter(x => !x.ok);
  const byPart = {};
  r.rows.forEach(x => { byPart[x.part] = byPart[x.part] || [0, 0]; byPart[x.part][1]++; if (x.ok) byPart[x.part][0]++; });
  const weakest = Object.entries(byPart).sort((a, b) => a[1][0] / a[1][1] - b[1][0] / b[1][1])[0];
  const tips = [];
  const spell = r.rows.filter(x => x.spell).length, blank = r.rows.filter(x => !x.given).length;
  const de = isGoethe(r.exam);
  const ifSpelled = spell ? (de ? goethePoints(r.raw + spell, r.total) : fmtBand(rawToBand(r.section, r.raw + spell))) : null;
  const summary = `<div class="card summary"><div class="sumrow">${Object.entries(byPart).map(([k, v]) => `<div><small>${esc(k)}</small><b>${v[0]}/${v[1]}</b></div>`).join("")}</div>
    ${spell ? `<p class="bad">${spell} answer${spell > 1 ? "s were" : " was"} wrong only because of spelling. With correct spelling your ${de ? "score" : "band"} would be <b>${ifSpelled}</b>${de ? " / 25" : ""}.</p>` : `<p class="ok">No marks were lost to spelling.</p>`}
    ${blank ? `<p class="bad">${blank} question${blank > 1 ? "s were" : " was"} left blank.</p>` : ""}</div>`;
  if (spell) tips.push("Make a spelling list of the words you got wrong and write each one 5 times. In the real exam, a spelling mistake = 0 marks.");
  if (r.rows.some(x => !x.ok && x.given && /[a-z]/i.test(x.given) && x.given.split(" ").length > 3)) tips.push("Some answers were too long. Always follow the word limit in the instructions.");
  if (r.rows.some(x => !x.ok && !x.given)) tips.push(`You left ${r.rows.filter(x => !x.given).length} answers blank. Never leave a blank: a guess costs nothing.`);
  if (weakest) tips.push(`Your weakest part was ${weakest[0]} (${weakest[1][0]}/${weakest[1][1]}). Practise this question type first.`);
  if (isGoethe(r.exam)) {
    const need = Math.ceil(r.total * 0.6);
    tips.push(r.raw >= need ? `You passed this module (60% needed). Aim for ${Math.ceil(r.total * 0.9)} correct answers for "sehr gut".` : `To pass, you need at least ${need} of ${r.total} correct (60%). That is ${need - r.raw} more than now.`);
  } else {
    const nextRaw = nextBandRaw(r.section, r.band);
    if (nextRaw) tips.push(`For band ${nextRaw[1]}, you need about ${nextRaw[0]} correct answers, which is ${Math.max(0, nextRaw[0] - r.raw)} more than now.`);
  }
  return `${summary}
    <div class="card next"><h3>How to improve</h3><ul>${tips.map(t => `<li>${esc(t)}</li>`).join("")}</ul></div>
    <div class="card"><h3>Answer key</h3>
      <table class="key"><thead><tr><th>#</th><th>Your answer</th><th>Correct answer</th><th></th><th>Why</th></tr></thead><tbody>
      ${r.rows.map(x => `<tr><td>${x.n}</td><td>${esc(x.given || "—")}${x.spell ? ' <span class="tag">spelling</span>' : ""}</td><td><b>${esc(x.correct)}</b></td><td class="${x.ok ? "ok" : "bad"}">${x.ok ? "✓" : "✗"}</td><td class="why">${esc(x.why)}</td></tr>`).join("")}
      </tbody></table></div>
    ${test && (test.section === "listening" || test.section === "hoeren") ? `<div class="card transcript"><h3>Transcript</h3>${test.parts.map(p => `<h4>${esc(p.title)}</h4>${p.script.map(([w, t]) => `<p><b>${esc(w === "N" ? "Ansage" : w === "A" ? "Speaker 1" : "Speaker 2")}:</b> ${esc(t)}</p>`).join("")}`).join("")}</div>` : ""}
    ${wrong.length === 0 ? `<div class="card"><b>Perfect score!</b> Try the next test.</div>` : ""}`;
}

function nextBandRaw(section, band) {
  const t = section === "listening"
    ? [[23, 6], [26, 6.5], [30, 7], [32, 7.5], [35, 8], [37, 8.5], [39, 9]]
    : [[23, 6], [27, 6.5], [30, 7], [33, 7.5], [35, 8], [37, 8.5], [39, 9]];
  return t.find(([, b]) => b > band) || null;
}
