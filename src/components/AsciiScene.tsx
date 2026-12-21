"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import HandTracker from "./HandTracker";

type Shape = "SPHERE" | "TORUS" | "CUBE" | "TEXT";
type Mode = "ASCII" | "PARTICLES";

export default function AsciiScene() {
  const [mode, setMode] = useState<Mode>("ASCII");
  const [shape, setShape] = useState<Shape>("SPHERE");
  const [customText, setCustomText] = useState("TACTILE");

  const modeRef = useRef(mode);
  const shapeRef = useRef(shape);
  const textRef = useRef(customText);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    modeRef.current = mode;
    shapeRef.current = shape;
    textRef.current = customText;
  }, [mode, shape, customText]);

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

    // ORIGINAL CAMERA POSITION

    const cameraHome = new THREE.Vector2(camera.position.x, camera.position.y);

    let returningCamera = false;

    const renderer = new THREE.WebGLRenderer({ antialias: true });

    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.setClearColor(0x000000);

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

    // SCATTER CONTROL

    let scatterAmount = 0;

    // ASCII ATLAS

    const characters = " .:-=+*#%@";
    const canvas = document.createElement("canvas");

    canvas.width = characters.length * 64;
    canvas.height = 64;

    const ctx = canvas.getContext("2d")!;

    ctx.fillStyle = "black";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = "white";
    ctx.font = "bold 52px monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    characters.split("").forEach((char, i) => {
      ctx.fillText(char, i * 64 + 32, 32);
    });

    const atlas = new THREE.CanvasTexture(canvas);

    atlas.magFilter = THREE.NearestFilter;
    atlas.minFilter = THREE.NearestFilter;

    // PARTICLE DATA

    const count = 9000;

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

    // ASCII SHADER

    const asciiMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uAtlas: { value: atlas },
        uCount: { value: characters.length },
      },

      vertexShader: `
        attribute float glyph;
        attribute float nextGlyph;
        attribute float glyphMix;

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

          gl_PointSize = 22.0 * (8.0 / vDepth);
        }
      `,

      fragmentShader: `
        uniform sampler2D uAtlas;
        uniform float uCount;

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

          float finalAlpha = characterAlpha * depthFade;

          if (finalAlpha < 0.025) discard;

          gl_FragColor = vec4(vec3(1.0), finalAlpha);
        }
      `,

      transparent: true,
      depthWrite: false,
    });

    const particleMaterial = new THREE.PointsMaterial({
      color: 0xffffff,
      size: 0.035,
      transparent: true,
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

        const force = 9 + Math.random() * 9;

        explosionVelocity[i * 3] = direction.x * force;
        explosionVelocity[i * 3 + 1] = direction.y * force;
        explosionVelocity[i * 3 + 2] = direction.z * force;
      }
    };

    // MOUSE ROTATION

    const handlePointerDown = (event: PointerEvent) => {
      if (event.button !== 0) return;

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

      // RESTORE CAMERA AFTER TWO-FINGER RELEASE

      if (previousGesture === "TWO FINGERS" && gesture !== "TWO FINGERS") {
        returningCamera = true;
      }

      // CANCEL CAMERA RETURN IF TWO FINGERS START AGAIN

      if (gesture === "TWO FINGERS") {
        returningCamera = false;
      }

      // FIST RELEASE = ORIGINAL EXPLOSION

      if (previousGesture === "FIST" && gesture !== "FIST") {
        triggerExplosion();
        gravityVelocity.fill(0);
      }

      // RESET GRAVITY WHEN FIST STARTS

      if (gesture === "FIST" && previousGesture !== "FIST") {
        gravityVelocity.fill(0);
      }

      // START WAVE SEQUENCE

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

      handState.smoothX += (x - handState.smoothX) * 0.35;

      handState.smoothY += (y - handState.smoothY) * 0.35;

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

      // TWO FINGERS: MOVE THROUGH THE PARTICLES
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

    // ANIMATION

    const clock = new THREE.Clock();

    let animationId: number;

    const animate = () => {
      animationId = requestAnimationFrame(animate);

      const delta = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.elapsedTime;

      elapsedTime = elapsed;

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

      // SMOOTH SCATTER TRANSITION

      scatterAmount = THREE.MathUtils.damp(
        scatterAmount,
        isScatter ? 1 : 0,
        isScatter ? 5 : 1.8,
        delta,
      );

      const morphEase = 1 - Math.exp(-4 * delta);

      // REPEATING WAVE TIMING

      const waveInterval = 1.4;
      const waveDuration = waveElapsedDuration(
        elapsed,
        waveStartTime,
        waveInterval,
      );

      // UPDATE HAND POSITION IN LOCAL PARTICLE SPACE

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

        const damping = Math.exp(-2.8 * delta);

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

          const gravity = Math.min(38, 7 + 10 / (distance + 0.18));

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
            const capture = 1 - Math.exp(-2.5 * delta);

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

        // OPEN PALM: REPEATING OUTWARD WAVES

        if (isWave) {
          const wavePhase = waveDuration;

          const distance = Math.sqrt(tx * tx + ty * ty + tz * tz);

          const waveSpeed = 2.8;
          const waveFront = wavePhase * waveSpeed;
          const waveWidth = 0.24;

          const difference = distance - waveFront;

          const wave =
            Math.exp(-(difference * difference) / (waveWidth * waveWidth)) *
            0.7;

          const length = Math.max(distance, 0.001);

          desiredX += (tx / length) * wave;
          desiredY += (ty / length) * wave;
          desiredZ += (tz / length) * wave;
        }

        // TWO FINGERS: LARGER PARTICLE EXPANSION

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

          const radius = 2.8;

          if (distance < radius) {
            const influence = Math.pow(1 - distance / radius, 2);

            const force = influence * 2.8;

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

      if (!dragging && handState.gesture !== "PINCH") {
        asciiPoints.rotation.y += 0.0015;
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

  return (
    <div
      ref={containerRef}
      className="relative h-screen w-full overflow-hidden bg-black"
    >
      <HandTracker />

      {/* RENDERING MODES */}

      <div className="absolute left-1/2 top-6 z-10 flex -translate-x-1/2 gap-2">
        {(["ASCII", "PARTICLES"] as const).map((item) => (
          <button
            key={item}
            onClick={() => setMode(item)}
            className={`border px-5 py-2 text-xs tracking-widest transition ${
              mode === item
                ? "border-white bg-white text-black"
                : "border-white/30 text-white/50 hover:border-white hover:text-white"
            }`}
          >
            {item}
          </button>
        ))}
      </div>

      {/* CUSTOM TEXT */}

      {shape === "TEXT" && (
        <div className="absolute left-1/2 top-20 z-10 -translate-x-1/2">
          <input
            value={customText}
            onChange={(e) => setCustomText(e.target.value.slice(0, 16))}
            placeholder="ENTER TEXT"
            className="w-72 border-b border-white/40 bg-transparent px-3 py-2 text-center text-sm tracking-widest text-white outline-none placeholder:text-white/30 focus:border-white"
          />
        </div>
      )}

      {/* SHAPE SELECTION */}

      <div className="absolute bottom-8 left-1/2 z-10 flex -translate-x-1/2 gap-2">
        {(["SPHERE", "TORUS", "CUBE", "TEXT"] as const).map((item) => (
          <button
            key={item}
            onClick={() => setShape(item)}
            className={`border px-5 py-2 text-xs tracking-widest transition ${
              shape === item
                ? "border-white bg-white text-black"
                : "border-white/30 text-white/50 hover:border-white hover:text-white"
            }`}
          >
            {item}
          </button>
        ))}
      </div>

      {/* INTERACTION HINT */}

      <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 text-[10px] tracking-widest text-white/30">
        DRAG TO ROTATE · PINCH TO CONTROL
      </div>
    </div>
  );
}

// WAVE PHASE: REPEATS AFTER EACH INTERVAL

function waveElapsedDuration(elapsed: number, start: number, interval: number) {
  const elapsedSinceStart = Math.max(0, elapsed - start);

  return elapsedSinceStart % interval;
}
