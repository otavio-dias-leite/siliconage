import { useEffect, useRef, useState } from 'react';
import { loadAdminWorldConfig, saveAdminWorldConfig, type AdminWorldConfig } from '../game/AdminWorldConfig';
import type { WorldSpriteAsset } from '../game/WorldContentSystem';

const empty: AdminWorldConfig = { worldName: 'Silicon Age', monsters: [], dialogues: {}, terrain: [], assets: [] };
type Area = 'sprites' | 'monsters' | 'dialogues' | 'terrain';
const areas: Area[] = ['sprites', 'monsters', 'dialogues', 'terrain'];
const regions = ['meadow', 'magma', 'mountains', 'beach'] as const;
const locations = ['overworld', 'tavern', 'blacksmith', 'alchemist', 'house'] as const;

const newAsset = (): WorldSpriteAsset => ({
  id: crypto.randomUUID(),
  name: 'Nova entidade',
  kind: 'monster',
  spriteUrl: '',
  region: 'meadow',
  location: 'overworld',
  x: 0,
  z: 0,
  scale: 1.8,
  rows: 1,
  columns: 1,
  fps: 8,
  frameCount: 1,
});

function SpriteSheetPreview({ asset }: { asset: WorldSpriteAsset }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || !asset.spriteUrl) return;
    let alive = true;
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => {
      if (!alive) return;
      const columns = Math.max(1, asset.columns || 1);
      const rows = Math.max(1, asset.rows || 1);
      const width = image.naturalWidth / columns;
      const height = image.naturalHeight / rows;
      canvas.width = Math.max(1, Math.floor(width));
      canvas.height = Math.max(1, Math.floor(height));
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(image, 0, 0, width, height, 0, 0, canvas.width, canvas.height);
      setError('');
    };
    image.onerror = () => alive && setError('Não foi possível carregar ou ler a imagem.');
    image.src = asset.spriteUrl;
    return () => { alive = false; image.src = ''; };
  }, [asset.spriteUrl, asset.rows, asset.columns]);

  return <div className="flex min-h-40 flex-col items-center justify-center rounded-xl border border-white/10 bg-[#09090c] p-3">
    {asset.spriteUrl ? <canvas ref={canvasRef} className="max-h-32 max-w-full object-contain [image-rendering:pixelated]" /> : <span className="text-xs text-stone-500">Cole a URL de uma spritesheet</span>}
    <span className="mt-2 text-[10px] text-stone-500">{asset.columns} colunas × {asset.rows} linhas · quadro 1</span>
    {error && <span className="mt-1 text-[10px] text-red-300">{error}</span>}
  </div>;
}

export function AdminPanel({ onClose }: { onClose: () => void }) {
  const [config, setConfig] = useState<AdminWorldConfig>(empty);
  const [area, setArea] = useState<Area>('sprites');
  const [raw, setRaw] = useState('[]');
  const [selectedId, setSelectedId] = useState('');
  const [busy, setBusy] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const selected = config.assets.find((asset) => asset.id === selectedId) || null;

  useEffect(() => {
    let active = true;
    loadAdminWorldConfig().then(value => {
      if (!active) return;
      const next = { ...empty, ...value, assets: value.assets || [] };
      setConfig(next);
      setRaw(JSON.stringify(next.monsters, null, 2));
      if (next.assets[0]) setSelectedId(next.assets[0].id);
    }).catch(error => setMessage(error instanceof Error ? error.message : 'Falha ao carregar'))
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, []);

  const changeArea = (next: Area) => {
    setArea(next);
    setRaw(JSON.stringify(next === 'sprites' ? config.assets : config[next], null, 2));
    setMessage('');
  };
  const patchSelected = (patch: Partial<WorldSpriteAsset>) => {
    if (!selected) return;
    setConfig(current => ({ ...current, assets: current.assets.map(asset => asset.id === selected.id ? { ...asset, ...patch } : asset) }));
  };
  const addAsset = () => {
    const asset = newAsset();
    setConfig(current => ({ ...current, assets: [...current.assets, asset] }));
    setSelectedId(asset.id);
    setMessage('Entidade criada. Configure o sprite e a posição antes de publicar.');
  };
  const removeAsset = () => {
    if (!selected) return;
    setConfig(current => ({ ...current, assets: current.assets.filter(asset => asset.id !== selected.id) }));
    setSelectedId(config.assets.find(asset => asset.id !== selected.id)?.id || '');
    setMessage('Entidade removida da configuração local. Salve para publicar.');
  };
  const save = async () => {
    setSaving(true);
    try {
      let next = config;
      if (area !== 'sprites') {
        const parsed = JSON.parse(raw);
        if (area !== 'dialogues' && !Array.isArray(parsed)) throw new Error('Esta seção exige uma lista JSON.');
        if (area === 'dialogues' && (parsed === null || Array.isArray(parsed) || typeof parsed !== 'object')) throw new Error('Diálogos exigem um objeto JSON.');
        next = { ...config, [area]: parsed };
      }
      for (const asset of next.assets) {
        if (!asset.name.trim()) throw new Error('Toda entidade precisa de um nome.');
        if (!asset.spriteUrl.trim()) throw new Error(`Informe a URL do sprite de "${asset.name}".`);
        if (!/^https?:\/\//i.test(asset.spriteUrl)) throw new Error('A URL do sprite deve começar com http:// ou https://.');
      }
      await saveAdminWorldConfig(next);
      setConfig(next);
      setMessage('Publicado. As sessões online recebem a atualização automaticamente.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Não foi possível salvar.');
    } finally {
      setSaving(false);
    }
  };

  const field = 'w-full rounded-lg border border-white/10 bg-[#09090c] px-3 py-2 text-sm text-stone-100 outline-none focus:border-red-500';
  const label = 'mb-1 block text-[10px] font-bold uppercase tracking-[.16em] text-stone-400';

  return <div className="fixed inset-0 z-[80] overflow-y-auto bg-black/90 p-3 backdrop-blur-sm sm:p-8" role="dialog" aria-modal="true" aria-label="Editor administrativo">
    <div className="ink-panel mx-auto max-w-6xl rounded-2xl p-4 text-stone-100 sm:p-7">
      <header className="flex items-center justify-between gap-3">
        <div><p className="text-xs tracking-[.3em] text-red-300">SILICON AGE / ROOT ACCESS</p><h2 className="text-3xl font-black">World Engine</h2><p className="mt-1 text-xs text-stone-400">Conteúdo global publicado em tempo real para todos os jogadores.</p></div>
        <button onClick={onClose} className="ink-button rounded-lg px-4 py-2">Fechar</button>
      </header>
      <nav className="mt-6 flex flex-wrap gap-2">{areas.map(item => <button key={item} onClick={() => changeArea(item)} className={`rounded-lg px-4 py-2 text-xs font-bold uppercase ${area === item ? 'bg-red-800 text-white' : 'ink-button text-stone-300'}`}>{item === 'sprites' ? 'Sprites & entidades' : item === 'monsters' ? 'Monstros (JSON)' : item === 'dialogues' ? 'Diálogos (JSON)' : 'Terreno (JSON)'}</button>)}</nav>

      {area === 'sprites' ? <div className="mt-5 grid gap-5 lg:grid-cols-[250px_minmax(0,1fr)]">
        <aside className="rounded-xl border border-white/10 bg-black/25 p-3">
          <div className="mb-3 flex items-center justify-between"><b className="text-xs uppercase tracking-wider">Entidades</b><button onClick={addAsset} className="rounded-md bg-red-800 px-3 py-1.5 text-xs font-bold">+ Novo</button></div>
          <div className="space-y-2">{config.assets.map(asset => <button key={asset.id} onClick={() => setSelectedId(asset.id)} className={`w-full rounded-lg border p-3 text-left ${selectedId === asset.id ? 'border-red-500 bg-red-950/40' : 'border-white/10 bg-black/20'}`}><span className="block text-sm font-bold">{asset.name}</span><span className="mt-1 block text-[10px] uppercase text-stone-500">{asset.kind} · {asset.region}</span></button>)}</div>
          {!config.assets.length && <p className="py-8 text-center text-xs text-stone-500">Nenhuma entidade criada.</p>}
        </aside>
        {selected ? <section className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_230px]">
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <label><span className={label}>Nome</span><input className={field} value={selected.name} onChange={e => patchSelected({ name: e.target.value })} /></label>
              <label><span className={label}>Tipo</span><select className={field} value={selected.kind} onChange={e => patchSelected({ kind: e.target.value as WorldSpriteAsset['kind'] })}><option value="monster">Monstro</option><option value="item">Item</option><option value="object">Objeto / cenário</option></select></label>
              <label className="sm:col-span-2"><span className={label}>URL pública da spritesheet</span><input className={field} placeholder="https://.../spritesheet.png" value={selected.spriteUrl} onChange={e => patchSelected({ spriteUrl: e.target.value })} /></label>
              <label><span className={label}>Região</span><select className={field} value={selected.region} onChange={e => patchSelected({ region: e.target.value as WorldSpriteAsset['region'] })}>{regions.map(region => <option key={region} value={region}>{region}</option>)}</select></label>
              <label><span className={label}>Local</span><select className={field} value={selected.location} onChange={e => patchSelected({ location: e.target.value as WorldSpriteAsset['location'] })}>{locations.map(location => <option key={location} value={location}>{location}</option>)}</select></label>
              <label><span className={label}>Posição X</span><input type="number" className={field} value={selected.x} onChange={e => patchSelected({ x: Number(e.target.value) })} /></label>
              <label><span className={label}>Posição Z</span><input type="number" className={field} value={selected.z} onChange={e => patchSelected({ z: Number(e.target.value) })} /></label>
            </div>
            <div className="rounded-xl border border-white/10 bg-black/20 p-4">
              <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-red-300">Animação · corte automático por grade</h3>
              <div className="grid gap-3 sm:grid-cols-4">
                <label><span className={label}>Linhas</span><input type="number" min="1" max="32" className={field} value={selected.rows} onChange={e => patchSelected({ rows: Math.max(1, Math.min(32, Number(e.target.value))) })} /></label>
                <label><span className={label}>Colunas</span><input type="number" min="1" max="32" className={field} value={selected.columns} onChange={e => patchSelected({ columns: Math.max(1, Math.min(32, Number(e.target.value))) })} /></label>
                <label><span className={label}>Quadros</span><input type="number" min="1" max={selected.rows * selected.columns} className={field} value={selected.frameCount} onChange={e => patchSelected({ frameCount: Math.max(1, Math.min(selected.rows * selected.columns, Number(e.target.value))) })} /></label>
                <label><span className={label}>FPS</span><input type="number" min="0" max="60" className={field} value={selected.fps} onChange={e => patchSelected({ fps: Math.max(0, Math.min(60, Number(e.target.value))) })} /></label>
              </div>
              <p className="mt-3 text-[11px] text-stone-500">O motor divide a imagem em linhas e colunas e anima os quadros automaticamente. FPS 0 mantém o primeiro quadro estático.</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2"><label><span className={label}>Escala no mundo</span><input type="number" min="0.25" max="12" step="0.25" className={field} value={selected.scale} onChange={e => patchSelected({ scale: Number(e.target.value) })} /></label><div className="flex items-end"><button onClick={removeAsset} className="w-full rounded-lg border border-red-900/70 px-4 py-2 text-xs font-bold text-red-300 hover:bg-red-950/50">Remover entidade</button></div></div>
          </div>
          <aside className="space-y-3"><SpriteSheetPreview asset={selected} /><div className="rounded-xl border border-white/10 bg-black/20 p-3 text-[11px] text-stone-400"><b className="mb-1 block text-stone-200">Publicação automática</b>Ao salvar, a entidade aparece no mundo para todos os jogadores conectados, na região e coordenadas definidas.</div></aside>
        </section> : <div className="flex min-h-64 items-center justify-center rounded-xl border border-dashed border-white/10 text-sm text-stone-500">Selecione ou crie uma entidade para editar.</div>}
      </div> : <div className="mt-5"><div className="mb-2 flex items-center justify-between"><label className="text-sm font-bold">Dados JSON</label><button onClick={() => { try { const value = JSON.parse(raw); if (area === 'dialogues') setRaw(JSON.stringify({ ...value, npc_guard: 'Novo diálogo...' }, null, 2)); else setRaw(JSON.stringify([...value, area === 'monsters' ? { id: crypto.randomUUID(), name: 'Novo monstro', region: 'meadow', x: 0, z: 0, level: 1 } : { id: crypto.randomUUID(), region: 'meadow', x: 0, z: 0, radius: 4, type: 'corruption', height: 1 }], null, 2)); } catch { setMessage('JSON inválido.'); } }} className="ink-button rounded px-3 py-1.5 text-xs">+ Adicionar</button></div><textarea value={raw} onChange={event => setRaw(event.target.value)} spellCheck={false} aria-label={`Dados de ${area}`} className="min-h-[420px] w-full rounded-lg border border-red-900/60 bg-[#08080b] p-4 font-mono text-xs text-emerald-200 outline-none focus:border-red-500" /></div>}

      <footer className="mt-5 flex flex-wrap items-center gap-3 border-t border-white/10 pt-4"><button disabled={busy || saving} onClick={save} className="ink-cta rounded-lg px-5 py-2.5 text-sm font-bold disabled:opacity-50">{saving ? 'Publicando…' : 'Salvar e publicar no mundo'}</button><span role="status" className="text-xs text-stone-400">{busy ? 'Carregando…' : message}</span></footer>
    </div>
  </div>;
}
