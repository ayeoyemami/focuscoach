// Spoken nudges: who speaks (accent + woman/man, from the voices this device has) and how they
// talk (a phrase style). Voices come from the browser's speech engine, so the choice depends on
// the device: iPhones list Apple voices, Windows/Edge lists Microsoft voices, and so on.

export const ACCENTS = [
  { id: "us", label: "American", langs: ["en-us"] },
  { id: "ny", label: "New York", langs: ["en-us"], note: "Uses an American voice with New York phrasing." },
  { id: "gb", label: "British", langs: ["en-gb"] },
  { id: "ie", label: "Irish", langs: ["en-ie"] },
  { id: "ng", label: "Nigerian", langs: ["en-ng"] },
  { id: "au", label: "Australian", langs: ["en-au"] },
  { id: "za", label: "South African", langs: ["en-za"] },
  { id: "in", label: "Indian", langs: ["en-in"] },
];

export const STYLES = [
  { id: "calm", label: "Calm", help: "Friendly and to the point." },
  { id: "hype", label: "Hype", help: "Your loud best friend: “Ayooo, face your work!”" },
  { id: "strict", label: "Strict", help: "Short, coach-on-the-sideline orders." },
  { id: "local", label: "Local slang", help: "Phrases that match the accent." },
];

// ---- phrase packs: several variants per event so it doesn't repeat itself -----------------
const CALM = {
  calibrate: ["Look at your laptop or notes, not the phone, and sit up straight."],
  calibrated: ["All set. Focus on your work, I'll speak up if you drift."],
  failed: ["I can't see you. Turn the phone so it can see your face and shoulders."],
  slouching: ["Sit up tall.", "Straighten your back."], too_close: ["Lean back a little."],
  leaning: ["You're leaning to one side."], looking_away: ["Eyes back on your work.", "Back to your work."],
  phone: ["Put the phone down."], drowsy: ["Getting sleepy? Take a quick stretch."],
  welcome_back: ["Welcome back."], welcome_back_break: ["Welcome back. Break's over, back to your work."],
  break_start: ["Nice work. Take a {b} break."], break_end: ["Break's over. Back to your work."],
  preview: ["Hi! This is how I'll sound."],
};
const HYPE = {
  calibrate: ["Aight, look at your work, not me, and sit up straight."],
  calibrated: ["Let's gooo! Lock in, I got you."],
  failed: ["Yo, I can't see you! Turn the phone toward you."],
  slouching: ["Ayooo, sit up! Posture check!", "Yo, back straight, come on!"],
  too_close: ["Whoa, back up a little!"], leaning: ["Yo, you're leaning. Straighten up!"],
  looking_away: ["Ayooo, face your work!", "Eyes on the prize, let's go!"],
  phone: ["Ayo, put the phone down! You got this."], drowsy: ["Wake up, wake up! Quick stretch!"],
  welcome_back: ["Ayy, you're back! Let's get it."], welcome_back_break: ["You're back! Break's over, lock back in!"],
  break_start: ["Yesss! You earned it. Take a {b} break."], break_end: ["Break's over, let's lock back in!"],
  preview: ["Ayooo! Let's get this work done!"],
};
const STRICT = {
  calibrate: ["Eyes on your work. Sit up straight. Hold it."], calibrated: ["Ready. Work."],
  failed: ["Can't see you. Fix the phone."],
  slouching: ["Posture. Now.", "Sit up."], too_close: ["Back up."], leaning: ["Straighten up."],
  looking_away: ["Eyes on your work.", "Focus."], phone: ["Phone down. Now."], drowsy: ["Stand up. Stretch."],
  welcome_back: ["Back to work."], welcome_back_break: ["Break's over. Work."],
  break_start: ["Good. {b} break."], break_end: ["Break's over. Work."],
  preview: ["Listen up. We work now."],
};
const LOCAL = {
  ny: {
    calibrate: ["Ayy, look at ya work, not the phone, and sit up straight."],
    calibrated: ["Alright, we're good. Get to work, I got ya back."],
    slouching: ["Ayy, sit up straight, c'mon!", "Whaddaya doin', slouchin'? Sit up!"],
    looking_away: ["Ayy, eyes on the work, buddy!", "Hey, I'm watchin' here! Back to work!"],
    phone: ["Put the phone down, c'mon!"], too_close: ["Back up a little, ya too close!"],
    leaning: ["You're leanin', straighten up!"], drowsy: ["Ya fallin' asleep? Get up and stretch!"],
    welcome_back: ["Ayy, ya back! Let's go."], break_start: ["Nice job! Take a {b} break, ya earned it."],
    break_end: ["Alright, break's over. Back to it!"], preview: ["Ayy, how ya doin'? Let's get to work."],
  },
  gb: {
    calibrate: ["Right, look at your work, not the phone, and sit up straight."],
    calibrated: ["Brilliant, all set. Crack on."],
    slouching: ["Oi, sit up straight!", "Shoulders back, please."],
    looking_away: ["Eyes back on your work, please.", "Come on, back to it."],
    phone: ["Phone away, cheers."], too_close: ["Bit close to the screen there."],
    leaning: ["You're leaning a bit, sit up."], drowsy: ["Bit sleepy? Have a quick stretch."],
    welcome_back: ["Welcome back. Lovely."], break_start: ["Smashing work. Have a {b} break, put the kettle on."],
    break_end: ["Right, break's over. Back to it."], preview: ["Hello! Right, let's get cracking."],
  },
  ie: {
    calibrate: ["Look at your work there, not the phone, and sit up straight."],
    calibrated: ["You're grand. Get stuck in."],
    slouching: ["Ah c'mon now, sit up straight.", "Sit up there, would ya."],
    looking_away: ["Eyes back on the work there.", "Ah here, back to it."],
    phone: ["Put the phone away, would ya?"], too_close: ["Lean back a bit there."],
    leaning: ["You're leaning a bit, straighten up."], drowsy: ["Are ya falling asleep? Get up and stretch."],
    welcome_back: ["Ah, you're back. Grand."], break_start: ["Good stuff! Take a {b} break."],
    break_end: ["Right so, break's over. Back to it."], preview: ["How's it going? Let's get stuck in."],
  },
  ng: {
    calibrate: ["Oya, look at your work, not the phone, and sit up straight."],
    calibrated: ["Correct! Now face your work."],
    slouching: ["Sit up jare!", "Ah ah, why you dey bend? Sit up straight."],
    looking_away: ["Oya, face your work!", "Face your work o!"],
    phone: ["Abeg, drop that phone!"], too_close: ["Shift back small."],
    leaning: ["You dey lean. Sit straight."], drowsy: ["Na sleep you wan sleep? Stand up and stretch."],
    welcome_back: ["Welcome back o!"], welcome_back_break: ["You don come back! Break don finish, face your work."],
    break_start: ["Well done! Go rest for {b}."], break_end: ["Oya, break don finish. Back to work!"],
    preview: ["How far? Oya, make we face this work."],
  },
  au: {
    calibrate: ["Righto, look at your work, not the phone, and sit up straight."],
    calibrated: ["Good on ya, all set. Get into it."],
    slouching: ["Oi mate, sit up straight!", "Sit up, legend."],
    looking_away: ["Eyes on the work, mate.", "Back to it, legend."],
    phone: ["Put the phone down, mate."], too_close: ["Bit close to the screen there."],
    leaning: ["You're leaning, mate."], drowsy: ["Getting sleepy? Up you get, have a stretch."],
    welcome_back: ["G'day, you're back!"], break_start: ["Good on ya! Take a {b} break."],
    break_end: ["Righto, break's over. Back to it."], preview: ["G'day! Let's get stuck into it."],
  },
};
export const hasLocalPack = accent => !!LOCAL[accent];

const last = {};
/** The sentence for an event in the chosen style (falls back to Calm where a pack has no line). */
export function phrase(event, { style = "calm", accent = "us" } = {}, vars = {}) {
  const pack = style === "hype" ? HYPE : style === "strict" ? STRICT : style === "local" ? (LOCAL[accent] || HYPE) : CALM;
  let opts = pack[event] || (event === "welcome_back_break" && pack.welcome_back) || CALM[event];
  if (!opts) return null;
  if (opts.length > 1) opts = opts.filter(o => o !== last[event]);          // don't say the same line twice in a row
  const line = opts[Math.floor(Math.random() * opts.length)];
  last[event] = line;
  return line.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? "");
}

// ---- voices -------------------------------------------------------------------------------
// The Web Speech API doesn't say whether a voice is a woman or a man, so we recognise the common
// Apple, Google and Microsoft voice names.
const WOMEN = new Set(("samantha allison ava susan zoe nicky joelle noelle kate serena martha stephanie moira karen catherine " +
  "tessa veena fiona victoria kathy vicki isha sangeeta lekha zira hazel jenny aria sonia libby mia emily ezinne natasha " +
  "leah clara linda heera neerja nancy michelle elizabeth maisie olivia molly ashley cora monica amber jane emma anna " +
  "aisling orla luna sara nova ellie evie freya imogen siobhan joanna kendra kimberly salli ivy ruth nicole").split(" "));
const MEN = new Set(("alex aaron fred daniel arthur oliver gordon lee rishi tom evan nathan ralph junior david mark george " +
  "guy ryan thomas connor abeo william liam christopher eric roger steffan andrew brian davis jason tony prabhat ravi neil " +
  "luke mitchell james jacob ethan noah elliot alfie hamish ken kevin matthew joey justin stephen russell").split(" "));
const NOVELTY = new Set(("albert bahh bells boing bubbles cellos jester organ superstar trinoids whisper wobble zarvox " +
  "deranged hysterical eddy flo grandma grandpa reed rocko sandy shelley").split(" "));

const firstName = v => v.name.replace(/^(microsoft|google|apple)\s+/i, "").split(/[\s(-]/)[0].toLowerCase();
export function voiceGender(v) {
  const n = v.name.toLowerCase();
  if (/\bfemale\b/.test(n)) return "woman";
  if (/\bmale\b/.test(n)) return "man";
  const f = firstName(v);
  return WOMEN.has(f) ? "woman" : MEN.has(f) ? "man" : null;
}
const normLang = l => (l || "").replace("_", "-").toLowerCase();

/** English voices worth offering (novelty voices removed). */
export function englishVoices(all) {
  return all.filter(v => normLang(v.lang).startsWith("en") && !NOVELTY.has(firstName(v)) && !/bad news|good news|pipe organ/i.test(v.name));
}
export function voicesFor(all, accent, gender = "any") {
  const acc = ACCENTS.find(a => a.id === accent) || ACCENTS[0];
  let vs = englishVoices(all).filter(v => acc.langs.some(l => normLang(v.lang).startsWith(l)));
  if (gender !== "any") vs = vs.filter(v => voiceGender(v) === gender);
  // natural / enhanced voices sound much better: list them first
  const score = v => (/natural|enhanced|premium|neural/i.test(v.name) ? 0 : 1) + (v.localService === false ? 0.5 : 0);
  return vs.sort((a, b) => score(a) - score(b) || a.name.localeCompare(b.name));
}
export function accentAvailable(all, accent) { return voicesFor(all, accent).length > 0; }

/** Pick the voice to use. Returns {voice, exact} where exact=false means we had to fall back. */
export function pickVoice(all, { accent = "us", gender = "any", voiceName = "" } = {}) {
  const named = voiceName && all.find(v => v.name === voiceName);
  if (named) return { voice: named, exact: true };
  let vs = voicesFor(all, accent, gender);
  if (vs.length) return { voice: vs[0], exact: true };
  vs = voicesFor(all, accent);                                            // right accent, other gender
  if (vs.length) return { voice: vs[0], exact: false };
  const en = englishVoices(all).filter(v => gender === "any" || voiceGender(v) === gender);
  return { voice: en[0] || englishVoices(all)[0] || null, exact: false };
}
export const describeVoice = v => {
  const g = voiceGender(v), name = v.name.replace(/^(Microsoft|Google|Apple)\s+/, "").replace(/\s*-\s*English.*$/, "");
  return g ? `${name} (${g})` : name;
};
