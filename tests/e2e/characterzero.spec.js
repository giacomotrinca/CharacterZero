const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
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
  await expect(page.locator('#subtype-step-label')).toHaveText('Sottotipo');
  await page.locator('#name').fill('E2E Goblin');
  await expect(page.locator('#save-btn')).toBeEnabled();
  await page.locator('#save-btn').click();

  await page.waitForURL(/\/sheet\.html\?id=\d+/);
  await expect(page.getByRole('heading', { name: 'E2E Goblin', exact: true })).toBeVisible();
  const metadataLabels = await page.locator('.kv dt').allTextContents();
  expect(metadataLabels.filter(label => label === 'Tipo')).toHaveLength(1);
  expect(metadataLabels).toContain('Tipo scheda');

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

test('mobile navigation and primary action have usable tap targets', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route('https://fonts.googleapis.com/**', route => route.abort());
  await page.route('https://fonts.gstatic.com/**', route => route.abort());
  await page.goto('/');

  const documentWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(documentWidth).toBeLessThanOrEqual(390);

  const spellsLinkHeight = await page.getByRole('link', { name: 'Grimorio' })
    .evaluate(element => element.getBoundingClientRect().height);
  expect(spellsLinkHeight).toBeGreaterThanOrEqual(40);

  const createLinkHeight = await page.getByRole('link', { name: /Nuova scheda/ })
    .evaluate(element => element.getBoundingClientRect().height);
  expect(createLinkHeight).toBeGreaterThanOrEqual(40);

  await page.getByRole('link', { name: /Nuova scheda/ }).click();
  await page.locator('.choice[data-kind="npc"]').click();
  const nameInputHeight = await page.locator('#name')
    .evaluate(element => element.getBoundingClientRect().height);
  expect(nameInputHeight).toBeGreaterThanOrEqual(44);

  const saveButtonHeight = await page.locator('#save-btn')
    .evaluate(element => element.getBoundingClientRect().height);
  expect(saveButtonHeight).toBeGreaterThanOrEqual(40);
});

test('a seeded CLI character opens and passes the sheet editor', async ({ page }) => {
  test.skip(!process.env.CZ_CLI_PATH, 'run through the opt-in CTest E2E target');
  const tempRoot = process.env.CZ_E2E_TMPDIR || os.tmpdir();
  const tempDir = fs.mkdtempSync(path.join(tempRoot, 'characterzero-random-preview-'));
  try {
    const output = execFileSync(
      process.env.CZ_CLI_PATH,
      [
        '--db', path.join(tempDir, 'preview.db'),
        'random',
        '--seed', '0',
        '--level', '5',
        '--name', 'Personaggio Casuale',
        '--preview',
      ],
      { encoding: 'utf8' },
    );
    const generated = JSON.parse(output).sheet;
    expect(generated.data.spells).toBeTruthy();
    await page.goto('/');
    const response = await page.evaluate(async data => {
      const result = await fetch('/api/sheets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      return { status: result.status, body: await result.json() };
    }, {
        kind: generated.kind,
        subtype: generated.subtype,
        name: generated.name,
        data: generated.data,
    });
    expect(response.status).toBe(201);
    const { id } = response.body;

    await page.goto(`/sheet.html?id=${id}`);
    await expect(
      page.getByRole('heading', { name: 'Personaggio Casuale', exact: true }),
    ).toBeVisible();
    await page.locator('#edit-btn').click();
    await page.locator('#save-btn').click();
    await expect(page.locator('#edit-btn')).toBeVisible();
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test('play session state persists separately from the character sheet', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.route('https://fonts.googleapis.com/**', route => route.abort());
  await page.route('https://fonts.gstatic.com/**', route => route.abort());

  await page.goto('/new.html');
  await page.locator('.choice[data-kind="npc"]').click();
  await page.locator('#name').fill('E2E Guardiano');
  await page.locator('#save-btn').click();
  await page.waitForURL(/\/sheet\.html\?id=\d+/);

  const sheetId = new URL(page.url()).searchParams.get('id');
  const originalSheetData = await page.evaluate(async id => {
    const response = await fetch(`/api/sheets/${id}`);
    return (await response.json()).data;
  }, sheetId);
  const panel = page.locator('#game-session-panel');
  await expect(panel).toContainText('Stato di gioco');
  await page.locator('#game-session-title').fill('La cripta');
  await page.locator('#game-session-start').click();
  await expect(page.locator('#game-session-form')).toBeVisible();

  await page.locator('#game-hp-current').fill('9');
  await page.locator('#game-hp-max').fill('12');
  await page.locator('#game-temp-hp').fill('3');
  await page.locator('#game-exhaustion').selectOption('1');
  await page.locator('#game-inspiration').check();
  await page.locator('#game-condition-frightened').check();
  await page.locator('#game-notes').fill('Ferita al braccio');
  await page.locator('#game-session-save').click();
  await expect(page.locator('#game-session-status')).toContainText('salvato');

  await page.reload();
  await expect(page.locator('#game-hp-current')).toHaveValue('9');
  await expect(page.locator('#game-hp-max')).toHaveValue('12');
  await expect(page.locator('#game-temp-hp')).toHaveValue('3');
  await expect(page.locator('#game-exhaustion')).toHaveValue('1');
  await expect(page.locator('#game-inspiration')).toBeChecked();
  await expect(page.locator('#game-condition-frightened')).toBeChecked();
  await expect(page.locator('#game-notes')).toHaveValue('Ferita al braccio');

  const sheet = await page.evaluate(async id => {
    const response = await fetch(`/api/sheets/${id}`);
    return response.json();
  }, sheetId);
  expect(sheet.data).toEqual(originalSheetData);

  await page.locator('#game-session-end').click();
  await expect(panel).toContainText('La cripta');
  await page.locator('#game-session-title').fill('La cripta — continuazione');
  await page.locator('#game-session-start').click();
  await expect(page.locator('#game-hp-current')).toHaveValue('9');
  await expect(page.locator('#game-condition-frightened')).toBeChecked();
  expect(pageErrors).toEqual([]);
});

test('sheet equipment stores a weapon and rolls proficiency, attack, and damage modifiers', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.route('https://fonts.googleapis.com/**', route => route.abort());
  await page.route('https://fonts.gstatic.com/**', route => route.abort());

  await page.goto('/new.html');
  await page.locator('.choice[data-kind="character"]').click();
  await page.locator('#race').selectOption({ label: 'Dragonide' });
  await page.locator('#name').fill('E2E Guerriero');
  await page.locator('#skills-widget [data-skill-cb="atletica"]').check();
  await page.locator('#skills-widget [data-skill-cb="percezione"]').check();
  await page.locator('#save-btn').click();
  await page.waitForURL(/\/sheet\.html\?id=\d+/);

  await expect(page.locator('#equipment-panel')).toContainText('Equipaggiamento');
  await expect(page.locator('#derived-stats-panel')).toContainText('Classe Armatura');
  await expect(page.locator('#derived-stats-panel')).toContainText('Iniziativa');
  await expect(page.locator('#derived-stats-panel')).toContainText('Percezione passiva');
  await expect(page.locator('#roll-panel')).toContainText('Tiri');
  await page.evaluate(() => { Math.random = () => 0.999999; });
  await page.locator('#game-session-title').fill('Combattimento nella cripta');
  await page.locator('#game-session-start').click();
  await expect(page.locator('#game-session-form')).toBeVisible();
  await page.locator('#combat-start').click();
  await expect(page.locator('#combat-panel')).toContainText('Combattimento');
  await page.locator('#combat-add-name').fill('Goblin');
  await page.locator('#combat-add-hp-current').fill('7');
  await page.locator('#combat-add-hp-max').fill('7');
  await page.locator('#combat-add-dex-modifier').fill('2');
  await page.locator('#combat-add-initiative-modifier').fill('20');
  await page.locator('#combat-add-participant').click();
  const goblin = page.locator('.combat-participant[data-id^="actor-"]');
  await goblin.locator('[data-field="condition"]').selectOption('frightened');
  await goblin.locator('[data-field="condition-turns"]').fill('1');
  await goblin.locator('[data-action="add-condition"]').click();

  await page.locator('#roll-kind').selectOption('skill');
  await page.locator('#roll-target').selectOption('atletica');
  await page.locator('#roll-mode').selectOption('advantage');
  await page.locator('#roll-button').click();
  await expect(page.locator('#roll-result')).toContainText('d20: 20 / 20');
  await expect(page.locator('#game-session-panel')).toContainText('Atletica');
  await page.locator('#roll-kind').selectOption('initiative');
  await page.locator('#roll-mode').selectOption('normal');
  await page.locator('#roll-button').click();
  await expect(page.locator('#roll-result')).toContainText('Iniziativa');
  await page.locator('.combat-participant[data-id="player"] [data-action="roll-initiative"]').click();
  await expect(page.locator('#game-session-panel')).toContainText('Iniziativa · E2E Guerriero');
  await page.locator('.combat-participant[data-id^="actor-"] [data-action="roll-initiative"]').click();
  await expect(page.locator('#game-session-panel')).toContainText('Iniziativa · Goblin');
  await expect(page.locator('#combat-current')).toContainText('Goblin');
  await page.locator('#combat-next').click();
  await expect(page.locator('#combat-current')).toContainText('E2E Guerriero');
  await expect(goblin.locator('.combat-condition')).toHaveCount(0);
  await page.locator('#combat-next').click();
  await expect(page.locator('#combat-round')).toHaveText('2');
  await page.locator('#combat-end').click();
  await page.locator('#combat-start').click();
  await expect(page.locator('.combat-participant[data-id="player"]')).toBeVisible();
  await page.locator('#combat-end').click();

  await page.locator('#equipment-weapon-select').selectOption('spadone');
  await page.locator('#equipment-add-weapon').click();
  const weapon = page.locator('.equipment-weapon-row[data-index="0"]');
  await expect(weapon).toContainText('Spadone');
  await expect(weapon).toContainText('competente');

  const strengthModifier = await page.evaluate(async () => {
    const sheetId = new URL(location.href).searchParams.get('id');
    const sheet = await (await fetch(`/api/sheets/${sheetId}`)).json();
    const multiclass = MulticlassWidget.deserialize(sheet.data);
    const asi = MulticlassWidget.asiBonuses(multiclass);
    const stats = StatsWidget.deserialize(sheet.data);
    const score = StatsWidget.finalScore(stats, sheet.data.race, 'str', asi);
    return StatsWidget.statMod(score);
  });
  await weapon.locator('[data-action="attack"]').click();
  await expect(weapon.locator('[data-role="attack-result"]')).toContainText('d20: 20');
  await expect(weapon.locator('[data-role="attack-result"]'))
    .toContainText(`Totale: ${20 + strengthModifier + 2}`);
  await weapon.locator('[data-action="damage"]').click();
  await expect(weapon.locator('[data-role="damage-result"]'))
    .toContainText(`Totale: ${12 + strengthModifier}`);
  await expect(weapon.locator('[data-role="damage-result"]')).toContainText('taglienti');

  await weapon.locator('[data-field="proficiency"]').selectOption('no');
  await weapon.locator('[data-field="attack_bonus"]').fill('1');
  await weapon.locator('[data-field="damage_bonus"]').fill('2');
  await page.locator('#equipment-save').click();
  await expect(page.locator('#equipment-status')).toContainText('salvato');
  const updatedWeapon = page.locator('.equipment-weapon-row[data-index="0"]');
  await expect(updatedWeapon.locator('[data-field="proficiency"]')).toHaveValue('no');
  await updatedWeapon.locator('[data-action="attack"]').click();
  await expect(updatedWeapon.locator('[data-role="attack-result"]'))
    .toContainText(`Totale: ${20 + strengthModifier + 1}`);
  await updatedWeapon.locator('[data-action="damage"]').click();
  await expect(updatedWeapon.locator('[data-role="damage-result"]'))
    .toContainText(`Totale: ${12 + strengthModifier + 2}`);

  await page.locator('#equipment-weapon-select').selectOption('pugnale');
  await page.locator('#equipment-add-weapon').click();
  const finesseWeapon = page.locator('.equipment-weapon-row[data-index="1"]');
  await finesseWeapon.locator('[data-field="ability"]').selectOption('dex');
  const dexterityModifier = await page.evaluate(async () => {
    const sheetId = new URL(location.href).searchParams.get('id');
    const sheet = await (await fetch(`/api/sheets/${sheetId}`)).json();
    const multiclass = MulticlassWidget.deserialize(sheet.data);
    const asi = MulticlassWidget.asiBonuses(multiclass);
    const stats = StatsWidget.deserialize(sheet.data);
    const score = StatsWidget.finalScore(stats, sheet.data.race, 'dex', asi);
    return StatsWidget.statMod(score);
  });
  await finesseWeapon.locator('[data-action="attack"]').click();
  await expect(finesseWeapon.locator('[data-role="attack-result"]'))
    .toContainText(`Totale: ${20 + dexterityModifier + 2}`);

  await page.locator('#equipment-armor-select').selectOption('corazza_di_scaglie');
  await page.locator('#equipment-add-armor').click();
  await expect(page.locator('#equipment-armor-list')).toContainText('Corazza di Scaglie');
  await expect(page.locator('#derived-stats-panel')).toContainText('Corazza di Scaglie');
  await page.reload();
  await expect(page.locator('.equipment-weapon-row').first()).toContainText('Spadone');
  await expect(page.locator('#equipment-armor-list')).toContainText('Corazza di Scaglie');
  await expect(page.locator('#game-session-panel')).toContainText('Atletica');
  await expect(page.locator('#game-session-panel')).toContainText('Iniziativa');
  await expect(page.locator('#game-session-panel')).toContainText('TPC · Spadone');
  await expect(page.locator('#game-session-panel')).toContainText('Danni · Spadone');

  await page.locator('#edit-btn').click();
  await page.locator('#save-btn').click();
  await expect(page.locator('.equipment-weapon-row').first()).toContainText('Spadone');
  expect(pageErrors).toEqual([]);
});

test('home button creates a random character and opens its sheet', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.route('https://fonts.googleapis.com/**', route => route.abort());
  await page.route('https://fonts.gstatic.com/**', route => route.abort());
  await page.goto('/');

  const responsePromise = page.waitForResponse(response =>
    response.url().endsWith('/api/sheets/random')
      && response.request().method() === 'POST',
  );
  await page.locator('#random-sheet-btn').click();
  const response = await responsePromise;
  expect(response.status()).toBe(201);
  await page.waitForURL(/\/sheet\.html\?id=\d+/);
  const sheetId = new URL(page.url()).searchParams.get('id');
  const sheet = await page.evaluate(async id => {
    const result = await fetch(`/api/sheets/${id}`);
    return result.json();
  }, sheetId);
  expect(sheet.data.level).toBe(1);
  expect(Number.isInteger(sheet.data.generation.seed)).toBe(true);
  await expect(page.locator('.kv')).toContainText('Personaggio');
  expect(pageErrors).toEqual([]);
});

test('a bundled CC0 portrait can be selected and saved on a sheet', async ({ page }) => {
  await page.route('https://fonts.googleapis.com/**', route => route.abort());
  await page.route('https://fonts.gstatic.com/**', route => route.abort());
  await page.goto('/new.html');
  await page.locator('.choice[data-kind="npc"]').click();
  await page.locator('#name').fill('PNG con ritratto');

  const presets = page.locator('.token-preset');
  await expect(presets).toHaveCount(7);
  const firstPreset = presets.first();
  const portraitPath = await firstPreset.getAttribute('data-token-src');
  await firstPreset.click();
  await expect(page.locator('.token-preview')).toHaveAttribute('src', portraitPath);
  await page.locator('#save-btn').click();

  await page.waitForURL(/\/sheet\.html\?id=\d+/);
  await expect(page.locator('.token-view')).toHaveAttribute('src', portraitPath);
});
