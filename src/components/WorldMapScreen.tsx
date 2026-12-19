import { useState } from 'react';
import { Anchor, ArrowLeft, Flame, MapPin, Mountain, Ship, TrainFront, Wind } from 'lucide-react';
import { REGION_LIST, REGIONS } from '../game/WorldRegions';
import { AlphaSprite } from './SpriteArt';
import type { RegionId } from '../game/types';

interface WorldMapScreenProps {
  characterName: string;
  currentRegion: RegionId;
  onBack: () => void;
  enteringWorld?: boolean;
  onEmbarkRegion: (regionId: RegionId) => void;
}

function TransportIcon({ regionId }: { regionId: RegionId }) {
  if (regionId === 'meadow') return <TrainFront className="w-4 h-4" />;
  if (regionId === 'magma') return <Flame className="w-4 h-4" />;
  if (regionId === 'mountains') return <Wind className="w-4 h-4" />;
  return <Ship className="w-4 h-4" />;
}

/** Escolas no mapa: clicar seleciona a região onde a escola fica. */
const SCHOOL_PINS: Array<{
  label: string;
  spriteKey: string;
  regionId: RegionId;
  leftPct: number;
  topPct: number;
}> = [
  { label: 'Escola de Magos', spriteKey: 'schools.torre_magos', regionId: 'mountains', leftPct: 25, topPct: 40 },
  { label: 'Escola de Guerreiros', spriteKey: 'schools.academia_guerreiros', regionId: 'meadow', leftPct: 20, topPct: 70 },
  { label: 'Escola de Ladinos', spriteKey: 'schools.guilda_ladinos', regionId: 'beach', leftPct: 79, topPct: 55 },
];

/** Tipos de chão do mundo dividido (nível = altura do terreno). */
const GROUND_LEGEND: Array<{ label: string; swatch: string }> = [
  { label: 'Praia · nível 0', swatch: '#e8cf8f' },
  { label: 'Plano · nível 1', swatch: '#57a64b' },
  { label: 'Planalto · níveis 2–10', swatch: '#8d99ae' },
  { label: 'Magma', swatch: '#d93a1e' },
  { label: 'Água · Mar Infinito', swatch: '#1d7fb8' },
];

/**
 * Mapa novo desenhado em SVG (sem a imagem JPG legada do continente):
 * regiões divididas por bioma e chão por tipo — praia 0, plano 1,
 * planalto 2–10 (curvas de nível), magma e água ao redor.
 * Coordenadas casam com mapLeftPct/mapTopPct de REGIONS (viewBox 1000×625).
 */
function ContinentSvg() {
  return (
    <svg
      viewBox="0 0 1000 625"
      preserveAspectRatio="none"
      className="absolute inset-0 h-full w-full"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="sa-sea" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#2a9fd8" />
          <stop offset="55%" stopColor="#1d7fb8" />
          <stop offset="100%" stopColor="#125a8a" />
        </linearGradient>
        <radialGradient id="sa-meadow" cx="0.5" cy="0.5" r="0.55">
          <stop offset="0%" stopColor="#6fbf57" />
          <stop offset="100%" stopColor="#3e7d38" />
        </radialGradient>
        <radialGradient id="sa-magma" cx="0.5" cy="0.45" r="0.6">
          <stop offset="0%" stopColor="#5a2320" />
          <stop offset="70%" stopColor="#33161a" />
          <stop offset="100%" stopColor="#241016" />
        </radialGradient>
        <radialGradient id="sa-mountains" cx="0.5" cy="0.45" r="0.6">
          <stop offset="0%" stopColor="#aebfd2" />
          <stop offset="100%" stopColor="#5d718c" />
        </radialGradient>
        <radialGradient id="sa-beach" cx="0.5" cy="0.5" r="0.55">
          <stop offset="0%" stopColor="#f2dd9e" />
          <stop offset="100%" stopColor="#dfba6d" />
        </radialGradient>
        <clipPath id="sa-continent">
          <path d="M150,120 C230,55 400,45 540,70 C700,45 850,90 885,210 C915,315 860,430 760,500 C640,580 430,585 300,540 C175,498 95,420 90,300 C86,215 105,155 150,120 Z" />
        </clipPath>
      </defs>

      {/* Mar Infinito */}
      <rect width="1000" height="625" fill="url(#sa-sea)" />
      {[
        [60, 70], [200, 40], [420, 34], [660, 40], [920, 70], [945, 250],
        [930, 470], [820, 575], [560, 600], [300, 595], [70, 540], [45, 330],
        [120, 600], [760, 30], [40, 180], [960, 380],
      ].map(([x, y], i) => (
        <path
          key={i}
          d={`M${x - 22},${y} q11,-9 22,0 q11,9 22,0`}
          fill="none"
          stroke="#bfe9ff"
          strokeWidth="4"
          strokeLinecap="round"
          opacity="0.65"
        />
      ))}

      <g clipPath="url(#sa-continent)">
        {/* Base: plano verde (nível 1) */}
        <rect width="1000" height="625" fill="url(#sa-meadow)" />

        {/* Montanhas do Vento — planalto 2–10, noroeste */}
        <ellipse cx="185" cy="185" rx="235" ry="185" fill="url(#sa-mountains)" />
        {/* Curvas de nível do planalto */}
        {[150, 118, 86, 54].map((r, i) => (
          <ellipse
            key={r}
            cx="175"
            cy="180"
            rx={r * 1.25}
            ry={r}
            fill="none"
            stroke="#e8f2fb"
            strokeWidth="2.5"
            strokeDasharray="7 6"
            opacity={0.35 + i * 0.14}
          />
        ))}
        {/* Picos nevados */}
        {[
          [105, 215, 62], [168, 175, 84], [235, 220, 58], [140, 120, 52], [255, 140, 48],
        ].map(([x, y, s], i) => (
          <g key={i}>
            <path d={`M${x - s / 2},${y} L${x},${y - s} L${x + s / 2},${y} Z`} fill="#42566e" stroke="#141118" strokeWidth="3" strokeLinejoin="round" />
            <path d={`M${x - s / 5},${y - s * 0.62} L${x},${y - s} L${x + s / 5},${y - s * 0.62} L${x + s / 10},${y - s * 0.5} L${x},${y - s * 0.6} L${x - s / 10},${y - s * 0.5} Z`} fill="#ffffff" />
          </g>
        ))}

        {/* Região de Magma — nordeste */}
        <ellipse cx="720" cy="200" rx="245" ry="190" fill="url(#sa-magma)" />
        {/* Vulcão */}
        <path d="M640,265 L715,140 L790,265 Z" fill="#2b1518" stroke="#141118" strokeWidth="3" strokeLinejoin="round" />
        <ellipse cx="715" cy="148" rx="34" ry="11" fill="#ff6a26" />
        <ellipse cx="715" cy="148" rx="18" ry="6" fill="#ffc93c" />
        {/* Rios/fendas de magma */}
        {[
          'M715,160 C700,215 660,245 610,300',
          'M728,162 C760,220 810,250 845,320',
          'M715,165 C712,235 730,285 705,345',
          'M560,180 C610,205 640,190 690,225',
        ].map((d, i) => (
          <path key={i} d={d} fill="none" stroke="#f95826" strokeWidth="9" strokeLinecap="round" opacity="0.9" />
        ))}
        {[
          'M715,160 C700,215 660,245 610,300',
          'M728,162 C760,220 810,250 845,320',
        ].map((d, i) => (
          <path key={i} d={d} fill="none" stroke="#ffc93c" strokeWidth="3.5" strokeLinecap="round" />
        ))}
        {/* Torres de obsidiana */}
        {[[600, 130], [820, 150], [640, 320]].map(([x, y], i) => (
          <path key={i} d={`M${x - 14},${y + 34} L${x},${y - 34} L${x + 14},${y + 34} Z`} fill="#17121f" stroke="#e0344a" strokeWidth="2" />
        ))}

        {/* Praia de Cristal — areia (nível 0) sudeste */}
        <ellipse cx="690" cy="440" rx="250" ry="165" fill="url(#sa-beach)" />
        {/* Cristais */}
        {[[600, 470, 30], [770, 480, 38], [720, 380, 24], [815, 415, 26]].map(([x, y, s], i) => (
          <path
            key={i}
            d={`M${x},${y - s} L${x + s * 0.42},${y} L${x},${y + s * 0.3} L${x - s * 0.42},${y} Z`}
            fill="#7fe7ff"
            stroke="#141118"
            strokeWidth="2.5"
            opacity="0.92"
          />
        ))}
        {/* Palmeiras */}
        {[[575, 420], [800, 520], [655, 520]].map(([x, y], i) => (
          <g key={i} stroke="#2e7d32" strokeWidth="6" strokeLinecap="round" fill="none">
            <path d={`M${x},${y} q4,-26 14,-38`} stroke="#8a5a33" />
            <path d={`M${x + 14},${y - 38} q-24,-14 -38,-4 M${x + 14},${y - 38} q0,-24 16,-32 M${x + 14},${y - 38} q24,-12 36,2`} />
          </g>
        ))}

        {/* Vila da Pradaria — plano (nível 1), centro-sul */}
        <ellipse cx="335" cy="395" rx="215" ry="160" fill="url(#sa-meadow)" opacity="0.95" />
        {/* Árvores da pradaria */}
        {[
          [215, 330], [265, 300], [440, 320], [470, 420], [240, 470], [420, 490], [180, 415],
        ].map(([x, y], i) => (
          <g key={i}>
            <rect x={x - 4} y={y + 8} width="8" height="20" fill="#6b4423" />
            <circle cx={x} cy={y} r="24" fill="#2f7a33" stroke="#141118" strokeWidth="2.5" />
            <circle cx={x - 8} cy={y - 9} r="9" fill="#57a64b" />
          </g>
        ))}
        {/* Praça + Farol Silícico + casinhas */}
        <circle cx="335" cy="400" r="52" fill="#d9c49a" stroke="#141118" strokeWidth="3" />
        {/* Anel de runas da praça */}
        <circle cx="335" cy="402" r="30" fill="none" stroke="#22d3ee" strokeWidth="3" strokeDasharray="7 6" opacity="0.85" />
        {/* Pedestal + cristal flutuante do farol */}
        <path d="M318,404 L352,404 L344,378 L326,378 Z" fill="#3a3648" stroke="#141118" strokeWidth="2.5" strokeLinejoin="round" />
        <rect x="314" y="402" width="42" height="9" rx="3" fill="#26222f" stroke="#141118" strokeWidth="2.5" />
        <circle cx="335" cy="348" r="21" fill="#22d3ee" opacity="0.28" />
        <path d="M335,322 L350,348 L335,376 L320,348 Z" fill="#22d3ee" stroke="#141118" strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M335,322 L350,348 L335,348 Z" fill="#a5f3fc" opacity="0.9" />
        <text x="335" y="432" textAnchor="middle" fontSize="15" fontWeight="800" fill="#fff7ed" stroke="#141118" strokeWidth="3.5" paintOrder="stroke" fontFamily="'JetBrains Mono', monospace">
          Farol Silícico
        </text>
        {[[258, 378], [398, 378], [272, 438], [388, 438]].map(([x, y], i) => (
          <g key={i}>
            <rect x={x - 20} y={y} width="40" height="30" fill="#f3e5cf" stroke="#141118" strokeWidth="2.5" />
            <path d={`M${x - 26},${y} L${x},${y - 24} L${x + 26},${y} Z`} fill="#a31f30" stroke="#141118" strokeWidth="2.5" strokeLinejoin="round" />
          </g>
        ))}

        {/* Estradas ligando as regiões */}
        <path d="M335,395 C300,320 240,260 185,205" fill="none" stroke="#e8d9ae" strokeWidth="10" strokeDasharray="16 10" strokeLinecap="round" opacity="0.85" />
        <path d="M360,380 C480,330 600,270 695,225" fill="none" stroke="#e8d9ae" strokeWidth="10" strokeDasharray="16 10" strokeLinecap="round" opacity="0.85" />
        <path d="M380,420 C480,435 580,435 655,430" fill="none" stroke="#e8d9ae" strokeWidth="10" strokeDasharray="16 10" strokeLinecap="round" opacity="0.85" />
      </g>

      {/* Costa: faixa de praia (nível 0) + contorno ink */}
      <path
        d="M150,120 C230,55 400,45 540,70 C700,45 850,90 885,210 C915,315 860,430 760,500 C640,580 430,585 300,540 C175,498 95,420 90,300 C86,215 105,155 150,120 Z"
        fill="none"
        stroke="#e8cf8f"
        strokeWidth="17"
        opacity="0.95"
      />
      <path
        d="M150,120 C230,55 400,45 540,70 C700,45 850,90 885,210 C915,315 860,430 760,500 C640,580 430,585 300,540 C175,498 95,420 90,300 C86,215 105,155 150,120 Z"
        fill="none"
        stroke="#141118"
        strokeWidth="4"
      />
    </svg>
  );
}

export function WorldMapScreen({
  characterName,
  currentRegion,
  onBack,
  enteringWorld = false,
  onEmbarkRegion,
}: WorldMapScreenProps) {
  const [selected, setSelected] = useState<RegionId>(currentRegion);
  const activeRegion = REGIONS[selected];

  return (
    <div
      className="fixed inset-0 z-30 flex flex-col bg-[#141118] text-stone-100 select-none overflow-hidden"
      data-testid="world-map-screen"
    >
      {/* Top Bar */}
      <div className="flex shrink-0 items-center justify-between gap-3 px-4 sm:px-6 py-2.5 border-b-2 border-stone-800 bg-[#1a1721]">
        <button
          type="button"
          onClick={onBack}
          className="ink-button cursor-pointer flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-bold text-stone-100"
        >
          <ArrowLeft className="w-4 h-4" />
          Voltar
        </button>

        <div className="text-center min-w-0">
          <h2 className="truncate text-sm sm:text-xl font-extrabold uppercase tracking-wider text-white">
            Mapa do Continente — Escolha seu Ponto de Chegada
          </h2>
          <p className="truncate text-xs text-stone-300">
            Viajante: <strong className="text-amber-300">{characterName}</strong> · Você surgirá dentro do transporte escolhido
          </p>
        </div>

        <div className="hidden md:flex items-center gap-1.5 text-sm text-cyan-300 font-bold shrink-0">
          <Anchor className="w-4 h-4" />
          Mar Infinito ao redor
        </div>
      </div>

      {/* Mapa novo em SVG */}
      <div className="relative min-h-0 flex-1 p-2 sm:p-4 bg-[#0e1620]">
        <div className="relative h-full w-full overflow-hidden rounded-2xl border-2 border-stone-700 shadow-2xl">
          <ContinentSvg />

          {/* Marcadores das escolas */}
          {SCHOOL_PINS.map((pin) => (
            <button
              key={pin.label}
              type="button"
              title={`${pin.label} — ${REGIONS[pin.regionId].name}`}
              aria-label={`${pin.label}, em ${REGIONS[pin.regionId].name}`}
              onClick={() => setSelected(pin.regionId)}
              style={{ left: `${pin.leftPct}%`, top: `${pin.topPct}%` }}
              className="absolute z-10 -translate-x-1/2 -translate-y-1/2 cursor-pointer transition-transform duration-150 hover:scale-110"
            >
              <span className="flex flex-col items-center">
                <AlphaSprite assetKey={pin.spriteKey} size={54} />
                <span className="mt-0.5 hidden whitespace-nowrap rounded-md border border-stone-950 bg-[#1a1622]/92 px-2 py-0.5 text-[11px] font-extrabold text-stone-100 sm:block">
                  {pin.label}
                </span>
              </span>
            </button>
          ))}

          {/* Marcadores das regiões / veículos */}
          {REGION_LIST.map((r) => {
            const isSelected = r.id === selected;
            const isCurrent = r.id === currentRegion;
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => setSelected(r.id)}
                aria-pressed={isSelected}
                style={{ left: `${r.mapLeftPct}%`, top: `${r.mapTopPct}%` }}
                className={`absolute -translate-x-1/2 -translate-y-1/2 cursor-pointer transition-transform duration-150 ${
                  isSelected ? 'scale-110 z-20' : 'hover:scale-105 z-10'
                }`}
              >
                <span
                  className={`flex items-center gap-2 rounded-xl border-2 px-3 py-2 font-bold text-sm shadow-lg ${
                    isSelected
                      ? 'sa-pulse-ring bg-[#1a1622] text-white border-amber-300'
                      : 'bg-[#1a1622]/92 text-stone-200 border-stone-950'
                  }`}
                >
                  <span
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-stone-950"
                    style={{ backgroundColor: r.accentHex }}
                  >
                    <TransportIcon regionId={r.id} />
                  </span>
                  <span className="text-left leading-tight">
                    <span className="block whitespace-nowrap">{r.name}</span>
                    <span className="block whitespace-nowrap text-[11px] text-amber-200">
                      {r.transportName}
                      {isCurrent ? ' · você está aqui' : ''}
                    </span>
                  </span>
                  {isCurrent && <MapPin className="h-4 w-4 shrink-0 text-red-400" />}
                </span>
              </button>
            );
          })}

          {/* Legenda dos tipos de chão */}
          <div className="sa-panel absolute bottom-2.5 left-2.5 z-10 rounded-2xl px-3.5 py-2.5">
            <p className="mb-1.5 text-[11px] font-extrabold uppercase tracking-wider text-red-300">
              Chão por tipo
            </p>
            <ul className="space-y-1">
              {GROUND_LEGEND.map((g) => (
                <li key={g.label} className="flex items-center gap-2 text-[11px] font-bold text-stone-100">
                  <span
                    className="h-3.5 w-5 shrink-0 rounded border border-stone-950"
                    style={{ backgroundColor: g.swatch }}
                  />
                  {g.label}
                </li>
              ))}
            </ul>
          </div>

          <AlphaSprite
            assetKey="creatures.slime"
            size={58}
            className="sa-bob absolute bottom-2 right-3 z-10 hidden sm:inline-block"
          />
        </div>
      </div>

      {/* Faixa da região selecionada */}
      <div className="shrink-0 border-t-2 border-stone-800 bg-[#1a1721] px-4 sm:px-6 py-3">
        <div className="mx-auto flex max-w-[1500px] flex-col items-center justify-between gap-3 sm:flex-row">
          <div className="flex items-center gap-3.5">
            <div
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-2 border-stone-950 text-stone-950"
              style={{ backgroundColor: activeRegion.accentHex }}
            >
              {activeRegion.id === 'mountains' ? (
                <Mountain className="w-6 h-6" />
              ) : (
                <TransportIcon regionId={activeRegion.id} />
              )}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-lg font-extrabold text-white leading-none">{activeRegion.name}</h3>
                <span className="rounded-full bg-stone-800 px-2.5 py-0.5 text-[11px] font-bold text-amber-300">
                  {activeRegion.transportName}
                </span>
                <span className="rounded-full bg-stone-800 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
                  {activeRegion.slimeName}
                </span>
              </div>
              <p className="mt-1 text-sm text-stone-300">{activeRegion.subtitle}</p>
            </div>
          </div>

          <button
            type="button"
            disabled={enteringWorld}
            onClick={() => onEmbarkRegion(activeRegion.id)}
            className="ink-cta w-full shrink-0 cursor-pointer rounded-xl px-7 py-3.5 text-base font-extrabold uppercase tracking-wider text-white disabled:cursor-wait disabled:opacity-60 sm:w-auto"
          >
            {enteringWorld ? 'Conectando ao mundo…' : `Embarcar em ${activeRegion.transportName}`}
          </button>
        </div>
      </div>
    </div>
  );
}
