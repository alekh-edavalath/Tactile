"use client";

import type { ReactNode } from "react";

export type VisualSettings = {
  particleSize: number;
  brightness: number;
  opacity: number;
  particleDensity: number;
  characterSet: "ASCII" | "BINARY" | "SYMBOLS";
  particleColor: string;
  backgroundColor: string;
  theme: "MONOCHROME" | "NEON" | "AMBER" | "CUSTOM";
  gravityStrength: number;
  captureSpeed: number;
  explosionRadius: number;
  waveFrequency: number;
  waveStrength: number;
  repulsionStrength: number;
  gestureSensitivity: number;
  rotationSpeed: number;
  rotationDirection: "LEFT" | "RIGHT" | "OFF";
  movementSmoothness: number;
  waveSpeed: number;
  explosionDecay: number;
  idleAnimation: boolean;
};

type Props = {
  settings: VisualSettings;
  onChange: (
    key: keyof VisualSettings,
    value: number | string | boolean,
  ) => void;
  onReset: () => void;
  onClose: () => void;
  lightBackground: boolean;
};

export default function SettingsPanel({
  settings,
  onChange,
  onReset,
  onClose,
  lightBackground,
}: Props) {
  const muted = lightBackground ? "text-black/50" : "text-white/50";

  const border = lightBackground ? "border-black/15" : "border-white/15";

  const field = lightBackground
    ? "border-black/20 bg-white text-black"
    : "border-white/20 bg-black text-white";

  const themes = {
    MONOCHROME: ["#ffffff", "#000000"],
    NEON: ["#39d8ff", "#050b18"],
    AMBER: ["#ffb02e", "#100900"],
  } as const;

  const setTheme = (theme: VisualSettings["theme"]) => {
    onChange("theme", theme);

    if (theme !== "CUSTOM") {
      const [particle, background] = themes[theme];

      onChange("particleColor", particle);
      onChange("backgroundColor", background);
    }
  };

  return (
    <div
      className={`absolute right-7 top-20 z-50 max-h-[78vh] w-80 overflow-y-auto border p-5 shadow-2xl backdrop-blur-xl ${
        lightBackground
          ? "border-black/15 bg-white/95 text-black"
          : "border-white/15 bg-black/95 text-white"
      }`}
    >
      <div className="mb-6 flex items-center justify-between">
        <h2 className="text-xs tracking-[0.25em]">SETTINGS</h2>

        <button
          onClick={onClose}
          className={`text-lg transition hover:opacity-60 ${muted}`}
          aria-label="Close settings"
        >
          ×
        </button>
      </div>

      <Section title="VISUAL" muted={muted} border={border}>
        <Slider
          label="PARTICLE DENSITY"
          value={settings.particleDensity}
          min={10}
          max={100}
          step={5}
          suffix="%"
          onChange={(v) => onChange("particleDensity", v)}
          muted={muted}
        />

        <Slider
          label="PARTICLE SIZE"
          value={settings.particleSize}
          min={0.5}
          max={2}
          step={0.05}
          onChange={(v) => onChange("particleSize", v)}
          muted={muted}
        />

        <Slider
          label="BRIGHTNESS"
          value={settings.brightness}
          min={0.1}
          max={2}
          step={0.05}
          onChange={(v) => onChange("brightness", v)}
          muted={muted}
        />

        <Slider
          label="OPACITY"
          value={settings.opacity}
          min={0.1}
          max={1}
          step={0.05}
          onChange={(v) => onChange("opacity", v)}
          muted={muted}
        />

        <Select
          label="CHARACTER SET"
          value={settings.characterSet}
          options={["ASCII", "BINARY", "SYMBOLS"]}
          onChange={(v) => onChange("characterSet", v)}
          field={field}
          muted={muted}
        />

        <Select
          label="COLOR THEME"
          value={settings.theme}
          options={["MONOCHROME", "NEON", "AMBER", "CUSTOM"]}
          onChange={(v) => setTheme(v as VisualSettings["theme"])}
          field={field}
          muted={muted}
        />

        <Color
          label="PARTICLE COLOR"
          value={settings.particleColor}
          onChange={(v) => {
            onChange("theme", "CUSTOM");
            onChange("particleColor", v);
          }}
          muted={muted}
        />

        <Color
          label="BACKGROUND COLOR"
          value={settings.backgroundColor}
          onChange={(v) => {
            onChange("theme", "CUSTOM");
            onChange("backgroundColor", v);
          }}
          muted={muted}
        />
      </Section>

      <Section title="GESTURES" muted={muted} border={border}>
        <Slider
          label="GRAVITY STRENGTH"
          value={settings.gravityStrength}
          min={0.2}
          max={3}
          step={0.1}
          onChange={(v) => onChange("gravityStrength", v)}
          muted={muted}
        />

        <Slider
          label="CAPTURE SPEED"
          value={settings.captureSpeed}
          min={0.5}
          max={8}
          step={0.1}
          onChange={(v) => onChange("captureSpeed", v)}
          muted={muted}
        />

        <Slider
          label="EXPLOSION RADIUS"
          value={settings.explosionRadius}
          min={0.3}
          max={3}
          step={0.1}
          onChange={(v) => onChange("explosionRadius", v)}
          muted={muted}
        />

        <Slider
          label="WAVE FREQUENCY"
          value={settings.waveFrequency}
          min={0.3}
          max={3}
          step={0.1}
          onChange={(v) => onChange("waveFrequency", v)}
          muted={muted}
        />

        <Slider
          label="WAVE STRENGTH"
          value={settings.waveStrength}
          min={0.1}
          max={2}
          step={0.05}
          onChange={(v) => onChange("waveStrength", v)}
          muted={muted}
        />

        <Slider
          label="POINT REPULSION"
          value={settings.repulsionStrength}
          min={0.2}
          max={3}
          step={0.1}
          onChange={(v) => onChange("repulsionStrength", v)}
          muted={muted}
        />

        <Slider
          label="GESTURE SENSITIVITY"
          value={settings.gestureSensitivity}
          min={0.2}
          max={2}
          step={0.05}
          onChange={(v) => onChange("gestureSensitivity", v)}
          muted={muted}
        />
      </Section>

      <Section title="MOTION" muted={muted} border={border}>
        <Slider
          label="ROTATION SPEED"
          value={settings.rotationSpeed}
          min={0}
          max={4}
          step={0.1}
          onChange={(v) => onChange("rotationSpeed", v)}
          muted={muted}
        />

        <Select
          label="ROTATION DIRECTION"
          value={settings.rotationDirection}
          options={["LEFT", "RIGHT", "OFF"]}
          onChange={(v) => onChange("rotationDirection", v)}
          field={field}
          muted={muted}
        />

        <Slider
          label="MOVEMENT SMOOTHNESS"
          value={settings.movementSmoothness}
          min={1}
          max={12}
          step={0.5}
          onChange={(v) => onChange("movementSmoothness", v)}
          muted={muted}
        />

        <Slider
          label="WAVE SPEED"
          value={settings.waveSpeed}
          min={0.5}
          max={7}
          step={0.1}
          onChange={(v) => onChange("waveSpeed", v)}
          muted={muted}
        />

        <Slider
          label="EXPLOSION DECAY"
          value={settings.explosionDecay}
          min={0.5}
          max={7}
          step={0.1}
          onChange={(v) => onChange("explosionDecay", v)}
          muted={muted}
        />

        <label
          className={`flex items-center justify-between text-[10px] tracking-widest ${muted}`}
        >
          IDLE ANIMATION
          <input
            type="checkbox"
            checked={settings.idleAnimation}
            onChange={(e) => onChange("idleAnimation", e.target.checked)}
          />
        </label>
      </Section>

      <div className={`mt-6 flex gap-2 border-t pt-4 ${border}`}>
        <button
          onClick={onReset}
          className={`flex-1 border py-2 text-[10px] tracking-[0.15em] ${border}`}
        >
          RESET
        </button>

        <button
          onClick={onClose}
          className="flex-1 bg-white py-2 text-[10px] tracking-[0.15em] text-black"
        >
          DONE
        </button>
      </div>
    </div>
  );
}

function Section({
  title,
  children,
  muted,
  border,
}: {
  title: string;
  children: ReactNode;
  muted: string;
  border: string;
}) {
  return (
    <section className={`mb-5 space-y-4 border-t pt-4 ${border}`}>
      <h3 className={`text-[9px] tracking-[0.25em] ${muted}`}>{title}</h3>

      {children}
    </section>
  );
}

function Slider({
  label,
  value,
  min,
  max,
  step,
  suffix = "",
  onChange,
  muted,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  suffix?: string;
  onChange: (value: number) => void;
  muted: string;
}) {
  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <label className={`text-[9px] tracking-[0.12em] ${muted}`}>
          {label}
        </label>

        <span className="text-xs tabular-nums">
          {Number.isInteger(value) ? value : value.toFixed(2)}
          {suffix}
        </span>
      </div>

      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full cursor-pointer accent-current"
      />
    </div>
  );
}

function Select({
  label,
  value,
  options,
  onChange,
  field,
  muted,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (value: string) => void;
  field: string;
  muted: string;
}) {
  return (
    <div>
      <label className={`mb-2 block text-[9px] tracking-[0.15em] ${muted}`}>
        {label}
      </label>

      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`w-full border px-3 py-2 text-xs outline-none ${field}`}
      >
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </div>
  );
}

function Color({
  label,
  value,
  onChange,
  muted,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  muted: string;
}) {
  return (
    <div>
      <label className={`mb-2 block text-[9px] tracking-[0.15em] ${muted}`}>
        {label}
      </label>

      <input
        type="color"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-8 w-full cursor-pointer border-0 bg-transparent"
      />
    </div>
  );
}
