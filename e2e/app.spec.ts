import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { createPlan, expectScreenUsable, expectSheetUsable, open, setStepper, tab, watchErrors } from './helpers';

test('primeira utilização: sem planos pré-criados, biblioteca grande', async ({ page }) => {
  const done = watchErrors(page);
  await open(page);
  await expect(page.getByText('Ainda não tens um plano')).toBeVisible();
  await tab(page, 'Plano').click();
  await expect(page.getByRole('button', { name: 'Gerar plano à medida' })).toBeVisible();
  await tab(page, 'Exercícios').click();
  await expect(page.getByText(/^Biblioteca · [1-9]\d{2,}$/)).toBeVisible();
  await tab(page, 'Evolução').click();
  await expect(page.getByText(/Ainda não há treinos registados/)).toBeVisible();
  done();
});

test('criar plano e editar exercícios do dia', async ({ page }) => {
  const done = watchErrors(page);
  await open(page);
  await createPlan(page, ['Supino plano com barra', 'Peck deck', 'Elevações laterais com halteres']);
  const push = page.getByRole('region', { name: 'Push' });
  await expect(push.getByRole('button', { name: /Supino plano com barra/ })).toBeVisible();
  // editar séries e descanso
  await push.getByRole('button', { name: /Peck deck/ }).click();
  await page.getByRole('button', { name: 'Mais Séries' }).click();
  await page.getByRole('button', { name: '1:30' }).click();
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(push.getByText(/4 × 8–12 · RIR 2 · 1:30/)).toBeVisible();
  // reordenar
  await push.getByRole('button', { name: /Peck deck/ }).click();
  await page.getByRole('button', { name: 'Subir', exact: true }).click();
  await expect(push.locator('.list-item').first()).toContainText('Peck deck');
  // validação: mínimo > máximo
  await push.getByRole('button', { name: /Peck deck/ }).click();
  await page.getByRole('textbox', { name: 'Reps mín.' }).fill('20');
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByRole('alert')).toContainText('mínimas');
  done();
});

test('treino completo: registar, editar, apagar, terminar e sugestão seguinte', async ({ page }) => {
  const done = watchErrors(page);
  await open(page);
  await createPlan(page, ['Supino plano com barra']);
  await tab(page, 'Hoje').click();
  await page.getByRole('button', { name: /Começar Push/ }).click();
  await expect(page.getByText(/Primeira vez/)).toBeVisible();
  // aquecimento
  await page.getByRole('button', { name: 'Marcar como aquecimento' }).click();
  await setStepper(page, 'Carga em kg', '40');
  await page.getByRole('button', { name: 'Registar aquecimento' }).click();
  // 3 séries de trabalho
  await setStepper(page, 'Carga em kg', '80');
  await setStepper(page, 'Repetições', '12');
  for (const n of [1, 2, 3]) await page.getByRole('button', { name: `Registar série ${n}` }).click();
  // regressão: com as 3 séries prescritas feitas, não aparece uma 4.ª linha por preencher
  await expect(page.getByLabel('Próxima série')).toHaveCount(0);
  await expect(page.getByLabel('Exercício cumprido')).toContainText('3 de 3 séries feitas');
  await expect(page.getByText(/Por lado \(barra 20 kg\)/)).toContainText('25 + 5');
  // descanso visível no topo
  await expect(page.getByRole('timer', { name: 'Descanso' })).toBeVisible();
  // editar série 2 → 10 reps
  await page.getByRole('button', { name: 'Editar série 2' }).click();
  await setStepper(page, 'Repetições', '10');
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  // série extra e apagá-la
  await page.getByRole('button', { name: 'Série extra' }).click();
  await expect(page.getByLabel('Exercício cumprido')).toContainText('(+1 extra)');
  await expect(page.getByLabel('Próxima série')).toHaveCount(0);
  await page.getByRole('button', { name: 'Editar série 4' }).click();
  await page.getByRole('button', { name: 'Apagar série' }).click();
  await expect(page.getByRole('button', { name: 'Editar série 4' })).toHaveCount(0);
  // desfazer repõe a série; apagar de novo
  await page.getByRole('status').getByRole('button', { name: 'Desfazer' }).click();
  await expect(page.getByRole('button', { name: 'Editar série 4' })).toBeVisible();
  await page.getByRole('button', { name: 'Editar série 4' }).click();
  await page.getByRole('button', { name: 'Apagar série' }).click();
  await expect(page.getByRole('button', { name: 'Editar série 4' })).toHaveCount(0);
  // persistência: recarregar não perde nada
  await page.reload();
  await expect(page.getByRole('button', { name: 'Editar série 3' })).toBeVisible();
  // terminar
  await page.getByRole('button', { name: 'Terminar', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('3');
  await page.getByRole('button', { name: 'Terminar e guardar' }).click();
  await expect(page).toHaveURL(/historico\//);
  await expect(page.getByText('80 kg × 10')).toBeVisible();
  await expect(page.getByText('Aquec.')).toBeVisible();
  // o dia do treino no calendário do Histórico abre esse treino
  await tab(page, 'Histórico').click();
  await page.getByRole('button', { name: /^Abrir treino de / }).click();
  await expect(page).toHaveURL(/historico\//);
  await expect(page.getByText('80 kg × 10')).toBeVisible();
  // 2.º treino: não sobe (série 2 ficou abaixo do topo) → procura +1 rep
  await tab(page, 'Hoje').click();
  await page.getByRole('button', { name: 'Outro dia' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /^Push/ }).click();
  await expect(page.getByText('Mantém 80 kg e procura 11 reps.')).toBeVisible();
  await expect(page.getByLabel('Carga em kg', { exact: true })).toHaveValue('80');
  // recorde
  await setStepper(page, 'Carga em kg', '85');
  await page.getByRole('button', { name: 'Registar série 1' }).click();
  await expect(page.getByRole('status')).toContainText('Novo recorde');
  done();
});

test('ficha de exercício: mapa muscular, técnica e criar exercício próprio', async ({ page }) => {
  const done = watchErrors(page);
  await open(page);
  await tab(page, 'Exercícios').click();
  await page.getByLabel('Procurar exercício').fill('agachamento barra');
  await page.getByRole('button', { name: /Agachamento com barra/ }).click();
  await expect(page.getByRole('img', { name: /Músculo principal: Quadríceps/ })).toBeVisible();
  await expect(page.getByText('Como se faz')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Ver vídeos' })).toHaveAttribute('href', /youtube\.com/);
  // criar exercício
  await tab(page, 'Exercícios').click();
  await page.getByRole('button', { name: 'Novo', exact: true }).click();
  await page.getByLabel('Nome').fill('Remada Meadows');
  await page.getByLabel('Músculo principal').selectOption('Costas');
  await page.getByRole('dialog').getByRole('button', { name: 'Bíceps' }).click();
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByRole('heading', { name: 'Remada Meadows' })).toBeVisible();
  await expect(page.getByRole('img', { name: /secundários: Bíceps/ })).toBeVisible();
  // nome duplicado é recusado
  await tab(page, 'Exercícios').click();
  await page.getByRole('button', { name: 'Novo', exact: true }).click();
  await page.getByLabel('Nome').fill('remada meadows');
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByRole('alert')).toContainText('Já existe');
  done();
});

test('backup: exportar e restaurar', async ({ page }) => {
  const done = watchErrors(page);
  await open(page);
  await createPlan(page, ['Peck deck']);
  await page.goto('./#/definicoes');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Fazer backup (JSON)' }).click()]);
  const file = await dl.path();
  const json = JSON.parse(readFileSync(file!, 'utf8'));
  expect(json.app).toBe('forja');
  expect(json.plans).toHaveLength(1);
  page.on('dialog', d => d.accept());
  await page.locator('input[type=file]').setInputFiles(file!);
  await expect(page.getByRole('status')).toContainText('restaurado');
  // o estado anterior ficou numa cópia automática que se pode repor
  const snaps = page.getByRole('region', { name: 'Cópias automáticas' });
  await expect(snaps).toContainText('0 treinos');
  await snaps.getByRole('button', { name: 'Repor' }).first().click();
  await expect(page.getByRole('status')).toContainText('Cópia reposta');
  done();
});

test.describe('scroll', () => {
  test('lista da biblioteca desloca-se até ao fim e não fica cortada', async ({ page }) => {
    await open(page);
    await tab(page, 'Exercícios').click();
    const screen = page.locator('main.screen');
    const last = page.getByRole('button', { name: /Ver arquivados/ });
    await last.scrollIntoViewIfNeeded();
    await expect(last).toBeInViewport();
    expect(await screen.evaluate(el => el.scrollTop)).toBeGreaterThan(1000);
    // a página em si nunca se desloca
    expect(await page.evaluate(() => document.scrollingElement!.scrollTop)).toBe(0);
    // as listas têm a altura do conteúdo (não encolhem)
    const clipped = await page.locator('.list').evaluateAll(els => els.filter(e => e.scrollHeight > e.clientHeight + 1).length);
    expect(clipped).toBe(0);
  });

  test('folha de escolha de exercício desloca-se até ao último', async ({ page }) => {
    await open(page);
    await createPlan(page, []);
    await page.getByRole('region', { name: 'Push' }).getByRole('button', { name: 'Adicionar exercício' }).click();
    const sheet = page.getByRole('dialog');
    const lastItem = sheet.locator('.list-item').last();
    await lastItem.scrollIntoViewIfNeeded();
    await expect(lastItem).toBeInViewport();
    await expect(sheet.getByRole('button', { name: /Criar exercício/ })).toBeAttached();
  });

  test('plano com muitos exercícios: o último é alcançável e a barra de separadores fica visível', async ({ page }) => {
    await open(page);
    await createPlan(page, ['Supino plano com barra', 'Peck deck', 'Dips', 'Press militar com barra', 'Face pull', 'Skull crusher', 'Elevações laterais com halteres', 'Extensão de tríceps com corda']);
    const add = page.getByRole('button', { name: 'Adicionar dia' });
    await add.scrollIntoViewIfNeeded();
    await expect(add).toBeInViewport();
    await expect(page.getByRole('navigation')).toBeInViewport();
  });

  test('folha de planos fica por cima da barra de separadores e fecha-se', async ({ page }) => {
    await open(page);
    await createPlan(page, []);
    await page.getByRole('button', { name: /^Planos/ }).click();
    const sheet = page.getByRole('dialog', { name: 'Os teus planos' });
    // fora do ecrã com scroll (senão o iOS põe a barra de separadores por cima)
    expect(await sheet.evaluate(el => el.parentElement!.parentElement === document.body)).toBe(true);
    // nenhum botão da folha está tapado: o elemento no centro de cada um é o próprio botão
    const covered = await sheet.locator('button').evaluateAll(bs => bs.filter(b => {
      const r = b.getBoundingClientRect();
      const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      return !hit || !b.contains(hit);
    }).map(b => b.textContent));
    expect(covered).toEqual([]);
    // a barra de separadores esconde-se enquanto a folha está aberta
    await expect(page.getByRole('navigation')).toBeHidden();
    // arrastar a pega para baixo fecha
    const head = await sheet.locator('.grabber').boundingBox();
    await page.mouse.move(head!.x + 20, head!.y + 2);
    await page.mouse.down();
    await page.mouse.move(head!.x + 20, head!.y + 200, { steps: 6 });
    await page.mouse.up();
    await expect(sheet).toHaveCount(0);
    // tocar fora também fecha
    await page.getByRole('button', { name: /^Planos/ }).click();
    await expect(sheet).toBeVisible();
    await page.mouse.click(200, 250);
    await expect(sheet).toHaveCount(0);
    await expect(page.getByRole('navigation')).toBeVisible();
  });

  test('todas as folhas: nenhum botão tapado pela barra e todos alcançáveis', async ({ page }) => {
    const done = watchErrors(page);
    await open(page);
    await createPlan(page, ['Peck deck']);
    const close = async () => { await page.getByRole('dialog').getByRole('button', { name: 'Fechar' }).first().click(); await expect(page.getByRole('dialog')).toHaveCount(0); };
    // Plano: editar plano, lista de planos, dia, exercício do dia, escolher exercício, novo plano
    await page.getByRole('button', { name: /^Teste/ }).click(); await expectSheetUsable(page); await close();
    await page.getByRole('button', { name: /^Planos/ }).click(); await expectSheetUsable(page); await close();
    await page.getByRole('button', { name: 'Opções do dia Push' }).click(); await expectSheetUsable(page); await close();
    const push = page.getByRole('region', { name: 'Push' });
    await push.getByRole('button', { name: /Peck deck/ }).click(); await expectSheetUsable(page); await close();
    await push.getByRole('button', { name: 'Adicionar exercício' }).click(); await expectSheetUsable(page); await close();
    await page.getByRole('button', { name: /^Planos/ }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Criar do zero' }).click(); await expectSheetUsable(page); await close();
    // Exercícios: novo exercício
    await tab(page, 'Exercícios').click();
    await page.getByRole('button', { name: 'Novo', exact: true }).click(); await expectSheetUsable(page); await close();
    // Hoje: escolher dia
    await tab(page, 'Hoje').click();
    await page.getByRole('button', { name: 'Outro dia' }).click(); await expectSheetUsable(page); await close();
    // Treino: terminar
    await page.getByRole('button', { name: /Começar Push/ }).click();
    for (let i = 1; i <= 3; i++) await page.getByRole('button', { name: `Registar série ${i}` }).click();
    await page.getByRole('button', { name: 'Terminar treino' }).click(); await expectSheetUsable(page); await close();
    done();
  });

  test('todos os ecrãs: o último controlo é alcançável e não fica por baixo da barra', async ({ page }) => {
    await open(page);
    await createPlan(page, ['Supino plano com barra', 'Peck deck', 'Dips', 'Press militar com barra', 'Face pull', 'Skull crusher']);
    for (const t of ['Hoje', 'Plano', 'Exercícios', 'Evolução', 'Histórico']) {
      await tab(page, t).click();
      await expectScreenUsable(page);
    }
  });

  test('treino ativo: botão de registar sempre visível sem scroll', async ({ page }) => {
    await open(page);
    await createPlan(page, ['Peck deck']);
    await tab(page, 'Hoje').click();
    await page.getByRole('button', { name: /Começar Push/ }).click();
    for (let i = 1; i <= 6; i++) await page.getByRole('button', { name: i <= 3 ? `Registar série ${i}` : 'Série extra' }).click();
    await expect(page.getByRole('button', { name: 'Terminar treino' })).toBeInViewport();
    await expect(page.getByRole('button', { name: 'Série extra' })).toBeInViewport();
    await expect(page.getByRole('button', { name: 'Editar série 6' })).toBeAttached();
  });
});

test('valor escrito no stepper é gravado mesmo sem fechar o teclado (iOS)', async ({ page }) => {
  const done = watchErrors(page);
  await open(page);
  await createPlan(page, ['Supino plano com barra']);
  await tab(page, 'Hoje').click();
  await page.getByRole('button', { name: /Começar Push/ }).click();
  await expect(page.getByText(/Primeira vez/)).toBeVisible();
  const kg = page.getByLabel('Carga em kg', { exact: true });
  await kg.fill('82,5');
  await expect(kg).toBeFocused();
  // dispatchEvent não tira o foco do campo, como um toque num botão no iOS
  await page.getByRole('button', { name: 'Registar série 1' }).dispatchEvent('click');
  await expect(page.getByRole('button', { name: 'Editar série 1' })).toContainText('82,5');
  done();
});

test('aquecimento sugerido regista com um toque e troca sugere o mesmo padrão', async ({ page }) => {
  const done = watchErrors(page);
  await open(page);
  await createPlan(page, ['Supino plano com barra']);
  await tab(page, 'Hoje').click();
  await page.getByRole('button', { name: /Começar Push/ }).click();
  await expect(page.getByText(/Primeira vez/)).toBeVisible();
  await setStepper(page, 'Carga em kg', '100');
  await expect(page.getByLabel('Aquecimento sugerido', { exact: true })).toContainText('20 × 10');
  await page.getByRole('button', { name: 'Aquecimento sugerido 50 kg × 5' }).click();
  await expect(page.getByRole('button', { name: 'Editar série de aquecimento' })).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Aquecimento sugerido 50 kg × 5' })).toHaveAttribute('aria-pressed', 'true');
  // a carga de trabalho mantém-se
  await expect(page.getByLabel('Carga em kg', { exact: true })).toHaveValue('100');
  await page.getByRole('button', { name: 'Trocar' }).click();
  const dlg = page.getByRole('dialog');
  await expect(dlg.getByText('Do mesmo padrão')).toBeVisible();
  await expect(dlg.getByLabel('Do mesmo padrão').getByRole('button').first()).toContainText('Supino plano com halteres');
  done();
});

test('peso corporal: registo em Definições, lastro no treino e volume fracionado na Evolução', async ({ page }) => {
  const done = watchErrors(page);
  await open(page);
  await page.goto('./#/definicoes');
  const bw = page.getByRole('region', { name: 'Peso corporal' });
  await bw.getByLabel('Peso corporal em kg').fill('80');
  await bw.getByRole('button', { name: 'Guardar' }).click();
  await expect(bw).toContainText('Atual: 80 kg');
  await createPlan(page, ['Supino plano com barra']);
  // elevações (nome tem parênteses: escolher à mão)
  await page.getByRole('region', { name: 'Push' }).getByRole('button', { name: 'Adicionar exercício' }).click();
  const dlg = page.getByRole('dialog');
  await dlg.getByLabel('Procurar exercício').fill('pull-ups');
  await dlg.getByRole('button', { name: /^Elevações \(pull-ups\)/ }).first().click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await tab(page, 'Hoje').click();
  await page.getByRole('button', { name: /Começar Push/ }).click();
  await expect(page.getByText(/Primeira vez/)).toBeVisible();
  // supino: 1 série → peito 1, tríceps 0,5
  await setStepper(page, 'Carga em kg', '80');
  await setStepper(page, 'Repetições', '6');
  await page.getByRole('button', { name: /^Registar/ }).click();
  await expect(page.getByRole('button', { name: 'Editar série 1' })).toBeVisible();
  await page.getByRole('button', { name: 'Exercício seguinte' }).click();
  await expect(page.getByLabel('Lastro em kg', { exact: true })).toBeVisible();
  await expect(page.getByText(/Primeira vez/)).toBeVisible();
  await setStepper(page, 'Lastro em kg', '10');
  await setStepper(page, 'Repetições', '5');
  await expect(page.getByLabel('Peso corporal', { exact: true })).toContainText('90 kg efetivos');
  await page.getByRole('button', { name: /^Registar/ }).click();
  await expect(page.getByRole('button', { name: 'Editar série 1' })).toBeVisible();
  await page.goto('./#/evolucao');
  await expect(page.getByRole('button', { name: 'Tríceps: 0,5 séries esta semana, 0 na passada' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Bíceps: 0,5 séries esta semana, 0 na passada' })).toBeVisible();
  await page.getByRole('button', { name: /^Bíceps:/ }).click();
  await expect(page.getByRole('region', { name: 'Volume semanal' })).toContainText('Séries de bíceps por semana');
  // o exercício por defeito é o último feito (elevações): carga máxima inclui o peso corporal
  await expect(page.getByText('Carga máx.').locator('..')).toContainText('90');
  done();
});
