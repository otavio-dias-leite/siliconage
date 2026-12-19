/**
 * Alpha 1.0 — o jogo só tem Objetos e Terreno.
 * Objeto: Vivo | Decoração | Acessório. Nada fora disso entra no mundo.
 */
export type ObjectKind = 'vivo' | 'decoracao' | 'acessorio';
export type VivoSubtype = 'player' | 'personagem' | 'criatura';
export type DecoracaoSubtype = 'estabelecimento' | 'armazem' | 'mesa-baralho' | 'banco';
export type AcessorioSubtype = 'item' | 'equipamento';
export type ObjectSubtype = VivoSubtype | DecoracaoSubtype | AcessorioSubtype;
export type SpaceLayer = 'exterior' | 'interior';

export interface VivoAttributes {
  vida: number; inteligencia: number; agilidade: number;
  destreza: number; forca: number; habilidade: string; descricao: string;
}
export interface GameObjectDef {
  id: string; kind: ObjectKind; subtype: ObjectSubtype; nome: string;
  arte: string; // chave da arte frente; verso = `${arte}-verso`
  largura: number; altura: number;
  atributos?: VivoAttributes;
  quest?: { titulo: string; objetivo: string; recompensa: string };
  drops?: string[];
  interacao?: string;
  habilidade?: string;
  requisito?: string;
  /** Equipamento: onde entra no vivo e como muda a aparência. */
  slot?: 'cabeca' | 'rosto' | 'montaria';
}
export interface PlacedObject {
  defId: string; x: number; z: number; facing: number; layer: SpaceLayer;
}

export const OBJECTS: Record<string, GameObjectDef> = {
  player: { id: 'player', kind: 'vivo', subtype: 'player', nome: 'Player', arte: 'vivo-player', largura: 1.5, altura: 2.1,
    atributos: { vida: 100, inteligencia: 10, agilidade: 12, destreza: 11, forca: 10, habilidade: 'Dash de Silício', descricao: 'O jogador controla.' } },
  personagem: { id: 'personagem', kind: 'vivo', subtype: 'personagem', nome: 'Bram, o Ferreiro', arte: 'vivo-personagem', largura: 1.6, altura: 2.15,
    atributos: { vida: 140, inteligencia: 14, agilidade: 7, destreza: 15, forca: 16, habilidade: 'Forja Viva', descricao: 'Ferreiro da vila. Conversa e tem uma quest.' },
    quest: { titulo: 'Núcleo de Silício', objetivo: 'Derrote 3 criaturas e traga os núcleos.', recompensa: 'Espada de Circuitos' },
    interacao: 'Conversar' },
  criatura: { id: 'criatura', kind: 'vivo', subtype: 'criatura', nome: 'Slime de Silício', arte: 'vivo-slime', largura: 1.4, altura: 1.3,
    atributos: { vida: 40, inteligencia: 3, agilidade: 9, destreza: 6, forca: 8, habilidade: 'Salto Ácido', descricao: 'Ao morrer, dropa itens para crafting.' },
    drops: ['Núcleo de Silício', 'Gel Condutor'], interacao: 'Atacar' },
  cavalo: { id: 'cavalo', kind: 'vivo', subtype: 'criatura', nome: 'Cavalo Sombrio', arte: 'vivo-cavalo', largura: 2.4, altura: 2.0,
    atributos: { vida: 120, inteligencia: 6, agilidade: 18, destreza: 8, forca: 15, habilidade: 'Galope', descricao: 'Aceita sela e montaria.' },
    drops: ['Crina Negra'], interacao: 'Montar' },
  aranha: { id: 'aranha', kind: 'vivo', subtype: 'criatura', nome: 'Aranha Gigante', arte: 'vivo-aranha', largura: 2.4, altura: 1.8,
    atributos: { vida: 90, inteligencia: 8, agilidade: 16, destreza: 14, forca: 13, habilidade: 'Teia de Aço', descricao: 'Aceita sela e montaria.' },
    drops: ['Fio de Aço', 'Veneno'], interacao: 'Montar' },
  banco: { id: 'banco', kind: 'decoracao', subtype: 'banco', nome: 'Banco', arte: 'decor-banco', largura: 2.2, altura: 1.1, interacao: 'Sentar' },
  taverna: { id: 'taverna', kind: 'decoracao', subtype: 'estabelecimento', nome: 'Taverna', arte: 'decor-estabelecimento', largura: 7, altura: 5.4, interacao: 'Entrar' },
  armazem: { id: 'armazem', kind: 'decoracao', subtype: 'armazem', nome: 'Armazém', arte: 'decor-armazem', largura: 2.2, altura: 1.8, interacao: 'Guardar itens' },
  'mesa-baralho': { id: 'mesa-baralho', kind: 'decoracao', subtype: 'mesa-baralho', nome: 'Mesa de Baralho', arte: 'decor-mesa-poker', largura: 2.6, altura: 1.7, interacao: 'Jogar poker' },
  espada: { id: 'espada', kind: 'acessorio', subtype: 'item', nome: 'Espada de Circuitos', arte: 'acessorio-espada', largura: 0.9, altura: 0.9, habilidade: 'Corte Voltaico' },
  cajado: { id: 'cajado', kind: 'acessorio', subtype: 'item', nome: 'Cajado de Silício', arte: 'acessorio-cajado', largura: 0.9, altura: 0.9, habilidade: 'Pulso Arcano' },
  oculos: { id: 'oculos', kind: 'acessorio', subtype: 'equipamento', nome: 'Óculos', arte: 'acessorio-oculos', largura: 0.7, altura: 0.35, requisito: 'Inteligência 8', slot: 'rosto', habilidade: 'Visão Analítica' },
  chapeu: { id: 'chapeu', kind: 'acessorio', subtype: 'equipamento', nome: 'Chapéu', arte: 'acessorio-chapeu', largura: 0.9, altura: 0.5, requisito: 'Nível 1', slot: 'cabeca', habilidade: 'Sombra Serena' },
  sela: { id: 'sela', kind: 'acessorio', subtype: 'equipamento', nome: 'Sela', arte: 'acessorio-sela', largura: 1.1, altura: 0.7, requisito: 'Criatura montável', slot: 'montaria', habilidade: 'Montaria' },
};

/** Mundo inicial: só objetos sobre o terreno. Interior é outra camada. */
export const PLACED_OBJECTS: PlacedObject[] = [
  { defId: 'personagem', x: 4, z: -4, facing: Math.PI, layer: 'exterior' },
  { defId: 'criatura', x: -6, z: -8, facing: 0.6, layer: 'exterior' },
  { defId: 'criatura', x: 8, z: -12, facing: -0.8, layer: 'exterior' },
  { defId: 'cavalo', x: -10, z: 2, facing: 1.2, layer: 'exterior' },
  { defId: 'aranha', x: 12, z: 4, facing: -1.4, layer: 'exterior' },
  { defId: 'banco', x: 2.5, z: 3, facing: Math.PI, layer: 'exterior' },
  { defId: 'taverna', x: 0, z: -18, facing: 0, layer: 'exterior' },
  { defId: 'armazem', x: -4, z: 5, facing: 0.4, layer: 'exterior' },
  { defId: 'mesa-baralho', x: 6, z: 6, facing: 0, layer: 'exterior' },
  // Interior da taverna: camada separada, um espaço não vê o outro.
  { defId: 'mesa-baralho', x: 55, z: 51, facing: 0, layer: 'interior' },
  { defId: 'banco', x: 52, z: 57, facing: Math.PI, layer: 'interior' },
  { defId: 'armazem', x: 59, z: 58, facing: 0, layer: 'interior' },
  { defId: 'personagem', x: 58, z: 49, facing: Math.PI, layer: 'interior' },
];
export const INTERIOR_ORIGIN = { x: 55, z: 55 };
export const EXTERIOR_RETURN = { x: 0, z: -13 };

/** Frente ou verso conforme a posição do observante em relação ao objeto. */
export function visibleSide(objectFacing: number, observerAngleToObject: number): 'frente' | 'verso' {
  let d = Math.abs(((objectFacing - observerAngleToObject) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI);
  return d <= Math.PI / 2 ? 'frente' : 'verso';
}
/** Flip horizontal: objeto virado para a esquerda do observante espelha. */
export function shouldFlip(objectFacing: number, observerAngleToObject: number): boolean {
  return Math.sin(objectFacing - observerAngleToObject) < 0;
}
/** Andar: flip + giro (balanço) simulando a passada, em loop. */
export function walkSwing(phase: number): { flip: boolean; giro: number; bob: number } {
  const s = Math.sin(phase);
  return { flip: s < 0, giro: s * 0.16, bob: Math.abs(Math.cos(phase)) * 0.09 };
}
/** Câmera nunca passa de 45 graus. */
export const CAMERA_MAX_PITCH = Math.PI / 4;
export function clampCameraPitch(pitch: number): number {
  return Math.max(0.05, Math.min(CAMERA_MAX_PITCH, pitch));
}

/* ---------- Poker simples (mesa de baralho) ---------- */
export interface PokerHand { cartas: string[]; pontos: number; nome: string }
const NAIPES = ['♠', '♥', '♦', '♣'];
const VALORES = ['2','3','4','5','6','7','8','9','10','J','Q','K','A'];
export function drawPokerHand(rand: () => number = Math.random): PokerHand {
  const deck: number[] = [];
  for (let i = 0; i < 52; i++) deck.push(i);
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  const hand = deck.slice(0, 5);
  const ranks = hand.map((c) => c % 13).sort((a, b) => a - b);
  const flush = hand.every((c) => Math.floor(c / 13) === Math.floor(hand[0] / 13));
  const straight = ranks.every((r, i) => i === 0 || r === ranks[i - 1] + 1) ||
    JSON.stringify(ranks) === JSON.stringify([0, 1, 2, 3, 12]);
  const counts = new Map<number, number>();
  ranks.forEach((r) => counts.set(r, (counts.get(r) ?? 0) + 1));
  const groups = [...counts.values()].sort((a, b) => b - a);
  let nome = 'Carta alta'; let pontos = Math.max(...ranks);
  if (straight && flush) { nome = 'Straight flush'; pontos = 800; }
  else if (groups[0] === 4) { nome = 'Quadra'; pontos = 700; }
  else if (groups[0] === 3 && groups[1] === 2) { nome = 'Full house'; pontos = 600; }
  else if (flush) { nome = 'Flush'; pontos = 500; }
  else if (straight) { nome = 'Sequência'; pontos = 400; }
  else if (groups[0] === 3) { nome = 'Trinca'; pontos = 300; }
  else if (groups[0] === 2 && groups[1] === 2) { nome = 'Dois pares'; pontos = 200; }
  else if (groups[0] === 2) { nome = 'Par'; pontos = 100 + Math.max(...[...counts.entries()].filter(([, n]) => n === 2).map(([r]) => r)); }
  return { cartas: hand.map((c) => `${VALORES[c % 13]}${NAIPES[Math.floor(c / 13)]}`), pontos, nome };
}
export function playPoker(rand: () => number = Math.random): { voce: PokerHand; mesa: PokerHand; venceu: boolean } {
  const voce = drawPokerHand(rand); const mesa = drawPokerHand(rand);
  return { voce, mesa, venceu: voce.pontos >= mesa.pontos };
}

/* ---------- Armazém ---------- */
export class StorageBox {
  private itens: string[] = [];
  guardar(item: string): void { this.itens.push(item); }
  retirar(item: string): boolean {
    const i = this.itens.indexOf(item);
    if (i < 0) return false;
    this.itens.splice(i, 1); return true;
  }
  listar(): string[] { return [...this.itens]; }
}
