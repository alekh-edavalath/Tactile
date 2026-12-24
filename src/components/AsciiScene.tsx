"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import HandTracker from "./HandTracker";
import SettingsPanel, { VisualSettings } from "./SettingsPanel";

type Shape = "SPHERE" | "TORUS" | "CUBE" | "TEXT";
type Mode = "ASCII" | "PARTICLES";

const defaultSettings: VisualSettings = {
  particleSize: 1,
  brightness: 1,
  opacity: 1,
  particleDensity: 100,
  characterSet: "ASCII",
  particleColor: "#ffffff",
  backgroundColor: "#000000",
  theme: "MONOCHROME",
  gravityStrength: 1,
  captureSpeed: 2.5,
  explosionRadius: 1,
  waveFrequency: 1,
  waveStrength: 0.7,
  repulsionStrength: 1,
  gestureSensitivity: 1,
  rotationSpeed: 1,
  rotationDirection: "RIGHT",
  movementSmoothness: 4,
  waveSpeed: 2.8,
  explosionDecay: 2.8,
  idleAnimation: true,
};

const gestures: [string, string][] = [
  ["PINCH", "Rotate the object"],
  ["OPEN PALM", "Create expanding waves"],
  ["FIST", "Pull particles into a black hole"],
  ["RELEASE FIST", "Explode particles outward"],
  ["TWO FINGERS", "Scatter particles and move through them"],
  ["POINT", "Repel nearby particles"],
  ["MOUSE DRAG", "Rotate the object manually"],
];

function isLightBackground(hex: string) {
  const color = new THREE.Color(hex);
  const luminance = 0.2126 * color.r + 0.7152 * color.g + 0.0722 * color.b;

  return luminance > 0.45;
}

function GestureGuide({
  onClose,
  lightBackground,
}: {
  onClose: () => void;
  lightBackground: boolean;
}) {
  const text = lightBackground ? "text-black" : "text-white";
  const muted = lightBackground ? "text-black/50" : "text-white/45";
  const border = lightBackground ? "border-black/15" : "border-white/15";
  const panel = lightBackground ? "bg-white/90" : "bg-black/80";

  return (
    <div
      className={`absolute left-7 top-24 z-30 w-80 max-w-[calc(100vw-3.5rem)] border ${border} ${panel} p-5 shadow-2xl backdrop-blur-xl`}
    >
      <div className="mb-5 flex items-center justify-between">
        <h2 className={`text-[10px] tracking-[0.3em] ${text}`}>
          HOW TO INTERACT
        </h2>

        <button
          onClick={onClose}
          aria-label="Close gesture guide"
          className={`text-lg leading-none ${muted} transition hover:opacity-100`}
        >
          ×
        </button>
      </div>

      <div className="space-y-4">
        {gestures.map(([gesture, action]) => (
          <div
            key={gesture}
            className="flex items-center justify-between gap-4"
          >
            <span className={`shrink-0 text-[9px] tracking-widest ${text}`}>
              {gesture}
            </span>

            <span className={`text-right text-[9px] ${muted}`}>{action}</span>
          </div>
        ))}
      </div>

      <div className={`mt-5 border-t ${border} pt-4`}>
        <p className={`text-[9px] leading-relaxed ${muted}`}>
          CAMERA ACCESS IS REQUIRED FOR HAND TRACKING. ALLOW CAMERA PERMISSION
          WHEN YOUR BROWSER PROMPTS YOU.
        </p>
      </div>
    </div>
  );
}

export default function AsciiScene() {
  const [mode, setMode] = useState<Mode>("ASCII");
  const [shape, setShape] = useState<Shape>("SPHERE");
  const [customText, setCustomText] = useState("TACTILE");

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(true);
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);

  const [settings, setSettings] = useState<VisualSettings>({
    ...defaultSettings,
  });

  const modeRef = useRef(mode);
  const shapeRef = useRef(shape);
  const textRef = useRef(customText);
  const settingsRef = useRef(settings);

  const containerRef = useRef<HTMLDivElement>(null);

  const lightBackground = isLightBackground(settings.backgroundColor);

  const uiText = lightBackground ? "text-black" : "text-white";
  const uiMuted = lightBackground ? "text-black/45" : "text-white/45";
  const uiBorder = lightBackground ? "border-black/20" : "border-white/20";

  useEffect(() => {
    modeRef.current = mode;
    shapeRef.current = shape;
    textRef.current = customText;
    settingsRef.current = settings;
    pausedRef.current = paused;
  }, [mode, shape, customText, settings, paused]);

  const updateSetting = (
    key: keyof VisualSettings,
    value: number | string | boolean,
  ) => {
    setSettings((previous) => ({
      ...previous,
      [key]: value,
    }));
  };

  const resetSettings = () => {
    setSettings({ ...defaultSettings });
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(
      60,
      container.clientWidth / container.clientHeight,
      0.1,
      1000,
    );

    camera.position.z = 8;

    const cameraHome = new THREE.Vector2(camera.position.x, camera.position.y);

    let returningCamera = false;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      preserveDrawingBuffer: true,
    });

    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.setClearColor(defaultSettings.backgroundColor);

    renderer.domElement.style.touchAction = "none";
    renderer.domElement.style.cursor = "grab";

    container.appendChild(renderer.domElement);

    // INTERACTION STATE

    let dragging = false;

    let previousPointer = { x: 0, y: 0 };

    const handState = {
      gesture: "NONE",
      previousX: 0.5,
      previousY: 0.5,
      smoothX: 0.5,
      smoothY: 0.5,
      initialized: false,
      visible: false,
    };

    let waveStartTime = 0;
    let elapsedTime = 0;

    let scatterAmount = 0;

    // ASCII ATLAS

    const characterSets = {
      ASCII: " .:-=+*#%@",
      BINARY: " 01",
      SYMBOLS: " .·:+×*#%@",
    } as const;

    let characters: string = characterSets.ASCII;

    const canvas = document.createElement("canvas");
    canvas.width = characters.length * 64;
    canvas.height = 64;

    const ctx = canvas.getContext("2d")!;

    const drawCharacterAtlas = (set: string) => {
      characters = set;
      canvas.width = characters.length * 64;
      canvas.height = 64;

      ctx.fillStyle = "black";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.fillStyle = "white";
      ctx.font = "bold 52px monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      characters.split("").forEach((char, i) => {
        ctx.fillText(char, i * 64 + 32, 32);
      });
    };

    drawCharacterAtlas(characters);

    const atlas = new THREE.CanvasTexture(canvas);

    atlas.magFilter = THREE.NearestFilter;
    atlas.minFilter = THREE.NearestFilter;

    // PARTICLE DATA

    const count = 9000;

    let activeCharacterSet = "ASCII";

    const positions = new Float32Array(count * 3);

    const glyphs = new Float32Array(count);
    const nextGlyphs = new Float32Array(count);
    const glyphMix = new Float32Array(count);
    const glyphDelay = new Float32Array(count);

    const spherePositions = new Float32Array(count * 3);
    const torusPositions = new Float32Array(count * 3);
    const cubePositions = new Float32Array(count * 3);

    // GESTURE EFFECT DATA

    const effectOffset = new Float32Array(count * 3);
    const explosionVelocity = new Float32Array(count * 3);
    const scatterDirection = new Float32Array(count * 3);
    const gravityVelocity = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      // SPHERE

      const phi = Math.acos(1 - (2 * (i + 0.5)) / count);
      const theta = Math.PI * (1 + Math.sqrt(5)) * i;

      spherePositions[i * 3] = 2.5 * Math.sin(phi) * Math.cos(theta);

      spherePositions[i * 3 + 1] = 2.5 * Math.sin(phi) * Math.sin(theta);

      spherePositions[i * 3 + 2] = 2.5 * Math.cos(phi);

      // TORUS

      const u = Math.random() * Math.PI * 2;
      const v = Math.random() * Math.PI * 2;

      torusPositions[i * 3] = (1.7 + 0.8 * Math.cos(v)) * Math.cos(u);

      torusPositions[i * 3 + 1] = (1.7 + 0.8 * Math.cos(v)) * Math.sin(u);

      torusPositions[i * 3 + 2] = 0.8 * Math.sin(v);

      // CUBE

      const face = Math.floor(Math.random() * 6);

      const a = (Math.random() - 0.5) * 4;
      const b = (Math.random() - 0.5) * 4;

      if (face < 2) {
        cubePositions[i * 3] = face === 0 ? -2 : 2;
        cubePositions[i * 3 + 1] = a;
        cubePositions[i * 3 + 2] = b;
      } else if (face < 4) {
        cubePositions[i * 3] = a;
        cubePositions[i * 3 + 1] = face === 2 ? -2 : 2;
        cubePositions[i * 3 + 2] = b;
      } else {
        cubePositions[i * 3] = a;
        cubePositions[i * 3 + 1] = b;
        cubePositions[i * 3 + 2] = face === 4 ? -2 : 2;
      }

      positions[i * 3] = spherePositions[i * 3];
      positions[i * 3 + 1] = spherePositions[i * 3 + 1];
      positions[i * 3 + 2] = spherePositions[i * 3 + 2];

      // RANDOM SCATTER DIRECTIONS

      const direction = new THREE.Vector3(
        Math.random() - 0.5,
        Math.random() - 0.5,
        Math.random() - 0.5,
      ).normalize();

      scatterDirection[i * 3] = direction.x;
      scatterDirection[i * 3 + 1] = direction.y;
      scatterDirection[i * 3 + 2] = direction.z;

      glyphs[i] = Math.floor(Math.random() * characters.length);
      nextGlyphs[i] = Math.floor(Math.random() * characters.length);

      glyphMix[i] = 0;
      glyphDelay[i] = Math.random() * 80;
    }

    // TEXT POSITIONS

    const createTextPositions = (value: string) => {
      const textCanvas = document.createElement("canvas");

      textCanvas.width = 1024;
      textCanvas.height = 256;

      const textCtx = textCanvas.getContext("2d")!;

      textCtx.fillStyle = "black";
      textCtx.fillRect(0, 0, 1024, 256);

      let fontSize = 180;

      textCtx.font = `bold ${fontSize}px Arial`;

      while (textCtx.measureText(value).width > 900 && fontSize > 20) {
        fontSize -= 5;
        textCtx.font = `bold ${fontSize}px Arial`;
      }

      textCtx.fillStyle = "white";
      textCtx.textAlign = "center";
      textCtx.textBaseline = "middle";

      textCtx.fillText(value, 512, 128);

      const pixels = textCtx.getImageData(0, 0, 1024, 256).data;

      const points: [number, number][] = [];

      for (let y = 0; y < 256; y += 2) {
        for (let x = 0; x < 1024; x += 2) {
          const alpha = pixels[(y * 1024 + x) * 4];

          if (alpha > 100) {
            points.push([x, y]);
          }
        }
      }

      const result = new Float32Array(count * 3);

      for (let i = 0; i < count; i++) {
        const point = points[Math.floor(Math.random() * points.length)] ?? [
          512, 128,
        ];

        result[i * 3] = (point[0] / 1024 - 0.5) * 6;

        result[i * 3 + 1] = (0.5 - point[1] / 256) * 1.5;

        result[i * 3 + 2] = (Math.random() - 0.5) * 0.18;
      }

      return result;
    };

    let textPositions = createTextPositions(textRef.current);
    let previousText = textRef.current;

    // GEOMETRY

    const geometry = new THREE.BufferGeometry();

    const positionAttribute = new THREE.BufferAttribute(positions, 3);

    positionAttribute.setUsage(THREE.DynamicDrawUsage);

    const glyphAttribute = new THREE.BufferAttribute(glyphs, 1);
    glyphAttribute.setUsage(THREE.DynamicDrawUsage);

    const nextGlyphAttribute = new THREE.BufferAttribute(nextGlyphs, 1);

    nextGlyphAttribute.setUsage(THREE.DynamicDrawUsage);

    const glyphMixAttribute = new THREE.BufferAttribute(glyphMix, 1);

    glyphMixAttribute.setUsage(THREE.DynamicDrawUsage);

    geometry.setAttribute("position", positionAttribute);
    geometry.setAttribute("glyph", glyphAttribute);
    geometry.setAttribute("nextGlyph", nextGlyphAttribute);
    geometry.setAttribute("glyphMix", glyphMixAttribute);
    geometry.setDrawRange(0, count);

    // ASCII SHADER

    const asciiMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uAtlas: { value: atlas },
        uCount: { value: characters.length },
        uBrightness: { value: 1 },
        uOpacity: { value: 1 },
        uColor: { value: new THREE.Color("#ffffff") },
        uPointSize: { value: 22 },
      },

      vertexShader: `
        attribute float glyph;
        attribute float nextGlyph;
        attribute float glyphMix;

        uniform float uPointSize;

        varying float vGlyph;
        varying float vNextGlyph;
        varying float vGlyphMix;
        varying float vDepth;

        void main() {
          vGlyph = glyph;
          vNextGlyph = nextGlyph;
          vGlyphMix = glyphMix;

          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);

          vDepth = -mvPosition.z;

          gl_Position = projectionMatrix * mvPosition;

          gl_PointSize = uPointSize * (8.0 / vDepth);
        }
      `,

      fragmentShader: `
        uniform sampler2D uAtlas;
        uniform float uCount;
        uniform float uBrightness;
        uniform float uOpacity;
        uniform vec3 uColor;

        varying float vGlyph;
        varying float vNextGlyph;
        varying float vGlyphMix;
        varying float vDepth;

        void main() {
          vec2 cellUV = vec2(
            gl_PointCoord.x,
            1.0 - gl_PointCoord.y
          );

          vec2 uvA = vec2(
            (vGlyph + cellUV.x) / uCount,
            cellUV.y
          );

          vec2 uvB = vec2(
            (vNextGlyph + cellUV.x) / uCount,
            cellUV.y
          );

          float alphaA = texture2D(uAtlas, uvA).r;
          float alphaB = texture2D(uAtlas, uvB).r;

          float characterAlpha = mix(
            alphaA,
            alphaB,
            vGlyphMix
          );

          float depthFade = 1.0 - smoothstep(
            5.0,
            11.0,
            vDepth
          );

          depthFade = mix(0.22, 1.0, depthFade);

          float finalAlpha =
            characterAlpha * depthFade * uOpacity;

          if (finalAlpha < 0.025) discard;

          gl_FragColor = vec4(uColor * uBrightness, finalAlpha);
        }
      `,

      transparent: true,
      depthWrite: false,
    });

    // PARTICLE MATERIAL

    const particleMaterial = new THREE.PointsMaterial({
      color: 0xffffff,
      size: 0.035,
      transparent: true,
      opacity: 1,
    });

    const asciiPoints = new THREE.Points(geometry, asciiMaterial);

    const particlePoints = new THREE.Points(geometry, particleMaterial);

    asciiPoints.scale.set(1.2, 1.2, 1.2);
    particlePoints.scale.copy(asciiPoints.scale);

    scene.add(asciiPoints, particlePoints);

    // 3D HAND POINTER

    const pointerGroup = new THREE.Group();

    const pointerCore = new THREE.Mesh(
      new THREE.SphereGeometry(0.065, 32, 32),

      new THREE.MeshBasicMaterial({
        color: 0x050505,
        depthTest: false,
      }),
    );

    const auraCanvas = document.createElement("canvas");

    auraCanvas.width = 128;
    auraCanvas.height = 128;

    const auraCtx = auraCanvas.getContext("2d")!;

    const gradient = auraCtx.createRadialGradient(64, 64, 2, 64, 64, 64);

    gradient.addColorStop(0, "rgba(255,255,255,0.8)");
    gradient.addColorStop(0.2, "rgba(255,255,255,0.35)");
    gradient.addColorStop(0.5, "rgba(255,255,255,0.1)");
    gradient.addColorStop(1, "rgba(255,255,255,0)");

    auraCtx.fillStyle = gradient;
    auraCtx.fillRect(0, 0, 128, 128);

    const auraTexture = new THREE.CanvasTexture(auraCanvas);

    const aura = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: auraTexture,
        transparent: true,
        depthWrite: false,
        depthTest: false,
      }),
    );

    aura.scale.set(0.65, 0.65, 1);

    pointerGroup.add(aura, pointerCore);

    pointerGroup.visible = false;
    pointerGroup.renderOrder = 10;

    scene.add(pointerGroup);

    const pointerTarget = new THREE.Vector3();
    const pointerLocalTarget = new THREE.Vector3();

    // ORIGINAL EXPLOSION

    const triggerExplosion = () => {
      for (let i = 0; i < count; i++) {
        const x = positions[i * 3];
        const y = positions[i * 3 + 1];
        const z = positions[i * 3 + 2];

        const direction = new THREE.Vector3(x, y, z);

        if (direction.lengthSq() < 0.001) {
          direction.set(
            Math.random() - 0.5,
            Math.random() - 0.5,
            Math.random() - 0.5,
          );
        }

        direction.normalize();

        const force =
          (9 + Math.random() * 9) * settingsRef.current.explosionRadius;

        explosionVelocity[i * 3] = direction.x * force;
        explosionVelocity[i * 3 + 1] = direction.y * force;
        explosionVelocity[i * 3 + 2] = direction.z * force;
      }
    };

    // MOUSE ROTATION

    const handlePointerDown = (event: PointerEvent) => {
      if (event.button !== 0) return;

      const target = event.target as HTMLElement;

      if (target.closest("button, input")) return;

      dragging = true;

      previousPointer = {
        x: event.clientX,
        y: event.clientY,
      };

      renderer.domElement.style.cursor = "grabbing";
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (!dragging) return;

      const dx = event.clientX - previousPointer.x;
      const dy = event.clientY - previousPointer.y;

      asciiPoints.rotation.y += dx * 0.005;
      asciiPoints.rotation.x += dy * 0.005;

      previousPointer = {
        x: event.clientX,
        y: event.clientY,
      };

      particlePoints.rotation.copy(asciiPoints.rotation);
    };

    const handlePointerUp = () => {
      dragging = false;
      renderer.domElement.style.cursor = "grab";
    };

    renderer.domElement.addEventListener("pointerdown", handlePointerDown);

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerUp);

    // HAND TRACKING

    const handleHand = (event: Event) => {
      const customEvent = event as CustomEvent<{
        gesture: string;
        x: number;
        y: number;
      }>;

      const { gesture, x, y } = customEvent.detail;

      const previousGesture = handState.gesture;

      if (previousGesture === "TWO FINGERS" && gesture !== "TWO FINGERS") {
        returningCamera = true;
      }

      if (gesture === "TWO FINGERS") {
        returningCamera = false;
      }

      if (previousGesture === "FIST" && gesture !== "FIST") {
        triggerExplosion();
        gravityVelocity.fill(0);
      }

      if (gesture === "FIST" && previousGesture !== "FIST") {
        gravityVelocity.fill(0);
      }

      if (gesture === "OPEN PALM" && previousGesture !== "OPEN PALM") {
        waveStartTime = elapsedTime;
      }

      handState.gesture = gesture;
      handState.visible = gesture !== "NONE";

      pointerGroup.visible = handState.visible;

      if (!handState.visible) {
        handState.initialized = false;
        return;
      }

      const sensitivity = settingsRef.current.gestureSensitivity;

      const trackingEase = THREE.MathUtils.clamp(0.35 * sensitivity, 0.05, 1);

      handState.smoothX += (x - handState.smoothX) * trackingEase;

      handState.smoothY += (y - handState.smoothY) * trackingEase;

      const worldHeight =
        2 *
        Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) *
        camera.position.z;

      const worldWidth = worldHeight * camera.aspect;

      pointerTarget.set(
        camera.position.x + (handState.smoothX - 0.5) * worldWidth,
        camera.position.y + (0.5 - handState.smoothY) * worldHeight,
        0,
      );

      // PINCH ROTATION

      if (gesture === "PINCH") {
        if (!handState.initialized || previousGesture !== gesture) {
          handState.previousX = handState.smoothX;
          handState.previousY = handState.smoothY;
          handState.initialized = true;
        } else {
          const dx = handState.smoothX - handState.previousX;

          const dy = handState.smoothY - handState.previousY;

          asciiPoints.rotation.y += dx * 7;
          asciiPoints.rotation.x += dy * 7;

          particlePoints.rotation.copy(asciiPoints.rotation);

          handState.previousX = handState.smoothX;
          handState.previousY = handState.smoothY;
        }
      }

      // TWO FINGERS
      else if (gesture === "TWO FINGERS") {
        if (!handState.initialized || previousGesture !== gesture) {
          handState.previousX = handState.smoothX;
          handState.previousY = handState.smoothY;
          handState.initialized = true;
        } else {
          const dx = handState.smoothX - handState.previousX;

          const dy = handState.smoothY - handState.previousY;

          camera.position.x -= dx * 12;
          camera.position.y += dy * 12;

          handState.previousX = handState.smoothX;
          handState.previousY = handState.smoothY;
        }
      } else {
        handState.initialized = false;
      }
    };

    window.addEventListener("tactile-hand", handleHand);

    const handleCameraReset = () => {
      camera.position.set(0, 0, 8);
      asciiPoints.rotation.set(0, 0, 0);
      particlePoints.rotation.set(0, 0, 0);
      returningCamera = false;
    };

    window.addEventListener("tactile-reset-camera", handleCameraReset);

    // ANIMATION

    const clock = new THREE.Clock();

    let animationId: number;

    const animate = () => {
      animationId = requestAnimationFrame(animate);

      if (pausedRef.current) {
        renderer.render(scene, camera);
        return;
      }

      const delta = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.elapsedTime;

      elapsedTime = elapsed;

      // LIVE VISUAL SETTINGS

      const visual = settingsRef.current;

      const visibleCount = Math.round(
        count * THREE.MathUtils.clamp(visual.particleDensity / 100, 0.05, 1),
      );

      geometry.setDrawRange(0, visibleCount);

      if (visual.characterSet !== activeCharacterSet) {
        const nextSet =
          characterSets[visual.characterSet as keyof typeof characterSets] ??
          characterSets.ASCII;

        activeCharacterSet = visual.characterSet;

        drawCharacterAtlas(nextSet);

        atlas.needsUpdate = true;

        asciiMaterial.uniforms.uCount.value = characters.length;

        for (let i = 0; i < count; i++) {
          glyphs[i] = Math.floor(Math.random() * characters.length);

          nextGlyphs[i] = Math.floor(Math.random() * characters.length);

          glyphMix[i] = 0;
          glyphDelay[i] = Math.random() * 80;
        }

        glyphAttribute.needsUpdate = true;
        nextGlyphAttribute.needsUpdate = true;
        glyphMixAttribute.needsUpdate = true;
      }

      particleMaterial.size = 0.035 * visual.particleSize;
      particleMaterial.opacity = visual.opacity;
      particleMaterial.color.set(visual.particleColor);

      asciiMaterial.uniforms.uBrightness.value = visual.brightness;

      asciiMaterial.uniforms.uOpacity.value = visual.opacity;

      asciiMaterial.uniforms.uColor.value.set(visual.particleColor);

      asciiMaterial.uniforms.uPointSize.value = 22 * visual.particleSize;

      renderer.setClearColor(visual.backgroundColor);

      // CAMERA RETURN

      if (returningCamera) {
        const cameraEase = 1 - Math.exp(-2.2 * delta);

        camera.position.x = THREE.MathUtils.lerp(
          camera.position.x,
          cameraHome.x,
          cameraEase,
        );

        camera.position.y = THREE.MathUtils.lerp(
          camera.position.y,
          cameraHome.y,
          cameraEase,
        );

        if (
          Math.abs(camera.position.x - cameraHome.x) < 0.001 &&
          Math.abs(camera.position.y - cameraHome.y) < 0.001
        ) {
          camera.position.x = cameraHome.x;
          camera.position.y = cameraHome.y;
          returningCamera = false;
        }
      }

      // UPDATE TEXT

      if (textRef.current !== previousText) {
        previousText = textRef.current;
        textPositions = createTextPositions(previousText);
      }

      // SELECT SHAPE

      let target = spherePositions;

      if (shapeRef.current === "TORUS") {
        target = torusPositions;
      }

      if (shapeRef.current === "CUBE") {
        target = cubePositions;
      }

      if (shapeRef.current === "TEXT") {
        target = textPositions;
      }

      // GESTURE STATES

      const gesture = handState.gesture;

      const isFist = gesture === "FIST";
      const isWave = gesture === "OPEN PALM";
      const isScatter = gesture === "TWO FINGERS";
      const isPoint = gesture === "POINT";

      // SCATTER TRANSITION

      scatterAmount = THREE.MathUtils.damp(
        scatterAmount,
        isScatter ? 1 : 0,
        isScatter ? 5 : 1.8,
        delta,
      );

      const morphEase = 1 - Math.exp(-visual.movementSmoothness * delta);

      // WAVE TIMING

      const waveInterval = 1.4 / Math.max(0.1, visual.waveFrequency);

      const waveDuration = waveElapsedDuration(
        elapsed,
        waveStartTime,
        waveInterval,
      );

      // HAND POSITION

      if (handState.visible) {
        const worldHeight =
          2 *
          Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) *
          camera.position.z;

        const worldWidth = worldHeight * camera.aspect;

        pointerTarget.set(
          camera.position.x + (handState.smoothX - 0.5) * worldWidth,
          camera.position.y + (0.5 - handState.smoothY) * worldHeight,
          0,
        );

        asciiPoints.updateMatrixWorld(true);

        pointerLocalTarget.copy(pointerTarget);

        asciiPoints.worldToLocal(pointerLocalTarget);
      }

      // PARTICLE MOVEMENT

      for (let i = 0; i < count; i++) {
        const index = i * 3;

        const tx = target[index];
        const ty = target[index + 1];
        const tz = target[index + 2];

        // ORIGINAL EXPLOSION PHYSICS

        explosionVelocity[index] -= effectOffset[index] * 12 * delta;

        explosionVelocity[index + 1] -= effectOffset[index + 1] * 12 * delta;

        explosionVelocity[index + 2] -= effectOffset[index + 2] * 12 * delta;

        const damping = Math.exp(-visual.explosionDecay * delta);

        explosionVelocity[index] *= damping;
        explosionVelocity[index + 1] *= damping;
        explosionVelocity[index + 2] *= damping;

        effectOffset[index] += explosionVelocity[index] * delta;

        effectOffset[index + 1] += explosionVelocity[index + 1] * delta;

        effectOffset[index + 2] += explosionVelocity[index + 2] * delta;

        // FIST: GRAVITY VORTEX

        if (isFist) {
          const dx = pointerLocalTarget.x - positions[index];

          const dy = pointerLocalTarget.y - positions[index + 1];

          const dz = pointerLocalTarget.z - positions[index + 2];

          const distanceSq = dx * dx + dy * dy + dz * dz;

          const distance = Math.sqrt(distanceSq);

          const safeDistance = Math.max(distance, 0.001);

          const nx = dx / safeDistance;
          const ny = dy / safeDistance;
          const nz = dz / safeDistance;

          const gravity =
            Math.min(38, 7 + 10 / (distance + 0.18)) * visual.gravityStrength;

          gravityVelocity[index] += nx * gravity * delta;

          gravityVelocity[index + 1] += ny * gravity * delta;

          gravityVelocity[index + 2] += nz * gravity * delta;

          const orbitStrength = 4.2 * Math.exp(-distance * 0.35);

          gravityVelocity[index] += -ny * orbitStrength * delta;

          gravityVelocity[index + 1] += nx * orbitStrength * delta;

          gravityVelocity[index + 2] +=
            Math.sin(elapsed * 2.5 + i * 0.025) * orbitStrength * 0.12 * delta;

          const gravityDamping = Math.exp(
            -(distance < 0.35 ? 5.5 : 1.8) * delta,
          );

          gravityVelocity[index] *= gravityDamping;
          gravityVelocity[index + 1] *= gravityDamping;
          gravityVelocity[index + 2] *= gravityDamping;

          const speedSq =
            gravityVelocity[index] ** 2 +
            gravityVelocity[index + 1] ** 2 +
            gravityVelocity[index + 2] ** 2;

          const maxSpeed = 11;

          if (speedSq > maxSpeed * maxSpeed) {
            const scale = maxSpeed / Math.sqrt(speedSq);

            gravityVelocity[index] *= scale;
            gravityVelocity[index + 1] *= scale;
            gravityVelocity[index + 2] *= scale;
          }

          positions[index] += gravityVelocity[index] * delta;

          positions[index + 1] += gravityVelocity[index + 1] * delta;

          positions[index + 2] += gravityVelocity[index + 2] * delta;

          if (distance < 0.12) {
            const capture = 1 - Math.exp(-visual.captureSpeed * delta);

            positions[index] += dx * capture;
            positions[index + 1] += dy * capture;
            positions[index + 2] += dz * capture;

            gravityVelocity[index] *= 0.94;
            gravityVelocity[index + 1] *= 0.94;
            gravityVelocity[index + 2] *= 0.94;
          }

          continue;
        }

        // DEFAULT TARGET

        let desiredX = tx;
        let desiredY = ty;
        let desiredZ = tz;

        // OPEN PALM: REPEATING WAVES

        if (isWave) {
          const wavePhase = waveDuration;

          const distance = Math.sqrt(tx * tx + ty * ty + tz * tz);

          const waveSpeed = visual.waveSpeed;
          const waveFront = wavePhase * waveSpeed;
          const waveWidth = 0.24;

          const difference = distance - waveFront;

          const wave =
            Math.exp(-(difference * difference) / (waveWidth * waveWidth)) *
            visual.waveStrength;

          const length = Math.max(distance, 0.001);

          desiredX += (tx / length) * wave;
          desiredY += (ty / length) * wave;
          desiredZ += (tz / length) * wave;
        }

        // TWO FINGERS: SCATTER

        if (scatterAmount > 0.001) {
          const scatterStrength = 5.5 * scatterAmount;

          desiredX += scatterDirection[index] * scatterStrength;

          desiredY += scatterDirection[index + 1] * scatterStrength;

          desiredZ += scatterDirection[index + 2] * scatterStrength;
        }

        // POINT: REPULSION

        if (isPoint) {
          const dx = tx - pointerLocalTarget.x;
          const dy = ty - pointerLocalTarget.y;
          const dz = tz - pointerLocalTarget.z;

          const distance = Math.sqrt(dx * dx + dy * dy + dz * dz);

          const radius = 2.8 * visual.repulsionStrength;

          if (distance < radius) {
            const influence = Math.pow(1 - distance / radius, 2);

            const force = influence * 2.8 * visual.repulsionStrength;

            const safeDistance = Math.max(distance, 0.001);

            desiredX += (dx / safeDistance) * force;
            desiredY += (dy / safeDistance) * force;
            desiredZ += (dz / safeDistance) * force;
          }
        }

        // EXPLOSION + GESTURE EFFECTS

        const finalX = desiredX + effectOffset[index];
        const finalY = desiredY + effectOffset[index + 1];
        const finalZ = desiredZ + effectOffset[index + 2];

        positions[index] += (finalX - positions[index]) * morphEase;

        positions[index + 1] += (finalY - positions[index + 1]) * morphEase;

        positions[index + 2] += (finalZ - positions[index + 2]) * morphEase;
      }

      positionAttribute.needsUpdate = true;

      // CHARACTER TRANSITIONS

      let glyphsChanged = false;

      for (let i = 0; i < count; i++) {
        if (glyphDelay[i] > 0) {
          glyphDelay[i]--;
          continue;
        }

        if (glyphMix[i] === 0 && Math.random() > 0.015) {
          continue;
        }

        if (glyphMix[i] === 0) {
          nextGlyphs[i] = Math.floor(Math.random() * characters.length);
        }

        glyphMix[i] += delta * 2.5;

        glyphsChanged = true;

        if (glyphMix[i] >= 1) {
          glyphs[i] = nextGlyphs[i];
          glyphMix[i] = 0;

          glyphDelay[i] = 15 + Math.random() * 90;
        }
      }

      if (glyphsChanged) {
        glyphAttribute.needsUpdate = true;
        nextGlyphAttribute.needsUpdate = true;
        glyphMixAttribute.needsUpdate = true;
      }

      // RENDERING MODE

      const isASCII = modeRef.current === "ASCII";

      asciiPoints.visible = isASCII;
      particlePoints.visible = !isASCII;

      // AUTOMATIC ROTATION

      if (visual.idleAnimation && !dragging && handState.gesture !== "PINCH") {
        const direction =
          visual.rotationDirection === "LEFT"
            ? -1
            : visual.rotationDirection === "RIGHT"
              ? 1
              : 0;

        asciiPoints.rotation.y += 0.0015 * visual.rotationSpeed * direction;
      }

      particlePoints.rotation.copy(asciiPoints.rotation);

      // POINTER MOVEMENT

      if (pointerGroup.visible) {
        const pointerEase = 1 - Math.exp(-22 * delta);

        pointerGroup.position.lerp(pointerTarget, pointerEase);
      }

      renderer.render(scene, camera);
    };

    animate();

    // RESIZE

    const handleResize = () => {
      camera.aspect = container.clientWidth / container.clientHeight;

      camera.updateProjectionMatrix();

      renderer.setSize(container.clientWidth, container.clientHeight);
    };

    window.addEventListener("resize", handleResize);

    // CLEANUP

    return () => {
      cancelAnimationFrame(animationId);

      window.removeEventListener("resize", handleResize);

      renderer.domElement.removeEventListener("pointerdown", handlePointerDown);

      window.removeEventListener("pointermove", handlePointerMove);

      window.removeEventListener("pointerup", handlePointerUp);

      window.removeEventListener("pointercancel", handlePointerUp);

      window.removeEventListener("tactile-hand", handleHand);

      window.removeEventListener("tactile-reset-camera", handleCameraReset);

      geometry.dispose();
      asciiMaterial.dispose();
      particleMaterial.dispose();
      atlas.dispose();

      pointerCore.geometry.dispose();
      (pointerCore.material as THREE.Material).dispose();

      auraTexture.dispose();
      aura.material.dispose();

      renderer.dispose();

      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  const toggleFullscreen = async () => {
    const element = containerRef.current;
    if (!element) return;

    if (!document.fullscreenElement) {
      await element.requestFullscreen?.();
    } else {
      await document.exitFullscreen?.();
    }
  };

  const takeScreenshot = () => {
    const canvas = containerRef.current?.querySelector("canvas");

    if (!canvas) return;

    const link = document.createElement("a");

    link.download = "tactile-screenshot.png";
    link.href = canvas.toDataURL("image/png");
    link.click();
  };

  const applyPreset = (preset: string) => {
    const presets: Record<string, Partial<VisualSettings>> = {
      SINGULARITY: {
        theme: "MONOCHROME",
        particleColor: "#ffffff",
        backgroundColor: "#000000",
        gravityStrength: 1.5,
        waveStrength: 0.35,
        particleSize: 1.05,
      },

      SUPERNOVA: {
        theme: "NEON",
        particleColor: "#ff5bce",
        backgroundColor: "#080014",
        explosionRadius: 1.8,
        waveStrength: 1.1,
        brightness: 1.4,
      },

      OCEAN: {
        theme: "NEON",
        particleColor: "#39d8ff",
        backgroundColor: "#00121d",
        waveStrength: 1.2,
        waveFrequency: 1.4,
        waveSpeed: 3.4,
      },

      VOID: {
        theme: "MONOCHROME",
        particleColor: "#b9b9c8",
        backgroundColor: "#030308",
        brightness: 0.7,
        opacity: 0.75,
        gravityStrength: 1.8,
      },

      GLITCH: {
        theme: "AMBER",
        particleColor: "#ffb02e",
        backgroundColor: "#100900",
        particleSize: 0.8,
        rotationSpeed: 2,
        waveFrequency: 2,
      },
    };

    const selected = presets[preset];

    if (selected) {
      setSettings((previous) => ({
        ...previous,
        ...selected,
      }));
    }
  };

  return (
    <div
      ref={containerRef}
      className="relative h-screen w-full overflow-hidden"
      style={{ backgroundColor: settings.backgroundColor }}
    >
      <HandTracker />

      {/* TOP BAR */}

      <header className="pointer-events-none absolute left-0 right-0 top-0 z-20 flex items-start justify-between px-7 py-6">
        <div>
          <h1 className={`text-sm font-medium tracking-[0.45em] ${uiText}`}>
            TACTILE
          </h1>

          <p className={`mt-1 text-[8px] tracking-[0.3em] ${uiMuted}`}>
            INTERACTIVE PARTICLE PLAYGROUND
          </p>
        </div>

        <div className="pointer-events-auto flex gap-2">
          {/* MODE SELECTOR */}

          <div className={`flex border ${uiBorder}`}>
            {(["ASCII", "PARTICLES"] as const).map((item) => (
              <button
                key={item}
                onClick={() => setMode(item)}
                className={`px-4 py-2 text-[9px] tracking-widest transition ${
                  mode === item
                    ? "bg-black text-white"
                    : `${uiMuted} hover:opacity-100`
                }`}
              >
                {item}
              </button>
            ))}
          </div>

          {/* GUIDE */}

          <button
            onClick={() => setGuideOpen((previous) => !previous)}
            className={`border px-4 py-2 text-[9px] tracking-widest transition ${
              guideOpen
                ? "border-black bg-black text-white"
                : `${uiBorder} ${uiMuted} hover:opacity-100`
            }`}
          >
            {guideOpen ? "GUIDE OPEN" : "HOW TO PLAY"}
          </button>

          {/* SETTINGS */}

          <button
            onClick={() => setSettingsOpen((previous) => !previous)}
            className={`border px-4 py-2 text-[9px] tracking-widest transition ${
              settingsOpen
                ? "border-black bg-black text-white"
                : `${uiBorder} ${uiMuted} hover:opacity-100`
            }`}
          >
            {settingsOpen ? "CLOSE ×" : "SETTINGS +"}
          </button>
        </div>
      </header>

      {/* GESTURE GUIDE */}

      {guideOpen && (
        <GestureGuide
          onClose={() => setGuideOpen(false)}
          lightBackground={lightBackground}
        />
      )}

      {/* PRESETS */}

      <div className="pointer-events-auto absolute right-7 top-20 z-30 flex flex-wrap justify-end gap-2">
        {(["SINGULARITY", "SUPERNOVA", "OCEAN", "VOID", "GLITCH"] as const).map(
          (preset) => (
            <button
              key={preset}
              onClick={() => applyPreset(preset)}
              className={`border px-2 py-1 text-[8px] tracking-widest ${uiBorder} ${uiMuted} backdrop-blur-md`}
            >
              {preset}
            </button>
          ),
        )}
      </div>

      {/* SCENE CONTROLS */}

      <div className="pointer-events-auto absolute bottom-20 right-7 z-30 flex flex-wrap justify-end gap-2">
        <button
          onClick={() => setPaused((v) => !v)}
          className={`border px-3 py-2 text-[9px] tracking-widest ${uiBorder} ${uiText}`}
        >
          {paused ? "RESUME" : "PAUSE"}
        </button>

        <button
          onClick={toggleFullscreen}
          className={`border px-3 py-2 text-[9px] tracking-widest ${uiBorder} ${uiText}`}
        >
          FULLSCREEN
        </button>

        <button
          onClick={takeScreenshot}
          className={`border px-3 py-2 text-[9px] tracking-widest ${uiBorder} ${uiText}`}
        >
          CAPTURE
        </button>

        <button
          onClick={() =>
            window.dispatchEvent(new Event("tactile-reset-camera"))
          }
          className={`border px-3 py-2 text-[9px] tracking-widest ${uiBorder} ${uiText}`}
        >
          RESET CAMERA
        </button>
      </div>

      {/* SETTINGS PANEL */}

      {settingsOpen && (
        <SettingsPanel
          settings={settings}
          onChange={updateSetting}
          onReset={resetSettings}
          onClose={() => setSettingsOpen(false)}
          lightBackground={lightBackground}
        />
      )}

      {/* CUSTOM TEXT */}

      {shape === "TEXT" && (
        <div className="absolute left-1/2 top-24 z-10 -translate-x-1/2">
          <input
            value={customText}
            onChange={(e) => setCustomText(e.target.value.slice(0, 16))}
            placeholder="ENTER TEXT"
            className={`w-72 border-b px-3 py-2 text-center text-sm tracking-widest outline-none ${
              lightBackground
                ? "border-black/30 bg-white/50 text-black placeholder:text-black/30 focus:border-black"
                : "border-white/30 bg-black/50 text-white placeholder:text-white/30 focus:border-white"
            }`}
          />
        </div>
      )}

      {/* SHAPE SELECTION */}

      <div
        className={`absolute bottom-9 left-1/2 z-10 flex -translate-x-1/2 items-center border p-1 backdrop-blur-md ${
          lightBackground
            ? "border-black/20 bg-white/70"
            : "border-white/15 bg-black/60"
        }`}
      >
        {(["SPHERE", "TORUS", "CUBE", "TEXT"] as const).map((item) => (
          <button
            key={item}
            onClick={() => setShape(item)}
            className={`px-5 py-2.5 text-[9px] tracking-[0.2em] transition ${
              shape === item
                ? "bg-black text-white"
                : `${uiMuted} hover:opacity-100`
            }`}
          >
            {item}
          </button>
        ))}
      </div>

      {/* INTERACTION HINT */}

      <div
        className={`pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap text-[8px] tracking-[0.2em] ${
          lightBackground ? "text-black/40" : "text-white/25"
        }`}
      >
        DRAG TO ROTATE <span className="mx-2">/</span>
        PINCH TO CONTROL
      </div>
    </div>
  );
}

// WAVE PHASE

function waveElapsedDuration(elapsed: number, start: number, interval: number) {
  const elapsedSinceStart = Math.max(0, elapsed - start);

  return elapsedSinceStart % interval;
}
