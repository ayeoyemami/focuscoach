// Wraps MediaPipe's three on-device models (same ones as the desktop app) and turns one
// video frame into Signals. Everything runs in the browser; no frame ever leaves the phone.
import { FilesetResolver, PoseLandmarker, FaceLandmarker, ObjectDetector } from "../vendor/mediapipe/vision_bundle.js";
import { emptySignals, faceMetrics, poseMetrics } from "./coach.js";

const asset = p => new URL(p, import.meta.url).href;

async function create(Task, fileset, options) {
  // GPU (WebGL) is much faster on iPhone; fall back to CPU if this browser can't do it.
  for (const delegate of ["GPU", "CPU"]) {
    try {
      return await Task.createFromOptions(fileset, { ...options, baseOptions: { ...options.baseOptions, delegate } });
    } catch (e) {
      if (delegate === "CPU") throw e;
      console.warn(`${Task.name}: GPU unavailable, using CPU`, e);
    }
  }
}

export class Vision {
  static async load({ phone = true, onStep = () => {} } = {}) {
    const v = new Vision();
    onStep("Starting the on-device AI engine");
    const fileset = await FilesetResolver.forVisionTasks(asset("../vendor/mediapipe/wasm"));
    onStep("Loading the posture model");
    v.pose = await create(PoseLandmarker, fileset, {
      baseOptions: { modelAssetPath: asset("../models/pose_landmarker_lite.task") },
      runningMode: "VIDEO", numPoses: 1,
    });
    onStep("Loading the face model");
    v.face = await create(FaceLandmarker, fileset, {
      baseOptions: { modelAssetPath: asset("../models/face_landmarker.task") },
      runningMode: "VIDEO", numFaces: 1, outputFaceBlendshapes: true,
    });
    if (phone) {
      onStep("Loading the phone detector");
      v.phone = await create(ObjectDetector, fileset, {
        baseOptions: { modelAssetPath: asset("../models/efficientdet_lite0.tflite") },
        runningMode: "VIDEO", scoreThreshold: 0.35, maxResults: 5, categoryAllowlist: ["cell phone"],
      });
    }
    return v;
  }

  constructor() {
    this.pose = this.face = this.phone = null;
    this.phoneEvery = 5; this.n = 0; this.lastPhone = false; this.lastTs = -1;
    this.poseLms = null; this.faceLms = null; this.phoneBoxes = [];
  }

  process(video, tsMs) {
    tsMs = Math.max(Math.round(tsMs), this.lastTs + 1);      // VIDEO mode needs increasing timestamps
    this.lastTs = tsMs;
    const w = video.videoWidth, h = video.videoHeight, s = emptySignals();

    const pr = this.pose.detectForVideo(video, tsMs);
    this.poseLms = pr.landmarks?.[0] ?? null;
    if (this.poseLms) {
      s.present = true;
      [s.neck_ratio, s.shoulder_tilt] = poseMetrics(this.poseLms, w, h);
      s.shoulders = s.neck_ratio != null;
    }

    const fr = this.face.detectForVideo(video, tsMs);
    this.faceLms = fr.faceLandmarks?.[0] ?? null;
    if (this.faceLms) {
      s.present = s.face = true;
      [s.face_width, s.yaw, s.pitch_ratio] = faceMetrics(this.faceLms, w, h);
      const cats = fr.faceBlendshapes?.[0]?.categories;
      if (cats) {
        const get = n => cats.find(c => c.categoryName === n)?.score ?? 0;
        s.eyes_closed = (get("eyeBlinkLeft") + get("eyeBlinkRight")) / 2;
      }
    }

    if (this.phone) {
      if (++this.n % this.phoneEvery === 0) {
        const dr = this.phone.detectForVideo(video, tsMs);
        this.phoneBoxes = dr.detections.map(d => d.boundingBox);
        this.lastPhone = this.phoneBoxes.length > 0;
      }
      s.phone = this.lastPhone;
    }
    return s;
  }

  /** Run every model once so the slow first-run GPU set-up happens before coaching starts. */
  warmUp(video) {
    const ts = Math.max(Math.round(performance.now()), this.lastTs + 1);
    this.lastTs = ts;
    this.pose.detectForVideo(video, ts);
    this.face.detectForVideo(video, ts);
    this.phone?.detectForVideo(video, ts);
  }

  close() {
    for (const t of [this.pose, this.face, this.phone]) try { t?.close(); } catch { /* already closed */ }
  }
}
