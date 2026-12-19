# Changelog

Formato: versão · data · o que muda para quem usa a app. Versões seguem `package.json` (visível em Definições).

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
