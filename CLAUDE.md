# gymApp (Forja)

PWA pessoal de registo de treino para iPhone. Utilizador experiente no ginásio; usada durante o treino → cada ação crítica (registar série) tem de caber num toque e ser visível sem scroll.

- Stack: React 19 + TS + Vite, Dexie (IndexedDB), vite-plugin-pwa. Sem backend; dados só no dispositivo.
- Lógica de domínio em `src/domain/` é pura e tem testes (`npm test`). Alterações a progressão/estatísticas → atualizar testes.
- Esquema da BD em `src/db/db.ts`: para mudar, acrescentar `this.version(N+1)` com `upgrade()`; nunca editar versões anteriores. Atualizar `SCHEMA_VERSION`, backup/import e `validateBackup`.
- UI em português de Portugal. Alvos de toque ≥ 44 px. Tema em variáveis CSS (`src/styles/theme.css`).
- Antes de commit: `npm test && npm run build`.
