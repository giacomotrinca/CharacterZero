const { expect, test } = require('@playwright/test');

test('create, edit, reload, and delete an NPC sheet', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.route('https://fonts.googleapis.com/**', route => route.abort());
  await page.route('https://fonts.gstatic.com/**', route => route.abort());

  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Le tue schede' })).toBeVisible();
  await page.getByRole('link', { name: /Nuova scheda/ }).click();

  await page.locator('.choice[data-kind="npc"]').click();
  await page.locator('#name').fill('E2E Goblin');
  await expect(page.locator('#save-btn')).toBeEnabled();
  await page.locator('#save-btn').click();

  await page.waitForURL(/\/sheet\.html\?id=\d+/);
  await expect(page.getByRole('heading', { name: 'E2E Goblin', exact: true })).toBeVisible();

  await page.locator('#edit-btn').click();
  await page.locator('#f-name').fill('E2E Goblin aggiornato');
  await page.locator('#save-btn').click();
  await expect(
    page.getByRole('heading', { name: 'E2E Goblin aggiornato', exact: true }),
  ).toBeVisible();

  await page.reload();
  await expect(
    page.getByRole('heading', { name: 'E2E Goblin aggiornato', exact: true }),
  ).toBeVisible();

  await page.locator('#delete-btn').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Annulla' }).click();
  await expect(
    page.getByRole('heading', { name: 'E2E Goblin aggiornato', exact: true }),
  ).toBeVisible();

  await page.locator('#delete-btn').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Elimina' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator('#sheets-container')).toContainText('Nessuna scheda');
  expect(pageErrors).toEqual([]);
});

test('create a character with a race, class, stats, and skills', async ({ page }) => {
  await page.route('https://fonts.googleapis.com/**', route => route.abort());
  await page.route('https://fonts.gstatic.com/**', route => route.abort());

  await page.goto('/new.html');
  await page.locator('.choice[data-kind="character"]').click();
  await page.locator('#race').selectOption({ label: 'Dragonide' });
  await page.locator('#name').fill('E2E Personaggio');
  await page.locator('#skills-widget [data-skill-cb="atletica"]').check();
  await page.locator('#skills-widget [data-skill-cb="percezione"]').check();
  await expect(page.locator('#save-btn')).toBeEnabled();
  await page.locator('#save-btn').click();

  await page.waitForURL(/\/sheet\.html\?id=\d+/);
  await expect(
    page.getByRole('heading', { name: 'E2E Personaggio', exact: true }),
  ).toBeVisible();
  await expect(page.locator('.kv')).toContainText('Dragonide');
  await expect(page.locator('.kv')).toContainText('Barbaro 1');
  await expect(page.locator('.skills-list')).toContainText('Atletica');
  await expect(page.locator('.skills-list')).toContainText('Percezione');
});
