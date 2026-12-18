import { useEffect, useState } from 'react';
import { loadAdminWorldConfig, saveAdminWorldConfig, type AdminWorldConfig } from '../game/AdminWorldConfig';

const empty: AdminWorldConfig = { worldName: 'Silicon Age', monsters: [], dialogues: {}, terrain: [] };
type Area = 'monsters' | 'dialogues' | 'terrain';
const areas: Area[] = ['monsters', 'dialogues', 'terrain'];

export function AdminPanel({ onClose }: { onClose: () => void }) {
  const [config, setConfig] = useState<AdminWorldConfig>(empty);
  const [area, setArea] = useState<Area>('monsters');
  const [raw, setRaw] = useState('[]');
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState('');
  useEffect(() => {
    let active = true;
    loadAdminWorldConfig().then(value => {
      if (!active) return;
      const next = { ...empty, ...value };
      setConfig(next);
      setRaw(JSON.stringify(next.monsters, null, 2));
    }).catch(error => setMessage(error instanceof Error ? error.message : 'Falha ao carregar'))
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, []);
  const changeArea = (next: Area) => { setArea(next); setRaw(JSON.stringify(config[next], null, 2)); setMessage(''); };
  const add = () => {
    try {
      const value = JSON.parse(raw);
      if (area === 'dialogues') setRaw(JSON.stringify({ ...value, npc_guard: 'Novo diálogo...' }, null, 2));
      else {
        const entry = area === 'monsters'
          ? { id: crypto.randomUUID(), name: 'Novo monstro', region: 'meadow', x: 0, z: 0, level: 1 }
          : { id: crypto.randomUUID(), region: 'meadow', x: 0, z: 0, radius: 4, type: 'corruption', height: 1 };
        setRaw(JSON.stringify([...value, entry], null, 2));
      }
      setMessage('');
    } catch { setMessage('JSON inválido. Corrija antes de adicionar.'); }
  };
  const save = async () => {
    try {
      const parsed = JSON.parse(raw);
      if (area !== 'dialogues' && !Array.isArray(parsed)) throw new Error('Esta seção exige uma lista JSON.');
      if (area === 'dialogues' && (parsed === null || Array.isArray(parsed) || typeof parsed !== 'object')) throw new Error('Diálogos exigem um objeto JSON.');
      const next = { ...config, [area]: parsed };
      await saveAdminWorldConfig(next);
      setConfig(next);
      setMessage('Salvo no Firestore.');
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Não foi possível salvar.'); }
  };
  return <div className="fixed inset-0 z-[80] overflow-y-auto bg-black/90 p-3 backdrop-blur-sm sm:p-8" role="dialog" aria-modal="true" aria-label="Editor administrativo">
    <div className="ink-panel mx-auto max-w-5xl rounded-xl p-4 text-stone-100 sm:p-7">
      <header className="flex items-center justify-between gap-3"><div><p className="text-xs tracking-[.3em] text-red-300">SILICON AGE / ROOT ACCESS</p><h2 className="text-3xl font-black">World Editor</h2><p className="mt-1 text-xs text-stone-400">Configuração compartilhada persistida no Firestore.</p></div><button onClick={onClose} className="ink-button rounded px-4 py-2">Fechar</button></header>
      <nav className="mt-6 flex flex-wrap gap-2">{areas.map(item => <button key={item} onClick={() => changeArea(item)} className={`rounded px-4 py-2 text-xs font-bold uppercase ${area === item ? 'bg-red-800 text-white' : 'ink-button text-stone-300'}`}>{item === 'monsters' ? 'Monstros' : item === 'dialogues' ? 'Diálogos' : 'Terreno'}</button>)}</nav>
      <div className="mt-4 grid gap-4 md:grid-cols-[1fr_250px]"><section><div className="mb-2 flex items-center justify-between"><label className="text-sm font-bold">Dados JSON</label><button onClick={add} className="ink-button rounded px-3 py-1.5 text-xs">+ Adicionar</button></div><textarea value={raw} onChange={event => setRaw(event.target.value)} spellCheck={false} aria-label={`Dados de ${area}`} className="min-h-[420px] w-full rounded-lg border border-red-900/60 bg-[#08080b] p-4 font-mono text-xs text-emerald-200 outline-none focus:border-red-500" /><div className="mt-3 flex items-center gap-3"><button disabled={busy} onClick={save} className="ink-cta rounded px-5 py-2.5 text-sm font-bold disabled:opacity-50">Salvar no servidor</button><span role="status" className="text-xs text-stone-400">{busy ? 'Carregando…' : message}</span></div></section>
      <aside className="space-y-3 rounded-lg border border-white/10 bg-black/30 p-4 text-xs text-stone-300"><h3 className="text-sm font-bold text-white">Schema</h3><p><b className="text-red-300">Monstros</b><br/>id, name, region, x, z, level</p><p><b className="text-red-300">Diálogos</b><br/>Objeto chave/valor; chave identifica o NPC.</p><p><b className="text-red-300">Terreno</b><br/>id, region, x, z, radius, type, height</p><p className="text-amber-200">O editor salva os registros. O motor ainda precisa consumir essas configurações para alterar spawns, diálogos e terreno em tempo real.</p></aside></div>
    </div>
  </div>;
}
