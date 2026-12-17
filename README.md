# Forja — registo de treino (iPhone)

App pessoal para planear, registar e acompanhar treinos de ginásio, pensada para ser usada **durante o treino**, com uma mão e o mínimo de toques.

- **Treino ativo:** vês o exercício, o alvo (séries × gama de reps, RIR, descanso), o que fizeste na última vez e a sugestão de carga. Registas cada série com steppers grandes (ou escrevendo o número), RIR com um toque, aquecimentos à parte. O descanso arranca sozinho.
- **Progressão automática:** dupla progressão com RIR — quando todas as séries chegam ao topo da gama, sugere subir a carga pelo incremento do exercício.
- **Gerador de planos à medida:** 9 perguntas (objetivo, dias, tempo por sessão, experiência, equipamento, prioridades, zonas a poupar, divisão, mesociclo) → plano completo com volume semanal equilibrado por músculo, compostos primeiro, reps/RIR/descanso pelo objetivo e encaixado no tempo disponível. Pré-visualização com volume semanal, "outra variação" e depois é 100 % editável.
- **Animações dos exercícios:** cada um dos 111 exercícios tem uma animação esquemática do movimento (boneco com o músculo principal a dourado e os secundários translúcidos), desenhada no próprio iPhone — sem imagens nem internet. Exercícios criados por ti podem escolher a animação.
- **Plano (criado por ti):** assistente para criar o plano (nome, semanas, divisão, dias). Mesociclo com N semanas e semana de deload automática, dias em rotação, exercícios com séries, gama de reps, RIR, descanso e notas. Vários planos, duplicar plano/dia, reordenar, reiniciar mesociclo.
- **Biblioteca de exercícios:** 111 exercícios com músculo principal e secundários (mapa corporal), passos de execução e erros comuns. Podes criar os teus, editar, arquivar e juntar fotos/vídeos teus a cada exercício. Atalho para vídeos de demonstração no YouTube.
- **Durante o treino:** ficha de técnica a um toque, calculadora de discos para barra, deteção de recordes (PR) e resumo no fim.
- **Evolução:** 1RM estimado por exercício (Epley ajustado ao RIR), recordes, séries por músculo esta semana vs. a anterior, frequência semanal.
- **Histórico:** calendário mensal e todos os treinos com séries, volume, duração e notas.
- **Dados:** 100 % locais (IndexedDB), offline. Backup/restauro em JSON e exportação CSV (folha de partilha do iPhone → Ficheiros / iCloud Drive).

## Instalar no iPhone

1. Abrir o endereço do GitHub Pages no **Safari** (ver *Publicação*).
2. Partilhar → **Adicionar ao ecrã principal**.
3. Abrir sempre pelo ícone (ecrã inteiro, offline, armazenamento persistente).

## Publicação

O workflow `.github/workflows/deploy.yml` corre os testes, compila e publica no GitHub Pages a cada push para `main`.
Se for a primeira vez: *Settings → Pages → Source: GitHub Actions*. O endereço fica `https://<utilizador>.github.io/gymApp/`.

> Nota: GitHub Pages num repositório **privado** exige plano GitHub Pro. Alternativas gratuitas: tornar o repositório público (os dados de treino **não** vão para o repositório — vivem só no iPhone) ou publicar no Netlify/Cloudflare Pages.

## Desenvolvimento

```bash
npm install
npm run dev       # servidor local
npm test          # testes unitários (domínio + base de dados com fake-indexeddb)
npm run e2e       # testes ponta-a-ponta (Playwright, perfil iPhone 13)
npm run build     # build de produção (dist/)
```

Stack: React + TypeScript + Vite, Dexie (IndexedDB), vite-plugin-pwa (service worker/offline).

### Estrutura

```
src/
  db/          tipos, base de dados (Dexie), ações, dados iniciais
  domain/      lógica pura e testada: progressão, e1RM, estatísticas, gerador de planos (generator.ts), animações (motion.ts)
  components/  stepper, temporizador de descanso, gráfico, folhas modais
  screens/     Hoje, Treino, Plano, Exercícios, Evolução, Histórico, Definições
e2e/           testes ponta-a-ponta (primeiro uso, plano, treino completo, scroll, backup)
  styles/      tema (direção visual A · Noir & Ouro, em variáveis CSS)
```

### Riscos conhecidos

- **Dados só no dispositivo.** Se apagares a app do ecrã principal ou os dados do Safari, perdes tudo o que não estiver em backup. A app avisa quando o último backup tem mais de 14 dias.
- **Temporizador em segundo plano.** O iOS suspende PWAs em segundo plano: o descanso é calculado por timestamps (fica certo ao voltar), mas o aviso sonoro só toca com a app aberta. Notificações nativas / Live Activity exigem app nativa (SwiftUI).
- **Fotos/vídeos dos exercícios não entram no backup JSON** (ficariam enormes). Ficam só no iPhone.
- **Mudanças ao esquema da BD** têm de ser feitas com nova `version()` no Dexie e migração — nunca alterar a versão existente.
