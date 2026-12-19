/**
 * Fase 1 — Manifesto de assets Alpha 1.0.
 * Padrão: Super Deformed / Chibi anime detalhado, alta resolução,
 * fundo 100% transparente (WebP/PNG com alpha), otimizado para web.
 * Sheets em grade 4x2 (célula 512x512) recortadas pelo TilesetSlicer.
 * Inventário completo e pendências: docs/ALPHA_1.0.md
 */
import creaturesSheet from '../../assets/images/alpha1/creatures';
import treesSheet from '../../assets/images/alpha1/trees';
import equipablesSheet from '../../assets/images/alpha1/equipables';
import schoolsSheet from '../../assets/images/alpha1/schools';

export interface AssetEntry {
  key: string;
  sheet: string;
  /** Célula na grade 4x2 (coluna, linha), 0-based. */
  col: number; row: number;
  transparent: true;
  style: 'chibi-sd-anime';
}

const sheet = (url: string, names: string[]): Record<string, AssetEntry> =>
  Object.fromEntries(names.map((name, i) => [name, {
    key: name, sheet: url, col: i % 4, row: Math.floor(i / 4),
    transparent: true as const, style: 'chibi-sd-anime' as const,
  }]));

export const ASSET_MANIFEST: Record<string, AssetEntry> = {
  ...sheet(creaturesSheet, [
    'creatures.cavalo_selado', 'creatures.cavalo', 'creatures.slime', 'creatures.lobo',
    'creatures.galinha', 'creatures.vaca', 'creatures.coelho', 'creatures.dragao_bebe',
  ]),
  ...sheet(treesSheet, [
    'trees.madeira', 'trees.terra', 'trees.planta', 'trees.fogo',
    'trees.agua', 'trees.robotico', 'trees.sombra', 'trees.luz',
  ]),
  ...sheet(equipablesSheet, [
    'equipables.sela', 'equipables.manto_mago', 'equipables.armadura_placas', 'equipables.capuz_ladino',
    'equipables.espada_fogo', 'equipables.cajado_agua', 'equipables.arco_madeira', 'equipables.escudo_robotico',
  ]),
  ...sheet(schoolsSheet, [
    'schools.mago', 'schools.guerreiro', 'schools.ladino', 'schools.escola',
    'schools.torre_magos', 'schools.academia_guerreiros', 'schools.guilda_ladinos', 'schools.trem',
  ]),
};

/** Assets legados (JPG sem transparência) ainda em uso — migrar por fase. */
export const LEGACY_ASSETS_PENDING = [
  'chibi_base_unarmored (personagem base 8 direções)',
  'chibi_8dir_walk_sheet / chibi_anim_tileset (animação)',
  'armor_layer_tileset (camada de armadura)',
  'held_items_2d_tileset / weapons_fps_tileset (itens na mão)',
  'npcs_chibi_tileset (NPCs)',
  'slimes_elemental_tileset (slimes por elemento)',
  'buildings_exteriors_2d / vehicles_exteriors_2d / world_props_and_bar_2d (estabelecimentos/props)',
  'meadow_art_tileset / biomes_ground_tileset (chão)',
  'world_map_continent (mapa)',
] as const;

export function assetCssPosition(entry: AssetEntry): string {
  return `${(entry.col / 3) * 100}% ${(entry.row / 1) * 100}%`;
}
