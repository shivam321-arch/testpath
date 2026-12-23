/* TestPath core: helpers, storage, timers, voices, speech recognition, scoring. */
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export function toast(msg, ms = 2800) {
  const t = $("#toast"); t.textContent = msg; t.classList.add("show");
  clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("show"), ms);
}

const cache = {};
export async function loadJSON(path) {
  if (!cache[path]) cache[path] = fetch(path).then(r => { if (!r.ok) throw new Error("Could not load " + path); return r.json(); });
  return cache[path];
}

/* ---------- saved results (this device only) ---------- */
const KEY = "testpath.results.v1";
export const store = {
  all() { try { return JSON.parse(localStorage.getItem(KEY) || "[]"); } catch { return []; } },
  add(r) {
    const list = store.all(); list.unshift(r);
    try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, 200))); } catch { /* storage full or blocked */ }
    return r;
  },
  get(id) { return store.all().find(r => r.id === id); },
  best(testId) { return store.all().filter(r => r.testId === testId).sort((a, b) => b.band - a.band)[0]; },
};
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/* ---------- IELTS band conversion (approximate public tables) ---------- */
const LISTENING = [[39, 9], [37, 8.5], [35, 8], [32, 7.5], [30, 7], [26, 6.5], [23, 6], [18, 5.5], [16, 5], [13, 4.5], [10, 4], [8, 3.5], [6, 3], [4, 2.5], [2, 2], [1, 1], [0, 0]];
const READING_AC = [[39, 9], [37, 8.5], [35, 8], [33, 7.5], [30, 7], [27, 6.5], [23, 6], [19, 5.5], [15, 5], [13, 4.5], [10, 4], [8, 3.5], [6, 3], [4, 2.5], [2, 2], [1, 1], [0, 0]];
export function rawToBand(section, raw) {
  const t = section === "listening" ? LISTENING : READING_AC;
  for (const [min, band] of t) if (raw >= min) return band;
  return 0;
}
/* IELTS rounding: .25 rounds up to .5, .75 rounds up to the next whole band */
export function roundBand(x) {
  const f = Math.floor(x), d = x - f;
  return d < 0.25 ? f : d < 0.75 ? f + 0.5 : f + 1;
}
export const isGoethe = exam => String(exam || "").startsWith("goethe");
/* Goethe: each module is worth 25 points; 60 of 100 points are needed to pass */
export const goethePoints = (raw, max) => Math.round(raw / max * 25 * 2) / 2;
export const praedikat = p => p >= 90 ? "sehr gut" : p >= 80 ? "gut" : p >= 70 ? "befriedigend" : p >= 60 ? "ausreichend" : "nicht bestanden";
export const fmtBand = b => (b == null || isNaN(b)) ? "–" : (Number.isInteger(b) ? b.toFixed(1) : String(b));

/* ---------- answer checking ---------- */
export const norm = s => String(s || "").toLowerCase().replace(/[’']/g, "'").replace(/[^a-z0-9äöüß' ]+/g, " ").replace(/\s+/g, " ").trim();
/* edit distance, used to spot answers that were right except for spelling */
export function lev(a, b) {
  let p = [...Array(b.length + 1).keys()];
  for (let i = 1; i <= a.length; i++) { const c = [i]; for (let j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] !== b[j - 1])); p = c; }
  return p[b.length];
}
export function isSpellingSlip(q, given) {
  if (!given || q.type === "mcq" || q.type === "select" || q.options) return false;
  const g = norm(given);
  return q.answer.some(a => { const x = norm(a); return x.length > 3 && /[a-zäöüß]/.test(x) && g !== x && lev(x, g) <= (x.length > 7 ? 2 : 1); });
}
export function isCorrect(q, given) {
  if (given == null || given === "") return false;
  return q.answer.some(a => norm(a) === norm(given) || norm(a).replace(/ /g, "") === norm(given).replace(/ /g, ""));
}

/* ---------- countdown timer ---------- */
export class Countdown {
  constructor(el, seconds, onEnd) {
    this.el = el; this.left = seconds; this.onEnd = onEnd; this.paint();
    this.h = setInterval(() => { this.left--; this.paint(); if (this.left <= 0) { this.stop(); onEnd && onEnd(); } }, 1000);
  }
  paint() {
    if (!this.el) return;
    const m = Math.floor(Math.max(0, this.left) / 60), s = Math.max(0, this.left) % 60;
    this.el.textContent = `${m}:${String(s).padStart(2, "0")}`;
    this.el.classList.toggle("low", this.left <= 300);
  }
  stop() { clearInterval(this.h); }
}
export const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ---------- voices (free: the browser's own speech) ---------- */
/* Voices: every line has a "role" (language + male/female + slot). If a recorded clip for that
   role and text exists in audio/index.json it is played (natural voice); otherwise the browser voice speaks. */
export function clipId(role, text) {
  let h = 0x811c9dc5;
  for (const b of new TextEncoder().encode(role + "|" + text)) { h ^= b; h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, "0");
}
export const Voice = {
  list: [],
  ready: null,
  clips: null,
  audio: null,
  load() {
    if (this.ready) return this.ready;
    const voices = new Promise(res => {
      if (!("speechSynthesis" in window)) return res();
      const pick = () => { this.list = speechSynthesis.getVoices(); if (this.list.length) res(); };
      pick();
      speechSynthesis.onvoiceschanged = pick;
      setTimeout(res, 2500);
    });
    const clips = fetch("audio/index.json?v=3").then(r => r.ok ? r.json() : {}).catch(() => ({})).then(j => { this.clips = j || {}; });
    this.ready = Promise.all([voices, clips]);
    return this.ready;
  },
  supported() { return "speechSynthesis" in window || Object.keys(this.clips || {}).length > 0; },
  hasClip(text, who) { if (window.__ttsLog) return true; return !!(who && this.clips && this.clips[clipId(who.role, text)]); },
  /* choose a voice by language and rough gender, preferring natural-sounding ones */
  choose(lang = "en-GB", kind = "female", slot = 0) {
    const L = this.list.filter(v => v.lang && v.lang.toLowerCase().startsWith(lang.slice(0, 2).toLowerCase()));
    const region = L.filter(v => v.lang.replace("_", "-").toLowerCase() === lang.toLowerCase());
    const pool = (region.length ? region : L).slice().sort((a, b) => score(b) - score(a));
    const femaleRe = /female|woman|libby|sonia|mia|hazel|susan|kate|serena|karen|zira|aria|jenny|natasha|katja|amala|vicki|marlene|anna/i;
    const maleRe = /male|man|ryan|thomas|george|daniel|oliver|guy|david|mark|james|conrad|killian|hans|stefan|markus/i;
    const g = pool.filter(v => (kind === "male" ? maleRe.test(v.name) && !/female/i.test(v.name) : femaleRe.test(v.name)));
    const choice = (g.length ? g : pool);
    return { role: `${lang.slice(0, 2).toLowerCase()}-${kind}-${slot % 4}`, voice: choice[slot % Math.max(1, choice.length)] || null, lang };
    function score(v) { return (/natural|neural|online|google|premium|enhanced/i.test(v.name) ? 2 : 0) + (v.localService ? 0 : 1); }
  },
  /* speak one line; resolves when finished */
  say(text, who, rate = 0.95, lang = "en-GB") {
    if (window.__ttsLog) window.__ttsLog.push([who ? who.role : "", text]);
    const id = who && this.clips && this.clips[clipId(who.role, text)] ? clipId(who.role, text) : null;
    if (id) return new Promise(res => {
      const a = this.audio = new Audio(`audio/${id}.mp3`);
      const t = setTimeout(done, (this.clips[id] + 4) * 1000);
      function done() { clearTimeout(t); a.onended = a.onerror = null; res(); }
      a.onended = a.onerror = done;
      a.play().catch(() => { clearTimeout(t); this.audio = null; this.tts(text, who, rate, lang).then(res); });
    });
    return this.tts(text, who, rate, lang);
  },
  tts(text, who, rate, lang) {
    return new Promise(res => {
      if (!("speechSynthesis" in window)) return setTimeout(res, 300);
      const u = new SpeechSynthesisUtterance(text);
      const voice = who && who.voice;
      if (voice) u.voice = voice;
      u.lang = voice?.lang || who?.lang || lang; u.rate = rate; u.pitch = 1;
      const t = setTimeout(res, 4000 + text.length * 120);   // safety net if the browser never fires "end"
      u.onend = u.onerror = () => { clearTimeout(t); res(); };
      try { speechSynthesis.speak(u); } catch (e) { console.warn(e); clearTimeout(t); setTimeout(res, 300); }
    });
  },
  stop() {
    if (this.audio) { try { this.audio.pause(); this.audio.onended && this.audio.onended(); } catch {} this.audio = null; }
    try { speechSynthesis.cancel(); } catch {}
  },
};
export function sentences(text) {
  return (text.match(/[^.!?]+[.!?]+["']?|[^.!?]+$/g) || [text]).map(s => s.trim()).filter(Boolean);
}

/* ---------- speech to text (free: Chrome / Edge) ---------- */
export class Listener {
  static supported() { return !!(window.SpeechRecognition || window.webkitSpeechRecognition); }
  constructor(lang = "en-GB", onText) {
    const R = window.SpeechRecognition || window.webkitSpeechRecognition;
    this.final = ""; this.interim = ""; this.on = false; this.onText = onText;
    this.r = new R(); this.r.lang = lang; this.r.continuous = true; this.r.interimResults = true;
    this.r.onresult = e => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) this.final += (this.final ? " " : "") + t.trim(); else interim += t;
      }
      this.interim = interim; this.onText && this.onText(this.text());
    };
    this.r.onend = () => { if (this.on) { try { this.r.start(); } catch {} } };   // keep going through pauses
    this.r.onerror = e => {
      if (["not-allowed", "service-not-allowed", "network", "audio-capture"].includes(e.error)) {
        this.on = false;
        toast(e.error === "not-allowed" ? "Microphone permission was blocked. You can type your answers instead." : "Speech recognition is not working in this browser. You can type your answers instead.", 6000);
        window.dispatchEvent(new Event("tp-mic-failed"));
      }
    };
  }
  text() { return (this.final + (this.interim ? " " + this.interim : "")).trim(); }
  start() { this.on = true; try { this.r.start(); } catch {} }
  stop() { this.on = false; try { this.r.stop(); } catch {} return this.text(); }
}

export const wordCount = s => (String(s).trim().match(/[A-Za-zÀ-ÿ0-9'’-]+/g) || []).length;

/* ---------- AI feedback (server function keeps the key secret) ---------- */
/* feedback language chosen on the home page: "english" or "hinglish" */
export const prefs = {
  get lang() { try { return localStorage.getItem("testpath.feedbackLang") || "english"; } catch { return "english"; } },
  set lang(v) { try { localStorage.setItem("testpath.feedbackLang", v); } catch {} },
};
export async function evaluate(kind, data, { timeout } = {}) {
  const ctl = timeout ? AbortSignal.timeout(timeout) : undefined;
  const r = await fetch("/api/evaluate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, data: { ...data, feedbackLang: prefs.lang } }), signal: ctl });
  let body = null; try { body = await r.json(); } catch {}
  if (!r.ok) throw new Error((body && body.error) || `The checker is not available right now (${r.status}).`);
  return body;
}
