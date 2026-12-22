# Build & Craft 7.0

Jogo de sobrevivência em ilhas procedurais isométricas. Gerador determinístico de biomas, hidrologia, relevo e renderização WebGL com Three.js.

Título no jogo: **Arquipélago — Sobrevivência em Ilha Procedural**.

## O que tem

- Geração procedural de ilhas com biomas (floresta temperada, tropical, deserto, savana, taiga, montanha).
- Hidrologia, rios, água e chuva por zonas.
- Sistema de inventário, crafting, equipamentos, baú e forno.
- Coleta de recursos, construção (paredes, planos, escadas), ciclo dia/noite.
- Áudio ambiente por bioma e SFX de interface.
- Minimapa, HUD de vida, energia e ações.
- Save local no navegador.

## Como rodar

Requisitos: Node.js 20+ (ou Bun) e navegador com WebGL.

```bash
# Instalar dependências
npm install
# ou: bun install

# Modo desenvolvimento
npm run dev
# abre em http://localhost:3000

# Build de produção
npm run build
npm run preview
```

## Estrutura

- `src/gen/` — geração do mundo (biomas, relevo, rios, worker).
- `src/render/` — engine Three.js e céu.
- `src/jogo/` — inventário, vida, lógica de jogo.
- `src/ui/` — menus, HUD, telas.
- `src/audio/` — trilha e SFX.
- `public/assets/` — imagens e sons.

## Tecnologias

- React 19 + TypeScript + Vite
- Three.js
- Tailwind CSS
- Web Workers para geração

Projeto exportado do Google AI Studio e limpo para uso oficial.
