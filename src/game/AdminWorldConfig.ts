import { doc, getDoc, onSnapshot, serverTimestamp, setDoc, type Unsubscribe } from 'firebase/firestore';
import { auth, db } from './FirebaseMultiplayer';
import type { WorldSpriteAsset } from './WorldContentSystem';

export type AdminWorldConfig = {
  worldName: string;
  monsters: Array<{ id: string; name: string; region: string; x: number; z: number; level: number }>;
  dialogues: Record<string, string>;
  terrain: Array<{ id: string; region: string; x: number; z: number; radius: number; type: string; height: number }>;
  assets: WorldSpriteAsset[];
};

const configRef = doc(db, 'world_config', 'live');
function assertAdmin() {
  const user = auth.currentUser;
  if (!user?.emailVerified || user.email?.toLowerCase() !== 'o.otavio.dias.leite@gmail.com') {
    throw new Error('Acesso administrativo negado. Entre com a conta autorizada e verifique o e-mail.');
  }
}
export async function loadAdminWorldConfig(): Promise<Partial<AdminWorldConfig>> {
  assertAdmin();
  const snapshot = await getDoc(configRef);
  return snapshot.exists() ? (snapshot.data().config as Partial<AdminWorldConfig>) : {};
}
const MAX_CONFIG_BYTES = 900_000; // stay safely under Firestore's 1 MiB document limit

/** Rejects a config that would corrupt the shared world before it is published. */
export function validateAdminWorldConfig(config: AdminWorldConfig): void {
  const checkEntries = (
    label: string,
    entries: Array<{ id: string; x: number; z: number }>,
  ) => {
    const seen = new Set<string>();
    for (const entry of entries) {
      if (!entry.id || seen.has(entry.id)) {
        throw new Error(`Configuração inválida: id duplicado ou vazio em ${label} (${entry.id || 'sem id'}).`);
      }
      seen.add(entry.id);
      if (!Number.isFinite(entry.x) || !Number.isFinite(entry.z)
        || entry.x < -600 || entry.x > 2600 || entry.z < -600 || entry.z > 600) {
        throw new Error(`Configuração inválida: coordenadas fora do mundo em ${label} (${entry.id}).`);
      }
    }
  };
  checkEntries('monstros', config.monsters || []);
  checkEntries('terreno', config.terrain || []);
  const assetIds = new Set<string>();
  for (const asset of config.assets || []) {
    if (!asset.id || assetIds.has(asset.id)) {
      throw new Error(`Configuração inválida: id de asset duplicado ou vazio (${asset.id || 'sem id'}).`);
    }
    assetIds.add(asset.id);
  }
  if (new Blob([JSON.stringify(config)]).size > MAX_CONFIG_BYTES) {
    throw new Error('Configuração inválida: documento grande demais para publicar com segurança.');
  }
}

export async function saveAdminWorldConfig(config: AdminWorldConfig): Promise<void> {
  assertAdmin();
  validateAdminWorldConfig(config);
  await setDoc(configRef, { config, updatedAt: serverTimestamp(), updatedBy: auth.currentUser!.uid });
}

/** Every signed-in player receives the same published world content in real time. */
export function subscribeWorldConfig(onConfig: (config: Partial<AdminWorldConfig>) => void): Unsubscribe {
  return onSnapshot(
    configRef,
    (snapshot) => onConfig(snapshot.exists() ? (snapshot.data().config as Partial<AdminWorldConfig>) : {}),
    (error) => console.error('World configuration subscription failed:', error),
  );
}
