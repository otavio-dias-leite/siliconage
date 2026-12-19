# SILICON AGE — Dark Fantasy Gótico 3D Pixel Art Action RPG

**Onde a tecnologia ancestral de silício se tornou magia.**

## Recursos
- Mundo 3D gótico em Three.js/WebGL.
- Combate em tempo real, inimigos, chefe e magias.
- Salvamento local offline com IndexedDB.
- Login Google (Firebase Auth, só identidade) e banco do jogo na Vercel (`/api/db`): personagens, presença, chat e estado do mundo.

## Rodar localmente
```bash
bun install
bun run dev
```

## Build
```bash
bun run build
bun run lint
```

## Vercel
O projeto usa Vite. Configure o Root Directory como `./`, Build Command como `bun run build` e Output Directory como `dist`. A integração Git do Vercel fará deploy automático a cada push em `main`.

## Login Google + banco na Vercel
O Firebase é só login (projeto em `firebase-applet-config.json`); o banco do jogo é a função `api/db.js` na Vercel, que verifica o token Google no servidor. Firestore não é usado.

1. Ative Google em Authentication > Sign-in method.
2. Em Authentication > Settings > Authorized domains, adicione o domínio `*.vercel.app` específico do projeto e seu domínio personalizado.
3. Para persistência total, ligue um KV grátis (Upstash) no projeto Vercel — as variáveis `KV_REST_API_URL`/`KV_REST_API_TOKEN` são detectadas automaticamente. Sem KV o jogo funciona com memória da função + espelho local dos personagens.
4. A chave Firebase Web é identificador público do app; nunca coloque service account, private key ou credenciais administrativas em variáveis `VITE_*`.

## GitHub Pages
O workflow `.github/workflows/pages.yml` também publica o build em `https://otavio-dias-leite.github.io/siliconage/`.
