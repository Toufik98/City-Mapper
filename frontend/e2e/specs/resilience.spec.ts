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

const failedLanguage = (page: Page) => page.getByRole('alert').filter({ hasText: "La version anglaise n'a pas pu être chargée." });
const codes = async (page: Page) => (await page.locator('.app-layout').innerText()).match(/\b[A-Z]+\.[A-Z_]+\b/g) ?? [];

/** The settings stay open. */
async function choose(page: Page, language: 'Français' | 'English') {
  const choice = page.getByRole('radio', { name: language });
  if (!(await choice.isVisible())) await page.locator('.app-toolbar button').last().click();
  await choice.click();
}

test('keeps the language on screen until the other one is there, and can ask for it again', async ({ page }) => {
  await page.route('**/en.json', (route) => route.abort());
  await page.goto(LINK);
  await expect(trip(page)).toContainText('Ligne 14');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await choose(page, 'English');
  await expect(failedLanguage(page)).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
  await expect(page.getByRole('radio', { name: 'Français' })).toBeChecked();
  expect(await page.evaluate(() => localStorage.getItem('cm-language'))).not.toBe('en');

  await page.unroute('**/en.json');
  await choose(page, 'Français');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await choose(page, 'English');
  await expect(page.getByRole('region', { name: 'Your route' })).toContainText('Line 14');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  expect(await codes(page)).toEqual([]);
  expect(await page.evaluate(() => localStorage.getItem('cm-language'))).toBe('en');
});

test('tries the language again from the message, and keeps the focus', async ({ page }) => {
  await page.route('**/en.json', (route) => route.fulfill({ status: 404, body: '' }));
  await page.goto(LINK);
  await choose(page, 'English');
  await expect(failedLanguage(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await page.unroute('**/en.json');
  await failedLanguage(page).getByRole('button', { name: 'Réessayer' }).press('Enter');
  await expect(page.getByRole('region', { name: 'Your route' })).toContainText('Line 14');
  await expect(page.getByRole('button', { name: 'Settings' })).toBeFocused();
});

test('says that a language is on its way', async ({ page }) => {
  const answer = Promise.withResolvers<void>();
  await page.route('**/en.json', async (route) => {
    await answer.promise;
    await route.continue();
  });
  await page.goto(LINK);
  await choose(page, 'English');
  const status = page.getByRole('dialog').getByRole('status');
  await expect(status).toHaveText('Chargement…');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  answer.resolve();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(status).toBeEmpty();
});

test('starts again in French after the English texts failed to load', async ({ page }) => {
  await page.route('**/en.json', (route) => route.abort());
  await page.goto(LINK);
  await choose(page, 'English');
  await expect(failedLanguage(page)).toBeVisible();
  await page.reload();
  await expect(trip(page)).toContainText('Ligne 14');
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('starts in French, and says so, for a visitor in English whose texts are missing', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('cm-language', 'en'));
  await page.route('**/en.json', (route) => route.abort());
  await page.goto(LINK);
  await expect(trip(page)).toContainText('Ligne 14');
  await expect(failedLanguage(page)).toContainText('English could not be loaded.');
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
  expect(await codes(page)).toEqual([]);
  // Back to English as soon as it can be
  await page.unroute('**/en.json');
  await page.reload();
  await expect(page.getByRole('region', { name: 'Your route' })).toContainText('Line 14');
});

test('ignores a remembered language it does not have', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('cm-language', 'de'));
  await page.goto(LINK);
  await expect(trip(page)).toContainText('Ligne 14');
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('has the same texts in both languages', async ({ request }) => {
  const keys = (texts: object, path = ''): string[] =>
    Object.entries(texts).flatMap(([key, text]) => (typeof text === 'string' ? path + key : keys(text, `${path}${key}.`)));
  const [fr, en] = await Promise.all(['fr', 'en'].map(async (language) => keys(await (await request.get(`./assets/i18n/${language}.json`)).json())));
  expect(en.sort()).toEqual(fr.sort());
});

const departure = (page: Page) => page.getByRole('combobox', { name: 'Station de départ' });
const RETRY_MS = 1000;

/** Leaves the first requests to this address without an answer, then lets the others through. */
async function cut(page: Page, url: string, times: number): Promise<string[]> {
  const asked: string[] = [];
  await page.route(url, (route) => {
    asked.push(route.request().url());
    return asked.length > times ? route.continue() : route.abort('internetdisconnected');
  });
  return asked;
}

test('asks the engine once more by itself when no answer came', async ({ page }) => {
  const asked = await cut(page, '**/api/route', 1);
  await page.goto(LINK);
  await expect(trip(page)).toContainText('Ligne 14');
  expect(asked).toHaveLength(2);
});

test('says so when the engine stays silent twice, and tries again when asked', async ({ page }) => {
  const asked = await cut(page, '**/api/route', 2);
  await page.goto(LINK);
  await expect(trip(page)).toContainText('Impossible de joindre le service');
  await page.waitForTimeout(RETRY_MS + 500);
  expect(asked).toHaveLength(2);
  await trip(page).getByRole('button', { name: 'Réessayer' }).click();
  await expect(trip(page)).toContainText('Ligne 14');
});

for (const status of [404, 503]) {
  test(`does not ask again when the server answers ${status}`, async ({ page }) => {
    let asked = 0;
    await page.route('**/api/route', (route) => { asked++; return route.fulfill({ status, body: '' }); });
    await page.goto(LINK);
    await expect(trip(page)).toContainText('Le service ne répond pas correctement');
    await page.waitForTimeout(RETRY_MS + 500);
    expect(asked).toBe(1);
  });
}

test('does not ask again for a journey closed in the meantime', async ({ page }) => {
  const asked = await cut(page, '**/api/route', 1);
  const failed = page.waitForEvent('requestfailed', (request) => request.url().endsWith('/api/route'));
  await page.goto(LINK);
  await failed;
  await page.getByRole('button', { name: 'Fermer le trajet' }).click();
  await page.waitForTimeout(RETRY_MS + 500);
  expect(asked).toHaveLength(1);
  await expect(trip(page)).toHaveCount(0);
});

test('searches a station once more by itself, unless something else is typed', async ({ page }) => {
  await page.goto('./');
  let asked = await cut(page, '**/api/stations/search**', 1);
  await departure(page).fill('nation');
  await expect(page.getByRole('option', { disabled: false })).toHaveCount(3);
  expect(asked).toHaveLength(2);

  await page.unroute('**/api/stations/search**');
  asked = await cut(page, '**/api/stations/search**', 1);
  const failed = page.waitForEvent('requestfailed', (request) => request.url().includes('/search'));
  await departure(page).fill('opera');
  await failed;
  await departure(page).fill('bastille');
  await expect(page.getByRole('option', { disabled: false })).toHaveText(/Bastille/);
  await page.waitForTimeout(RETRY_MS + 500);
  expect(asked.map((url) => new URL(url).searchParams.get('q'))).toEqual(['opera', 'bastille']);
});

for (const how of ['touch', 'keyboard'] as const) {
  test(`offers to search a station again after two silences, by ${how}`, async ({ page }) => {
    await page.goto('./');
    await cut(page, '**/api/stations/search**', 2);
    await departure(page).fill('nation');
    const retry = page.getByRole('option', { name: 'Réessayer' });
    await expect(retry).toBeVisible();
    await expect(page.getByRole('option', { disabled: true })).toHaveText('Recherche indisponible. Réessayez dans un instant.');
    expect((await retry.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    if (how === 'touch') {
      await retry.click();
    } else {
      await expect(retry).toHaveClass(/mat-mdc-option-active/);
      await page.keyboard.press('Enter');
    }
    await expect(page.getByRole('option', { disabled: false })).toHaveCount(3);
    await expect(departure(page)).toBeFocused();
    await expect(departure(page)).toHaveValue('nation');
    await page.getByRole('option').first().click();
    await expect(departure(page)).toHaveValue('Nation');
  });
}
