import { useEffect, useRef } from 'react';
import { CITY_NPCS, CITY_PORTALS, getCityColliders } from '../shared/world.ts';
import type { MinimapSnapshot } from '../game/CityEngine.ts';

export function Minimap({ getSnapshot }: { getSnapshot: () => MinimapSnapshot | null }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let active = true;
    let timer = 0;

    const draw = () => {
      if (!active) return;
      const canvas = canvasRef.current;
      const snap = getSnapshot();
      if (canvas && snap) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const size = canvas.width;
          const half = size / 2;
          const scale = snap.interior === 'exterior' ? 1.55 : 4.2;

          ctx.clearRect(0, 0, size, size);
          ctx.save();
          ctx.beginPath();
          ctx.arc(half, half, half - 2, 0, Math.PI * 2);
          ctx.clip();

          // Base ground / water / interior floor
          ctx.fillStyle = snap.interior === 'exterior' ? '#3f4a3c' : '#27272a';
          ctx.fillRect(0, 0, size, size);

          ctx.translate(half, half);

          const toMap = (wx: number, wz: number) => ({
            mx: (wx - snap.x) * scale,
            my: (wz - snap.z) * scale,
          });

          if (snap.interior === 'exterior') {
            // Lagoon waterfront
            const waterTop = toMap(0, -56).my;
            ctx.fillStyle = '#0284c7';
            ctx.fillRect(-half, -half, size, Math.max(0, waterTop + half));

            // Main boulevard carriageway & cross-street
            const rLeft = toMap(-7.6, 0).mx;
            const rRight = toMap(7.6, 0).mx;
            ctx.fillStyle = '#52525b';
            ctx.fillRect(rLeft, -half, rRight - rLeft, size);

            const cTop = toMap(0, -19.5).my;
            const cBot = toMap(0, -8.5).my;
            ctx.fillRect(-half, cTop, size, cBot - cTop);

            // Sidewalks
            ctx.fillStyle = '#b49477';
            ctx.fillRect(toMap(-16.6, 0).mx, -half, toMap(-7.6, 0).mx - toMap(-16.6, 0).mx, size);
            ctx.fillRect(toMap(7.6, 0).mx, -half, toMap(16.6, 0).mx - toMap(7.6, 0).mx, size);

            // Central median green stripe
            ctx.fillStyle = '#15803d';
            ctx.fillRect(toMap(-0.8, 0).mx, toMap(0, -48).my, Math.max(2, 1.6 * scale), 84 * scale);

            // Buildings
            ctx.fillStyle = '#71717a';
            for (const b of getCityColliders(snap.city)) {
              if (b.id === 'water_edge') continue;
              const p1 = toMap(b.minX, b.minZ);
              ctx.fillRect(p1.mx, p1.my, (b.maxX - b.minX) * scale, (b.maxZ - b.minZ) * scale);
            }

            // Portals (Home / Work / Social Hub)
            for (const p of CITY_PORTALS) {
              const pt = toMap(p.exteriorPos.x, p.exteriorPos.z);
              ctx.fillStyle = p.interior === 'home' ? '#f59e0b' : p.interior === 'workplace' ? '#10b981' : '#38bdf8';
              ctx.beginPath();
              ctx.arc(pt.mx, pt.my, 4.2, 0, Math.PI * 2);
              ctx.fill();
              ctx.strokeStyle = '#ffffff';
              ctx.lineWidth = 1.2;
              ctx.stroke();
            }

            // NPCs
            ctx.fillStyle = '#fde047';
            for (const npc of CITY_NPCS[snap.city]) {
              if (npc.interior !== 'exterior') continue;
              const pt = toMap(npc.x, npc.z);
              ctx.beginPath();
              ctx.arc(pt.mx, pt.my, 2.0, 0, Math.PI * 2);
              ctx.fill();
            }
          }

          // Remote players
          ctx.fillStyle = '#38bdf8';
          for (const rp of snap.remotes) {
            const pt = toMap(rp.x, rp.z);
            ctx.beginPath();
            ctx.arc(pt.mx, pt.my, 2.6, 0, Math.PI * 2);
            ctx.fill();
          }

          // Rotating player directional arrow at center
          ctx.save();
          ctx.rotate(-snap.yaw + Math.PI);
          ctx.fillStyle = '#ffffff';
          ctx.strokeStyle = '#09090b';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(0, -6.5);
          ctx.lineTo(4.6, 5.5);
          ctx.lineTo(0, 2.8);
          ctx.lineTo(-4.6, 5.5);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();

          ctx.restore();
        }
      }
      timer = window.setTimeout(draw, 85);
    };

    draw();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [getSnapshot]);

  return (
    <div className="relative shrink-0 pointer-events-auto">
      <div className="w-[78px] h-[78px] sm:w-[92px] sm:h-[92px] rounded-full border-2 border-amber-300/85 shadow-lg bg-zinc-950 overflow-hidden">
        <canvas ref={canvasRef} width={112} height={112} className="w-full h-full block" />
      </div>
      <div className="absolute -top-1.5 left-1/2 -translate-x-1/2 w-5 h-5 rounded-full bg-zinc-950 border border-amber-300/85 text-[10px] font-bold text-white flex items-center justify-center shadow">
        N
      </div>
      <span className="sr-only">City radar minimap</span>
    </div>
  );
}
