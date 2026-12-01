// Focus Coach core logic: a direct port of focuscoach/metrics.py (same thresholds,
// same state machine) so the phone and the desktop app behave identically.
// No DOM or MediaPipe here, so it runs (and is unit-tested) in Node too.

export const NOSE = 0, L_SHOULDER = 11, R_SHOULDER = 12;
export const FACE_NOSE_TIP = 1, FACE_LEFT = 234, FACE_RIGHT = 454, FACE_TOP = 10, FACE_CHIN = 152;

export const ATTENTION_STATES = ["focused", "looking_away", "phone", "drowsy", "away"];
export const POSTURE_STATES = ["good", "slouching", "leaning", "too_close", "unknown"];

export const MESSAGES = {
  looking_away: "Eyes back on your work?",
  phone: "Phone spotted - park it for now",
  drowsy: "Getting sleepy? Stand up and stretch",
  away: "Stepped away? Your session pauses if you're gone a while",
  slouching: "Sit up tall - you're slouching",
  leaning: "You're leaning to one side",
  too_close: "Scoot back a little from the screen",
};

export const LABEL = {
  focused: "Focused", looking_away: "Looking away", phone: "Phone", drowsy: "Drowsy", away: "Away",
  good: "Good posture", slouching: "Slouching", leaning: "Leaning", too_close: "Too close", unknown: "Posture: --",
};

const DEG = 180 / Math.PI;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function defaultThresholds() {
  return {
    slouch_drop: 0.18, tilt_deg: 9.0, too_close: 1.30, yaw_deg: 28.0, pitch_down_deg: 22.0,
    pitch_up_deg: 25.0, eyes_closed: 0.55,
    posture_hold: 4.0, look_away_hold: 3.0, phone_hold: 1.5, drowsy_hold: 2.5, away_hold: 4.0,
    nudge_cooldown: 20.0,
  };
}

export const SENSITIVITY = { relaxed: 1.35, normal: 1.0, strict: 0.75 };

export function thresholdsFor(sensitivity) {
  const f = SENSITIVITY[sensitivity] ?? 1.0, t = defaultThresholds();
  t.slouch_drop *= f; t.tilt_deg *= f; t.too_close = 1 + (t.too_close - 1) * f;
  t.yaw_deg *= f; t.pitch_down_deg *= f; t.pitch_up_deg *= f;
  return t;
}

// ---- geometry ----------------------------------------------------------------------------

/** Returns [neckRatio, shoulderTiltDeg] or [null, null] if the shoulders aren't reliable. */
export function poseMetrics(lms, w, h, minVis = 0.5) {
  const ls = lms[L_SHOULDER], rs = lms[R_SHOULDER], nose = lms[NOSE];
  const vis = p => p.visibility ?? 1.0;
  if (vis(ls) < minVis || vis(rs) < minVis || vis(nose) < minVis) return [null, null];
  if (![ls, rs, nose].every(p => p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1)) return [null, null];
  const lx = ls.x * w, ly = ls.y * h, rx = rs.x * w, ry = rs.y * h, ny = nose.y * h;
  const width = Math.hypot(lx - rx, ly - ry);
  if (width < 1e-6) return [null, null];
  const neck = ((ly + ry) / 2 - ny) / width;
  if (neck <= 0) return [null, null];
  const tilt = Math.atan2(ry - ly, Math.abs(lx - rx)) * DEG * (lx > rx ? 1 : -1);
  return [neck, tilt];
}

/** Returns [faceWidthPx, yawDeg, pitchRatio]. */
export function faceMetrics(lms, w, h) {
  const nose = lms[FACE_NOSE_TIP], left = lms[FACE_LEFT], right = lms[FACE_RIGHT];
  const top = lms[FACE_TOP], chin = lms[FACE_CHIN];
  const lx = left.x * w, ly = left.y * h, rx = right.x * w, ry = right.y * h;
  const nx = nose.x * w, ny = nose.y * h, ty = top.y * h, cy = chin.y * h;
  const width = Math.hypot(rx - lx, ry - ly), span = rx - lx;
  if (Math.abs(span) < 1e-6 || Math.abs(cy - ty) < 1e-6) return [width, null, null];
  const r = (nx - lx) / span;
  const yaw = Math.asin(clamp((r - 0.5) * 2, -1, 1)) * DEG;
  return [width, yaw, (ny - ty) / (cy - ty)];
}

export function pitchFromRatio(ratio, baseRatio) {
  return Math.asin(clamp((ratio - baseRatio) * 2.2, -1, 1)) * DEG;
}

export class EMA {
  constructor(alpha = 0.3) { this.alpha = alpha; this.v = null; }
  push(x) {
    if (x == null) return this.v;
    this.v = this.v == null ? x : this.alpha * x + (1 - this.alpha) * this.v;
    return this.v;
  }
  reset() { this.v = null; }
}

export function emptySignals() {
  return { present: false, face: false, shoulders: false, neck_ratio: null, shoulder_tilt: null,
           face_width: null, yaw: null, pitch: null, pitch_ratio: null, eyes_closed: null, phone: false };
}

// ---- state machine -----------------------------------------------------------------------

export class Debouncer {
  constructor(hold) { this.hold = hold; this.since = null; this.active = false; }
  update(cond, now) {
    if (cond) {
      if (this.since == null) this.since = now;
      this.active = now - this.since >= this.hold;
    } else { this.since = null; this.active = false; }
    return this.active;
  }
}

export class Assessor {
  constructor(th = defaultThresholds()) {
    this.th = th;
    this.deb = {
      away: new Debouncer(th.away_hold), phone: new Debouncer(th.phone_hold),
      drowsy: new Debouncer(th.drowsy_hold), looking_away: new Debouncer(th.look_away_hold),
      slouching: new Debouncer(th.posture_hold), leaning: new Debouncer(th.posture_hold),
      too_close: new Debouncer(th.posture_hold),
    };
    this.lastNudge = {};
    this.prevAttention = "focused";
    this.prevPosture = "good";
    this.paperMode = false;
  }

  rawConditions(s, b) {
    const t = this.th, c = {};
    for (const k in this.deb) c[k] = false;
    c.away = !s.present;
    if (!s.present) return c;
    c.phone = s.phone;
    if (s.eyes_closed != null) c.drowsy = s.eyes_closed > t.eyes_closed;
    if (s.yaw != null) {
      const turned = Math.abs(s.yaw - b.yaw) > t.yaw_deg;
      const down = s.pitch != null && s.pitch > t.pitch_down_deg && !this.paperMode;
      const up = s.pitch != null && -s.pitch > t.pitch_up_deg;
      c.looking_away = turned || down || up;
    } else if (!s.face) c.looking_away = true;
    if (s.neck_ratio != null && b.neck_ratio > 0) c.slouching = s.neck_ratio < b.neck_ratio * (1 - t.slouch_drop);
    if (s.shoulder_tilt != null) c.leaning = Math.abs(s.shoulder_tilt - b.shoulder_tilt) > t.tilt_deg;
    if (s.face_width != null && b.face_width > 0) c.too_close = s.face_width > b.face_width * t.too_close;
    return c;
  }

  update(s, b, now) {
    const raw = this.rawConditions(s, b), act = {};
    for (const k in this.deb) act[k] = this.deb[k].update(raw[k], now);
    let attention = "focused";
    for (const k of ["away", "phone", "drowsy", "looking_away"]) if (act[k]) { attention = k; break; }
    if (!s.present && !act.away) attention = this.prevAttention;   // brief tracking loss: no flicker
    let posture;
    if (!s.present || (s.neck_ratio == null && s.face_width == null)) posture = "unknown";
    else {
      posture = "good";
      for (const k of ["slouching", "too_close", "leaning"]) if (act[k]) { posture = k; break; }
    }
    const a = { attention, posture, nudge: null, nudge_key: null };
    for (const [key, prev] of [[attention, this.prevAttention], [posture, this.prevPosture]]) {
      if (key in MESSAGES && key !== prev && now - (this.lastNudge[key] ?? -1e9) >= this.th.nudge_cooldown) {
        this.lastNudge[key] = now;
        a.nudge = MESSAGES[key]; a.nudge_key = key;
        break;
      }
    }
    this.prevAttention = attention; this.prevPosture = posture;
    return a;
  }
}

// ---- timer, stats, away-pause --------------------------------------------------------------

export class FocusTimer {
  constructor(focusGoal = 25 * 60, breakLen = 5 * 60) {
    this.focusGoal = focusGoal; this.breakLen = breakLen;
    this.mode = "focus"; this.focused = 0; this.breakLeft = 0; this.blocksDone = 0; this.paused = false;
  }
  tick(dt, attention) {
    if (this.paused) return null;
    if (this.mode === "focus") {
      if (attention === "focused") this.focused += dt;
      if (this.focused >= this.focusGoal) {
        this.mode = "break"; this.breakLeft = this.breakLen; this.blocksDone += 1; this.focused = 0;
        return "break_start";
      }
    } else {
      this.breakLeft -= dt;
      if (this.breakLeft <= 0) { this.mode = "focus"; this.breakLeft = 0; return "break_end"; }
    }
    return null;
  }
  get progress() {
    return this.mode === "focus" ? Math.min(1, this.focused / this.focusGoal)
                                 : 1 - Math.max(0, this.breakLeft) / this.breakLen;
  }
  get remaining() { return this.mode === "break" ? this.breakLeft : this.focusGoal - this.focused; }
}

export class AwayMonitor {
  constructor(after = 120, enabled = true) {
    this.after = after; this.enabled = enabled; this.awaySince = null; this.paused = false; this.lastAway = 0;
  }
  update(attention, now) {
    if (attention === "away") {
      if (this.awaySince == null) this.awaySince = now;
      if (this.enabled && !this.paused && now - this.awaySince >= this.after) { this.paused = true; return "auto_pause"; }
      return null;
    }
    let ev = null;
    if (this.paused) { this.paused = false; this.lastAway = now - (this.awaySince ?? now); ev = "welcome_back"; }
    this.awaySince = null;
    return ev;
  }
}

export class SessionStats {
  constructor() {
    this.total = 0;
    this.attention = Object.fromEntries(ATTENTION_STATES.map(k => [k, 0]));
    this.posture = Object.fromEntries(POSTURE_STATES.map(k => [k, 0]));
    this.nudges = {}; this.distractions = 0; this.autoPauses = 0; this.awayPaused = 0;
  }
  add(dt, a, prevAttention, counting = true) {
    if (!counting) return;
    this.total += dt;
    this.attention[a.attention] += dt;
    this.posture[a.posture] += dt;
    const distr = s => s === "looking_away" || s === "phone";
    if (distr(a.attention) && !distr(prevAttention)) this.distractions += 1;
    if (a.nudge_key) this.nudges[a.nudge_key] = (this.nudges[a.nudge_key] ?? 0) + 1;
  }
  get presentTime() { return this.total - this.attention.away; }
  get focusScore() { const p = this.presentTime; return p > 0 ? 100 * this.attention.focused / p : 0; }
  get postureScore() {
    const known = POSTURE_STATES.filter(k => k !== "unknown").reduce((s, k) => s + this.posture[k], 0);
    return known > 0 ? 100 * this.posture.good / known : 0;
  }
}

// ---- calibration -------------------------------------------------------------------------

export const CALIB_COUNTDOWN = 3.0, CALIB_SAMPLE = 2.0;

const median = xs => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

export class Calibrator {
  constructor(countdown = CALIB_COUNTDOWN) { this.state = "idle"; this.t0 = 0; this.countdown = countdown; this.samples = []; }
  start(now) { this.state = "countdown"; this.t0 = now; this.samples = []; }
  message(now) {
    if (this.state === "countdown") return `Hold your best posture... ${Math.ceil(this.countdown - (now - this.t0))}`;
    if (this.state === "sampling") return "Calibrating... hold still";
    return null;
  }
  /** Returns a baseline when calibration completes, "failed" if the user wasn't visible, else null. */
  update(s, now) {
    if (this.state === "countdown" && now - this.t0 >= this.countdown) { this.state = "sampling"; this.t0 = now; }
    else if (this.state === "sampling") {
      if (s.face) this.samples.push({ ...s });
      if (now - this.t0 >= CALIB_SAMPLE) {
        if (this.samples.length < 5) { this.state = "idle"; return "failed"; }
        const med = k => median(this.samples.map(x => x[k]).filter(v => v != null));
        this.state = "done";
        return { neck_ratio: med("neck_ratio"), shoulder_tilt: med("shoulder_tilt"),
                 face_width: med("face_width"), yaw: med("yaw"), pitch_ratio: med("pitch_ratio") };
      }
    }
    return null;
  }
}

/** Light colour for the state (same mapping as the desktop tray / Pico light). */
export function lightState(attention, posture, timerMode) {
  if (timerMode === "break") return "break";
  if (attention === "away") return "off";
  if (attention === "phone") return "red";
  if (attention !== "focused" || !["good", "unknown"].includes(posture)) return "yellow";
  return "green";
}
