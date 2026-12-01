// Settings and session history, kept only on this phone (localStorage).
const SETTINGS_KEY = "fc.settings.v1", SESSIONS_KEY = "fc.sessions.v1";

export const DEFAULTS = {
  focusMin: 25, breakMin: 5, sensitivity: "normal", alert: "voice", autoPause: true, awayPauseMin: 2,
  phoneDetection: true, showPoints: true, hideCamera: true, demo: false, onboarded: false,
  voiceAccent: "us", voiceGender: "any", voiceStyle: "calm", voiceName: "",
};
const LIMITS = { focusMin: [1, 180], breakMin: [1, 60], awayPauseMin: [1, 30] };
const ENUMS = {
  sensitivity: ["relaxed", "normal", "strict"], alert: ["voice", "chime", "off"],
  voiceAccent: ["us", "ny", "gb", "ie", "ng", "au", "za", "in"], voiceGender: ["any", "woman", "man"],
  voiceStyle: ["calm", "hype", "strict", "local"],
};
const FREE_TEXT = new Set(["voiceName"]);   // a device voice name, or "" for automatic

function read(key, fallback) {
  try { const v = JSON.parse(localStorage.getItem(key)); return v ?? fallback; } catch { return fallback; }
}
function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
}

export function loadSettings() {
  const raw = read(SETTINGS_KEY, {}), s = { ...DEFAULTS };
  if (raw.alert === undefined && raw.sounds === false) raw.alert = "off";      // v1 "Sounds" switch
  for (const k in DEFAULTS) {
    const d = DEFAULTS[k], v = raw[k];
    if (v === undefined) continue;
    if (typeof d === "boolean") s[k] = !!v;
    else if (typeof d === "number") { const n = Math.round(Number(v)); if (Number.isFinite(n)) s[k] = Math.min(LIMITS[k][1], Math.max(LIMITS[k][0], n)); }
    else if (ENUMS[k]?.includes(v)) s[k] = v;
    else if (FREE_TEXT.has(k) && typeof v === "string" && v.length < 200) s[k] = v;
  }
  return s;
}
export const saveSettings = s => write(SETTINGS_KEY, s);

export const loadSessions = () => read(SESSIONS_KEY, []);
export function addSession(session) {
  const all = loadSessions();
  all.push(session);
  if (!write(SESSIONS_KEY, all)) {                // storage full: drop the per-second timelines of old sessions
    for (const s of all.slice(0, -1)) delete s.timeline;
    write(SESSIONS_KEY, all);
  }
}
export function deleteAllSessions() { try { localStorage.removeItem(SESSIONS_KEY); } catch { /* ignore */ } }

// Per-second timeline codes (1 char per second keeps a long session small).
export const ATT_CODE = { focused: "f", looking_away: "l", phone: "p", drowsy: "d", away: "a", paused: "z" };
export const POS_CODE = { good: "g", slouching: "s", leaning: "n", too_close: "c", unknown: "u" };
const invert = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [v, k]));
export const ATT_NAME = invert(ATT_CODE), POS_NAME = invert(POS_CODE);

export function sessionsCsv(sessions) {
  const cols = ["start", "duration_s", "focus_score", "posture_score", "distractions", "blocks_completed",
                "auto_pauses", "focused_s", "nudges", "sensitivity"];
  const esc = v => { const s = String(v ?? ""); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const rows = sessions.map(s => [s.start, s.duration_s, s.focus_score, s.posture_score, s.distractions,
    s.blocks_completed, s.auto_pauses, s.focused_s, Object.entries(s.nudges || {}).map(([k, v]) => `${k}:${v}`).join(" "),
    s.sensitivity].map(esc).join(","));
  return [cols.join(","), ...rows].join("\n") + "\n";
}

export function timelineCsv(sessions) {
  const lines = ["session_start,t,attention,posture"];
  for (const s of sessions) {
    const a = s.timeline?.a || "", p = s.timeline?.p || "";
    for (let i = 0; i < a.length; i++) lines.push(`${s.start},${i},${ATT_NAME[a[i]] ?? ""},${POS_NAME[p[i]] ?? ""}`);
  }
  return lines.join("\n") + "\n";
}
