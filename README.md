# Focus Coach (iPhone / mobile web app)

A posture and focus coach that runs entirely on your phone, and that you don't have to look at.
Stand the phone beside your laptop or notes, angled toward you, and work as usual. On-device AI
(MediaPipe pose, face and object detection) notices slouching, looking away from your work, a phone
in your hands and drowsiness, and **tells you out loud** (or with a chime). During a session the
screen stays dark with one glanceable status dot. The Pomodoro timer only counts time you were
actually focused.

**Open:** https://ayeoyemami.github.io/focuscoach/

**Install on iPhone:** open the link in Safari, tap Share, then **Add to Home Screen**.

**Use:** put the phone next to your laptop or notes at head height, about an arm's length away,
facing you. Tap Start, then look at **your work, not the phone**, and sit up straight for about 5 s.
Calibrating on where you actually look makes that direction "focused", so glancing at the coach
phone itself counts as looking away.

## Voices
Settings → Nudges → Voice: choose an **accent** (American, New York, British, Irish, Nigerian,
Australian, South African, Indian), **woman or man**, a specific voice, and a **style**:
Calm, Hype ("Ayooo, face your work!"), Strict, or Local slang that matches the accent
("Oya, face your work o!", "Ah c'mon now, eyes on the work", "Oi, sit up straight!").
Voices come from the device's speech engine: iPhones list Apple voices (more under Settings ›
Accessibility › Spoken Content › Voices), Windows/Edge lists Microsoft ones (including Nigerian).
If an accent isn't installed, another English voice speaks and the app says so. "New York" is an
American voice with New York phrasing.

## Privacy
- Video is processed on the phone and never uploaded or recorded.
- Session history (numbers only) is stored in the phone's local storage. Export or delete it in Settings.

## How it works
Same pipeline and thresholds as the desktop Focus Coach (`focuscoach/metrics.py` is ported to
`js/coach.js`, and a parity test checks they produce identical results):

camera → MediaPipe Pose + Face Landmarker + EfficientDet-Lite0 → smoothing → compare to your
calibrated posture → debounce (must persist 1.5-4 s) → nudge / focus-only timer / away-pause.

Static files only: no build step and no server code. Third-party: MediaPipe Tasks Vision 0.10.35
and Google's models, Apache-2.0 (see `vendor/mediapipe/NOTICE.txt`).
