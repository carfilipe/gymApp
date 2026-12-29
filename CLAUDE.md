# gymApp (Forja)

PWA pessoal de registo de treino para iPhone. Utilizador experiente no ginásio; usada durante o treino → cada ação crítica (registar série) tem de caber num toque e ser visível sem scroll.

- Stack: React 19 + TS + Vite, Dexie (IndexedDB), vite-plugin-pwa. Sem backend; dados só no dispositivo.
- Lógica de domínio em `src/domain/` é pura e tem testes (`npm test`). Alterações a progressão/estatísticas → atualizar testes.
- Restaurar dados (`importBackup`) guarda antes uma cópia automática em `src/db/snapshots.ts` (BD à parte `forja-snapshots`). Qualquer operação nova que substitua dados deve fazer o mesmo.
- Atualização do PWA é `registerType: 'prompt'` gerida em `src/pwaUpdate.ts`: nunca recarregar no ecrã de treino.
- Cada versão: bump em `package.json` + entrada em `CHANGELOG.md` com cabeçalho `## X.Y.Z · AAAA-MM-DD — Título`. Após o deploy no `main`, o CI (`scripts/sync-releases.mjs`) cria a release `vX.Y.Z` com essas notas; não criar releases à mão.
- Esquema da BD em `src/db/db.ts`: para mudar, acrescentar `this.version(N+1)` com `upgrade()`; nunca editar versões anteriores. Atualizar `SCHEMA_VERSION`, backup/import e `validateBackup`.
- UI em português de Portugal. Alvos de toque ≥ 44 px. Tema em variáveis CSS (`src/styles/theme.css`).
- Scroll: só `.screen` e `.sheet` fazem scroll (`#root` é fixo). Filhos diretos têm `flex-shrink: 0` — não remover, senão as listas encolhem e cortam conteúdo.
- Biblioteca: `src/db/seed.ts` + `src/domain/libraryExtra.ts` + `exerciseInfo.ts`. `seedLibrary` só acrescenta ids em falta; nunca sobrescreve exercícios editados. Ids são estáveis (referenciados pelo histórico).
- Não criar planos de exemplo: o utilizador cria os seus (à mão ou com o gerador).
- Gerador (`src/domain/generator.ts`): slots por padrão de movimento com candidatos por ordem de preferência; ids têm de existir na biblioteca (teste garante). Mudanças à lógica → manter os testes de volume equilibrado e tempo por sessão.
- Animações (`src/domain/motion.ts`): posturas por ângulos (cinemática direta + inversa para mãos/pés fixos). Exercício novo na biblioteca → mapear em `BY_EXERCISE` (o teste falha se faltar). Rever visualmente com uma galeria antes de mudar posturas.
- Peso corporal (`src/domain/bodyweight.ts`): nos exercícios de `BODY_FACTOR`, `SetEntry.kg` é o lastro e `bodyKg` o peso do dia. Estatísticas, recordes e e1RM usam sempre `effKg`/`withBody`, nunca `kg` direto.
- Volume por músculo é fracionado (1 principal + 0,5 secundários, `setsPerMuscle`). Semanas: usar `weeksBefore`, nunca `± 7 × DAY` (mudança de hora).
- Antes de commit: `npm test && npm run build && npm run e2e`.
