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
export async function saveAdminWorldConfig(config: AdminWorldConfig): Promise<void> {
  assertAdmin();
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
