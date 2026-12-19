# Changelog

Formato: versão · data · o que muda para quem usa a app. Versões seguem `package.json` (visível em Definições).

## 0.4.0 · 2026-12-19 — Gerador com volume equilibrado

- **Mais volume onde importa.** No plano por defeito (avançado, 4 dias × 60 min), peito passa de 8 para 10 séries/semana, costas mantém 10, quadríceps 14 e isquiotibiais 12; o deltoide lateral passa a ter 2 dias por semana (antes 1, com 2 séries).
- **Teto por exercício:** isolamentos até 4 séries, músculos pequenos (abdominais, gémeos, trapézio) até 3 numa sessão, salvo se forem prioridade. Antes podiam levar 5 séries de uma vez à custa dos grandes grupos.
- **Descansos por papel:** 150 s no primeiro composto (210 s em força), 120 s nos outros compostos, 90 s nos isolamentos, 60 s em abdominais/gémeos/trapézio. O tempo poupado vai para séries.
- **Quando falta tempo**, o gerador corta primeiro isolamentos de músculos que já têm composto nesse dia, e protege as prioridades e os grandes grupos.
- **Aviso de volume baixo** na pré-visualização quando peito, costas, quadríceps ou isquiotibiais ficam abaixo de 10 séries/semana (8 em força, 4 em manutenção).
- **Força:** o primeiro composto do dia é o levantamento com barra (agachamento, supino, peso morto, remada), exceto com limitações; a "outra variação" não o troca.
- Planos já criados não mudam: só os novos planos gerados usam estas regras.

## 0.3.2 · 2026-12-19 — Proteção de dados e robustez

- **Cópia automática antes de restaurar um backup.** Restaurar já não apaga os dados sem volta: o estado anterior fica guardado (as 3 últimas cópias, só no iPhone) e pode ser reposto em Definições → Cópias automáticas.
- **O valor escrito no stepper é gravado logo ao escrever.** Antes só era aceite ao fechar o teclado; no iOS, tocar em "Registar" com o teclado aberto podia gravar a carga anterior.
- **Desfazer ao apagar uma série** (botão no aviso do topo, 6 s).
- **A app já não recarrega a meio de um treino** quando há versão nova: a atualização é aplicada quando sais do ecrã de treino.
- **Ecrã de erro com exportação de dados**, em vez de um ecrã em branco, se algo falhar.
- **Aviso de saúde** em Definições e no gerador de planos.
- Técnico: versões do esquema Dexie declaradas com número fixo (`version(1)`, `version(2)`); sem mudança de esquema nem migração de dados.

## 0.3.1 · 2026-12

- Barra de separadores escondida com folhas abertas; testes a todas as folhas e ecrãs.
