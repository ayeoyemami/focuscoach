// Spoken nudges: what is said, and a woman's or man's voice to say it (from the voices this
// device has: Apple voices on iPhone, Microsoft voices on Windows/Edge, Google on Android).

// Several lines per event so it doesn't sound like a broken record.
const LINES = {
  calibrate: ["Look at your laptop or notes, not the phone, and sit up straight."],
  calibrated: ["All set. Focus on your work, I'll speak up if you drift."],
  failed: ["I can't see you. Turn the phone so it can see your face and shoulders."],
  // computer set-up: the webcam is on the screen you look at
  calibrate_desktop: ["Look at your screen and sit up straight."],
  calibrated_desktop: ["All set. I'll let you know if you drift."],
  failed_desktop: ["I can't see you. Make sure your face and shoulders are in view of the webcam."],
  slouching: ["Sit up tall.", "Straighten your back."],
  too_close: ["Lean back a little."],
  leaning: ["You're leaning to one side."],
  looking_away: ["Eyes back on your work.", "Back to your work."],
  phone: ["Put the phone down."],
  drowsy: ["Getting sleepy? Take a quick stretch."],
  welcome_back: ["Welcome back."],
  welcome_back_break: ["Welcome back. Break's over, back to your work."],
  break_start: ["Nice work. Take a {b} break."],
  break_end: ["Break's over. Back to your work."],
  preview: ["Hi! This is how I'll sound."],
};

const last = {};
export function phrase(event, vars = {}) {
  let opts = LINES[event];
  if (!opts) return null;
  if (opts.length > 1) opts = opts.filter(o => o !== last[event]);      // don't repeat the same line twice in a row
  const line = opts[Math.floor(Math.random() * opts.length)];
  last[event] = line;
  return line.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? "");
}

// The Web Speech API doesn't say whether a voice is a woman or a man, so recognise common
// Apple, Google and Microsoft voice names.
const WOMEN = new Set(("samantha allison ava susan zoe nicky joelle noelle kate serena martha stephanie moira karen catherine " +
  "tessa veena fiona victoria kathy vicki isha sangeeta lekha zira hazel jenny aria sonia libby mia emily ezinne natasha " +
  "leah clara linda heera neerja nancy michelle elizabeth maisie olivia molly ashley cora monica amber jane emma anna " +
  "luna sara nova ellie evie freya imogen joanna kendra kimberly salli ivy ruth nicole").split(" "));
const MEN = new Set(("alex aaron fred daniel arthur oliver gordon lee rishi tom evan nathan ralph junior david mark george " +
  "guy ryan thomas connor abeo william liam christopher eric roger steffan andrew brian davis jason tony prabhat ravi neil " +
  "luke mitchell james jacob ethan noah elliot alfie hamish ken kevin matthew joey justin stephen russell").split(" "));
const NOVELTY = new Set(("albert bahh bells boing bubbles cellos jester organ superstar trinoids whisper wobble zarvox " +
  "deranged hysterical eddy flo grandma grandpa reed rocko sandy shelley").split(" "));

const firstName = v => v.name.replace(/^(microsoft|google|apple)\s+/i, "").split(/[\s(-]/)[0].toLowerCase();
const lang = v => (v.lang || "").replace("_", "-").toLowerCase();

export function voiceGender(v) {
  const n = v.name.toLowerCase();
  if (/\bfemale\b/.test(n)) return "woman";
  if (/\bmale\b/.test(n)) return "man";
  const f = firstName(v);
  return WOMEN.has(f) ? "woman" : MEN.has(f) ? "man" : null;
}

/** English voices worth using, best first: natural/enhanced voices, then US, UK, other English. */
export function englishVoices(all) {
  const score = v => (/natural|enhanced|premium|neural/i.test(v.name) ? 0 : 10)
    + (lang(v).startsWith("en-us") ? 0 : lang(v).startsWith("en-gb") ? 1 : 2) + (v.default ? -0.5 : 0);
  return all.filter(v => lang(v).startsWith("en") && !NOVELTY.has(firstName(v)) && !/bad news|good news|pipe organ/i.test(v.name))
    .sort((a, b) => score(a) - score(b) || a.name.localeCompare(b.name));
}

/** Best voice for "woman" or "man". exact=false means the device has none of that gender. */
export function pickVoice(all, gender = "woman") {
  const en = englishVoices(all);
  const match = en.find(v => voiceGender(v) === gender);
  return match ? { voice: match, exact: true } : { voice: en[0] || null, exact: false };
}

export const voiceLabel = v => v.name.replace(/^(Microsoft|Google|Apple)\s+/, "").replace(/\s*-\s*English.*$/, "");
