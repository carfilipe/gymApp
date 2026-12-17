import { expect, test } from '@playwright/test';
import { open, tab, watchErrors } from './helpers';

test('gerador: questionário → pré-visualização → plano criado e editável', async ({ page }) => {
  const done = watchErrors(page);
  await open(page);
  await tab(page, 'Plano').click();
  await page.getByRole('button', { name: 'Gerar plano à medida' }).click();
  await expect(page.getByText('Gerador de plano · 1 de 9')).toBeVisible();

  await page.getByRole('radio', { name: /Força \+ hipertrofia/ }).click();
  await page.getByRole('button', { name: 'Seguinte' }).click();
  await page.getByRole('radio', { name: '4', exact: true }).click();
  await page.getByRole('button', { name: 'Seguinte' }).click();
  await page.getByRole('radio', { name: '75 min' }).click();
  await page.getByRole('button', { name: 'Seguinte' }).click();
  await page.getByRole('radio', { name: /Avançado/ }).click();
  await page.getByRole('button', { name: 'Seguinte' }).click();
  // equipamento: sem nada não deixa avançar
  for (const e of ['Barra', 'Halteres', 'Máquina', 'Cabo', 'Smith', 'Peso corporal', 'Outro']) await page.getByRole('button', { name: e, exact: true }).click();
  await expect(page.getByRole('button', { name: 'Seguinte' })).toBeDisabled();
  await page.getByRole('radio', { name: 'Ginásio completo' }).click();
  await page.getByRole('button', { name: 'Seguinte' }).click();
  // prioridades: máximo 2
  for (const p of ['Ombros', 'Costas', 'Peito']) await page.getByRole('button', { name: p, exact: true }).click();
  await expect(page.getByRole('button', { name: 'Peito', exact: true })).toHaveAttribute('aria-pressed', 'false');
  await page.getByRole('button', { name: 'Seguinte' }).click();
  await page.getByRole('button', { name: 'Joelho', exact: true }).click();
  await page.getByRole('button', { name: 'Seguinte' }).click();
  await expect(page.getByText('Para 4 dias: Upper / Lower.')).toBeVisible();
  await page.getByRole('button', { name: 'Seguinte' }).click();
  await page.getByRole('radio', { name: '6 sem.' }).click();
  await page.getByRole('button', { name: 'Gerar plano' }).click();

  // pré-visualização
  await expect(page.getByRole('heading', { name: 'Pré-visualização' })).toBeVisible();
  for (const d of ['Upper A', 'Lower A', 'Upper B', 'Lower B']) await expect(page.getByRole('region', { name: d })).toBeVisible();
  const ids = await page.locator('.list-item .ellipsis').allTextContents();
  expect(ids.join()).not.toMatch(/Agachamento com barra|Hack squat|Agachamento búlgaro/); // limitação: joelho
  await expect(page.getByText(/4 × 4–6|3 × 4–6/).first()).toBeVisible(); // força no 1.º composto
  // ver animação de um exercício
  await page.getByRole('region', { name: 'Upper A' }).locator('.list-item').first().click();
  await expect(page.getByRole('dialog').getByRole('img', { name: /^Animação:/ })).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Fechar' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  // variação muda pelo menos um exercício
  const before = (await page.locator('.list-item .ellipsis').allTextContents()).join();
  await page.getByRole('button', { name: 'Outra variação' }).click();
  await expect.poll(async () => (await page.locator('.list-item .ellipsis').allTextContents()).join()).not.toBe(before);

  await page.getByLabel('Nome do plano').fill('Bloco de força');
  await page.getByRole('button', { name: 'Criar plano' }).click();
  await expect(page.getByRole('heading', { name: 'Plano' })).toBeVisible();
  await expect(page.getByText('Bloco de força')).toBeVisible();
  await expect(page.getByText(/Semana 1 de 6/)).toBeVisible();
  await expect(page.getByRole('region', { name: 'Lower B' }).locator('.list-item').first()).toBeVisible();

  // respostas ficam guardadas para a próxima vez
  await page.getByRole('button', { name: /Planos · 1/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Gerar plano à medida' }).click();
  await expect(page.getByRole('radio', { name: /Força \+ hipertrofia/ })).toHaveAttribute('aria-checked', 'true');
  done();
});

test('animação: ficha do exercício anima e pausa', async ({ page }) => {
  const done = watchErrors(page);
  await page.goto('./#/exercicios/agachamento');
  const svg = page.getByRole('img', { name: 'Animação: Agachamento' });
  await expect(svg).toBeVisible();
  const pose = () => svg.locator('line').nth(1).getAttribute('y2');
  const a = await pose();
  await expect.poll(pose, { timeout: 4000 }).not.toBe(a); // está a mexer
  await page.getByRole('button', { name: 'Pausa' }).click();
  const p1 = await pose();
  await page.waitForTimeout(600);
  expect(await pose()).toBe(p1);
  await expect(page.getByRole('img', { name: /Músculo principal: Quadríceps/ })).toBeVisible();
  done();
});

test('animação: exercício próprio usa a animação escolhida', async ({ page }) => {
  const done = watchErrors(page);
  await page.goto('./#/exercicios');
  await page.getByRole('button', { name: 'Novo', exact: true }).click();
  const dlg = page.getByRole('dialog');
  await dlg.getByLabel('Nome').fill('Remada na máquina X');
  await dlg.getByLabel('Músculo principal').selectOption('Costas');
  await expect(dlg.getByRole('img', { name: /Remada sentada \(genérica/ })).toBeVisible();
  await dlg.getByLabel('Animação do movimento').selectOption({ label: 'Remada com peito apoiado' });
  await expect(dlg.getByRole('img', { name: 'Animação: Remada com peito apoiado' })).toBeVisible();
  await dlg.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByRole('img', { name: 'Animação: Remada com peito apoiado' })).toBeVisible();
  done();
});
