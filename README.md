# Focus Coach (iPhone / mobile web app)

A posture and focus coach that runs entirely on your phone. Prop the phone up facing you like a
webcam. On-device AI (MediaPipe pose, face and object detection) notices slouching, leaning in too
close, looking away, a phone in view and drowsiness, and gives gentle nudges. The Pomodoro timer
only counts time you were actually focused.

**Open:** https://ayeoyemami.github.io/focuscoach/

**Install on iPhone:** open the link in Safari, tap Share, then **Add to Home Screen**.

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
