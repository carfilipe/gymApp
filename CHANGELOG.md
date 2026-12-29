# Changelog

Formato: versão · data · o que muda para quem usa a app. Versões seguem `package.json` (visível em Definições).

## 0.6.1 · 2026-12-29 — Polimento

- **Deslizar para mudar de exercício** no treino: para a esquerda passa ao seguinte, para a direita volta ao anterior. Os botões ‹ › continuam na doca. Só contam gestos claramente horizontais, por isso o scroll vertical não é afetado.
- **Calendário do Histórico:** tocar num dia com treino abre esse treino.
- **Evolução sem treinos** explica o que vai aparecer, em vez de mostrar só "Escolher exercício".
- **Fim do descanso com o iPhone bloqueado:** ao voltares à app, aparece quanto tempo passou e porque não houve aviso (o iOS não deixa uma app web tocar ou notificar em segundo plano). Um descanso esquecido há mais de 10 minutos é limpo sem aviso.
- **Bateria:** o relógio rápido do descanso só corre durante um descanso, e os relógios do treino param quando a app está em segundo plano.
- **Zoom permitido** (acessibilidade). Os campos continuam com letra ≥ 16 px, por isso o iPhone não faz zoom sozinho ao escrever.
- **Gerador:** a pergunta das limitações passa a dizer que o plano **exclui** os exercícios que carregam a zona escolhida. Antes falava em "poupar", o que podia ler-se como uma recomendação clínica.

## 0.6.0 · 2026-12-29 — Peso corporal, volume fracionado e mesociclo por semanas treinadas

- **Peso corporal.** Novo cartão em Definições para registares o teu peso (um registo por dia). Em elevações, elevações supinadas, dips, dips no banco, flexões e remada invertida passas a registar só o **lastro**: a app soma a parte do teu peso que levantas (100 % nas elevações e dips, ~65 % nas flexões, ~60 % na remada invertida, ~70 % nos dips no banco) para e1RM, recordes, carga máxima e volume. Antes estes exercícios ficavam a zero. Cada série guarda o peso desse dia, por isso mudar o peso não altera o histórico. As séries antigas continuam a contar só o que registaste.
- **Volume fracionado na Evolução:** 1 série no músculo principal e 0,5 em cada secundário (ex.: supino conta 0,5 para tríceps e ombros). Os braços deixam de parecer subtreinados.
- **Gráfico de volume semanal:** toca num músculo em "Séries por músculo" para ver as últimas 8 semanas.
- **O mesociclo conta semanas com treino, não semanas do calendário.** Uma semana de férias já não faz avançar o bloco nem salta o deload.
- **Lembrete de backup honesto:** no iPhone a folha de partilha não diz se o ficheiro foi mesmo guardado; o lembrete só fica satisfeito quando tocas em "Sim, guardei".
- **Restaurar backup mais seguro:** o ficheiro é recusado se tiver séries sem treino, exercícios inexistentes, dias ou exercícios de plano órfãos ou ids duplicados (antes entrava e deixava dados órfãos). Backups de versões antigas passam pelos mesmos passos que as migrações da base de dados.
- CSV exportado ganha a coluna `peso_corporal`.
- Corrigido: em semanas antes da mudança de hora, "Treinos por semana" podia contar a semana errada.
- Base de dados v3 (tabela de pesos corporais; os dados existentes não mudam). Testes de migração v2 → v3 e de backups v1/v2; os testes unitários correm no fuso de Lisboa para apanhar erros da mudança de hora.

## 0.5.1 · 2026-12-28 — Séries do treino e gerador mais fiável

- **Corrigido: depois de fazer as séries prescritas (ex.: 3 × 10–15) já não aparece uma 4.ª linha por preencher.** Fica "✓ 3 de 3 séries feitas" e o botão principal passa a Seguinte/Terminar. "Série extra" continua disponível e mostra "(+1 extra)".
- **Gerador: o volume conta pelo músculo real do exercício** (o mesmo que a Evolução usa). Antes, um peso morto no lugar do RDL contava como isquiotibiais e um pullover com halter como costas, e a pré-visualização não batia com a Evolução.
- **Alternativas coerentes:** saíram do slot de isquiotibiais os exercícios que não os treinam (ponte de glúteo, hiperextensões, peso morto — este fica só como levantamento principal em força); com limitação lombar há sempre curl femoral/nordic. Pullover com halter (peito) trocado por pullover no cabo nas puxadas; farmer's walk saiu dos abdominais (Pallof e lenhador entram).
- **Cortes por falta de tempo mais equilibrados:** o último exercício da semana de peito, costas, quadríceps ou isquiotibiais nunca sai; costas e isquiotibiais ficam protegidos quando já estão atrás do peito/quadríceps; os grandes grupos mantêm 2×/semana antes de um isolamento de abdominais ou gémeos. Os braços contam com metade das séries de presses/remadas como trabalho indireto.
- Testes: invariantes do gerador verificados em mais de 10 000 combinações de respostas (séries, reps, RIR, descanso, tempo por sessão, equipamento, limitações, sem repetidos, costas ≥ 0,8 × peito (0,6 com peito como prioridade), isquiotibiais ≥ 0,5 × quadríceps em volume fracionado).

## 0.5.0 · 2026-12-22 — Treino: aquecimento, troca e recordes

- **Aquecimento sugerido.** Antes da primeira série de trabalho de um exercício aparece a rampa para a carga escolhida (barra: barra × 10, ~50 % × 5, ~70 % × 3, ~85 % × 1; halteres/máquina: ~50 % × 8, ~75 % × 3). Um toque em cada passo regista-o como aquecimento; a carga de trabalho fica como estava. Não aparece em deload nem em cargas leves.
- **Trocar sugere primeiro exercícios do mesmo padrão** (ex.: supino com barra → supino com halteres, máquina…); para exercícios teus, os do mesmo músculo.
- **Recordes por repetições:** "82,5 kg × 8 — nunca tinhas feito tanto com 8+ reps". O recorde de e1RM passa a contar só séries com reps + RIR ≤ 12 (acima disso a estimativa é ruído; acabaram os "recordes" em isolamentos a 15 reps).
- **Valores improváveis pedem confirmação** (ex.: 800 kg em vez de 80): acima de 1,5× a tua melhor carga (+20 kg), de 500 kg ou de 50 reps.
- **O mesmo exercício já não fica duas vezes no treino** ao trocar ou adicionar: a app vai para o que já lá está (antes as séries das duas posições misturavam-se).
- **Teclado aberto:** a doca com o botão Registar sobe acima do teclado.
- Testes E2E: a verificação de "controlo tapado" espera que as listas da BD acabem de carregar (era intermitente em máquinas lentas).

## 0.4.1 · 2026-12-19 — Progressão com RIR e estagnação

- **A sugestão de carga passa a usar o RIR** (quando o registas):
  - topo da gama em todas as séries mas bem mais perto da falha do que o alvo (ex.: RIR 0 com alvo 2) → mantém a carga até sair ao RIR alvo;
  - séries claramente fáceis (RIR ≥ alvo + 2 em todas) → sobe já a carga, sem esperar pelo topo da gama.
- **Estagnação:** duas sessões seguidas abaixo da gama com a mesma carga → sugere baixar ~10 % e voltar a subir, com um botão "Usar X kg". Nunca é aplicado sozinho.
- **Deload não estraga a sugestão seguinte:** as sessões feitas em semana de deload ficam marcadas ao iniciar e não servem de base à progressão nem à coluna "Anterior".
- **RIR começa vazio em cada série.** Antes ficava pré-preenchido com o alvo e era gravado mesmo sem tocar, o que enganava a progressão e o e1RM. Agora só fica registado se tocares (continua opcional).
- **Correção:** a semana do mesociclo podia ficar uma semana atrasada depois da mudança para a hora de verão.
- **Correção:** o texto "séries com RIR ≤ 4" na Evolução não correspondia ao que era contado; agora conta todas as séries de trabalho, como sempre contou.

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

## 0.3.1 · 2026-12-17 — Barra de separadores e folhas

- Barra de separadores escondida com folhas abertas; testes a todas as folhas e ecrãs.

## 0.3.0 · 2026-12-17 — Gerador de planos à medida e animações

- **Gerador de planos**: questionário de 9 perguntas (objetivo, dias, tempo, experiência, equipamento, prioridades, zonas a poupar, divisão, mesociclo) → plano com volume semanal equilibrado, compostos primeiro e encaixado no tempo; pré-visualização, variações e gravação.
- **Animações dos exercícios**: 71 padrões de movimento cobrem os 111 exercícios; músculo principal a dourado, secundários translúcidos; pausa ao tocar e respeito por "reduzir movimento".
- Exercícios próprios podem escolher a animação.
- **Folhas por cima da barra de separadores** (no iOS a barra tapava os botões do fundo); arrastar a pega para baixo fecha a folha; com o teclado aberto a folha sobe acima dele.
- Correção: a lista de exercícios mostrava "Nenhum exercício encontrado" antes de carregar.

## 0.2.0 · 2026-12-17 — Planos do utilizador e biblioteca de 111 exercícios

- **Sem plano de exemplo**: assistente para criares o teu plano.
- **Biblioteca de 111 exercícios** com músculos secundários, passos e erros comuns; criar, editar e arquivar.
- **Ficha do exercício**: mapa muscular, técnica, fotos e vídeos próprios.
- **Treino**: técnica a um toque, calculadora de discos, deteção de recordes, resumo final, deload.
- Scroll corrigido (as listas eram cortadas); calendário no histórico; fontes incluídas na app (funciona offline).
- Correções: o pré-preenchimento apagava os kg após o aquecimento; "Série extra" não aparecia no último exercício.

## 0.1.0 · 2026-12-17 — Primeira versão

- Treino ativo com registo rápido de séries, progressão dupla com RIR, plano e mesociclo editáveis, evolução (e1RM, séries por músculo), histórico e backup JSON/CSV.
