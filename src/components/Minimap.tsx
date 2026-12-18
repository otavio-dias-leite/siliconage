import type { MinimapEntity } from '../game/types';

interface MinimapProps {
  playerX: number;
  playerZ: number;
  playerYaw: number;
  entities: MinimapEntity[];
  secretFound: boolean;
}

// World bounds for Castelo Carmesim: X in [-58, +26], Z in [-58, +56]
function toMapX(wx: number): number {
  return ((wx + 60) / 88) * 120;
}

function toMapY(wz: number): number {
  return ((wz + 58) / 118) * 120;
}

export function Minimap({
  playerX,
  playerZ,
  playerYaw,
  entities,
  secretFound,
}: MinimapProps) {
  const px = toMapX(playerX);
  const py = toMapY(playerZ);
  const arrowDeg = (-playerYaw * 180) / Math.PI;

  return (
    <div
      className="gothic-frame relative w-[80px] h-[80px] sm:w-[138px] sm:h-[138px] overflow-hidden select-none shrink-0"
      aria-label="Minimapa do Castelo Carmesim"
    >
      <svg viewBox="0 0 120 120" className="w-full h-full block bg-[#0c0813]">
        {/* Architectural Floor Footprint of Castelo Carmesim */}
        {/* Exterior Lookout */}
        <rect
          x={toMapX(-12)}
          y={toMapY(38)}
          width={toMapX(12) - toMapX(-12)}
          height={toMapY(54) - toMapY(38)}
          fill="#2d263b"
          stroke="#4b3d63"
          strokeWidth="0.8"
        />
        {/* Bridge */}
        <rect
          x={toMapX(-5)}
          y={toMapY(16)}
          width={toMapX(5) - toMapX(-5)}
          height={toMapY(38) - toMapY(16)}
          fill="#372e47"
          stroke="#574773"
          strokeWidth="0.8"
        />
        {/* Courtyard */}
        <rect
          x={toMapX(-22)}
          y={toMapY(-12)}
          width={toMapX(22) - toMapX(-22)}
          height={toMapY(16) - toMapY(-12)}
          fill="#2b2338"
          stroke="#4e4066"
          strokeWidth="0.8"
        />
        {/* Arcane Library (West Wing) */}
        <rect
          x={toMapX(-44)}
          y={toMapY(-10)}
          width={toMapX(-22) - toMapX(-44)}
          height={toMapY(12) - toMapY(-10)}
          fill="#1b2d42"
          stroke="#22d3ee"
          strokeWidth="0.8"
        />
        {/* Secret Vault (revealed when discovered) */}
        {secretFound && (
          <rect
            x={toMapX(-56)}
            y={toMapY(-6)}
            width={toMapX(-44) - toMapX(-56)}
            height={toMapY(8) - toMapY(-6)}
            fill="#2b1945"
            stroke="#c084fc"
            strokeWidth="0.9"
          />
        )}
        {/* Throne Hall (North Nave) */}
        <rect
          x={toMapX(-18)}
          y={toMapY(-54)}
          width={toMapX(18) - toMapX(-18)}
          height={toMapY(-12) - toMapY(-54)}
          fill="#35192a"
          stroke="#991b2b"
          strokeWidth="0.9"
        />

        {/* Entities: NPCs, Chests, Enemies, Boss */}
        {entities.map((e, idx) => {
          const ex = toMapX(e.x);
          const ey = toMapY(e.z);
          if (e.type === 'boss') {
            return (
              <polygon
                key={idx}
                points={`${ex},${ey - 4} ${ex + 4},${ey} ${ex},${ey + 4} ${ex - 4},${ey}`}
                fill="#ff2a55"
                stroke="#fde047"
                strokeWidth="0.9"
              />
            );
          }
          if (e.type === 'enemy') {
            return <circle key={idx} cx={ex} cy={ey} r="2.2" fill="#ef4444" />;
          }
          if (e.type === 'npc') {
            return <circle key={idx} cx={ex} cy={ey} r="2.4" fill="#22d3ee" />;
          }
          if (e.type === 'chest') {
            return <rect key={idx} x={ex - 2} y={ey - 2} width="4" height="4" fill="#f59e0b" />;
          }
          return <circle key={idx} cx={ex} cy={ey} r="2" fill="#c084fc" />;
        })}

        {/* Player Directional Arrow (matches Crimson Triangle in reference HUD) */}
        <g transform={`translate(${px}, ${py}) rotate(${arrowDeg})`}>
          <polygon
            points="0,-5 3.6,4 0,2 -3.6,4"
            fill="#ff2a4b"
            stroke="#ffffff"
            strokeWidth="0.8"
          />
        </g>
      </svg>

      {/* Cardinal Compass Labels */}
      <span className="absolute top-0.5 left-1/2 -translate-x-1/2 text-[10px] font-gothic font-bold text-[#e2d8f0] hud-text-shadow pointer-events-none">
        N
      </span>
      <span className="absolute bottom-0.5 left-1/2 -translate-x-1/2 text-[10px] font-gothic font-bold text-[#a99bc2] hud-text-shadow pointer-events-none">
        S
      </span>
      <span className="absolute left-1 top-1/2 -translate-y-1/2 text-[10px] font-gothic font-bold text-[#a99bc2] hud-text-shadow pointer-events-none">
        O
      </span>
      <span className="absolute right-1 top-1/2 -translate-y-1/2 text-[10px] font-gothic font-bold text-[#a99bc2] hud-text-shadow pointer-events-none">
        L
      </span>
    </div>
  );
}
