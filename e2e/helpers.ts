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

/**
 * Verifica que todos os botões e campos de uma folha aberta são alcançáveis e tocáveis:
 * desloca cada um até ficar visível e confirma que o elemento no seu centro é ele próprio
 * (nada por cima, p.ex. a barra de separadores).
 */
export async function expectSheetUsable(page: Page) {
  const dlg = page.getByRole('dialog');
  await expect(dlg).toBeVisible();
  await expect(page.getByRole('navigation')).toBeHidden();
  const blocked = await dlg.evaluate(async sheet => {
    const out: string[] = [];
    for (const el of Array.from(sheet.querySelectorAll<HTMLElement>('button, input, select, textarea'))) {
      el.scrollIntoView({ block: 'center' });
      await new Promise(r => requestAnimationFrame(r));
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      if (!hit || !el.contains(hit)) out.push((el.getAttribute('aria-label') || el.textContent || el.tagName).trim().slice(0, 40));
    }
    return out;
  });
  expect(blocked, `tapados: ${blocked.join(', ')}`).toEqual([]);
}

/** Verifica que o último controlo do ecrã atual pode ser deslocado até ficar visível e tocável. */
export async function expectScreenUsable(page: Page) {
  const blocked = await page.locator('main.screen').evaluate(async screen => {
    // Listas carregadas da BD podem crescer depois do primeiro render (useLiveQuery): repete até
    // estabilizar, para o teste não depender da velocidade da máquina. Um controlo tapado a sério
    // continua tapado em todas as tentativas.
    let label = '';
    for (let attempt = 0; attempt < 10; attempt++) {
      const els = Array.from(screen.querySelectorAll<HTMLElement>('button, input, select, a'));
      const last = els[els.length - 1];
      if (!last) return [];
      last.scrollIntoView({ block: 'end' });
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      const r = last.getBoundingClientRect();
      const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      if (hit && last.contains(hit)) return [];
      label = (last.textContent || last.tagName).trim().slice(0, 40);
      await new Promise(r => setTimeout(r, 100));
    }
    return [label];
  });
  expect(blocked, `tapado: ${blocked.join(', ')}`).toEqual([]);
}
