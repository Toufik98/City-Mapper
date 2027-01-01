import { Page, expect, test } from '@playwright/test';

const trip = (page: Page) => page.getByRole('region', { name: /^(Votre trajet|Your route)$/ });
const label = (page: Page, text: string) => page.locator('.leaflet-tooltip').filter({ hasText: text });

test.beforeEach(({ page }) => page.route('https://data.geopf.fr/**', (route) => route.abort()));

/** The names on the map, where they stand in it, and what they cover: another name or a control. */
function names(page: Page) {
  return page.evaluate(() => {
    const map = document.querySelector('.map-container')!.getBoundingClientRect();
    const boxes = (selector: string) => [...document.querySelectorAll(selector)]
      .filter((e) => e.checkVisibility({ visibilityProperty: true }))
      .map((e) => ({ name: e.textContent!.trim(), box: e.getBoundingClientRect() }));
    const labels = boxes('.leaflet-tooltip');
    const controls = boxes('.leaflet-control-zoom, .cm-legend-control');
    return {
      places: labels.map(({ name, box }) => `${name} at ${Math.round(box.x - map.x)}, ${Math.round(box.y - map.y)}`),
      covered: labels.flatMap((a, i) => [...labels.slice(i + 1), ...controls]
        .filter((b) => a.box.left < b.box.right && b.box.left < a.box.right && a.box.top < b.box.bottom && b.box.top < a.box.bottom)
        .map((b) => `${a.name} / ${b.name}`)),
    };
  });
}

// Abbesses to Jussieu, whose two changes are close to the arrival, and Nation to Opéra
for (const path of ['2037/1907', '1651/1846']) {
  for (const theme of ['light', 'dark']) {
    test(`puts the names of ${path} back in their place after the search of the engine, ${theme}`, async ({ page }) => {
      await page.addInitScript((dark) => localStorage.setItem('cm-dark-mode', dark), String(theme === 'dark'));
      await page.goto(`./route/${path}`);
      await expect(label(page, 'Arrivée')).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const before = await names(page);
      expect(before.covered).toEqual([]);

      await trip(page).getByRole('button', { name: 'Voir le moteur chercher' }).click();
      await expect(page.locator('.cm-explored-station').first()).toBeAttached();
      await trip(page).getByRole('button', { name: 'Revenir au trajet' }).click();
      await expect(trip(page).getByRole('button', { name: 'Voir le moteur chercher' })).toBeVisible();
      await expect.poll(() => names(page)).toEqual(before);
    });
  }
}

test('keeps names apart when the language or the size of the window changes', async ({ page }) => {
  await page.goto('./route/2037/1907');
  await expect(label(page, 'Arrivée')).toBeVisible();
  const covered = async () => (await names(page)).covered;

  for (const [settings, language, close, arrival] of [
    ['Paramètres', 'English', 'Close settings', 'Arrival'],
    ['Settings', 'Français', 'Fermer les paramètres', 'Arrivée'],
  ]) {
    await page.getByRole('button', { name: settings }).click();
    await page.getByRole('radio', { name: language }).click();
    await page.getByRole('button', { name: close }).click();
    await expect(label(page, arrival)).toBeVisible();
    // The names in the other language fade out first
    await expect.poll(covered, language).toEqual([]);
  }

  for (const [width, height] of [[740, 360], [1024, 700], [1440, 900], [360, 640]]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(300);
    // A legend left open on a narrow map may hide some, not all
    expect((await names(page)).places.length).toBeGreaterThan(0);
    await expect.poll(covered, `${width} px`).toEqual([]);
  }
});
