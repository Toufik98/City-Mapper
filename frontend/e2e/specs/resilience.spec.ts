import { Page, expect, test } from '@playwright/test';

const LINK = './route/2036/2371';
const trip = (page: Page) => page.getByRole('region', { name: 'Votre trajet' });

test.beforeEach(({ page }) => page.route('https://data.geopf.fr/**', (route) => route.abort()));

test('says so when more stations match than it lists', async ({ page }) => {
  await page.goto('./');
  const field = page.getByRole('combobox', { name: 'Station de départ' });
  await field.fill('porte');
  await expect(page.getByRole('option', { disabled: false })).toHaveCount(10);
  await expect(page.getByRole('option').last()).toHaveText("D'autres stations correspondent. Précisez le nom.");
  await field.fill('nation');
  await expect(page.getByRole('option')).toHaveCount(3);
});

for (const path of ['1964/1752', '1752/1964', '1651/1846', '2009/1888']) {
  test(`keeps the names of route ${path} readable on the map`, async ({ page }) => {
    await page.goto(`./route/${path}`);
    await expect(page.locator('.leaflet-tooltip').filter({ hasText: 'Arrivée' })).toBeVisible();
    const boxes = await page.evaluate(() =>
      [...document.querySelectorAll('.leaflet-tooltip, .leaflet-control-zoom, .cm-legend-control')]
        .filter((e) => getComputedStyle(e).visibility === 'visible')
        .map((e) => ({ name: e.className.includes('control') ? 'control' : e.textContent!, box: e.getBoundingClientRect() })));
    const overlaps = boxes.flatMap((a, i) => boxes.slice(i + 1)
      .filter((b) => a.box.left < b.box.right && b.box.left < a.box.right && a.box.top < b.box.bottom && b.box.top < a.box.bottom)
      .map((b) => `${a.name} / ${b.name}`));
    expect(overlaps).toEqual([]);
  });
}

test('still shows the journey on the map of a tiny window', async ({ page }) => {
  // What is left of a 1280 x 1024 screen zoomed to 400 %
  await page.setViewportSize({ width: 320, height: 256 });
  await page.goto(LINK);
  await expect(trip(page)).toContainText('Ligne 14');
  const map = (await page.locator('app-map').boundingBox())!;
  for (const name of ['Départ', 'Arrivée']) {
    const label = (await page.locator('.leaflet-tooltip').filter({ hasText: name }).boundingBox())!;
    expect(label.x).toBeGreaterThanOrEqual(map.x);
    expect(label.x + label.width).toBeLessThanOrEqual(map.x + map.width);
    expect(label.y).toBeGreaterThanOrEqual(map.y);
    expect(label.y + label.height).toBeLessThanOrEqual(map.y + map.height);
  }
  const zoom = (await page.locator('.leaflet-control-zoom').boundingBox())!;
  const legend = (await page.locator('.cm-legend-control').boundingBox())!;
  expect(zoom.y + zoom.height).toBeLessThanOrEqual(legend.y);
});

test('works when the browser refuses to store anything', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('denied', 'SecurityError'); } });
  });
  await page.goto(LINK);
  await expect(trip(page)).toContainText('Ligne 14');
  await page.getByRole('button', { name: 'Mode sombre' }).click();
  await expect(page.locator('html')).toHaveClass(/dark-theme/);
});

test('tells the journey even when the map cannot be loaded', async ({ page, request }) => {
  // The map is the only script that holds Leaflet
  await page.route('**/*.js', async (route) => {
    const body = await (await request.get(route.request().url())).text();
    if (body.includes('leaflet-container')) await route.abort();
    else await route.continue();
  });
  await page.goto(LINK);
  await expect(trip(page)).toContainText('Ligne 14');
  await expect(page.getByText("La carte n'a pas pu être chargée.")).toBeVisible();
  await page.unroute('**/*.js');
  await page.getByRole('button', { name: 'Recharger la page' }).click();
  await expect(page.locator('app-map')).toBeVisible();
});
