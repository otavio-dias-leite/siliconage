import { useState } from 'react';
import { ELEMENT_TYPES, type ElementType } from '../game/alpha/elements';
import {
  applyCreativeCommand, loadCreativeState, saveCreativeState,
  type CreativeState,
} from '../game/alpha/adminCreative';
import type { GroundLevel } from '../game/alpha/worldGrid';

/** Fase 2: Modo Admin Criativo — chão, criaturas, árvores e geradores. */
export function CreativeAdminPanel() {
  const [state, setState] = useState<CreativeState>(() => loadCreativeState());
  const [element, setElement] = useState<ElementType>('terra');
  const [level, setLevel] = useState<GroundLevel>(1);
  const [species, setSpecies] = useState('cavalo');
  const [gx, setGx] = useState(0);
  const [gz, setGz] = useState(0);

  const run = (cmd: Parameters<typeof applyCreativeCommand>[1]) => {
    const next = applyCreativeCommand(state, cmd);
    setState(next);
    saveCreativeState(next);
    window.dispatchEvent(new CustomEvent('siliconage:creative', { detail: next }));
  };
  const uid = (p: string) => `${p}_${Date.now().toString(36)}`;

  const btn = 'ink-button px-3 py-2 rounded text-xs font-bold text-stone-100 cursor-pointer';
  const sel = 'rounded bg-stone-950 border border-stone-700 px-2 py-1.5 text-xs text-white';

  return (
    <section className="mt-4 rounded-xl border-2 border-red-900 bg-black/70 p-4 text-stone-100">
      <h3 className="text-sm font-extrabold uppercase tracking-wider text-red-300">Modo Criativo Alpha 1.0</h3>
      <p className="mt-1 text-[11px] text-stone-400">
        Altere o chão (blocos 4x4, níveis 0 praia · 1 plano · 2–10 planalto), adicione criaturas,
        árvores vivas e geradores. Salvo neste aparelho e aplicado ao mundo.
      </p>
      <div className="mt-3 flex flex-wrap items-end gap-2">
        <label className="text-[11px]">X<input type="number" value={gx} onChange={(e) => setGx(Number(e.target.value))} className={`${sel} ml-1 w-16`} /></label>
        <label className="text-[11px]">Z<input type="number" value={gz} onChange={(e) => setGz(Number(e.target.value))} className={`${sel} ml-1 w-16`} /></label>
        <label className="text-[11px]">Nível
          <select value={level} onChange={(e) => setLevel(Number(e.target.value) as GroundLevel)} className={`${sel} ml-1`}>
            {Array.from({ length: 11 }, (_, i) => <option key={i} value={i}>{i}{i === 0 ? ' praia' : i === 1 ? ' plano' : ' planalto'}</option>)}
          </select>
        </label>
        <label className="text-[11px]">Tipo
          <select value={element} onChange={(e) => setElement(e.target.value as ElementType)} className={`${sel} ml-1`}>
            {ELEMENT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </label>
        <button type="button" className={btn} onClick={() => run({ type: 'setGround', gx, gz, level, element })}>Alterar chão</button>
      </div>
      <div className="mt-3 flex flex-wrap items-end gap-2">
        <label className="text-[11px]">Criatura
          <select value={species} onChange={(e) => setSpecies(e.target.value)} className={`${sel} ml-1`}>
            {['cavalo', 'slime', 'lobo', 'galinha'].map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </label>
        <button type="button" className={btn} onClick={() => run({ type: 'addCreature', species, element, id: uid(species) })}>Adicionar criatura</button>
        <button type="button" className={btn} onClick={() => run({ type: 'addTree', element, id: uid('arvore') })}>Adicionar árvore viva</button>
        <button type="button" className={btn} onClick={() => run({
          type: 'addSpawner',
          spawner: { id: uid('spawner'), species, gx, gz, intervalSec: 30, maxAlive: 5, element },
        })}>Adicionar gerador</button>
      </div>
      <div className="mt-3 grid gap-1 text-[11px] text-stone-300">
        <p>Chão editado: {state.ground.length} bloco(s) · Criaturas/árvores: {state.creatures.length} · Geradores: {state.spawners.length}</p>
        {state.creatures.slice(-6).map((c) => (
          <div key={c.id} className="flex items-center justify-between gap-2 rounded bg-stone-950 px-2 py-1">
            <span>{c.name} ({c.species}/{c.element}) · vida {c.stats.vida}</span>
            <span className="flex gap-1">
              <button type="button" className={btn} onClick={() => run({ type: 'editCreature', id: c.id, vida: c.stats.vida + 10 })}>+10 vida</button>
              <button type="button" className={btn} onClick={() => run({ type: 'removeCreature', id: c.id })}>Remover</button>
            </span>
          </div>
        ))}
        {state.spawners.map((s) => (
          <div key={s.id} className="flex items-center justify-between gap-2 rounded bg-stone-950 px-2 py-1">
            <span>Gerador de {s.species} em ({s.gx},{s.gz}) a cada {s.intervalSec}s (máx {s.maxAlive})</span>
            <button type="button" className={btn} onClick={() => run({ type: 'removeSpawner', id: s.id })}>Remover</button>
          </div>
        ))}
      </div>
    </section>
  );
}
