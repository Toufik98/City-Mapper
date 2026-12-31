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

const notStarted = (page: Page) => page.getByRole('alert').filter({ hasText: "L'application n'a pas démarré." });
const reload = (page: Page) => page.getByRole('button', { name: 'Recharger la page' });

for (const [what, url, answer] of [
  ['the main script is missing', /\/main-[^/]+\.js$/, 'abort'],
  ['the main script is broken', /\/main-[^/]+\.js$/, 'throw'],
  ['a script it needs is missing', /\/chunk-[^/]+\.js$/, 'abort'],
  ['the texts are missing', /\/fr\.json$/, 'abort'],
  ['the texts are not found', /\/fr\.json$/, '404'],
] as const) {
  test(`says that it did not start when ${what}, and starts once reloaded`, async ({ page }) => {
    await page.route(url, (route) => {
      if (answer === 'abort') return route.abort();
      if (answer === '404') return route.fulfill({ status: 404, body: '' });
      return route.fulfill({ contentType: 'text/javascript', body: 'throw new Error("broken")' });
    });
    await page.goto(LINK);
    await expect(notStarted(page)).toBeInViewport({ ratio: 1 });
    await expect(reload(page)).toBeInViewport({ ratio: 1 });
    // Neither an application without words, nor in another language than the one asked for
    await expect(page.locator('.app-layout')).toHaveCount(0);

    await page.unroute(url);
    await reload(page).click();
    await expect(trip(page)).toContainText('Ligne 14');
    await expect(notStarted(page)).toHaveCount(0);
  });
}

for (const [what, url] of [['a script', /\/main-[^/]+\.js$/], ['the texts', /\/fr\.json$/]] as const) {
  test(`says that it did not start while waiting for ${what}, and still starts afterwards`, async ({ page }) => {
    const answer = Promise.withResolvers<void>();
    await page.clock.install();
    await page.route(url, async (route) => {
      await answer.promise;
      await route.continue();
    });
    await page.goto(LINK, { waitUntil: 'commit' });
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.clock.runFor(14_000);
    await expect(notStarted(page)).toHaveCount(0);
    await page.clock.runFor(2_000);
    await expect(reload(page)).toBeInViewport({ ratio: 1 });
    answer.resolve();
    await expect(trip(page)).toContainText('Ligne 14');
    await expect(notStarted(page)).toHaveCount(0);
  });
}

test('starts in French even when the English texts are missing, and says so when asked for them', async ({ page }) => {
  await page.route('**/en.json', (route) => route.abort());
  await page.goto(LINK);
  await expect(trip(page)).toContainText('Ligne 14');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await page.getByRole('button', { name: 'Paramètres' }).click();
  await page.getByRole('radio', { name: 'English' }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('alert')).toContainText("Cette langue n'a pas pu être chargée.");
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr');

  await page.unroute('**/en.json');
  await reload(page).click();
  await expect(page.getByRole('region', { name: 'Your route' })).toContainText('Line 14');
});

test('has the same texts in both languages', async ({ request }) => {
  const keys = (texts: object, path = ''): string[] =>
    Object.entries(texts).flatMap(([key, text]) => (typeof text === 'string' ? path + key : keys(text, `${path}${key}.`)));
  const [fr, en] = await Promise.all(['fr', 'en'].map(async (language) => keys(await (await request.get(`./assets/i18n/${language}.json`)).json())));
  expect(en.sort()).toEqual(fr.sort());
});

test('asks the engine once more by itself when no answer came, but not after an error', async ({ page }) => {
  let asked = 0;
  await page.route('**/api/route', (route) => (++asked === 1 ? route.abort('internetdisconnected') : route.continue()));
  await page.goto(LINK);
  await expect(trip(page)).toContainText('Ligne 14');
  expect(asked).toBe(2);

  asked = 0;
  await page.unroute('**/api/route');
  await page.route('**/api/route', (route) => { asked++; return route.fulfill({ status: 503, body: '' }); });
  await page.reload();
  await expect(trip(page)).toContainText('Le service ne répond pas correctement');
  // Longer than the pause before a second request
  await page.waitForTimeout(1000);
  expect(asked).toBe(1);
});
