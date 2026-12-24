"use client";

type Props = {
  onClose: () => void;
  lightBackground: boolean;
};

const gestures = [
  ["PINCH", "Rotate the object"],
  ["OPEN PALM", "Create expanding waves"],
  ["FIST", "Pull particles into a black hole"],
  ["RELEASE FIST", "Explode particles outward"],
  ["TWO FINGERS", "Scatter particles and move through them"],
  ["POINT", "Repel nearby particles"],
  ["MOUSE DRAG", "Rotate the object manually"],
];

export default function GestureGuide({ onClose, lightBackground }: Props) {
  const text = lightBackground ? "text-black" : "text-white";
  const muted = lightBackground ? "text-black/50" : "text-white/45";
  const border = lightBackground ? "border-black/15" : "border-white/15";
  const panel = lightBackground ? "bg-white/90" : "bg-black/80";

  return (
    <div
      className={`absolute bottom-20 left-7 z-30 w-72 border ${border} ${panel} p-5 backdrop-blur-xl`}
    >
      <div className="mb-5 flex items-center justify-between">
        <h2 className={`text-[10px] tracking-[0.3em] ${text}`}>
          HOW TO INTERACT
        </h2>

        <button
          onClick={onClose}
          className={`text-sm ${muted} hover:opacity-100`}
        >
          ×
        </button>
      </div>

      <div className="space-y-3">
        {gestures.map(([gesture, action]) => (
          <div
            key={gesture}
            className="flex items-center justify-between gap-3"
          >
            <span className={`text-[9px] tracking-widest ${text}`}>
              {gesture}
            </span>

            <span className={`text-right text-[9px] ${muted}`}>{action}</span>
          </div>
        ))}
      </div>

      <div className={`mt-5 border-t ${border} pt-4`}>
        <p className={`text-[9px] leading-relaxed ${muted}`}>
          CAMERA ACCESS REQUIRED FOR HAND TRACKING. ALLOW CAMERA PERMISSION WHEN
          PROMPTED.
        </p>
      </div>
    </div>
  );
}
