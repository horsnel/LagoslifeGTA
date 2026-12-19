import { useRef, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Zap } from 'lucide-react';

export function TouchJoystick({
  onMove,
  onSprint,
}: {
  onMove: (x: number, z: number) => void;
  onSprint: (active: boolean) => void;
}) {
  const padRef = useRef<HTMLDivElement>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [sprinting, setSprinting] = useState(false);

  const handleTouch = (clientX: number, clientY: number) => {
    const el = padRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.34;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setKnob({ x: dx, y: dy });
    onMove(dx / maxR, dy / maxR);
  };

  return (
    <div className="md:hidden fixed bottom-20 left-4 right-4 z-20 flex items-end justify-between pointer-events-none">
      {/* Subtle Circular Joystick Pad with Directional Chevrons */}
      <div
        ref={padRef}
        onTouchStart={(e) => handleTouch(e.touches[0].clientX, e.touches[0].clientY)}
        onTouchMove={(e) => handleTouch(e.touches[0].clientX, e.touches[0].clientY)}
        onTouchEnd={() => {
          setKnob({ x: 0, y: 0 });
          onMove(0, 0);
        }}
        className="w-28 h-28 rounded-full bg-zinc-950/42 border-2 border-white/30 relative pointer-events-auto touch-none flex items-center justify-center shadow-lg"
      >
        <ChevronUp className="w-3.5 h-3.5 text-white/45 absolute top-1.5" />
        <ChevronDown className="w-3.5 h-3.5 text-white/45 absolute bottom-1.5" />
        <ChevronLeft className="w-3.5 h-3.5 text-white/45 absolute left-1.5" />
        <ChevronRight className="w-3.5 h-3.5 text-white/45 absolute right-1.5" />
        <div
          style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}
          className="w-11 h-11 rounded-full bg-white/80 border-2 border-zinc-200/90 shadow-md transition-transform duration-75"
        />
      </div>

      {/* Sleek Circular Run Button */}
      <button
        type="button"
        onTouchStart={() => {
          setSprinting(true);
          onSprint(true);
        }}
        onTouchEnd={() => {
          setSprinting(false);
          onSprint(false);
        }}
        className={`w-16 h-16 rounded-full border-2 pointer-events-auto flex flex-col items-center justify-center gap-0.5 shadow-lg transition-colors ${
          sprinting
            ? 'bg-amber-500 text-zinc-950 border-amber-200'
            : 'bg-zinc-950/55 text-white border-white/35'
        }`}
      >
        <Zap className="w-5 h-5" />
        <span className="text-[10px] font-bold leading-none">Run</span>
      </button>
    </div>
  );
}
