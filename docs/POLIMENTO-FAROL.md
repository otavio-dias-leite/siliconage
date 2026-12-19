# Polimento geral + Farol Silícico

Frente de polimento da grande atualização (pedido do Otávio: melhorar o
"bagulho de silício do meio do mundo que muda de cor" e tudo o que já
estava feito, mantendo o padrão). Banco continua na Vercel (`/api/db`);
a mecânica/sincronização do farol não mudou.

## Farol Silícico (praça da Vila da Pradaria)

- Arte nova padronizada chibi dark fantasy: pedestal de pedra/metal com
  placa "FAROL SILÍCICO", contrafortes com gemas vermelhas, soquete com
  garras e cristal de silício facetado flutuando (circuitos/runas
  brilhando, núcleo luminoso, lascas laterais), composto com lascas do
  catálogo (`prop.cristal`, `prop.cristal-rosa`, `prop.cristal-roxo`)
  orbitando o cristal.
- Animação: pulso de brilho/escala, flutuação, halo, feixe de luz sutil,
  anel de runas/circuitos girando no chão da praça, faíscas subindo em
  espiral (instanced, 26) e luz pontual na cor do farol banhando a praça.
- Transição de cor suave: `src/game/Beacon.ts` (lógica pura + testes)
  interpola a cor exibida até o alvo em ~1,6 s com easing — vale para
  ativação local e cor remota sincronizada; retarget no meio do caminho
  parte da cor atual, sem salto. Texturas são criadas uma vez e tingidas
  pelo material (sem redesenho/vazamento a cada troca).
- Interação clara: prompt "[E] Sintonizar Farol Silícico — cor atual:
  Ciano / Próxima: Carmesim · muda para todos os jogadores online",
  toast com a cor do farol, chip "Farol · Ciano" no HUD e estado no
  painel do mundo; mapa SVG com cristal, anel e rótulo.
- Top-down: o conjunto deita no chão e continua legível; feixe/faíscas
  somem para não poluir. Colisor da base ajustado ao pedestal novo.

## Polimento geral (padrão preto/vermelho, `.sa-*` em `index.css`)

- Padrão único: painéis `rounded-2xl`, botões/cards `rounded-xl`, chips
  `rounded-full`, bordas ink, filete vermelho, sombra dura; novas
  classes `.sa-backdrop`, `.sa-modal-in`, `.sa-toast`, `.sa-prompt`,
  `.sa-bar`, `.sa-input`, `.sa-tab`, `.sa-chip`, `.sa-beacon-dot`,
  com `prefers-reduced-motion` respeitado.
- Telas: Title (véu de leitura, entrada escalonada, chips), Auth
  (abas/inputs padrão, spinner, autocomplete), Opções (câmera Top-Down
  incluída), Chat (badge de não lidas, estado vazio, mensagem própria
  destacada, contador), HUD (barras HP/fome/XP com perigo pulsante,
  chip do farol, toast com cor, prompt em duas linhas, roster/feed com
  rolagem padrão), NPC (fala em destaque, chips de ouro/HP, cards de
  loja), Federação (ponto de estado), 1ª pessoa (mira em anel + item na
  mão), Admin/Criativo (abas/inputs padrão, rótulos em português,
  estados vazios), Escola (itens iniciais em chips), Personagem e Mapa
  (véu/bordas padrão), LandscapeGate e joystick.
- Engine/visual: iluminação/fog/céu por bioma e interior interpolados
  (magma avermelhado e fechado, praia clara, montanha fria, interior
  quente; céu tingido pela região), toast ao entrar numa região, aviso
  de fome baixa (com histerese) e feedback ao comer/montar.
- Sem regressão: callbacks, `data-testid`s, save/presença/chat/lease e
  tipos preservados (`HudState` ganhou só campos opcionais de toast).

## Verificação

`npm test` (inclui `Beacon.test.ts`), `npm run lint` e `npm run build`
verdes nesta frente. Não publicado (coordenador publica na main).
