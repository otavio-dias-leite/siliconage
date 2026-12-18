# SILICON AGE — Dark Fantasy Gótico 3D Pixel Art Action RPG

**Onde a tecnologia ancestral de silício se tornou magia.**

## Recursos
- Mundo 3D gótico em Three.js/WebGL.
- Combate em tempo real, inimigos, chefe e magias.
- Salvamento local offline com IndexedDB.
- Login Google e sincronização de saves usando Firebase Authentication e Cloud Firestore.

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

## Firebase
O app já usa o projeto Firebase definido em `firebase-applet-config.json`. Para sobrescrever a configuração no Vercel, adicione as variáveis `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID` e, se usar um banco nomeado, `VITE_FIREBASE_DATABASE_ID`.

1. Ative Google em Authentication > Sign-in method.
2. Em Authentication > Settings > Authorized domains, adicione o domínio `*.vercel.app` específico do projeto e seu domínio personalizado.
3. Publique as regras de `firestore.rules` no banco Firestore correto.
4. A chave Firebase Web é identificador público do app; nunca coloque service account, private key ou credenciais administrativas em variáveis `VITE_*`.

## GitHub Pages
O workflow `.github/workflows/pages.yml` também publica o build em `https://otavio-dias-leite.github.io/siliconage/`.
