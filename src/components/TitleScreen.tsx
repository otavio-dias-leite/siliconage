interface TitleScreenProps {
  onStart: () => void;
}

/**
 * Diegetic Live-World Title Screen:
 * Frames the sunlit 2.5D open grass meadow and animated 2D Chibi protagonist on the right,
 * placing a bespoke ink-outlined SVG emblem and clear primary CTA over calm sky negative space on the left.
 */
export function TitleScreen({ onStart }: TitleScreenProps) {
  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-6 sm:p-10 md:p-14">
      {/* Top quiet brand identifier */}
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold tracking-[0.18em] text-[#17151c]/80">
          SILICON AGE · 2.5D
        </span>
        <span className="hidden sm:inline text-xs font-semibold text-[#17151c]/70">
          Campo Aberto
        </span>
      </div>

      {/* Main Left-Third Title Lockup over open sky & meadow negative space */}
      <div className="max-w-md flex flex-col items-start gap-6 my-auto">
        <svg
          viewBox="0 0 420 128"
          className="w-[min(360px,84vw)] h-auto overflow-visible"
          role="img"
          aria-label="Silicon Age"
        >
          {/* Gothic crimson crest accent behind emblem */}
          <path
            d="M22 20 L38 6 L54 20 L46 28 L38 112 L30 28 Z"
            fill="#c42333"
            stroke="#141118"
            strokeWidth="4"
            strokeLinejoin="round"
          />
          <path
            d="M12 42 L38 30 L64 42 L50 50 L38 44 L26 50 Z"
            fill="#4c5260"
            stroke="#141118"
            strokeWidth="3.5"
            strokeLinejoin="round"
          />
          <text
            x="78"
            y="60"
            fill="#fffdf8"
            stroke="#141118"
            strokeWidth="9"
            paintOrder="stroke fill"
            fontFamily="JetBrains Mono, monospace"
            fontWeight="800"
            fontSize="44"
            letterSpacing="2"
          >
            SILICON
          </text>
          <text
            x="78"
            y="108"
            fill="#e63946"
            stroke="#141118"
            strokeWidth="9"
            paintOrder="stroke fill"
            fontFamily="JetBrains Mono, monospace"
            fontWeight="800"
            fontSize="44"
            letterSpacing="8"
          >
            AGE
          </text>
        </svg>

        <button
          type="button"
          data-start="true"
          onClick={(e) => {
            e.currentTarget.blur();
            onStart();
          }}
          className="pointer-events-auto ink-cta px-8 py-3.5 text-sm sm:text-base font-extrabold tracking-[0.14em] uppercase text-[#fffdf8] cursor-pointer whitespace-nowrap"
        >
          Jogar
        </button>
      </div>

      {/* Bottom single-line flat control hint */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] sm:text-xs font-semibold text-[#17151c]/85">
        <span>
          WASD Mover · Shift Correr · Espaço Pular · E Esquiva · Clique/J Golpe · Arrastar Câmera
        </span>
      </div>
    </div>
  );
}
