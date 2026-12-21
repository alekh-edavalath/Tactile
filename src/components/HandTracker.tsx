"use client";

import { useEffect, useRef, useState } from "react";
import { FilesetResolver, HandLandmarker } from "@mediapipe/tasks-vision";

type Gesture =
  | "PINCH"
  | "OPEN PALM"
  | "FIST"
  | "TWO FINGERS"
  | "POINT"
  | "UNKNOWN"
  | "NONE";

type Landmark = {
  x: number;
  y: number;
  z: number;
};

const distance = (a: Landmark, b: Landmark) => Math.hypot(a.x - b.x, a.y - b.y);

function detectGesture(landmarks: Landmark[]): Gesture {
  const wrist = landmarks[0];

  const palmSize = Math.max(distance(wrist, landmarks[9]), 0.001);

  const fingers = [
    [8, 6],
    [12, 10],
    [16, 14],
    [20, 18],
  ];

  const extended = fingers.map(([tip, pip]) => {
    return (
      distance(landmarks[tip], wrist) > distance(landmarks[pip], wrist) * 1.12
    );
  });

  const count = extended.filter(Boolean).length;

  // FIST
  if (count === 0) return "FIST";

  // OPEN PALM
  const thumbSpread = distance(landmarks[4], landmarks[5]) / palmSize;

  if (count === 4 && thumbSpread > 0.35) {
    return "OPEN PALM";
  }

  // PINCH
  const pinchDistance = distance(landmarks[4], landmarks[8]) / palmSize;

  const otherFingers =
    Number(extended[1]) + Number(extended[2]) + Number(extended[3]);

  if (pinchDistance < 0.28 && otherFingers >= 2) {
    return "PINCH";
  }

  // TWO FINGERS
  if (extended[0] && extended[1] && !extended[2] && !extended[3]) {
    return "TWO FINGERS";
  }

  // POINT
  if (extended[0] && !extended[1] && !extended[2] && !extended[3]) {
    return "POINT";
  }

  return "UNKNOWN";
}

export default function HandTracker() {
  const videoRef = useRef<HTMLVideoElement>(null);

  const [status, setStatus] = useState("Initializing...");
  const [gesture, setGesture] = useState("NONE");

  useEffect(() => {
    let handLandmarker: HandLandmarker | undefined;
    let stream: MediaStream | undefined;

    let animationFrame = 0;
    let running = true;

    let lastDetection = -1;
    let lastSeenTime = 0;

    let smoothX = 0.5;
    let smoothY = 0.5;

    let currentGesture: Gesture = "NONE";
    let candidateGesture: Gesture = "NONE";
    let candidateFrames = 0;

    const sendHandEvent = (gesture: Gesture, x: number, y: number) => {
      window.dispatchEvent(
        new CustomEvent("tactile-hand", {
          detail: { gesture, x, y },
        }),
      );
    };

    // GESTURE STABILIZATION

    function stabilizeGesture(detected: Gesture): Gesture {
      if (detected === candidateGesture) {
        candidateFrames++;
      } else {
        candidateGesture = detected;
        candidateFrames = 1;
      }

      const requiredFrames =
        detected === "PINCH" || detected === "FIST" ? 4 : 3;

      if (candidateFrames >= requiredFrames) {
        currentGesture = detected;
      }

      return currentGesture;
    }

    async function startTracking() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: "user",
            width: 640,
            height: 480,
          },
        });

        if (!running) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        const video = videoRef.current;
        if (!video) return;

        video.srcObject = stream;
        await video.play();

        setStatus("Loading hand tracking...");

        const vision = await FilesetResolver.forVisionTasks(
          "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm",
        );

        handLandmarker = await HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath:
              "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
            delegate: "GPU",
          },
          runningMode: "VIDEO",
          numHands: 1,
        });

        if (!running) {
          handLandmarker.close();
          return;
        }

        setStatus("Show your hand");

        function detect() {
          if (!running || !video || !handLandmarker) return;

          if (video.readyState >= 2 && video.currentTime !== lastDetection) {
            lastDetection = video.currentTime;

            const now = performance.now();

            const results = handLandmarker.detectForVideo(video, now);

            if (results.landmarks.length > 0) {
              const landmarks = results.landmarks[0] as Landmark[];

              const detected = detectGesture(landmarks);
              const stable = stabilizeGesture(detected);

              // FIST TRACKS THE PALM CENTRE.
              // OTHER GESTURES TRACK THE INDEX FINGERTIP.

              let targetX: number;
              let targetY: number;

              if (stable === "FIST") {
                const palm = [0, 5, 9, 13, 17];

                let x = 0;
                let y = 0;

                for (const index of palm) {
                  x += landmarks[index].x;
                  y += landmarks[index].y;
                }

                targetX = 1 - x / palm.length;
                targetY = y / palm.length;
              } else {
                targetX = 1 - landmarks[8].x;
                targetY = landmarks[8].y;
              }

              // SMOOTH TRACKING

              const smoothing = stable === "TWO FINGERS" ? 0.45 : 0.35;

              smoothX += (targetX - smoothX) * smoothing;
              smoothY += (targetY - smoothY) * smoothing;

              lastSeenTime = now;

              sendHandEvent(stable, smoothX, smoothY);

              setGesture(stable);
              setStatus("Hand detected");
            } else if (now - lastSeenTime > 220) {
              if (currentGesture !== "NONE") {
                currentGesture = "NONE";
                candidateGesture = "NONE";
                candidateFrames = 0;

                sendHandEvent("NONE", smoothX, smoothY);

                setGesture("NONE");
                setStatus("Show your hand");
              }
            }
          }

          animationFrame = requestAnimationFrame(detect);
        }

        detect();
      } catch (error) {
        console.error(error);
        setStatus("Camera or tracking error");
      }
    }

    startTracking();

    return () => {
      running = false;

      cancelAnimationFrame(animationFrame);

      stream?.getTracks().forEach((track) => track.stop());
      handLandmarker?.close();
    };
  }, []);

  return (
    <>
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        className="absolute bottom-6 right-6 z-30 w-48 rounded-xl border border-white/20"
        style={{ transform: "scaleX(-1)" }}
      />

      <div className="absolute bottom-6 left-6 z-30 text-xs tracking-widest text-white/50">
        {status} · {gesture}
      </div>
    </>
  );
}
