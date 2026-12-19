/* IELTS Speaking: examiner voice asks questions, the candidate answers by voice, AI gives band + corrections. */
import { $, esc, Voice, Listener, sleep, evaluate, roundBand, uid, store, toast } from "./core.js";

export async function runSpeaking(view, test, { onDone, inFull } = {}) {
  const canListen = Listener.supported();
  view.innerHTML = `
    <div class="center"><div class="startbox">
      <h2>${esc(test.title)}</h2>
      <ul><li>3 parts · about ${test.minutes} minutes, like a real interview</li>
      <li>The examiner reads each question aloud. Answer by speaking; the timer moves you on automatically.</li>
      <li>Part 2: you get 1 minute to prepare, then speak for up to 2 minutes.</li>
      <li>At the end you get a band for fluency, vocabulary, grammar and pronunciation, with corrections.</li></ul>
      ${canListen ? `<div class="warn">Allow the microphone when your browser asks. Sit in a quiet room. Speech is turned into text by your browser.</div>`
                  : `<div class="warn">This browser cannot turn speech into text. Use Chrome or Edge on a computer or Android phone for speaking practice. You can still continue and <b>type</b> your answers.</div>`}
      <div class="warn">Pronunciation is estimated from the words that were recognised, so treat that part of the score as a rough guide.</div>
      <button class="btn primary lg" id="go">Start speaking test</button></div></div>`;
  await new Promise(r => $("#go").onclick = r);
  await Voice.load();
  const examiner = Voice.choose("en-GB", "female", 0);

  view.innerHTML = `
    <div class="runbar"><span class="t">${esc(test.title)}</span><span class="timer" id="timer">0:00</span>
      <button class="btn" id="skip">Next question ›</button><button class="btn" id="quit">End test</button></div>
    <div class="exam-room">
      <div class="examiner"><div class="who" id="who">Examiner</div><div class="say" id="say"></div><div id="extra"></div></div>
      <div class="mic" id="mic"><span class="dot"></span><span class="live" id="live">…</span>${canListen ? `<button class="btn" id="typeBtn" style="padding:6px 12px">⌨ Type instead</button>` : ""}</div>
      <textarea class="typed" id="typed" placeholder="Type your answer here" ${canListen ? "hidden" : ""}></textarea>
    </div>`;

  let quit = false, skip = null;
  $("#quit").onclick = () => { if (confirm("End the speaking test now and get your score for what you have said?")) { quit = true; skip && skip(); } };
  $("#skip").onclick = () => skip && skip();
  let typing = !canListen;
  const useTyping = () => { typing = true; $("#typed").hidden = false; $("#typeBtn")?.remove(); $("#typed").focus(); };
  if ($("#typeBtn")) $("#typeBtn").onclick = useTyping;
  window.addEventListener("tp-mic-failed", useTyping, { once: true });
  const transcript = [];

  async function ask(q, seconds, part) {
    if (quit) return;
    $("#say").textContent = q; $("#live").textContent = "Listen to the examiner…";
    $("#mic").classList.remove("rec");
    await Voice.say(q, examiner);
    if (quit) return;
    const answer = await record(seconds);
    transcript.push({ part, question: q, answer });
  }

  function record(seconds) {
    return new Promise(res => {
      let left = seconds, L = null;
      const t = $("#timer");
      const typed = $("#typed"); if (typed) { typed.value = ""; typed.focus(); }
      if (!typing) {
        L = new Listener("en-GB", txt => $("#live").textContent = txt || "…");
        L.start();
      }
      $("#mic").classList.add("rec"); $("#live").textContent = typing ? "Type your answer below" : "Speak now…";
      const tick = () => { t.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`; };
      tick();
      const h = setInterval(() => { left--; tick(); if (left <= 0) end(); }, 1000);
      const end = () => {
        clearInterval(h); skip = null; $("#mic").classList.remove("rec");
        const spoken = L ? L.stop() : "";
        setTimeout(() => {
          const t = (typed && typed.value.trim()) || spoken || (L ? L.text() : "");
          res(t);
        }, L ? 600 : 0);
      };
      skip = end;
    });
  }

  for (const part of test.parts) {
    if (quit) break;
    $("#who").textContent = `Examiner · ${part.title}`;
    $("#extra").innerHTML = "";
    if (part.n === 2) {
      const c = part.cueCard;
      const intro = "Now I'm going to give you a topic, and I'd like you to talk about it for one to two minutes. You have one minute to think about what you are going to say. You can make notes if you wish.";
      $("#say").textContent = intro;
      $("#extra").innerHTML = `<div class="cue"><b>${esc(c.topic)}</b><br>You should say:<ul>${c.points.map(p => `<li>${esc(p)}</li>`).join("")}</ul></div>`;
      await Voice.say(intro, examiner);
      $("#live").textContent = "Preparation time: make notes on paper";
      await new Promise(res => {
        let left = part.prepSeconds; const t = $("#timer");
        const h = setInterval(() => { left--; t.textContent = `0:${String(Math.max(0, left)).padStart(2, "0")}`; if (left <= 0 || quit) { clearInterval(h); skip = null; res(); } }, 1000);
        skip = () => { clearInterval(h); skip = null; res(); };
      });
      if (quit) break;
      const go = "All right? Remember you have one to two minutes for this. I'll tell you when the time is up. Can you start speaking now, please?";
      await Voice.say(go, examiner);
      const answer = await record(part.answerSeconds);
      transcript.push({ part: 2, question: c.topic + " (" + c.points.join("; ") + ")", answer });
      if (!quit && part.followUp) { await Voice.say("Thank you.", examiner); await ask(part.followUp, 25, 2); }
    } else {
      if (part.n === 1) { $("#say").textContent = "Good morning. My name is Sarah and I'm your examiner today."; await Voice.say("Good morning. My name is Sarah and I'm your examiner today. In this first part, I'd like to ask you some questions about yourself.", examiner); }
      if (part.n === 3) await Voice.say("We've been talking about a useful skill you learned. I'd like to discuss with you one or two more general questions related to this.", examiner);
      for (const q of part.questions) { if (quit) break; await ask(q, part.answerSeconds, part.n); await sleep(300); }
    }
  }
  Voice.stop();
  if (!quit) await Voice.say("Thank you. That is the end of the speaking test.", examiner);

  view.innerHTML = `<div class="center"><div class="spinner"></div><b>Checking your speaking…</b><p class="why">This can take up to a minute. Please keep this page open.</p></div>`;
  let fb = null, error = null;
  const spoken = transcript.filter(t => t.answer && t.answer.trim());
  if (!spoken.length) error = "No answers were recorded. Check that the microphone is allowed and try again.";
  else {
    try { fb = await evaluate("ielts-speaking", { transcript }); } catch (e) { error = e.message; }
  }
  let band = null;
  if (fb && fb.criteria) {
    const v = ["FC", "LR", "GRA", "P"].map(k => Number(fb.criteria[k] && fb.criteria[k].band)).filter(x => !isNaN(x));
    if (v.length === 4) band = roundBand(v.reduce((a, b) => a + b, 0) / 4);
  }
  const result = { id: uid(), testId: test.id, exam: test.exam, section: "speaking", title: test.title, date: Date.now(), band, transcript, feedback: fb, error };
  if (!inFull) store.add(result);
  onDone(result);
}

const CRIT = { FC: "Fluency & coherence", LR: "Lexical resource", GRA: "Grammar range & accuracy", P: "Pronunciation (estimated)" };
export function speakingResultHTML(r) {
  const fb = r.feedback;
  const transcriptHTML = `<div class="card transcript"><h3>What you said</h3>${(r.transcript || []).map(t => `<p><b>Q:</b> ${esc(t.question)}</p><p>${esc(t.answer || "— (no answer recorded)")}</p><hr style="border:0;border-top:1px solid #eef1f5">`).join("")}</div>`;
  if (!fb) return `<div class="card"><h3>Your speaking could not be checked</h3><p>${esc(r.error || "")}</p></div>` + transcriptHTML;
  return `
    <div class="crit">${Object.keys(CRIT).map(k => fb.criteria[k] ? `<div><h5>${CRIT[k]}</h5><b>${esc(fb.criteria[k].band)}</b><p>${esc(fb.criteria[k].comment)}</p></div>` : "").join("")}</div>
    ${fb.nextBand ? `<div class="card next"><h3>To reach band ${esc(fb.nextBand.target)}</h3><ul>${(fb.nextBand.actions || []).map(a => `<li>${esc(a)}</li>`).join("")}</ul></div>` : ""}
    ${(fb.answers || []).length ? `<div class="card"><h3>Answer by answer</h3>${fb.answers.map(a => `
      <p><b>${esc(a.question)}</b></p><p class="why">${esc(a.feedback)}</p>
      ${(a.corrections || []).map(c => `<div class="fix"><del>${esc(c.original)}</del> → <ins>${esc(c.improved)}</ins><small>${esc(c.reason)}</small></div>`).join("")}
      ${a.betterAnswer ? `<details><summary>A stronger answer</summary><div class="model">${esc(a.betterAnswer)}</div></details>` : ""}`).join("<hr style='border:0;border-top:1px solid #eef1f5'>")}</div>` : ""}
    ${transcriptHTML}`;
}
