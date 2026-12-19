# Federação Silicon Age — protocolo `siliconage-fed/1`

## Divisão de responsabilidades
| Peça | Papel |
|---|---|
| Navegador dos jogadores | Processa o jogo: movimento, presença, chat, estado da sala via WebRTC DataChannels P2P por região/interior. Host eleito valida combate/drops. |
| Vercel (`/api/rendezvous`) | Ponto de encontro: só apresenta peers (heartbeat + sinalização oferta/resposta/ICE). Não processa o jogo. |
| Firebase | Login/conta, save de personagens, dados persistentes e fallback (chat/presença atuais) quando P2P falha. Com P2P ativo, presença/movimento/chat não martelam o Firestore — alivia a cota. |

## Rendezvous (qualquer nó pode rodar um compatível)
`POST /api/rendezvous` JSON:
- Heartbeat: `{action:"heartbeat", room:"region:meadow", peer:{peerId,characterId,characterName,room,lastSeenMs,joinedAtMs}}`
  → `{proto, room, peers:[...], signals:[...]}` (sinais endereçados a você, consumidos na leitura)
- Sinal: `{action:"signal", room, signal:{id,room,from,to,type:"offer|answer|ice",data,createdAtMs}}`
- `GET /api/rendezvous?room=region:meadow` → lista de peers da sala.
TTL de peer/sinal: 15s. Cliente aponta para outro nó com `VITE_RENDEZVOUS_URL`.
Armazenamento do nó oficial: memória efêmera da instância; com
`KV_REST_API_URL`/`KV_REST_API_TOKEN` (Upstash/Vercel KV) usa REST
compartilhado. Sem KV, instâncias serverless diferentes podem não se ver —
limitação conhecida do protótipo; alternativa é caixa de correio efêmera no
Firebase (documentada, não ativada para não gastar cota).

## Mensagens P2P (DataChannel `siliconage-fed/1`)
`{proto, kind, room, fromPeerId, characterId, characterName, sentAtMs, payload}`
kind ∈ presence|move|chat|world|combat|drop|host|ping.
Salas: `region:<região>` ou `interior:<local>`. Chat ≤240 chars; mensagens
>60s descartadas. Quem tem menor peerId inicia a conexão (sem oferta dupla).

## Host e migração
Host = menor peerId vivo da sala (determinístico, todos calculam igual).
Host saiu/expirou (TTL 15s) → próximo assume automaticamente. Host valida
combate (dano 0–500) e drops (item + quantidade 1–99): anti-cheat leve de
protótipo, não é autoridade forte. Mesmo personagem em dois peers: o mais
antigo fica, o novo é duplicado (além do lease Firebase existente).

## Identidade entre nós
`identityFingerprint(characterId, homeNode)` = SHA-256 truncado de
`siliconage-fed/1:<nó>:<characterId>`. É impressão, não assinatura com
segredo; validação forte = login Firebase + lease do personagem.

## NAT / fallback
STUN público do Google. TURN configurável sem gastar por padrão:
`VITE_TURN_URL`, `VITE_TURN_USERNAME`, `VITE_TURN_CREDENTIAL`.
Sem peers ou sem rendezvous: joga local com NPCs; chat/presença caem para o
caminho Firebase atual. Reconexão: poll de 4s redescobre peers e reconecta.

## Protótipo vs produção
Produção: protocolo, eleição/migração, rendezvous, malha WebRTC, badge de
status, presença/movimento P2P. Protótipo: render de peers remotos ainda vem
da presença Firebase; chat P2P é emitido como evento
(`siliconage:fed-message`) sem substituir a UI; sem KV compartilhado nem
TURN; validação do host é leve.
