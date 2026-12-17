import { expect, type Page } from '@playwright/test';

/** Falha o teste se houver erros de JavaScript ou consola. */
export function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(`pageerror: ${e.message}`));
  page.on('console', m => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
  return () => expect(errors, errors.join('\n')).toEqual([]);
}

export async function open(page: Page) {
  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'Hoje' })).toBeVisible();
}

export const tab = (page: Page, name: string) => page.getByRole('navigation').getByRole('button', { name });

/** Cria um plano "Teste" com Push/Pull/Legs e N exercícios no Push. */
export async function createPlan(page: Page, exercises: string[]) {
  await tab(page, 'Plano').click();
  await page.getByRole('button', { name: 'Criar do zero' }).click();
  await page.getByLabel('Nome do plano').fill('Teste');
  await page.getByRole('button', { name: 'Push / Pull / Legs' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Criar plano' }).click();
  await expect(page.getByText('Teste', { exact: true })).toBeVisible();
  for (const ex of exercises) {
    await page.getByRole('region', { name: 'Push' }).getByRole('button', { name: 'Adicionar exercício' }).click();
    const dlg = page.getByRole('dialog');
    await dlg.getByLabel('Procurar exercício').fill(ex);
    await dlg.getByRole('button', { name: new RegExp(`^${ex}`) }).first().click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  }
}

/** Escreve um valor num stepper (toque no número). */
export async function setStepper(page: Page, label: string, v: string) {
  const i = page.getByLabel(label, { exact: true });
  await i.fill(v);
  await i.blur();
}
