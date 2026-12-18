import type { DialogueNode, QuestStep } from './types';

export const MAIN_QUEST_TITLE = 'O Segredo da Torre';

export const MAIN_QUEST_STEPS: QuestStep[] = [
  {
    id: 0,
    title: 'O Despertar Carmesim',
    objective: 'Fale com Elaris no Mirante do Castelo',
    zoneHint: 'Exterior do Castelo',
  },
  {
    id: 1,
    title: 'A Ponte de Ferro',
    objective: 'Atravesse a Ponte e purifique o Pátio Carmesim',
    zoneHint: 'Ponte de Acesso / Pátio',
  },
  {
    id: 2,
    title: 'Arquivos do Silício',
    objective: 'Explore a Biblioteca Arcana na Ala Oeste',
    zoneHint: 'Biblioteca Arcana',
  },
  {
    id: 3,
    title: 'O Salão Real',
    objective: 'Derrote Arconte Malakor no Salão do Trono',
    zoneHint: 'Salão do Trono (Norte)',
  },
  {
    id: 4,
    title: 'Herdeiro da Era do Silício',
    objective: 'Núcleo do Castelo Carmesim liberto — explore ou desafie novamente',
    zoneHint: 'Império Carmesim',
  },
];

export function getQuestStep(stage: number): QuestStep {
  const clamped = Math.max(0, Math.min(MAIN_QUEST_STEPS.length - 1, stage));
  return MAIN_QUEST_STEPS[clamped];
}

export const DIALOGUE_TREES: Record<string, DialogueNode> = {
  elaris_intro: {
    id: 'elaris_intro',
    speaker: 'Elaris, a Arquivista',
    role: 'Ordem da Memória Antiga',
    text: 'Kael... a Lua Vermelha desperta os nanorrobôs adormecidos no ar. O que os sacerdotes chamam de "magia" é a tecnologia corrompida da Era do Silício — e a Torre Arcana além deste castelo está sugando a alma do Império.',
    choices: [
      {
        label: 'O que aconteceu dentro do Castelo Carmesim?',
        nextNodeId: 'elaris_lore',
      },
      {
        label: 'Vou atravessar a ponte e investigar a Torre.',
        nextNodeId: 'elaris_accept',
        action: 'advance_quest',
      },
    ],
  },
  elaris_lore: {
    id: 'elaris_lore',
    speaker: 'Elaris, a Arquivista',
    role: 'Ordem da Memória Antiga',
    text: 'Arconte Malakor selou o Salão do Trono e converteu a guarda real em Sentinelas de Ferro. Há um segredo oculto na Biblioteca Arcana a oeste — uma lâmina antiga e o Selo do Dragão Silícico.',
    choices: [
      {
        label: 'Aceito a missão. Onde encontro a Sala Secreta?',
        nextNodeId: 'elaris_accept',
        action: 'advance_quest',
      },
      {
        label: 'Restaure minhas forças antes da batalha.',
        nextNodeId: null,
        action: 'heal_full',
      },
    ],
  },
  elaris_accept: {
    id: 'elaris_accept',
    speaker: 'Elaris, a Arquivista',
    role: 'Ordem da Memória Antiga',
    text: 'Leve este Frasco Carmesim extra. Use sua Magia Silícica [Q/W/E/R] e apare os golpes pesados [L / Botão Direito] para quebrar a guarda dos cavaleiros. Na Biblioteca a oeste, procure o altar rúnico ciano.',
    choices: [
      {
        label: 'Partirei agora mesmo.',
        nextNodeId: null,
        action: 'grant_potion',
      },
    ],
  },
  elaris_ongoing: {
    id: 'elaris_ongoing',
    speaker: 'Elaris, a Arquivista',
    role: 'Ordem da Memória Antiga',
    text: 'A ressonância silícica está mais forte no Salão do Trono ao norte. Você precisa de recarga biológica ou deseja avançar rápido?',
    choices: [
      {
        label: 'Restaurar HP e MP completamente.',
        nextNodeId: null,
        action: 'heal_full',
      },
      {
        label: 'Relembrar pistas da Sala Secreta.',
        nextNodeId: 'elaris_secret_hint',
        action: 'unlock_hint',
      },
      {
        label: 'Continuar exploração.',
        nextNodeId: null,
      },
    ],
  },
  elaris_secret_hint: {
    id: 'elaris_secret_hint',
    speaker: 'Elaris, a Arquivista',
    role: 'Ordem da Memória Antiga',
    text: 'Siga pelo corredor oeste a partir do Pátio até a Biblioteca Arcana. No fundo das estantes azuis, ative o Monólito Rúnico com [F] usando sua Chave da Biblioteca.',
    choices: [
      {
        label: 'Entendido. Obrigado, Elaris.',
        nextNodeId: null,
      },
    ],
  },
  corvus_courtyard: {
    id: 'corvus_courtyard',
    speaker: 'Irmão Corvus',
    role: 'Ferreiro Herético do Silício',
    text: 'Poucos sobrevivem à ponte, guerreiro. Se pretende enfrentar o Arconte Malakor no Salão Real ao norte, vasculhe a Biblioteca à esquerda primeiro — a Lâmina do Éter e o Selo Dracônico dormem lá.',
    choices: [
      {
        label: 'Temperar minhas reservas (Restaurar HP/MP).',
        nextNodeId: null,
        action: 'heal_full',
      },
      {
        label: 'Quem é Arconte Malakor?',
        nextNodeId: 'corvus_boss',
      },
      {
        label: 'Até breve, ferreiro.',
        nextNodeId: null,
      },
    ],
  },
  corvus_boss: {
    id: 'corvus_boss',
    speaker: 'Irmão Corvus',
    role: 'Ferreiro Herético do Silício',
    text: 'Um antigo engenheiro que fundiu sua armadura ao núcleo da Torre. Quando a vida dele cair abaixo da metade, seus nanorrobôs entram em Sobrecarga — esquive [Shift] dos anéis roxos de Ruptura!',
    choices: [
      {
        label: 'Estou pronto para o Salão do Trono.',
        nextNodeId: null,
      },
    ],
  },
  terminal_library: {
    id: 'terminal_library',
    speaker: 'Terminal Ancestral #09',
    role: 'Registro da Grande Corrupção — Ano 2419',
    text: '[ARQUIVO RECUPERADO]: "A dispersão atmosférica de silício atingiu 99,4%. A população já não distingue protocolos quânticos de milagres. Selando o Cofre Oeste com a Lâmina do Éter e o Protocolo Dragão."',
    choices: [
      {
        label: 'Fechar registro.',
        nextNodeId: null,
      },
    ],
  },
};
