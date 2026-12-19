# Federação Silicon Age — protocolo `siliconage-fed/1`

## Divisão de responsabilidades
| Peça | Papel |
|---|---|
| Navegador dos jogadores | Processa o jogo: movimento, presença, chat, estado da sala via WebRTC DataChannels P2P por região/interior. Host eleito valida combate/drops. |
| Vercel (`/api/rendezvous` + `/api/db`) | Ponto de encontro (heartbeat + sinalização WebRTC) e banco do jogo: personagens, presença/lease, chat, slimes, estado global, eventos, personas e config admin. Não processa o jogo. |
| Google/Firebase Auth | Só identidade/login. O token é verificado no `/api/db` contra os certificados públicos do Google. Firestore não é mais lido nem escrito pelo jogo (cota compartilhada de IA estourada). |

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
`/api/db` (mesma limitação sem KV).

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
antigo fica, o novo é duplicado (além do lease no banco da Vercel).

## Identidade entre nós
`identityFingerprint(characterId, homeNode)` = SHA-256 truncado de
`siliconage-fed/1:<nó>:<characterId>`. É impressão, não assinatura com
segredo; validação forte = token Google verificado no `/api/db` + lease do personagem.

## NAT / fallback
STUN público do Google. TURN configurável sem gastar por padrão:
`VITE_TURN_URL`, `VITE_TURN_USERNAME`, `VITE_TURN_CREDENTIAL`.
Sem peers ou sem rendezvous: joga local com NPCs; chat/presença caem para o
banco da Vercel (`/api/db`). Reconexão: poll de 4s redescobre peers e reconecta.

## Protótipo vs produção
Produção: protocolo, eleição/migração, rendezvous, malha WebRTC, badge de
status, presença/movimento P2P. Protótipo: render de peers remotos ainda vem
da presença no banco da Vercel; chat P2P é emitido como evento
(`siliconage:fed-message`) sem substituir a UI; sem KV compartilhado nem
TURN; validação do host é leve.

## Banco na Vercel (`/api/db`, protocolo `siliconage-vercel-db/1`)
`GET /api/db` → health/backend. `POST /api/db` com `Authorization: Bearer
<token Firebase/Google>` e `{action, ...}`:
`profile.upsert`, `characters.list|save|delete`, `presence.publish|clear`,
`world.snapshot`, `chat.send`, `slimes.publish`, `global.publish`,
`events.publish`, `worldConfig.save` (só admin verificado).
Lease: mesmo personagem em outra sessão é recusado (409) até liberar ou
expirar em 5s; personagens diferentes da mesma conta jogam ao mesmo tempo.
Chat só aceita mensagem da sessão que segura o lease, com cooldown de 1,5s.
Armazenamento durável: Vercel KV/Upstash quando `KV_REST_API_URL` +
`KV_REST_API_TOKEN` (ou `UPSTASH_REDIS_REST_URL`/`_TOKEN`) existem no projeto
Vercel. Sem KV, a função guarda em memória e o cliente espelha os personagens
em `localStorage`, reenviando o que o servidor perdeu — o jogo funciona já,
mas ligar o KV grátis no painel da Vercel é o passo para persistência total
entre aparelhos/reinícios.
