// Focus Coach for iPhone: screens + the session loop (same logic as the desktop app.py).
import * as C from "./coach.js";
import * as store from "./store.js";
import * as V from "./voices.js";

const $ = id => document.getElementById(id);
const SMOOTHED = ["neck_ratio", "shoulder_tilt", "face_width", "yaw", "pitch_ratio", "eyes_closed"];
const STATE_COLOR = { green: "var(--st-green)", yellow: "var(--st-yellow)", red: "var(--st-red)", break: "var(--st-blue)", off: "var(--st-grey)", calib: "var(--st-purple)" };
const ATT_COLOR = { focused: "#2ecc71", looking_away: "#f1c40f", phone: "#e74c3c", drowsy: "#e67e22", away: "#95a5a6", paused: "#5d6d7e" };
const POS_COLOR = { good: "#2ecc71", slouching: "#e67e22", leaning: "#f1c40f", too_close: "#3498db", unknown: "#7f8c8d" };
const NUDGE_NAME = { slouching: "Slouching", too_close: "Too close", leaning: "Leaning", looking_away: "Looking away", phone: "Phone", drowsy: "Drowsy", away: "Left desk" };
const SENS_HELP = { relaxed: "Fewer nudges. Only clear slouching or looking away counts.", normal: "Balanced (recommended).", strict: "More nudges. Small posture changes count too." };
const DAILY_GOAL_MIN = 60;

let settings = store.loadSettings();

// ---- which set-up: phone/tablet standing beside you, or a computer whose webcam is on the screen
function detectDevice() {
  const ua = navigator.userAgent;
  const iPadOS = navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;     // iPads report as Macs
  if (/iPhone|iPad|iPod|Android|Mobile/i.test(ua) || iPadOS) return "phone";
  if (matchMedia("(pointer: coarse)").matches && !matchMedia("(any-pointer: fine)").matches) return "phone";
  return "desktop";
}
const deviceMode = () => (settings.setup === "auto" ? detectDevice() : settings.setup);
function applyDevice() { document.body.dataset.device = deviceMode(); }
applyDevice();
let vision = null;

// ---------------------------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------------------------
const pad2 = n => String(n).padStart(2, "0");
const fmtClock = sec => { sec = Math.max(0, Math.round(sec)); const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60; return h ? `${h}:${pad2(m)}:${pad2(s)}` : `${m}:${pad2(s)}`; };
const fmtDur = sec => { const m = Math.round(sec / 60); return m < 1 ? `${Math.round(sec)} s` : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${pad2(m % 60)} min`; };
const localIso = d => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
const dayKey = d => localIso(d).slice(0, 10);
const svgEl = (tag, attrs, parent) => { const e = document.createElementNS("http://www.w3.org/2000/svg", tag); for (const k in attrs) e.setAttribute(k, attrs[k]); parent?.appendChild(e); return e; };

let toastTimer;
function toast(msg, ms = 2600) {
  const t = $("toast"); t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, ms);
}

// Nudges you can hear without looking at the phone: spoken (default), a chime, or silent.
// Audio and speech are unlocked by the tap that starts a session (an iOS requirement).
// What is said comes from the chosen phrase style; who says it from the chosen accent/voice.
const line = (event, vars) => V.phrase(event, vars);
let deviceVoices = [];
function refreshVoices() {
  try { deviceVoices = window.speechSynthesis?.getVoices() || []; } catch { deviceVoices = []; }
  if (!$("screen-settings").hidden) renderVoiceSettings();
}
if ("speechSynthesis" in window) {
  speechSynthesis.addEventListener?.("voiceschanged", refreshVoices);
  refreshVoices();
  [300, 1000, 2500].forEach(ms => setTimeout(refreshVoices, ms));      // iOS fills the list lazily
}
const ALERT_HELP = {
  voice: "Says what to fix, so you never have to look at the phone.",
  chime: "A short chime. Glance at the phone to see what it was.",
  off: "No sound. Only the screen changes.",
};
let audioCtx = null;
function unlockAudio() {
  try { audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)(); audioCtx.resume(); } catch { audioCtx = null; }
  try { if ("speechSynthesis" in window) speechSynthesis.speak(new SpeechSynthesisUtterance("")); } catch { /* no speech */ }
}
function speak(text) {
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    if (!deviceVoices.length) refreshVoices();
    const { voice } = V.pickVoice(deviceVoices, settings.voiceGender);
    u.lang = voice?.lang || "en-US";
    if (voice) try { u.voice = voice; } catch { /* keep the language-only fallback */ }
    u.rate = 1.0;
    speechSynthesis.speak(u);
    return true;
  } catch { return false; }
}
/** kind: "nudge" | "break" | "info"; speech: what to say in voice mode. */
function notify(kind, speech) {
  if (settings.alert === "off") return;
  if (settings.alert === "voice" && speech && "speechSynthesis" in window && speak(speech)) return;
  beep(kind === "nudge" ? "nudge" : "break");
}
function beep(kind) {
  if (!audioCtx) return;
  const tones = kind === "break" ? [[523, .15], [659, .15], [784, .25]] : [[880, .12], [660, .16]];
  let t = audioCtx.currentTime + 0.01;
  for (const [f, d] of tones) {
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.frequency.value = f; o.type = "sine";
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g).connect(audioCtx.destination); o.start(t); o.stop(t + d + 0.02);
    t += d;
  }
}

// ---------------------------------------------------------------------------------------------
// navigation
// ---------------------------------------------------------------------------------------------
const SCREENS = ["welcome", "home", "session", "summary", "history", "settings"];
function show(name) {
  for (const s of SCREENS) $(`screen-${s}`).hidden = s !== name;
  if (name === "home") renderHome();
  if (name === "history") renderHistory();
  if (name === "settings") renderSettings();
  window.scrollTo(0, 0);
}
document.querySelectorAll("[data-back]").forEach(b => b.addEventListener("click", () => show("home")));

// ---------------------------------------------------------------------------------------------
// welcome tour
// ---------------------------------------------------------------------------------------------
const WELCOME_ART = [
  `<svg viewBox="0 0 120 120"><rect x="10" y="10" width="100" height="100" rx="24" fill="#1e272e"/><circle cx="60" cy="60" r="28" fill="none" stroke="#2ecc71" stroke-width="10"/><circle cx="60" cy="60" r="10" fill="#fff"/></svg>`,
  `<svg viewBox="0 0 120 120"><path d="M40 56V42a20 20 0 0 1 40 0v14" fill="none" stroke="currentColor" stroke-width="9" stroke-linecap="round"/><rect x="28" y="54" width="64" height="48" rx="10" fill="#27ae60"/><circle cx="60" cy="76" r="7" fill="#fff"/><rect x="57" y="78" width="6" height="12" rx="3" fill="#fff"/></svg>`,
  `<svg viewBox="0 0 120 120"><circle cx="24" cy="42" r="10" fill="currentColor"/><path d="M24 54v32M12 66h26" stroke="currentColor" stroke-width="7" stroke-linecap="round"/><rect x="46" y="46" width="32" height="22" rx="3" fill="none" stroke="currentColor" stroke-width="5"/><path d="M42 74h40" stroke="currentColor" stroke-width="5" stroke-linecap="round"/><path d="M89 50Q62 18 36 36" fill="none" stroke="#27ae60" stroke-width="2.5" stroke-dasharray="4 4"/><g transform="rotate(-18 100 64)"><rect x="92" y="51" width="15" height="26" rx="3" fill="none" stroke="currentColor" stroke-width="4"/><circle cx="99.5" cy="56" r="2.3" fill="#27ae60"/></g></svg>`,
];
// computer set-up: you face the screen and its webcam (green dot)
const DESKTOP_SETUP_ART = `<svg viewBox="0 0 120 120"><circle cx="30" cy="44" r="11" fill="currentColor"/><path d="M30 57v30M17 69h28" stroke="currentColor" stroke-width="7" stroke-linecap="round"/><rect x="58" y="34" width="46" height="32" rx="4" fill="none" stroke="currentColor" stroke-width="5"/><circle cx="81" cy="40" r="2.6" fill="#27ae60"/><path d="M52 74h58" stroke="currentColor" stroke-width="5" stroke-linecap="round"/><path d="M78 43Q60 30 44 40" fill="none" stroke="#27ae60" stroke-width="2.5" stroke-dasharray="4 4"/></svg>`;
let wPage = 0;
function showWelcomePage(i) {
  wPage = Math.max(0, Math.min(2, i));
  document.querySelectorAll(".wpage").forEach(p => { p.hidden = Number(p.dataset.page) !== wPage; });
  $("welcome-art").innerHTML = wPage === 2 && deviceMode() === "desktop" ? DESKTOP_SETUP_ART : WELCOME_ART[wPage];
  [...$("pager").children].forEach((d, j) => d.classList.toggle("on", j === wPage));
  $("w-back").textContent = wPage === 0 ? "Skip" : "Back";
  $("w-next").textContent = wPage === 2 ? "Get started" : "Next";
  syncSteppers();
}
function finishWelcome() {
  settings.onboarded = true; store.saveSettings(settings);
  show("home");
}
$("w-next").addEventListener("click", () => (wPage === 2 ? finishWelcome() : showWelcomePage(wPage + 1)));
$("w-back").addEventListener("click", () => (wPage === 0 ? showWelcomePage(2) : showWelcomePage(wPage - 1)));

// ---------------------------------------------------------------------------------------------
// settings
// ---------------------------------------------------------------------------------------------
const LIMITS = { focusMin: [1, 180], breakMin: [1, 60], awayPauseMin: [1, 30] };
// Minutes fields: type any number, nudge by 1 with -/+, or drag the slider (focus block).
function syncSteppers(except) {
  document.querySelectorAll(".stepper input, .range").forEach(el => {
    if (el !== except) el.value = settings[el.closest("[data-key]").dataset.key];
  });
}
function setMinutes(key, raw, except) {
  const [lo, hi] = LIMITS[key], n = Math.round(Number(raw));
  if (!Number.isFinite(n) || raw === "") { syncSteppers(); return; }     // empty / not a number: put the old value back
  settings[key] = Math.max(lo, Math.min(hi, n));
  store.saveSettings(settings); syncSteppers(except);
}
document.querySelectorAll(".stepper").forEach(st => {
  const key = st.dataset.key, input = st.querySelector("input");
  st.addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    e.preventDefault();
    setMinutes(key, settings[key] + Number(b.dataset.d));
  });
  input.addEventListener("focus", () => input.select());
  input.addEventListener("change", () => setMinutes(key, input.value));            // typed value, applied on blur / Done
  input.addEventListener("keydown", e => { if (e.key === "Enter") input.blur(); });
});
document.querySelectorAll(".range").forEach(r => r.addEventListener("input", () => setMinutes(r.dataset.key, r.value, r)));
document.querySelectorAll(".switch").forEach(sw => sw.addEventListener("change", () => {
  settings[sw.dataset.key] = sw.checked; store.saveSettings(settings);
}));
document.querySelectorAll("#sens button").forEach(b => b.addEventListener("click", () => {
  settings.sensitivity = b.dataset.v; store.saveSettings(settings); renderSettings();
}));
document.querySelectorAll("#alert button").forEach(b => b.addEventListener("click", () => {
  settings.alert = b.dataset.v; store.saveSettings(settings); renderSettings();
  unlockAudio();                                             // this tap also counts as the iOS audio unlock
  notify("info", line("preview"));                    // preview what it sounds like
}));
// ---- voice: woman or man ---------------------------------------------------------------------
function renderVoiceSettings() {
  $("voice-block").hidden = settings.alert !== "voice";
  document.querySelectorAll("#v-gender button").forEach(b => b.setAttribute("aria-checked", String(b.dataset.v === settings.voiceGender)));
  const { voice, exact } = V.pickVoice(deviceVoices, settings.voiceGender);
  $("v-note").textContent = !deviceVoices.length ? "Voices are still loading. If none appear, this browser has no speech voices."
    : !voice ? "This device has no English voices installed."
    : exact ? `Speaking as ${V.voiceLabel(voice)}.`
    : `This device has no ${settings.voiceGender === "man" ? "man's" : "woman's"} English voice, so ${V.voiceLabel(voice)} speaks instead.`;
}
document.querySelectorAll("#v-gender button").forEach(b => b.addEventListener("click", () => {
  settings.voiceGender = b.dataset.v; store.saveSettings(settings); renderVoiceSettings();
  unlockAudio(); speak(line("preview"));
}));
$("v-test").addEventListener("click", () => {
  unlockAudio();
  if (!("speechSynthesis" in window) || !speak(line("preview"))) toast("This browser can't speak");
});

const SETUP_HELP = {
  phone: "Phone: stands beside your laptop or notes. Calibrate looking at your work, not the phone.",
  desktop: "Computer: the webcam is on the screen you look at. Calibrate looking at the screen.",
};
document.querySelectorAll("#setup button").forEach(b => b.addEventListener("click", () => {
  settings.setup = b.dataset.v; store.saveSettings(settings); applyDevice(); renderSettings();
}));
function renderSetup() {
  document.querySelectorAll("#setup button").forEach(b => b.setAttribute("aria-checked", String(b.dataset.v === settings.setup)));
  const m = deviceMode();
  $("setup-help").textContent = (settings.setup === "auto" ? `Detected: ${m === "phone" ? "phone or tablet" : "computer"}. ` : "") + SETUP_HELP[m];
}

function renderSettings() {
  renderSetup();
  renderVoiceSettings();
  syncSteppers();
  document.querySelectorAll(".switch").forEach(sw => { sw.checked = !!settings[sw.dataset.key]; });
  document.querySelectorAll("#sens button").forEach(b => b.setAttribute("aria-checked", String(b.dataset.v === settings.sensitivity)));
  $("sens-help").textContent = SENS_HELP[settings.sensitivity];
  document.querySelectorAll("#alert button").forEach(b => b.setAttribute("aria-checked", String(b.dataset.v === settings.alert)));
  $("alert-help").textContent = ALERT_HELP[settings.alert];
}
$("open-settings").addEventListener("click", () => show("settings"));
$("replay-welcome").addEventListener("click", () => { show("welcome"); showWelcomePage(0); });

$("export").addEventListener("click", async () => {
  const sessions = store.loadSessions();
  if (!sessions.length) return toast("No sessions to export yet");
  const stamp = dayKey(new Date()).replace(/-/g, "");
  const files = [new File([store.sessionsCsv(sessions)], `focuscoach_sessions_${stamp}.csv`, { type: "text/csv" }),
                 new File([store.timelineCsv(sessions)], `focuscoach_per_second_${stamp}.csv`, { type: "text/csv" })];
  try {
    if (navigator.canShare?.({ files })) { await navigator.share({ files, title: "Focus Coach data" }); return; }
  } catch (e) { if (e.name === "AbortError") return; }
  for (const f of files) {                                   // fallback: plain downloads
    const a = document.createElement("a"); a.href = URL.createObjectURL(f); a.download = f.name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
});
$("delete").addEventListener("click", () => {
  const n = store.loadSessions().length;
  if (!n) return toast("There's nothing to delete");
  if (!confirm(`Permanently delete all ${n} session${n === 1 ? "" : "s"} from this phone? This can't be undone.`)) return;
  store.deleteAllSessions(); toast("All sessions deleted");
});

// ---------------------------------------------------------------------------------------------
// home
// ---------------------------------------------------------------------------------------------
function streakOf(sessions) {
  const days = new Set(sessions.map(s => s.start.slice(0, 10)));
  const d = new Date(); let n = 0;
  if (!days.has(dayKey(d))) d.setDate(d.getDate() - 1);
  while (days.has(dayKey(d))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
const avgFocus = ss => { const t = ss.reduce((a, s) => a + s.duration_s, 0); return t ? ss.reduce((a, s) => a + s.focus_score * s.duration_s, 0) / t : null; };

function renderHome() {
  const ss = store.loadSessions(), today = dayKey(new Date());
  const mins = Math.round(ss.filter(s => s.start.startsWith(today)).reduce((a, s) => a + s.focused_s, 0) / 60);
  $("today-min").textContent = mins;
  const ring = $("today-ring"), len = 2 * Math.PI * 48;
  ring.style.strokeDasharray = len; ring.style.strokeDashoffset = len * (1 - Math.min(1, mins / DAILY_GOAL_MIN));
  const st = streakOf(ss); $("h-streak").textContent = `${st} day${st === 1 ? "" : "s"}`;
  const af = avgFocus(ss); $("h-focus").textContent = af == null ? "–" : `${Math.round(af)}%`;
  $("h-sessions").textContent = ss.length;
  $("start-sub").textContent = settings.demo ? "Demo mode: 1-minute focus blocks · 30-second breaks"
    : `${settings.focusMin}-minute focus blocks · ${settings.breakMin}-minute breaks`;
  const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  let hidden = false; try { hidden = localStorage.getItem("fc.hintHidden") === "1"; } catch { /* private mode */ }
  $("install-hint").hidden = !(ios && navigator.standalone === false && !hidden);
}
$("hide-hint").addEventListener("click", () => { try { localStorage.setItem("fc.hintHidden", "1"); } catch { /* ignore */ } $("install-hint").hidden = true; });
$("open-history").addEventListener("click", () => show("history"));

// ---------------------------------------------------------------------------------------------
// session
// ---------------------------------------------------------------------------------------------
let S = null;          // the running session's state
const video = $("video"), canvas = $("overlay"), ctx2d = canvas.getContext("2d");

function centerMsg(text) { const el = $("center-msg"); el.hidden = !text; if (text) el.textContent = text; }
let bannerTimer;
function banner(text, ms = 4000, info = false) {
  const b = $("banner"); b.textContent = text; b.classList.toggle("info", info); b.hidden = false;
  clearTimeout(bannerTimer); bannerTimer = setTimeout(() => { b.hidden = true; }, ms);
  if (S) S.bannerText = text;
}
function hideBanner() { clearTimeout(bannerTimer); $("banner").hidden = true; if (S) S.bannerText = null; }

async function acquireWakeLock() {
  try { if ("wakeLock" in navigator && S) S.wakeLock = await navigator.wakeLock.request("screen"); } catch { /* not allowed: the screen may dim */ }
}

async function openCamera() {
  if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error("insecure"), { name: "InsecureContext" });
  return navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
}

function cameraErrorText(e) {
  if (e.name === "NotAllowedError") return "Camera access is blocked. Allow it for this site (iPhone: Settings › Apps › Safari › Camera), then try again.";
  if (e.name === "InsecureContext") return "The camera only works when Focus Coach is opened over https://.";
  if (e.name === "NotReadableError") return "The camera is busy in another app. Close it and try again.";
  return `Couldn't start: ${e.message || e.name}`;
}

async function startSession() {
  unlockAudio();
  show("session");
  const demo = settings.demo;
  S = {
    cancelled: false, running: false, raf: 0, stream: null, wakeLock: null,
    assessor: new C.Assessor(C.thresholdsFor(settings.sensitivity)),
    timer: new C.FocusTimer((demo ? 1 : settings.focusMin) * 60, (demo ? 0.5 : settings.breakMin) * 60),
    stats: new C.SessionStats(),
    away: new C.AwayMonitor(demo ? 15 : settings.awayPauseMin * 60, settings.autoPause),
    calib: new C.Calibrator(5.0),
    ema: Object.fromEntries(SMOOTHED.map(k => [k, new C.EMA(0.35)])),
    baseline: null, a: { attention: "away", posture: "unknown" }, paper: false,
    t0: 0, tPrev: null, lastProc: 0, nextLog: 0, retryAt: null, breakEndedAway: false, bannerText: null,
    log: { a: [], p: [] }, startedAt: new Date(), state: "calib", demo,
    mode: deviceMode(), showCam: deviceMode() === "desktop" || !settings.hideCamera, camUntil: 0, failSpoken: false,
  };
  $("c-cam").setAttribute("aria-pressed", String(S.showCam));
  $("c-paper").setAttribute("aria-pressed", "false");
  $("c-pause").querySelector("span").textContent = "Pause";
  hideBanner(); centerMsg(null);
  $("loading").hidden = false;
  $("loading-step").textContent = "Starting the camera";
  const cam = openCamera();
  cam.catch(() => {});                                   // handled below; avoid an unhandled rejection
  try {
    if (!vision || vision.phoneEnabled !== settings.phoneDetection) {
      vision?.close(); vision = null;
      const { Vision } = await import("./vision.js");
      vision = await Vision.load({ phone: settings.phoneDetection, onStep: t => { $("loading-step").textContent = `${t}…`; } });
      vision.phoneEnabled = settings.phoneDetection;
    }
    S.stream = await cam;
  } catch (e) {
    console.error(e);
    const msg = e.name && /NotAllowed|Insecure|NotReadable|NotFound|Overconstrained/.test(e.name)
      ? cameraErrorText(e) : `Couldn't load the AI models: ${e.message || e}. Check your connection and try again.`;
    cam.then(s => s.getTracks().forEach(t => t.stop())).catch(() => {});   // never leave the camera on
    stopMedia(); S = null; $("loading").hidden = true; show("home"); toast(msg, 7000);
    return;
  }
  if (S.cancelled) { cam.then(s => s.getTracks().forEach(t => t.stop())).catch(() => {}); stopMedia(); S = null; return; }
  video.srcObject = S.stream;
  try { await video.play(); } catch { /* autoplay is allowed for muted inline video; ignore */ }
  // wait for real frames (some cameras start with a tiny placeholder frame)
  for (let i = 0; i < 50 && video.videoWidth < 64; i++) await new Promise(r => setTimeout(r, 100));
  canvas.width = video.videoWidth; canvas.height = video.videoHeight;
  // The first analysed frames are slow (the GPU compiles its shaders, several seconds on some
  // devices). Do that here, behind the loading screen, so it can't eat the calibration countdown.
  $("loading-step").textContent = "Warming up the AI…";
  for (let i = 0; i < 2 && !S.cancelled; i++) {
    await new Promise(r => requestAnimationFrame(r));
    try { vision.warmUp(video); } catch (e) { console.warn("warm-up", e); }
  }
  if (S.cancelled) { stopMedia(); S = null; return; }
  $("loading").hidden = true;
  await acquireWakeLock();
  S.running = true;
  S.t0 = performance.now() / 1000;
  S.pendingCalib = true;                 // countdown starts on the first frame the loop analyses
  S.raf = requestAnimationFrame(loop);
}

// Calibrate on where you'll actually look. Phone beside you: your laptop / notes, so glancing at
// the phone counts as looking away. Computer: the screen the webcam is on (like the desktop app).
const modeLine = event => line(S.mode === "desktop" ? `${event}_desktop` : event);
function startCalibration(now, announce = true) {
  S.calib.start(now);
  S.state = "calib";
  if (announce) notify("info", modeLine("calibrate"));
}
function calibText(now) {
  const c = S.calib, desk = S.mode === "desktop";
  const secs = Math.max(1, Math.ceil(c.countdown - (now - c.t0)));
  if (c.state === "countdown") return desk ? `Sit up straight and look at the screen… ${secs}` : `Look at your work, not the phone,\nand sit up straight… ${secs}`;
  if (c.state === "sampling") return desk ? "Calibrating… hold still" : "Calibrating… keep looking at your work";
  return null;
}

function stopMedia() {
  if (!S) return;
  S.running = false;
  cancelAnimationFrame(S.raf);
  S.stream?.getTracks().forEach(t => t.stop());
  video.srcObject = null;
  try { S.wakeLock?.release(); } catch { /* ignore */ }
  S.wakeLock = null;
}

function loop() {
  if (!S?.running) return;
  S.raf = requestAnimationFrame(loop);
  const tAbs = performance.now() / 1000;
  if (tAbs - S.lastProc < 1 / 15 || video.readyState < 2) return;     // ~15 analyses per second
  S.lastProc = tAbs;
  const now = tAbs - S.t0;
  const dt = S.tPrev == null ? 0 : Math.min(now - S.tPrev, 0.5);
  S.tPrev = now;

  let s;
  try { s = vision.process(video, tAbs * 1000); } catch (e) { console.error(e); return; }
  if (S.pendingCalib) { S.pendingCalib = false; startCalibration(performance.now() / 1000 - S.t0); }
  for (const k of SMOOTHED) {
    if (s[k] == null) S.ema[k].reset(); else s[k] = S.ema[k].push(s[k]);
  }

  // --- calibration
  if (S.calib.state === "countdown" || S.calib.state === "sampling") {
    const r = S.calib.update(s, now);
    if (r === "failed") {
      if (!S.baseline) {
        S.retryAt = now + 3;
        centerMsg(S.mode === "desktop" ? "Couldn't see you.\nMake sure the webcam sees your face and shoulders."
                                       : "Couldn't see you.\nTurn the phone so it sees your face and shoulders.");
        if (!S.failSpoken) { S.failSpoken = true; notify("nudge", modeLine("failed")); }
      } else { S.calib.state = "done"; banner("Recalibration failed - keeping your previous calibration", 3500, true); }
    } else if (r) {
      S.baseline = r; centerMsg(null); banner("Calibrated! Coaching has started.", 3000, true);
      notify("info", modeLine("calibrated"));
    }
  }
  if (S.retryAt != null && now >= S.retryAt) { S.retryAt = null; startCalibration(now, false); }

  // --- coaching
  if (S.baseline && S.calib.state === "done") {
    if (s.pitch_ratio != null) s.pitch = C.pitchFromRatio(s.pitch_ratio, S.baseline.pitch_ratio);
    S.assessor.paperMode = S.paper;
    const prev = S.a.attention;
    S.a = S.assessor.update(s, S.baseline, now);
    const awayEv = S.away.update(S.a.attention, now);
    let ev = S.timer.tick(dt, S.a.attention);
    if (S.away.paused) S.stats.awayPaused += dt;
    S.stats.add(dt, S.a, prev, !S.timer.paused && !S.away.paused);
    if (now >= S.nextLog) {                                         // one timeline entry per second
      S.nextLog = Math.floor(now) + 1;
      const paused = S.away.paused || S.timer.paused;
      S.log.a.push(store.ATT_CODE[paused ? "paused" : S.a.attention]);
      S.log.p.push(store.POS_CODE[paused ? "unknown" : S.a.posture]);
    }
    S.state = S.away.paused ? "off" : C.lightState(S.a.attention, S.a.posture, S.timer.mode);

    if (awayEv === "auto_pause") {
      S.stats.autoPauses += 1;
      centerMsg("Paused while you're away.\nSit back down to continue.");
    } else if (awayEv === "welcome_back") {
      centerMsg(null);
      const mins = Math.max(1, Math.round(S.away.lastAway / 60));
      banner(`Welcome back! You were away ${mins} min. ` + (S.breakEndedAway ? "Break's over - ready to focus?" : "Session resumed."), 5000, true);
      notify("info", line(S.breakEndedAway ? "welcome_back_break" : "welcome_back"));
      S.breakEndedAway = false;
    }
    if (ev === "break_end" && S.away.paused) { S.breakEndedAway = true; ev = null; }
    if (!S.away.paused) {
      const brk = S.demo ? "30-second" : `${settings.breakMin}-minute`;
      if (ev === "break_start") { banner(`Nice work! Take a ${brk} break`, 6000, true); notify("break", line("break_start", { b: brk.replace("-", " ") })); }
      else if (ev === "break_end") { banner("Break's over - back to it!", 4000, true); notify("break", line("break_end")); }
      else if (S.a.nudge && S.timer.mode === "focus") { banner(S.a.nudge, 4000); if (S.a.nudge_key !== "away") notify("nudge", line(S.a.nudge_key)); }
      // hide the banner as soon as the problem is fixed
      if (S.bannerText && !$("banner").classList.contains("info") && S.a.attention === "focused" && ["good", "unknown"].includes(S.a.posture)) {
        clearTimeout(bannerTimer); bannerTimer = setTimeout(hideBanner, 800); S.bannerText = null;
      }
    }
  } else if (S.calib.state !== "done") {
    centerMsg(calibText(now) || (S.retryAt ? $("center-msg").textContent : S.mode === "desktop" ? "Sit up straight and look at the screen" : "Look at your work and sit up straight"));
  }
  renderHud(now);
  drawOverlay();
}

function renderHud(now) {
  const { a, timer, stats } = S, calibrating = !S.baseline || S.calib.state !== "done";
  const setPill = (el, label, color) => { el.querySelector("b").textContent = label; el.querySelector("i").style.background = color; };
  if (calibrating) { setPill($("pill-att"), "Calibrating", STATE_COLOR.calib); setPill($("pill-pos"), "Posture: --", STATE_COLOR.off); }
  else {
    setPill($("pill-att"), S.away.paused ? "Paused (away)" : C.LABEL[a.attention], a.attention === "focused" ? STATE_COLOR.green : a.attention === "phone" ? STATE_COLOR.red : a.attention === "away" ? STATE_COLOR.off : STATE_COLOR.yellow);
    setPill($("pill-pos"), C.LABEL[a.posture], a.posture === "good" ? STATE_COLOR.green : a.posture === "unknown" ? STATE_COLOR.off : STATE_COLOR.yellow);
  }
  $("aura").dataset.s = calibrating ? "" : S.state;
  // glance view: camera hidden after calibration unless the viewer peeks
  if (S.showCam && S.camUntil && performance.now() > S.camUntil) { S.showCam = false; S.camUntil = 0; $("c-cam").setAttribute("aria-pressed", "false"); }
  const ambient = S.mode === "phone" && !calibrating && !S.showCam;      // the glance view is for the phone set-up
  $("screen-session").classList.toggle("ambient", ambient);
  if (ambient) {
    const g = S.away.paused ? ["Paused - you're away", STATE_COLOR.off]
      : timer.mode === "break" ? ["Break time", STATE_COLOR.break]
      : a.attention !== "focused" ? [C.LABEL[a.attention], S.state === "red" ? STATE_COLOR.red : a.attention === "away" ? STATE_COLOR.off : STATE_COLOR.yellow]
      : a.posture !== "good" && a.posture !== "unknown" ? [C.LABEL[a.posture], STATE_COLOR.yellow]
      : ["Focused", STATE_COLOR.green];
    $("glance-label").textContent = g[0];
    $("glance-dot").style.background = g[1]; $("glance-dot").style.color = g[1];
  }
  const tags = [S.paper && "NOTES MODE", timer.paused && "PAUSED", settings.alert === "off" && "SILENT", S.demo && "DEMO"].filter(Boolean);
  $("tags").innerHTML = ""; tags.forEach(t => { const sp = document.createElement("span"); sp.textContent = t; $("tags").appendChild(sp); });
  const ring = $("ring"), len = 2 * Math.PI * 42;
  ring.style.strokeDasharray = len; ring.style.strokeDashoffset = len * (1 - timer.progress);
  ring.style.stroke = timer.mode === "break" ? "var(--st-blue)" : "var(--st-green)";
  $("t-left").textContent = fmtClock(timer.remaining);
  $("t-mode").textContent = timer.mode === "break" ? "BREAK" : "FOCUS";
  $("n-focus").textContent = stats.presentTime > 0 ? `${Math.round(stats.focusScore)}%` : "–";
  $("n-posture").textContent = stats.total - stats.posture.unknown > 0 ? `${Math.round(stats.postureScore)}%` : "–";
  $("n-distr").textContent = stats.distractions;
  $("n-total").textContent = fmtClock(stats.total);
}

function drawOverlay() {
  if (video.videoWidth && (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight)) {
    canvas.width = video.videoWidth; canvas.height = video.videoHeight;      // camera resolution changed
  }
  ctx2d.clearRect(0, 0, canvas.width, canvas.height);
  if (!settings.showPoints || !vision) return;
  const w = canvas.width, h = canvas.height;
  const dot = (p, r, c) => { ctx2d.beginPath(); ctx2d.arc(p.x * w, p.y * h, r, 0, 7); ctx2d.fillStyle = c; ctx2d.fill(); };
  const lm = vision.poseLms;
  if (lm) {
    const ls = lm[C.L_SHOULDER], rs = lm[C.R_SHOULDER], ok = S.a && S.a.posture !== "unknown";
    ctx2d.strokeStyle = ok ? "rgba(46,204,113,.9)" : "rgba(241,196,15,.9)"; ctx2d.lineWidth = Math.max(3, w / 250);
    ctx2d.beginPath(); ctx2d.moveTo(ls.x * w, ls.y * h); ctx2d.lineTo(rs.x * w, rs.y * h); ctx2d.stroke();
    ctx2d.beginPath(); ctx2d.moveTo((ls.x + rs.x) / 2 * w, (ls.y + rs.y) / 2 * h); ctx2d.lineTo(lm[C.NOSE].x * w, lm[C.NOSE].y * h); ctx2d.stroke();
    [ls, rs].forEach(p => dot(p, w / 120, "#2ecc71"));
  }
  if (vision.faceLms) for (const i of [C.FACE_NOSE_TIP, C.FACE_TOP, C.FACE_CHIN, C.FACE_LEFT, C.FACE_RIGHT]) dot(vision.faceLms[i], w / 180, "#ffffff");
  ctx2d.strokeStyle = "#e74c3c"; ctx2d.lineWidth = Math.max(3, w / 250);
  for (const b of vision.phoneBoxes) ctx2d.strokeRect(b.originX, b.originY, b.width, b.height);
}

function endSession() {
  if (!S) return;
  const st = S.stats, t = S.timer;
  stopMedia(); hideBanner(); centerMsg(null);
  const done = S; S = null;
  if (st.total < 10) { show("home"); toast("Session was too short to save"); return; }
  const session = {
    start: localIso(done.startedAt), duration_s: Math.round(st.total), focus_score: +st.focusScore.toFixed(1),
    posture_score: +st.postureScore.toFixed(1), distractions: st.distractions, blocks_completed: t.blocksDone,
    auto_pauses: st.autoPauses, away_paused_s: Math.round(st.awayPaused), focused_s: Math.round(st.attention.focused),
    attention_s: Object.fromEntries(Object.entries(st.attention).map(([k, v]) => [k, Math.round(v)])),
    posture_s: Object.fromEntries(Object.entries(st.posture).map(([k, v]) => [k, Math.round(v)])),
    nudges: st.nudges, sensitivity: settings.sensitivity, demo: done.demo,
    timeline: { a: done.log.a.join(""), p: done.log.p.join("") },
  };
  store.addSession(session);
  renderSummary(session);
  show("summary");
}

$("start").addEventListener("click", startSession);
$("c-end").addEventListener("click", endSession);
$("loading-cancel").addEventListener("click", () => {
  if (S) S.cancelled = true;          // startSession sees this when loading finishes and stops the camera
  if (S?.running) { stopMedia(); S = null; }
  $("loading").hidden = true; show("home");
});
$("c-calib").addEventListener("click", () => { if (S?.running) { hideBanner(); startCalibration(performance.now() / 1000 - S.t0); } });
$("c-pause").addEventListener("click", () => {
  if (!S) return; S.timer.paused = !S.timer.paused;
  $("c-pause").querySelector("span").textContent = S.timer.paused ? "Resume" : "Pause";
});
$("c-cam").addEventListener("click", () => {
  if (!S) return;
  S.showCam = !S.showCam;
  // a peek at the camera hides itself again after 20 s (only when the glance view is the default)
  S.camUntil = S.showCam && settings.hideCamera ? performance.now() + 20000 : 0;
  $("c-cam").setAttribute("aria-pressed", String(S.showCam));
});
$("c-paper").addEventListener("click", () => {
  if (!S) return; S.paper = !S.paper; $("c-paper").setAttribute("aria-pressed", String(S.paper));
  toast(S.paper ? "Notes mode: looking down at your notes counts as focused" : "Notes mode off");
});
document.addEventListener("visibilitychange", async () => {
  if (!S?.running || document.visibilityState !== "visible") return;
  S.tPrev = null;                                    // don't count the time the app was in the background
  if (S.stream?.getVideoTracks().every(t => t.readyState === "ended")) {
    try { S.stream = await openCamera(); video.srcObject = S.stream; await video.play(); } catch (e) { toast(cameraErrorText(e), 6000); }
  }
  acquireWakeLock();
});

// ---------------------------------------------------------------------------------------------
// summary
// ---------------------------------------------------------------------------------------------
function timelineSvg(codes, names, colors, host) {
  const n = codes.length, svg = svgEl("svg", { viewBox: `0 0 ${Math.max(1, n)} 1`, preserveAspectRatio: "none", role: "img" }, host);
  let i = 0;
  while (i < n) {
    let j = i; while (j < n && codes[j] === codes[i]) j++;
    svgEl("rect", { x: i, y: 0, width: j - i, height: 1, fill: colors[names[codes[i]]] || "#999" }, svg);
    i = j;
  }
  return svg;
}
function renderSummary(s) {
  $("s-focus").textContent = `${Math.round(s.focus_score)}%`;
  $("s-posture").textContent = `${Math.round(s.posture_score)}%`;
  $("s-len").textContent = fmtDur(s.duration_s);
  $("s-distr").textContent = s.distractions;
  $("s-blocks").textContent = s.blocks_completed;
  $("s-pauses").textContent = s.auto_pauses;
  const tl = $("s-timeline"); tl.innerHTML = "";
  for (const [label, codes, names, colors] of [["Attention", s.timeline.a, store.ATT_NAME, ATT_COLOR], ["Posture", s.timeline.p, store.POS_NAME, POS_COLOR]]) {
    const row = document.createElement("div"); row.className = "tl-row";
    const l = document.createElement("span"); l.textContent = label; row.appendChild(l);
    timelineSvg(codes, names, colors, row); tl.appendChild(row);
  }
  const used = new Set([...s.timeline.a].map(c => store.ATT_NAME[c]));
  const usedP = new Set([...s.timeline.p].map(c => store.POS_NAME[c]));
  $("s-legend").innerHTML = "";
  for (const [k, c] of [...Object.entries(ATT_COLOR).filter(([k]) => used.has(k)), ...Object.entries(POS_COLOR).filter(([k]) => usedP.has(k) && !["good", "unknown"].includes(k))]) {
    const sp = document.createElement("span"); const i = document.createElement("i"); i.style.background = c;
    sp.append(i, (C.LABEL[k] || "Paused").replace("Posture: --", "Unknown")); $("s-legend").appendChild(sp);
  }
  renderBars($("s-nudges"), s.nudges);
  $("s-nudges-card").hidden = !Object.keys(s.nudges).length;
}
function renderBars(host, counts) {
  host.innerHTML = ""; host.className = "bars";
  const items = Object.entries(counts).sort((a, b) => b[1] - a[1]), max = Math.max(1, ...items.map(x => x[1]));
  for (const [k, v] of items) {
    const row = document.createElement("div"); row.className = "bar-row";
    const name = document.createElement("span"); name.textContent = NUDGE_NAME[k] || k;
    const track = document.createElement("div"); track.className = "track";
    const fill = document.createElement("div"); fill.className = "fill"; fill.style.width = `${(100 * v) / max}%`; track.appendChild(fill);
    const val = document.createElement("b"); val.textContent = v;
    row.append(name, track, val); host.appendChild(row);
  }
}
$("s-done").addEventListener("click", () => show("home"));

// ---------------------------------------------------------------------------------------------
// history
// ---------------------------------------------------------------------------------------------
function renderHistory() {
  const host = $("history-main"), ss = store.loadSessions();
  host.innerHTML = "";
  if (!ss.length) {
    host.innerHTML = `<div class="card empty"><h3>No sessions yet</h3><p>Finish a focus session and your progress shows up here.</p></div>`;
    return;
  }
  const total = ss.reduce((a, s) => a + s.focused_s, 0), st = streakOf(ss);
  const week = new Date(); week.setDate(week.getDate() - 6);
  const weekS = ss.filter(s => s.start.slice(0, 10) >= dayKey(week)).reduce((a, s) => a + s.focused_s, 0);
  const kp = document.createElement("div"); kp.className = "kpis";
  kp.innerHTML = `
    <div class="card"><span class="k">Focused time</span><strong>${fmtDur(total)}</strong><span class="note">${fmtDur(weekS)} this week</span></div>
    <div class="card"><span class="k">Average focus</span><strong>${Math.round(avgFocus(ss))}%</strong><span class="note">of time at your desk</span></div>
    <div class="card"><span class="k">Study streak</span><strong>${st} day${st === 1 ? "" : "s"}</strong><span class="note">${st ? "Keep it going" : "Study today to start one"}</span></div>
    <div class="card"><span class="k">Sessions</span><strong>${ss.length}</strong><span class="note">${ss.reduce((a, s) => a + s.blocks_completed, 0)} focus blocks done</span></div>`;
  host.appendChild(kp);

  // focused minutes per day, last 7 days
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i); const k = dayKey(d);
    days.push({ label: d.toLocaleDateString(undefined, { weekday: "short" }), v: ss.filter(s => s.start.startsWith(k)).reduce((a, s) => a + s.focused_s, 0) / 60 });
  }
  const card = document.createElement("div"); card.className = "card chart";
  card.innerHTML = `<h3>Focused minutes, last 7 days</h3>`;
  const W = 340, H = 170, m = { t: 18, b: 22, l: 30, r: 4 }, iw = W - m.l - m.r, ih = H - m.t - m.b;
  const maxV = Math.max(...days.map(d => d.v)), top = maxV <= 10 ? 10 : maxV <= 30 ? 30 : maxV <= 60 ? 60 : Math.ceil(maxV / 60) * 60;
  const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Focused minutes per day, last 7 days" }, card);
  for (let i = 0; i <= 2; i++) {
    const v = top * i / 2, y = m.t + ih - (v / top) * ih;
    svgEl("line", { x1: m.l, x2: W - m.r, y1: y, y2: y, class: "grid" }, svg);
    svgEl("text", { x: m.l - 6, y: y + 4, "text-anchor": "end", class: "tick" }, svg).textContent = Math.round(v);
  }
  const band = iw / 7, bw = Math.min(24, band * 0.6), best = days.reduce((bi, d, i) => (d.v > days[bi].v ? i : bi), 0);
  days.forEach((d, i) => {
    const x = m.l + band * i + (band - bw) / 2, hh = (d.v / top) * ih, y = m.t + ih - hh;
    if (hh > 0) svgEl("path", { d: `M${x},${y + hh}V${y + Math.min(4, hh)}Q${x},${y} ${x + 4},${y}H${x + bw - 4}Q${x + bw},${y} ${x + bw},${y + Math.min(4, hh)}V${y + hh}Z`, class: "col" }, svg);
    if (i === best && d.v > 0) svgEl("text", { x: x + bw / 2, y: y - 5, "text-anchor": "middle", class: "val" }, svg).textContent = `${Math.round(d.v)}`;
    svgEl("text", { x: x + bw / 2, y: H - 6, "text-anchor": "middle", class: "tick" }, svg).textContent = d.label;
  });
  host.appendChild(card);

  const nudges = {};
  ss.forEach(s => Object.entries(s.nudges || {}).forEach(([k, v]) => { nudges[k] = (nudges[k] || 0) + v; }));
  if (Object.keys(nudges).length) {
    const nc = document.createElement("div"); nc.className = "card"; nc.innerHTML = `<h3>What pulled you away</h3>`;
    const b = document.createElement("div"); nc.appendChild(b); renderBars(b, nudges); host.appendChild(nc);
  }

  const list = document.createElement("div"); list.className = "card"; list.innerHTML = `<h3>Sessions</h3>`;
  for (const s of ss.slice().reverse().slice(0, 50)) {
    const d = new Date(s.start), row = document.createElement("div"); row.className = "sess";
    const when = document.createElement("span"); when.className = "when";
    when.textContent = d.toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
    const f = document.createElement("span"); f.className = "v"; f.innerHTML = `${Math.round(s.focus_score)}%<small>focus</small>`;
    const p = document.createElement("span"); p.className = "v"; p.innerHTML = `${Math.round(s.posture_score)}%<small>posture</small>`;
    const meta = document.createElement("span"); meta.className = "meta";
    meta.textContent = `${fmtDur(s.duration_s)} · ${s.distractions} distraction${s.distractions === 1 ? "" : "s"}${s.demo ? " · demo" : ""}`;
    row.append(when, f, p, meta); list.appendChild(row);
  }
  host.appendChild(list);
}

// ---------------------------------------------------------------------------------------------
// start-up
// ---------------------------------------------------------------------------------------------
if ("serviceWorker" in navigator && location.protocol === "https:") {
  navigator.serviceWorker.register("sw.js").catch(e => console.warn("offline cache unavailable", e));
}
if (settings.onboarded) show("home");
else { show("welcome"); showWelcomePage(0); }
if (location.hash === "#test") {                                 // automated UI checks only
  window.__fc = {
    show, renderSummary, showWelcomePage,
    calibState: () => S && { state: S.calib.state, now: +(performance.now() / 1000 - S.t0).toFixed(2), t0: S.calib.t0, running: S.running },
    fakeCalibrated: () => { S.baseline = { neck_ratio: 0.6, shoulder_tilt: 0, face_width: 200, yaw: 0, pitch_ratio: 0.5 }; S.calib.state = "done"; centerMsg(null); },
  };
}
