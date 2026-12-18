# SILICON AGE — Dark Fantasy Gótico 3D Pixel Art Action RPG

**Onde a tecnologia ancestral de silício se tornou magia.**

## Recursos Implementados (Vertical Slice — O Castelo Carmesim)
- **Mundo 3D Pixel Art Gótico (Three.js + WebGL)**: Mirante Exterior sob a Lua Vermelha e a Torre Arcana, Ponte de Acesso, Pátio Carmesim, Biblioteca Arcana, Sala Secreta e Salão do Trono.
- **Combate em Tempo Real**: Combos de 3 golpes, ataque pesado, corrida, pulo com coyote time, esquiva com i-frames, bloqueio e **Parry** temporizado.
- **6 Magias Silícicas**: *Enxame*, *Ruptura*, *Escudo*, *Distorção*, *Sobrecarga* e *Reconstrução* com efeitos 3D em pool zero-GC.
- **Inimigos & Chefe**: *Sentinela de Ferro*, *Tecnomante do Vazio* (ranged kiter), *Cavaleiro Corrompido* (charger) e o chefe multifase **Arconte Malakor**.
- **Segredos & Montaria**: Descubra a passagem secreta na Biblioteca Arcana para obter a *Lâmina do Éter Ancestral* e o *Selo do Dragão Silícico* (`[V]`).
- **Super-DJ Adaptativo**: Alterna com crossfade entre faixas de exploração exterior, combate/chefe, síntese gótica synthwave no interior do castelo e interlúdios generativos calmos quando faixas terminam.
- **Salvamento Duplo + Login Google**: Salvamento local offline em **IndexedDB** e sincronização em nuvem com **Firebase Auth (Google) + Firestore**.

## Jogar no navegador\n\nO GitHub Actions compila e publica automaticamente o jogo no GitHub Pages a cada atualização da branch `main`. Depois que a primeira execução terminar, acesse: **https://otavio-dias-leite.github.io/siliconage/**.\n\nExecução local:
```bash
npm install
npm run dev
```
Build de produção:
```bash
npm run build
```

## Controles (PC & Mobile)
- **WASD / Setas**: Movimentação (ou Joystick Virtual no Mobile)
- **Mouse / Arrastar**: Rotação da câmera · **Scroll**: Zoom
- **Espaço**: Pular · **Shift**: Esquiva / Corrida
- **Clique Esquerdo / J**: Combo leve · **K**: Ataque Pesado
- **Clique Direito / L**: Bloqueio & Parry
- **Q / C / E / R**: Magias Silícicas ativas (trocáveis no Grimório `[I]`)
- **1 / 2 / 3 / 4**: Itens rápidos
- **F**: Interagir com NPCs, Baús, Terminais e Monólito Secreto
- **I**: Inventário & Magia · **J**: Atlas das 6 Regiões & Viagem Rápida · **V**: Montaria Dracônica · **M**: Mudo · **Esc**: Pausa

## Empacotamento Android APK (Capacitor) & PC Executável (Electron)
- **Android APK**: `npm run build && npx cap init "Silicon Age" com.siliconage.rpg --web-dir=dist && npx cap add android && npx cap sync android && npx cap open android`
- **PC (.exe / .AppImage / .dmg)**: `npm run build && npx electron-builder --win --linux --mac`
