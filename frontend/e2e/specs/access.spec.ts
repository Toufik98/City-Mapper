import { Page, expect, test } from '@playwright/test';

// Châtelet to Nation, as in trip.spec.ts
const LINK = './route/2036/2371';

const departure = (page: Page) => page.getByRole('combobox', { name: 'Station de départ' });
const arrival = (page: Page) => page.getByRole('combobox', { name: "Station d'arrivée" });
const trip = (page: Page) => page.getByRole('region', { name: 'Votre trajet' });

test.beforeEach(({ page }) => page.route('https://data.geopf.fr/**', (route) => route.abort()));

test('goes through the page with Tab without stopping at every station', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('.leaflet-overlay-pane path').nth(300)).toBeAttached();
  await page.getByRole('button', { name: 'Inverser départ et arrivée' }).focus();
  const seen: string[] = [];
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Tab');
    seen.push(await page.evaluate(() => {
      const e = document.activeElement!;
      return e === document.body ? 'end' : `${e.tagName} ${e.getAttribute('aria-label') ?? e.textContent?.trim()}`;
    }));
    if (seen.at(-1) === 'end') break;
  }
  expect(seen.filter((stop) => stop.startsWith('path'))).toEqual([]);
  expect(seen.some((stop) => stop.startsWith('DIV Carte du métro'))).toBe(true);
  expect(seen.some((stop) => stop.includes('Licence Ouverte'))).toBe(true);
});

test('names the stations under the pointer', async ({ page, isMobile }) => {
  test.skip(isMobile, 'no pointer to hover with');
  await page.goto(LINK);
  await expect(page.locator('.leaflet-tooltip').filter({ hasText: 'Arrivée' })).toBeVisible();
  const label = (await page.locator('.leaflet-tooltip').filter({ hasText: 'Arrivée' }).boundingBox())!;
  await page.mouse.move(label.x + label.width / 2, label.y + label.height + 14);
  await expect(page.locator('.leaflet-tooltip').filter({ hasText: 'Nation' })).toContainText('Ligne 1, Ligne 2, Ligne 6, Ligne 9');
  await page.mouse.move(5, 5);
  await expect(page.locator('.leaflet-tooltip').filter({ hasText: 'Nation' })).toHaveCount(0);
});

test('announces why there is no suggestion', async ({ page }) => {
  await page.goto('./');
  const announced = page.locator('app-station-autocomplete').first().getByRole('status');
  await expect(announced).toBeEmpty();
  await departure(page).fill('z');
  await expect(announced).toHaveText('Tapez au moins 2 caractères');
  await departure(page).fill('zzzz');
  await expect(announced).toHaveText('Aucune station trouvée');
  await page.route('**/api/stations/search**', (route) => route.abort());
  await departure(page).fill('nation');
  await expect(announced).toHaveText('Recherche indisponible. Réessayez dans un instant.');
});

test('keeps the focus near the journey that opens or closes', async ({ page }) => {
  await page.goto('./');
  for (const [field, text] of [[departure(page), 'chatelet'], [arrival(page), 'nation']] as const) {
    await field.fill(text);
    await page.getByRole('option', { disabled: false }).first().click();
  }
  await page.getByRole('button', { name: 'Trouver un trajet' }).press('Enter');
  await expect(page.getByRole('heading', { name: 'Votre trajet' })).toBeFocused();
  await expect(trip(page)).toContainText('Ligne 14');
  await page.getByRole('button', { name: 'Fermer le trajet' }).press('Enter');
  await expect(page.getByRole('button', { name: 'Trouver un trajet' })).toBeFocused();
});

test('leaves the focus alone when a link opens a journey', async ({ page }) => {
  await page.goto(LINK);
  await expect(trip(page)).toContainText('Ligne 14');
  expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
});

test('prints the whole journey, its note and the credits', async ({ page }) => {
  // A journey longer than a page
  await page.addInitScript(() => localStorage.setItem('cm-dark-mode', 'true'));
  await page.goto('./route/1651/1846');
  await expect(trip(page).getByText('Descente').last()).toBeVisible();
  const pages = (await page.pdf({ format: 'A4' })).toString('latin1').match(/\/Type\s*\/Page\b/g) ?? [];
  expect(pages.length).toBeGreaterThan(1);

  await page.emulateMedia({ media: 'print' });
  const cut = await page.evaluate(() => {
    const parts = [...document.querySelectorAll('app-itinerary li, app-route-details .note, .credits p')];
    return parts
      .filter((part) => {
        const box = part.getBoundingClientRect();
        if (box.height === 0) return true;
        for (let around = part.parentElement; around && around !== document.documentElement; around = around.parentElement) {
          if (getComputedStyle(around).overflowY !== 'visible' && around.getBoundingClientRect().bottom < box.bottom - 1) return true;
        }
        return box.bottom + scrollY > document.documentElement.scrollHeight + 1;
      })
      .map((part) => part.textContent!.trim().slice(0, 40));
  });
  expect(cut).toEqual([]);
  await expect(page.locator('app-map')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Fermer le trajet' })).toBeHidden();
  // Paper is white, whatever the screen
  expect(await page.evaluate(() => getComputedStyle(document.body).color)).toBe('rgb(29, 29, 29)');
});

test('tells lines apart by more than their colour in colour-blind mode', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('.leaflet-overlay-pane path').nth(300)).toBeAttached();
  await expect(page.locator('.cm-line-number')).toHaveCount(0);
  await page.getByRole('button', { name: 'Paramètres' }).click();
  await page.getByRole('switch', { name: 'Mode daltonien' }).click();
  await page.keyboard.press('Escape');

  const onMap = new Set(await page.locator('.cm-line-number').allInnerTexts());
  expect([...onMap].sort()).toEqual(['1', '10', '11', '12', '13', '14', '2', '3', '3b', '4', '5', '6', '7', '7b', '8', '9']);
  const legend = await page.locator('.cm-legend-item').evaluateAll((items) =>
    items.map((item) => {
      const line = item.querySelector('line');
      return `${line?.getAttribute('stroke')} ${line?.getAttribute('stroke-dasharray')}`;
    }));
  expect(new Set(legend).size).toBe(16);

  await page.goto(LINK);
  await expect(page.locator('.cm-line-number.on-route')).toHaveText(['14', '1']);
});

test('gives every control the size of a finger', async ({ page }) => {
  await page.route('**/api/route', (route) => route.fulfill({ status: 502, body: '' }));
  await page.goto(LINK);
  const retry = (await trip(page).getByRole('button', { name: 'Réessayer' }).boundingBox())!;
  expect(retry.height).toBeGreaterThanOrEqual(44);

  await page.getByRole('button', { name: 'Paramètres' }).click();
  await expect(page.getByRole('switch', { name: 'Mode daltonien' })).toBeVisible();
  const heights = await page.locator('app-settings-panel :is(mat-button-toggle, mat-slide-toggle, mat-radio-button)')
    .evaluateAll((controls) => controls.map((c) => [c.textContent!.trim(), c.getBoundingClientRect().height]));
  expect(heights).toHaveLength(5);
  expect(heights.filter(([, height]) => (height as number) < 44)).toEqual([]);
  // The words are part of the target
  await page.locator('app-settings-panel').getByText('Mode daltonien').click();
  await expect(page.getByRole('switch', { name: 'Mode daltonien' })).toBeChecked();

  const credit = (await page.getByRole('link', { name: 'Licence Ouverte' }).boundingBox())!;
  expect(credit.height).toBeGreaterThanOrEqual(24);
});

test('has a banner, and headings without a missing level', async ({ page }) => {
  await page.goto(LINK);
  await expect(page.getByRole('banner').getByRole('heading', { level: 1 })).toBeVisible();
  await page.getByRole('button', { name: 'Paramètres' }).click();
  await expect(page.getByRole('dialog').getByRole('heading', { level: 2, name: 'Paramètres' })).toBeVisible();
  const levels = await page.locator('h1, h2, h3').evaluateAll((all) =>
    all.filter((h) => (h as HTMLElement).offsetParent !== null).map((h) => Number(h.tagName[1])));
  expect(levels.filter((level, i) => level - (levels[i - 1] ?? 0) > 1)).toEqual([]);
});
