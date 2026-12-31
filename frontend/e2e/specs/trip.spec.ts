import { Page, expect, test } from '@playwright/test';

// Platform ids of data/s.csv
const CHATELET = 2036;
const NATION = 2371;
const LINK = `./route/${CHATELET}/${NATION}`;

const field = (page: Page, name: 'départ' | 'arrivée') => page.getByRole('combobox', { name: `Station d${name === 'départ' ? 'e départ' : "'arrivée"}` });
const trip = (page: Page) => page.getByRole('region', { name: 'Votre trajet' });

// The tests do not depend on the map service; the journey must not either.
test.beforeEach(({ page }) => page.route('https://data.geopf.fr/**', (route) => route.abort()));

async function choose(page: Page, name: 'départ' | 'arrivée', text: string) {
  await field(page, name).fill(text);
  await page.getByRole('option', { disabled: false }).first().click();
}

async function search(page: Page, from = 'chatelet', to = 'nation') {
  await page.goto('./');
  await choose(page, 'départ', from);
  await choose(page, 'arrivée', to);
  await page.getByRole('button', { name: 'Trouver un trajet' }).click();
  await expect(trip(page).getByRole('listitem').first()).toBeVisible();
}

test('finds a journey from names typed without accents, and tells it line by line', async ({ page }) => {
  await search(page);
  await expect(field(page, 'départ')).toHaveValue('Châtelet');
  // Known answer for these data: 14 to Gare de Lyon, then 1 to Nation
  await expect(trip(page)).toContainText('1 correspondance');
  await expect(trip(page)).toContainText('hors attente');
  await expect(page.getByText('Réseau antérieur à décembre 2020')).toBeVisible();
  await expect(trip(page).getByRole('heading', { level: 3 })).toHaveText(['Ligne 14', 'Ligne 1']);
  await expect(trip(page)).toContainText('Direction Olympiades');
  await expect(trip(page)).toContainText('Direction Château de Vincennes');
  await expect(trip(page)).toContainText('Correspondance à Gare de Lyon');

  await trip(page).getByText('2 arrêts').click();
  await expect(trip(page).getByText('Reuilly-Diderot')).toBeVisible();
  await expect(page.getByRole('status').first()).toContainText('Trajet trouvé de Châtelet à Nation');
});

test('offers one entry per station, with its lines', async ({ page }) => {
  await page.goto('./');
  await field(page, 'départ').fill('nation');
  const options = page.getByRole('option', { disabled: false });
  await expect(options).toHaveCount(3);
  await expect(options.first()).toContainText('Nation');
  await expect(options.first().getByRole('img')).toHaveCount(4);
});

test('never announces an empty result before having searched', async ({ page }) => {
  const answer = Promise.withResolvers<void>();
  await page.route('**/api/stations/search**', async (route) => {
    await answer.promise;
    await route.continue();
  });
  await page.goto('./');
  await field(page, 'départ').fill('nation');
  await expect(page.getByRole('option').first()).toHaveText('Recherche…');
  answer.resolve();
  await expect(page.getByRole('option').first()).toContainText('Nation');
});

test('keeps the suggestions of each field apart', async ({ page }) => {
  await page.goto('./');
  await field(page, 'départ').fill('nation');
  await expect(page.getByRole('option', { disabled: false })).toHaveCount(3);
  await field(page, 'arrivée').focus();
  await field(page, 'arrivée').fill('bas');
  await expect(page.getByRole('option').filter({ hasText: 'Nation' })).toHaveCount(0);
  await expect(page.getByRole('option').filter({ hasText: 'Bastille' })).toBeVisible();
});

test('works with the keyboard alone', async ({ page, isMobile }) => {
  test.skip(isMobile, 'no physical keyboard');
  await page.goto('./');
  await page.keyboard.press('/');
  await page.keyboard.type('chatelet');
  // The first one is made active just after the list is drawn
  await expect(page.locator('.mat-mdc-option-active')).toContainText('Châtelet');
  await page.keyboard.press('Enter');
  await field(page, 'arrivée').focus();
  await page.keyboard.type('nation');
  await expect(page.getByRole('option', { disabled: false })).toHaveCount(3);
  await expect(page.locator('.mat-mdc-option-active')).toContainText('Nation');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(field(page, 'arrivée')).toHaveValue('Nationale');
  const find = page.getByRole('button', { name: 'Trouver un trajet' });
  // A key does not wait for the button, unlike a click: it would go to the field
  await expect(find).toBeEnabled();
  await find.press('Enter');
  await expect(trip(page).getByRole('listitem').first()).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(trip(page)).toHaveCount(0);
  await expect(field(page, 'arrivée')).toHaveValue('Nationale');
});

test('puts back the chosen station when the text is left half typed', async ({ page }) => {
  await page.goto('./');
  await choose(page, 'départ', 'chatelet');
  await field(page, 'départ').fill('bast');
  await field(page, 'arrivée').focus();
  await expect(field(page, 'départ')).toHaveValue('Châtelet');
});

test('shares an address that opens the same journey in a new session', async ({ page, browser, baseURL }) => {
  await search(page);
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  // A phone offers its own share sheet, which tests cannot open
  await page.evaluate(() => Object.defineProperty(navigator, 'share', { value: undefined }));
  await page.getByRole('button', { name: 'Partager le trajet' }).click();
  await expect(page.getByText('Lien du trajet copié')).toBeVisible();
  const link = await page.evaluate(() => navigator.clipboard.readText());
  expect(link).toBe(page.url());
  // Two shortest journeys may differ: the link says which algorithm to use
  expect(link).toContain('algo=a_star');
  expect(link.startsWith(baseURL!)).toBe(true);

  const friend = await (await browser.newContext({ locale: 'fr-FR' })).newPage();
  await friend.goto(link);
  await expect(trip(friend).getByRole('listitem').first()).toBeVisible();
  expect(await trip(friend).locator('app-itinerary').innerText()).toBe(await trip(page).locator('app-itinerary').innerText());
  await expect(field(friend, 'arrivée')).toHaveValue('Nation');
  await friend.context().close();
});

test('survives reload, back and forward', async ({ page }) => {
  await search(page);
  await page.reload();
  await expect(trip(page)).toContainText('Ligne 14');
  await expect(page).toHaveTitle('Châtelet → Nation — City Mapper');

  await choose(page, 'arrivée', 'bastille');
  await expect(page).toHaveTitle('Châtelet → Bastille — City Mapper');
  await page.goBack();
  await expect(field(page, 'arrivée')).toHaveValue('Nation');
  await expect(trip(page)).toContainText('Ligne 14');
  await page.goBack();
  await expect(trip(page)).toHaveCount(0);
  await page.goForward();
  await expect(trip(page)).toContainText('Ligne 14');
});

test('computes the way back when swapping', async ({ page }) => {
  await page.goto(LINK);
  await expect(trip(page)).toContainText('Direction Olympiades');
  await page.getByRole('button', { name: 'Inverser départ et arrivée' }).click();
  await expect(field(page, 'départ')).toHaveValue('Nation');
  await expect(trip(page)).toContainText('Direction La Défense');
});

for (const [path, message] of [
  ['./route/999999/1629', "La station de départ de ce lien n'existe pas"],
  ['./route/abc/1629', "La station de départ de ce lien n'existe pas"],
  ['./route/2036/abc', "La station d'arrivée de ce lien n'existe pas"],
  ['./route/2371/1832', 'sont la même station'],
]) {
  test(`explains ${path}`, async ({ page }) => {
    await page.goto(path);
    await expect(trip(page)).toContainText(message);
    await expect(field(page, 'arrivée')).toBeVisible();
  });
}

test('shows progress, then a failure that can be retried', async ({ page }) => {
  let fail = true;
  const answer = Promise.withResolvers<void>();
  await page.route('**/api/route', async (route) => {
    await answer.promise;
    if (fail) await route.fulfill({ status: 502, body: '' });
    else await route.continue();
  });
  await page.goto(LINK);
  await expect(trip(page)).toContainText('Calcul du trajet…');
  answer.resolve();
  await expect(trip(page)).toContainText('Le service ne répond pas correctement');
  fail = false;
  await trip(page).getByRole('button', { name: 'Réessayer' }).click();
  await expect(trip(page)).toContainText('Ligne 14');
});

test('says so when the network of stations cannot be loaded', async ({ page }) => {
  await page.route('**/api/stations', (route) => route.abort());
  await page.goto('./');
  await expect(page.getByRole('alert')).toContainText('Impossible de joindre le service');
  await page.unroute('**/api/stations');
  await page.getByRole('button', { name: 'Réessayer' }).click();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('fills the fields from the map', async ({ page }) => {
  await page.goto('./');
  await page.locator('path.cm-station').first().waitFor();
  // A station that nothing covers, neither the panel nor the legend
  const spot = await page.evaluate(() => {
    for (const marker of document.querySelectorAll('path.cm-station')) {
      const { x, y, width } = marker.getBoundingClientRect();
      const center = { x: x + width / 2, y: y + width / 2 };
      if (document.elementFromPoint(center.x, center.y)?.matches('.map-container')) return center;
    }
    return null;
  });
  await page.mouse.click(spot!.x, spot!.y);
  await expect(field(page, 'départ')).not.toHaveValue('');
});

test('speaks English throughout', async ({ page }) => {
  await page.goto(LINK);
  await expect(trip(page)).toContainText('Ligne 14');
  await page.getByRole('button', { name: 'Paramètres' }).click();
  await page.getByRole('radio', { name: 'English' }).click();
  await page.getByRole('button', { name: 'Close settings' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('region', { name: 'Your route' })).toContainText('Towards Olympiades');
  await expect(page.locator('.leaflet-tooltip').filter({ hasText: 'Departure' })).toBeVisible();
  await expect(page.locator('.leaflet-control-zoom-in')).toHaveAttribute('title', 'Zoom in');
  const texts = await page.evaluate(() => [
    document.body.innerText,
    ...[...document.querySelectorAll('*')].flatMap((e) => ['aria-label', 'title', 'placeholder'].map((name) => e.getAttribute(name) ?? '')),
  ].join('\n'));
  // Neither French words nor the names of missing translations
  expect(texts.match(/Ligne |trajet|Correspondance|Paramètres|Réseau|arrêt|Fermer|[A-Z]+\.[A-Z_]+/gi) ?? []).toEqual([]);
});

test('describes a walk between two stations', async ({ page }) => {
  await page.goto('./route/1715/1722');
  await expect(trip(page)).toContainText('Entièrement à pied');
  await expect(trip(page)).not.toContainText('orrespondance');
  // 140 s in the data
  await expect(trip(page).getByRole('listitem').filter({ hasText: /À pied jusqu'à Saint-Lazare\s*2 min$/ })).toBeVisible();
});

test('describes a change of direction without making up its duration', async ({ page }) => {
  await page.goto('./route/2009/1888');
  await expect(trip(page)).toContainText('1 changement de sens');
  await expect(trip(page)).not.toContainText('correspondance');
  await expect(trip(page).getByRole('listitem').filter({ hasText: /^\S*\s*Changer de sens à La Fourche$/ })).toBeVisible();
  await expect(trip(page).getByRole('heading', { level: 3 })).toHaveText(['Ligne 13', 'Ligne 13']);
  await expect(trip(page)).toContainText('4 min en théorie');
  await expect(trip(page)).not.toContainText('ne disent pas');
});

test('does not claim that the train must be left at Pré-Saint-Gervais', async ({ page }) => {
  // Place des Fêtes to Danube, through Pré-Saint-Gervais
  await page.goto('./route/1797/1635');
  await expect(trip(page)).toContainText("Les données ne disent pas s'il faut changer de train.");
});

for (const [name, path] of [['Danube to Place des Fêtes', '1635/1797'], ['Danube to Jourdain', '1635/1905'], ['Pré-Saint-Gervais to Place des Fêtes', '1756/1797']]) {
  test(`has no doubt about the change at Botzaris, from ${name}`, async ({ page }) => {
    await page.goto(`./route/${path}`);
    await expect(trip(page)).toContainText('Changer de sens à Botzaris');
    await expect(trip(page)).not.toContainText('ne disent pas');
  });
}

test('leaves every named point of the journey clear of the legend', async ({ page }) => {
  await page.goto('./route/2009/1888');
  await expect(trip(page).getByRole('listitem').first()).toBeVisible();
  const legend = (await page.locator('.cm-legend-control').boundingBox())!;
  const labels = page.locator('.leaflet-tooltip');
  await expect(labels).toHaveCount(3);
  for (const label of await labels.all()) {
    const box = (await label.boundingBox())!;
    // The point itself is just below its label
    const apart = box.x + box.width < legend.x || box.y + box.height + 16 < legend.y || box.y > legend.y + legend.height;
    expect(apart, await label.innerText()).toBe(true);
  }
});

test('turns dark at once when reduced motion is requested', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(LINK);
  const duration = trip(page).getByText('12 min', { exact: true });
  await expect(duration).toBeVisible();
  const [text, body] = await duration.evaluate((element) => {
    document.documentElement.classList.add('dark-theme');
    return [getComputedStyle(element).color, getComputedStyle(document.documentElement).getPropertyValue('--cm-on-surface').trim()];
  });
  expect(body).toBe('#E8E8F0');
  expect(text).toBe('rgb(232, 232, 240)');
});

test('goes from one journey to another and back, without loading the page or the map again', async ({ page }) => {
  let asked = 0;
  page.on('request', (request) => { if (request.url().endsWith('/api/route')) asked++; });
  await page.goto('./');
  await page.locator('app-map').evaluate((map) => { map.id = 'same-map'; });
  await choose(page, 'départ', 'chatelet');
  await choose(page, 'arrivée', 'nation');
  await page.getByRole('button', { name: 'Trouver un trajet' }).click();
  await expect(trip(page)).toContainText('Ligne 14');
  expect(asked).toBe(1);
  await choose(page, 'arrivée', 'raspail');
  await expect(trip(page)).toContainText('Raspail');
  await page.goBack();
  await expect(trip(page)).not.toContainText('Raspail');
  await expect(trip(page)).toContainText('Nation');
  await page.goForward();
  await expect(trip(page)).toContainText('Raspail');
  await expect(page.locator('#same-map')).toBeVisible();
});

test('lets the last stop of a long journey be reached', async ({ page }) => {
  // Pointe du Lac to Asnières-Gennevilliers Les Courtilles
  await page.goto('./route/3343819/1662797');
  const last = trip(page).getByText('Descente').last();
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeInViewport({ ratio: 1 });
  await expect(page.getByText('Données :').last()).toBeAttached();
});

test('keeps the journey when the search is folded', async ({ page }) => {
  await page.goto(LINK);
  await expect(trip(page)).toContainText('Ligne 14');
  await page.getByRole('button', { name: 'Afficher ou masquer la recherche' }).click();
  await expect(field(page, 'départ')).toHaveCount(0);
  await expect(trip(page)).toContainText('Ligne 14');
});

test('finds a station by voice', async ({ page }) => {
  await page.addInitScript(() => {
    class FakeRecognition {
      onresult?: (event: unknown) => void;
      onend?: () => void;
      start() {
        setTimeout(() => { this.onresult?.({ results: [[{ transcript: 'Bastille' }]] }); this.onend?.(); }, 50);
      }
      abort() {}
    }
    Object.assign(window, { SpeechRecognition: FakeRecognition, webkitSpeechRecognition: FakeRecognition });
  });
  await page.goto('./');
  await page.getByRole('button', { name: 'Recherche vocale' }).first().click();
  await page.getByRole('option', { name: 'Bastille' }).click();
  await expect(field(page, 'départ')).toHaveValue('Bastille');
});

test('remembers recent searches and the dark mode', async ({ page }) => {
  await search(page);
  await page.getByRole('button', { name: 'Mode sombre' }).click();
  await page.goto('./');
  await expect(page.locator('html')).toHaveClass(/dark-theme/);
  const recent = page.getByRole('button', { name: 'Châtelet → Nation' });
  if (!(await recent.isVisible())) await page.getByText('Recherches récentes').click();
  await recent.click();
  await expect(trip(page)).toContainText('Ligne 14');
});

test('keeps settings within reach, and the keyboard inside them', async ({ page }) => {
  await page.goto('./');
  const opener = page.getByRole('button', { name: 'Paramètres' });
  await opener.click();
  const dialog = page.getByRole('dialog', { name: 'Paramètres' });
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(opener).toBeFocused();
});

test('fits the screen, with targets large enough for a finger', async ({ page }) => {
  await page.goto(LINK);
  await expect(trip(page)).toContainText('Ligne 14');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  const small = await page.evaluate(() =>
    [...document.querySelectorAll('button, summary, .leaflet-control-zoom a')]
      .map((e) => ({ name: e.getAttribute('aria-label') || e.textContent, box: e.getBoundingClientRect() }))
      .filter(({ box }) => box.width < 44 || box.height < 44)
      .map(({ name, box }) => `${name}: ${box.width}x${box.height}`));
  expect(small).toEqual([]);
  const map = (await page.locator('app-map').boundingBox())!;
  expect(map.height).toBeGreaterThan(200);
});

test('stands still when reduced motion is requested', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(LINK);
  await expect(trip(page)).toContainText('Ligne 14');
  const drawing = () => page.locator('.leaflet-overlay-pane').innerHTML();
  await page.waitForTimeout(300);
  const before = await drawing();
  await page.waitForTimeout(500);
  expect(await drawing()).toBe(before);
});

test('calls no other site than the IGN for its map', async ({ page, baseURL }) => {
  const hosts = new Set<string>();
  page.on('request', (request) => hosts.add(new URL(request.url()).host));
  await page.goto(LINK);
  await expect(trip(page)).toContainText('Ligne 14');
  await page.waitForLoadState('networkidle');
  expect([...hosts].sort()).toEqual([new URL(baseURL!).host, 'data.geopf.fr'].sort());
  await expect(page.locator('.leaflet-control-attribution')).toContainText('IGN');
});

test('still draws the network and the journey without the base map', async ({ page }) => {
  await page.goto(LINK);
  await expect(page.locator('.leaflet-tooltip').filter({ hasText: 'Arrivée' })).toBeVisible();
  await expect(page.locator('.leaflet-tile-loaded')).toHaveCount(0);
  expect(await page.locator('.leaflet-overlay-pane path').count()).toBeGreaterThan(300);
});
