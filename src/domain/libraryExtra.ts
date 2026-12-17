import type { Equipment, Muscle } from '../db/types';
import type { ExerciseInfo } from './exerciseInfo';

type Row = [id: string, name: string, muscle: Muscle, equipment: Equipment, increment: number, secondary: Muscle[], steps: string[], mistakes: string[]];

/** Biblioteca alargada (v0.2). Cada linha inclui o guia técnico. */
export const EXTRA: Row[] = [
  // Peito
  ['supino-declinado', 'Supino declinado com barra', 'Peito', 'Barra', 2.5, ['Tríceps'], ['Banco declinado 15–30°, pernas presas.', 'Desce a barra à parte inferior do peito.', 'Empurra na vertical com omoplatas retraídas.'], ['Ressaltar no peito.']],
  ['supino-plano-halteres', 'Supino plano com halteres', 'Peito', 'Halteres', 2, ['Tríceps', 'Ombros'], ['Deitado, omoplatas retraídas, halteres sobre o peito.', 'Desce até alongar o peito, antebraços verticais.', 'Sobe convergindo ligeiramente.'], ['Cotovelos a 90°.', 'Amplitude curta.']],
  ['aberturas-halteres', 'Aberturas com halteres', 'Peito', 'Halteres', 1, ['Ombros'], ['Deitado, halteres sobre o peito, cotovelos ligeiramente fletidos.', 'Abre os braços num arco até alongar o peito.', 'Fecha "a abraçar" sem bater os halteres.'], ['Fletir demais (vira supino).', 'Descer além do confortável para o ombro.']],
  ['supino-inclinado-smith', 'Supino inclinado na Smith', 'Peito', 'Smith', 2.5, ['Ombros', 'Tríceps'], ['Banco a 30° sob a barra, alinhado com o peito superior.', 'Desce controlado até tocar.', 'Empurra mantendo os cotovelos a ~60°.'], ['Banco mal posicionado (barra ao pescoço).']],
  ['supino-inclinado-maquina', 'Supino inclinado na máquina', 'Peito', 'Máquina', 2.5, ['Ombros', 'Tríceps'], ['Ajusta o assento para as pegas ao nível do peito superior.', 'Empurra sem bloquear os cotovelos.', 'Volta devagar até alongar.'], ['Ombros a rodar para a frente.']],
  ['flexoes', 'Flexões', 'Peito', 'Peso corporal', 0, ['Tríceps', 'Ombros', 'Abdominais'], ['Mãos um pouco mais largas que os ombros, corpo em prancha.', 'Desce até o peito quase tocar o chão.', 'Empurra mantendo a anca alinhada.'], ['Anca a cair.', 'Cotovelos totalmente abertos.']],
  ['cruzamento-baixo', 'Cruzamento de cabos (de baixo para cima)', 'Peito', 'Cabo', 1.25, ['Ombros'], ['Polias baixas, um passo à frente.', 'Sobe as mãos num arco até à altura do queixo.', 'Desce controlado sentindo o peito superior.'], ['Usar os ombros em vez do peito.']],
  ['pullover-halter', 'Pullover com halter', 'Peito', 'Halteres', 2, ['Costas', 'Tríceps'], ['Deitado transversal ou ao longo do banco, halter sobre o peito.', 'Leva o halter para trás da cabeça com os cotovelos ligeiramente fletidos.', 'Volta à vertical sobre o peito.'], ['Arquear a lombar.', 'Fletir os cotovelos ao longo do movimento.']],
  // Costas
  ['puxada-pega-neutra', 'Puxada com pega neutra', 'Costas', 'Cabo', 2.5, ['Bíceps'], ['Pega neutra estreita, coxas presas.', 'Puxa os cotovelos para baixo junto ao corpo.', 'Sobe até alongar totalmente.'], ['Inclinar muito para trás.']],
  ['puxada-unilateral', 'Puxada unilateral no cabo', 'Costas', 'Cabo', 1.25, ['Bíceps'], ['Ajoelhado ou sentado, pega individual na polia alta.', 'Puxa o cotovelo para baixo em direção à anca.', 'Sobe deixando a omoplata subir.'], ['Rodar o tronco.']],
  ['remada-t', 'Remada T (T-bar)', 'Costas', 'Barra', 2.5, ['Bíceps', 'Trapézio'], ['Tronco a ~45°, costas neutras.', 'Puxa a pega ao peito/abdómen.', 'Desce até extensão completa dos braços.'], ['Tronco a subir para ajudar.']],
  ['remada-maquina', 'Remada na máquina', 'Costas', 'Máquina', 2.5, ['Bíceps', 'Trapézio'], ['Peito apoiado, pega à escolha.', 'Puxa levando os cotovelos para trás.', 'Volta até alongar as costas.'], ['Encolher os ombros.']],
  ['remada-pendlay', 'Remada Pendlay', 'Costas', 'Barra', 2.5, ['Bíceps', 'Isquiotibiais'], ['Tronco paralelo ao chão, barra no chão.', 'Puxa explosivamente ao abdómen.', 'Pousa a barra no chão a cada repetição.'], ['Tronco a subir.', 'Lombar arredondada.']],
  ['elevacoes-supinadas', 'Elevações supinadas (chin-ups)', 'Costas', 'Peso corporal', 2.5, ['Bíceps'], ['Pega supinada à largura dos ombros.', 'Puxa até o queixo passar a barra.', 'Desce até extensão completa.'], ['Meias repetições.', 'Balanço.']],
  ['remada-invertida', 'Remada invertida', 'Costas', 'Peso corporal', 0, ['Bíceps', 'Ombros'], ['Pendurado sob uma barra baixa, corpo em prancha.', 'Puxa o peito à barra.', 'Desce controlado.'], ['Anca a cair.']],
  ['hiperextensoes', 'Hiperextensões (lombar)', 'Costas', 'Peso corporal', 2.5, ['Glúteos', 'Isquiotibiais'], ['Anca apoiada no rolo, corpo direito.', 'Desce dobrando pela anca.', 'Sobe até alinhar o corpo, sem hiperestender.'], ['Hiperextensão no topo.']],
  ['rack-pull', 'Rack pull', 'Costas', 'Barra', 5, ['Trapézio', 'Glúteos', 'Antebraço'], ['Barra no rack à altura do joelho.', 'Costas neutras, puxa estendendo a anca.', 'Desce controlado até aos pinos.'], ['Lombar arredondada.']],
  ['remada-cabo-unilateral', 'Remada unilateral no cabo', 'Costas', 'Cabo', 1.25, ['Bíceps'], ['Polia média, de lado ou de frente.', 'Puxa o cotovelo para trás junto à anca.', 'Estende deixando a omoplata avançar.'], ['Rodar o tronco em excesso.']],
  // Ombros
  ['press-arnold', 'Press Arnold', 'Ombros', 'Halteres', 2, ['Tríceps'], ['Sentado, halteres à frente do rosto com palmas para ti.', 'Roda as palmas para a frente enquanto empurras.', 'Inverte ao descer.'], ['Encosto muito inclinado.']],
  ['press-ombros-maquina', 'Press de ombros na máquina', 'Ombros', 'Máquina', 2.5, ['Tríceps'], ['Pegas à altura das orelhas.', 'Empurra sem bloquear.', 'Desce até ~90° nos cotovelos.'], ['Assento demasiado baixo.']],
  ['elevacoes-frontais', 'Elevações frontais', 'Ombros', 'Halteres', 1, ['Peito'], ['De pé, halteres à frente das coxas.', 'Sobe os braços à frente até à altura dos ombros.', 'Desce em 2–3 s.'], ['Balanço do tronco.']],
  ['elevacoes-laterais-maquina', 'Elevações laterais na máquina', 'Ombros', 'Máquina', 2.5, ['Trapézio'], ['Ombro alinhado com o eixo da máquina.', 'Sobe os braços lateralmente até à horizontal.', 'Desce controlado.'], ['Encolher os ombros.']],
  ['aberturas-invertidas', 'Aberturas invertidas com halteres', 'Ombros', 'Halteres', 1, ['Trapézio', 'Costas'], ['Tronco inclinado à frente, halteres pendurados.', 'Abre os braços para os lados.', 'Desce controlado.'], ['Usar impulso.']],
  ['press-smith', 'Press de ombros na Smith', 'Ombros', 'Smith', 2.5, ['Tríceps'], ['Sentado, barra à frente da cara.', 'Empurra até quase estender.', 'Desce até ao queixo.'], ['Barra atrás da nuca.']],
  ['y-raise', 'Y-raise no cabo', 'Ombros', 'Cabo', 1.25, ['Trapézio'], ['Polias baixas cruzadas, tronco ligeiramente inclinado.', 'Sobe os braços em "Y" acima da cabeça.', 'Desce controlado.'], ['Arquear a lombar.']],
  // Tríceps
  ['triceps-barra', 'Extensão de tríceps com barra (cabo)', 'Tríceps', 'Cabo', 2.5, [], ['Polia alta, barra reta ou V.', 'Cotovelos colados ao corpo.', 'Estende totalmente e volta a ~90°.'], ['Cotovelos a avançar.']],
  ['supino-pega-fechada', 'Supino pega fechada', 'Tríceps', 'Barra', 2.5, ['Peito', 'Ombros'], ['Pega à largura dos ombros.', 'Desce à parte inferior do peito com cotovelos junto ao corpo.', 'Empurra estendendo os cotovelos.'], ['Pega demasiado estreita (punhos).']],
  ['dips-banco', 'Dips no banco', 'Tríceps', 'Peso corporal', 0, ['Peito', 'Ombros'], ['Mãos no banco atrás de ti, pernas estendidas.', 'Desce dobrando os cotovelos até ~90°.', 'Sobe estendendo.'], ['Descer demasiado (ombros).']],
  ['kickback', 'Kickback de tríceps', 'Tríceps', 'Halteres', 1, [], ['Tronco inclinado, braço paralelo ao tronco.', 'Estende o antebraço para trás.', 'Volta sem mover o braço.'], ['Balançar o braço.']],
  ['extensao-overhead-halter', 'Extensão de tríceps com halter acima da cabeça', 'Tríceps', 'Halteres', 2, [], ['Sentado, halter seguro com as duas mãos acima da cabeça.', 'Desce atrás da cabeça só dobrando os cotovelos.', 'Estende.'], ['Cotovelos a abrir muito.']],
  ['triceps-unilateral-cabo', 'Extensão de tríceps unilateral no cabo', 'Tríceps', 'Cabo', 1.25, [], ['Polia alta, pega individual.', 'Cotovelo fixo ao lado do corpo.', 'Estende totalmente e volta.'], ['Rodar o tronco.']],
  // Bíceps
  ['curl-ez', 'Curl com barra EZ', 'Bíceps', 'Barra', 2.5, ['Antebraço'], ['Pega nas curvas da barra EZ.', 'Cotovelos fixos.', 'Sobe e desce controlado.'], ['Balanço.']],
  ['curl-scott', 'Curl Scott (banco)', 'Bíceps', 'Máquina', 2.5, ['Antebraço'], ['Braços apoiados no banco Scott.', 'Sobe até à contração máxima.', 'Desce até quase estender.'], ['Levantar os cotovelos do apoio.']],
  ['curl-concentrado', 'Curl concentrado', 'Bíceps', 'Halteres', 1, [], ['Sentado, cotovelo apoiado na face interna da coxa.', 'Sobe supinando o punho.', 'Desce até estender.'], ['Mexer o tronco.']],
  ['curl-bayesian', 'Curl Bayesian (cabo atrás)', 'Bíceps', 'Cabo', 1.25, [], ['De costas para a polia baixa, braço atrás do corpo.', 'Faz o curl mantendo o cotovelo atrás.', 'Volta até alongar.'], ['Trazer o cotovelo à frente.']],
  ['curl-halteres', 'Curl com halteres alternado', 'Bíceps', 'Halteres', 1, ['Antebraço'], ['De pé, halteres ao lado.', 'Sobe um de cada vez supinando o punho.', 'Desce controlado.'], ['Balanço.']],
  ['curl-aranha', 'Curl aranha', 'Bíceps', 'Halteres', 1, [], ['Peito apoiado num banco inclinado, braços pendurados.', 'Sobe sem mover os cotovelos.', 'Desce até estender.'], ['Cortar a amplitude.']],
  ['curl-maquina', 'Curl na máquina', 'Bíceps', 'Máquina', 2.5, [], ['Cotovelo alinhado com o eixo.', 'Sobe até à contração máxima.', 'Desce controlado.'], ['Usar impulso.']],
  // Antebraço / trapézio
  ['curl-pulso-invertido', 'Curl de pulso invertido', 'Antebraço', 'Barra', 1.25, [], ['Antebraços apoiados, palmas para baixo.', 'Estende o punho para cima.', 'Desce controlado.'], ['Mover os antebraços.']],
  ['farmers-walk', "Farmer's walk", 'Antebraço', 'Halteres', 2, ['Trapézio', 'Abdominais'], ['Halteres pesados ao lado do corpo.', 'Caminha com passos curtos, tronco direito.', 'Regista as reps como metros ou segundos.'], ['Inclinar o tronco.']],
  ['encolhimentos-barra', 'Encolhimentos com barra', 'Trapézio', 'Barra', 2.5, ['Antebraço'], ['Barra à frente das coxas.', 'Sobe os ombros às orelhas.', 'Pausa e desce.'], ['Rodar os ombros.']],
  // Quadríceps
  ['agachamento-frontal', 'Agachamento frontal', 'Quadríceps', 'Barra', 2.5, ['Glúteos', 'Abdominais'], ['Barra na frente dos ombros, cotovelos altos.', 'Desce com o tronco vertical.', 'Sobe empurrando o chão.'], ['Cotovelos a cair.']],
  ['agachamento-goblet', 'Agachamento goblet', 'Quadríceps', 'Halteres', 2, ['Glúteos'], ['Halter junto ao peito.', 'Desce entre as pernas mantendo o peito alto.', 'Sobe.'], ['Joelhos para dentro.']],
  ['afundos', 'Afundos (lunges)', 'Quadríceps', 'Halteres', 2, ['Glúteos', 'Isquiotibiais'], ['Passo à frente largo.', 'Desce até o joelho de trás quase tocar o chão.', 'Empurra de volta ou avança.'], ['Joelho a cair para dentro.']],
  ['pendulum-squat', 'Pendulum squat', 'Quadríceps', 'Máquina', 5, ['Glúteos'], ['Costas apoiadas, pés a meio da plataforma.', 'Desce o mais fundo possível.', 'Sobe sem bloquear.'], ['Meias repetições.']],
  ['step-up', 'Subida ao banco (step-up)', 'Quadríceps', 'Halteres', 2, ['Glúteos'], ['Pé inteiro no banco.', 'Sobe empurrando com a perna da frente.', 'Desce controlado.'], ['Impulsionar com a perna de trás.']],
  ['agachamento-smith', 'Agachamento na Smith', 'Quadríceps', 'Smith', 2.5, ['Glúteos'], ['Pés ligeiramente à frente da barra.', 'Desce até ao paralelo ou abaixo.', 'Sobe.'], ['Calcanhares a levantar.']],
  ['belt-squat', 'Belt squat', 'Quadríceps', 'Máquina', 5, ['Glúteos'], ['Cinto na anca, pés na plataforma.', 'Desce mantendo o tronco direito.', 'Sobe empurrando o chão.'], ['Amplitude curta.']],
  ['sissy-squat', 'Sissy squat', 'Quadríceps', 'Peso corporal', 0, [], ['Calcanhares presos/elevados.', 'Inclina para trás dobrando os joelhos.', 'Volta estendendo os joelhos.'], ['Dobrar a anca.']],
  // Isquiotibiais
  ['nordic', 'Nordic curl', 'Isquiotibiais', 'Peso corporal', 0, ['Gémeos'], ['Ajoelhado, calcanhares presos.', 'Desce o corpo para a frente o mais lento possível.', 'Ajuda com as mãos a voltar.'], ['Dobrar a anca.']],
  ['good-morning', 'Good morning', 'Isquiotibiais', 'Barra', 2.5, ['Glúteos', 'Costas'], ['Barra nos trapézios, joelhos ligeiramente fletidos.', 'Dobra pela anca com as costas neutras.', 'Volta estendendo a anca.'], ['Lombar arredondada.']],
  ['rdl-halteres', 'Peso morto romeno com halteres', 'Isquiotibiais', 'Halteres', 2, ['Glúteos'], ['Halteres à frente das coxas.', 'Leva a anca para trás até alongar.', 'Volta estendendo a anca.'], ['Dobrar demasiado os joelhos.']],
  ['curl-femoral-pe', 'Curl femoral em pé', 'Isquiotibiais', 'Máquina', 1.25, ['Gémeos'], ['Joelho alinhado com o eixo.', 'Flete a perna ao máximo.', 'Desce controlado.'], ['Mexer a anca.']],
  // Glúteos
  ['hip-thrust-maquina', 'Hip thrust na máquina', 'Glúteos', 'Máquina', 5, ['Isquiotibiais'], ['Costas apoiadas, almofada na anca.', 'Sobe a anca até alinhar.', 'Pausa e desce.'], ['Hiperextensão lombar.']],
  ['ponte-gluteo', 'Ponte de glúteo', 'Glúteos', 'Peso corporal', 2.5, ['Isquiotibiais'], ['Deitado, joelhos fletidos.', 'Sobe a anca contraindo os glúteos.', 'Desce controlado.'], ['Empurrar com a lombar.']],
  ['kickback-cabo', 'Kickback de glúteo no cabo', 'Glúteos', 'Cabo', 1.25, ['Isquiotibiais'], ['Tornozeleira na polia baixa.', 'Leva a perna para trás e para cima.', 'Volta controlado.'], ['Arquear a lombar.']],
  ['adutores', 'Adução de anca (adutores)', 'Outro', 'Máquina', 2.5, ['Glúteos'], ['Sentado, almofadas na face interna dos joelhos.', 'Fecha as pernas.', 'Abre controlado até alongar.'], ['Usar impulso.']],
  // Gémeos
  ['gemeos-leg-press', 'Gémeos no leg press', 'Gémeos', 'Máquina', 5, [], ['Ponta dos pés na parte de baixo da plataforma.', 'Desce o calcanhar até alongar.', 'Empurra com a ponta dos pés.'], ['Dobrar os joelhos.']],
  ['gemeos-smith', 'Gémeos na Smith', 'Gémeos', 'Smith', 2.5, [], ['Ponta dos pés num step, barra nos trapézios.', 'Desce até alongar.', 'Sobe ao máximo.'], ['Ressaltar.']],
  ['gemeos-unilateral', 'Gémeos unilateral com halter', 'Gémeos', 'Halteres', 2, [], ['Um pé no degrau, halter na mão do mesmo lado.', 'Desce até alongar.', 'Sobe ao máximo.'], ['Amplitude curta.']],
  // Abdominais
  ['prancha', 'Prancha', 'Abdominais', 'Peso corporal', 0, ['Ombros'], ['Antebraços no chão, corpo alinhado.', 'Contrai glúteos e abdominais.', 'Regista as reps como segundos.'], ['Anca a cair ou alta.']],
  ['roda-abdominal', 'Roda abdominal', 'Abdominais', 'Outro', 0, ['Costas'], ['De joelhos, mãos na roda.', 'Rola para a frente mantendo a bacia enrolada.', 'Volta usando os abdominais.'], ['Lombar a arquear.']],
  ['crunch-maquina', 'Crunch na máquina', 'Abdominais', 'Máquina', 2.5, [], ['Ajusta o assento, pegas junto ao peito.', 'Enrola o tronco.', 'Volta devagar.'], ['Puxar com os braços.']],
  ['pallof-press', 'Pallof press', 'Abdominais', 'Cabo', 1.25, [], ['De lado para a polia, pega junto ao peito.', 'Estende os braços resistindo à rotação.', 'Volta e repete.'], ['Rodar o tronco.']],
  ['abdominal-declinado', 'Abdominal no banco declinado', 'Abdominais', 'Peso corporal', 2.5, [], ['Pés presos no banco declinado.', 'Enrola o tronco para cima.', 'Desce controlado.'], ['Puxar o pescoço.']],
  ['lenhador-cabo', 'Lenhador no cabo', 'Abdominais', 'Cabo', 1.25, ['Ombros'], ['Polia alta ou baixa, de lado.', 'Roda o tronco puxando o cabo na diagonal.', 'Volta controlado.'], ['Puxar só com os braços.']],
  ['elevacao-joelhos', 'Elevação de joelhos (cadeira romana)', 'Abdominais', 'Peso corporal', 0, [], ['Antebraços apoiados, costas encostadas.', 'Sobe os joelhos enrolando a bacia.', 'Desce controlado.'], ['Balançar as pernas.']]
];

export const EXTRA_INFO: Record<string, ExerciseInfo> = Object.fromEntries(
  EXTRA.map(([id, , , , , secondary, steps, mistakes]) => [id, { secondary, steps, mistakes }])
);
