import { useState } from 'react';
import { Anchor, ArrowLeft, Flame, Mountain, Ship, TrainFront, Wind } from 'lucide-react';
import worldMapUrl from '../assets/images/world_map_continent_1797623979125.jpg';
import { REGION_LIST, REGIONS } from '../game/WorldRegions';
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
      <div className="flex items-center justify-between px-4 sm:px-6 py-3 border-b-2 border-stone-800 bg-[#1a1721] shrink-0">
        <button
          type="button"
          onClick={onBack}
          className="ink-button cursor-pointer flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-bold text-stone-100"
        >
          <ArrowLeft className="w-4 h-4" />
          Voltar
        </button>

        <div className="text-center">
          <h2 className="text-sm sm:text-lg font-extrabold uppercase tracking-wider text-white">
            Mapa do Continente — Escolha seu Ponto de Chegada
          </h2>
          <p className="text-[11px] text-stone-300">
            Viajante: <strong className="text-amber-300">{characterName}</strong> · Você surgirá dentro do transporte escolhido
          </p>
        </div>

        <div className="hidden sm:flex items-center gap-1.5 text-xs text-cyan-300 font-bold">
          <Anchor className="w-4 h-4" />
          Mar Infinito ao redor
        </div>
      </div>

      {/* Fullscreen Illustrated Continent Map Container */}
      <div className="relative flex-1 flex items-center justify-center p-2 sm:p-4 overflow-hidden bg-[#0e1620]">
        <div className="relative w-full h-full max-w-[1340px] max-h-[750px] aspect-video rounded-xl overflow-hidden border-2 border-stone-700 shadow-2xl">
          <img
            src={worldMapUrl}
            alt="Mapa ilustrado do continente de Silicon Age com Pradaria, Região de Magma, Montanhas do Vento e Praia de Cristal"
            className="w-full h-full object-cover"
          />

          {/* Interactive Spawn Transport Pins */}
          {REGION_LIST.map((r) => {
            const isSelected = r.id === selected;
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => setSelected(r.id)}
                style={{
                  left: `${r.mapLeftPct}%`,
                  top: `${r.mapTopPct}%`,
                }}
                className={`absolute -translate-x-1/2 -translate-y-1/2 cursor-pointer transition-transform duration-150 ${
                  isSelected ? 'scale-110 z-20' : 'hover:scale-105 z-10'
                }`}
              >
                <div
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border-2 font-bold text-xs shadow-lg ${
                    isSelected
                      ? 'bg-[#1a1622] text-white border-amber-300 ring-2 ring-amber-300/60'
                      : 'bg-[#1a1622]/90 text-stone-200 border-stone-900'
                  }`}
                >
                  <span
                    className="w-6 h-6 rounded flex items-center justify-center text-stone-950 shrink-0"
                    style={{ backgroundColor: r.accentHex }}
                  >
                    <TransportIcon regionId={r.id} />
                  </span>
                  <div className="text-left leading-tight">
                    <div className="whitespace-nowrap">{r.name}</div>
                    <div className="text-[10px] text-amber-200 whitespace-nowrap">
                      {r.transportName}
                    </div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Bottom Selected Region Action Strip */}
      <div className="px-4 sm:px-6 py-3.5 border-t-2 border-stone-800 bg-[#1a1721] shrink-0">
        <div className="max-w-5xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className="w-11 h-11 rounded-lg border-2 border-stone-950 flex items-center justify-center text-stone-950 shrink-0"
              style={{ backgroundColor: activeRegion.accentHex }}
            >
              {activeRegion.id === 'mountains' ? (
                <Mountain className="w-5 h-5" />
              ) : (
                <TransportIcon regionId={activeRegion.id} />
              )}
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base font-extrabold text-white">{activeRegion.name}</h3>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-stone-800 text-amber-300">
                  {activeRegion.transportName}
                </span>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-stone-800 text-emerald-300">
                  {activeRegion.slimeName}
                </span>
              </div>
              <p className="text-xs text-stone-300 mt-0.5">{activeRegion.subtitle}</p>
            </div>
          </div>

          <button
            type="button"
            disabled={enteringWorld}
            onClick={() => onEmbarkRegion(activeRegion.id)}
            className="ink-cta w-full sm:w-auto cursor-pointer px-6 py-3 rounded text-sm font-extrabold uppercase tracking-wider text-white shrink-0 disabled:cursor-wait disabled:opacity-60"
          >
            {enteringWorld ? 'Conectando ao mundo…' : `Embarcar em ${activeRegion.transportName}`}
          </button>
        </div>
      </div>
    </div>
  );
}
