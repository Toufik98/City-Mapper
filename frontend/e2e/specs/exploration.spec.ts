import { Page, expect, test } from '@playwright/test';

// Châtelet to Nation, as in trip.spec.ts
const LINK = './route/2036/2371';

const trip = (page: Page) => page.getByRole('region', { name: 'Votre trajet' });
const slider = (page: Page) => page.getByRole('slider', { name: 'Avancement de la recherche' });
const explored = (page: Page) => page.locator('.cm-explored-station');

test.beforeEach(({ page }) => page.route('https://data.geopf.fr/**', (route) => route.abort()));

async function open(page: Page, path = LINK) {
  await page.goto(path);
  await trip(page).getByRole('button', { name: 'Voir le moteur chercher' }).click();
  await expect(slider(page)).toBeVisible();
}

test('loads the search on demand, and gives the figures of the engine', async ({ page }) => {
  const asked: string[] = [];
  page.on('request', (request) => { if (request.url().includes('/exploration')) asked.push(request.url()); });
  await page.goto(LINK);
  await expect(trip(page)).toContainText('Ligne 14');
  expect(asked).toEqual([]);

  const answer = page.waitForResponse('**/api/route/exploration**');
  await trip(page).getByRole('button', { name: 'Voir le moteur chercher' }).click();
  const { runs, network } = await (await answer).json();
  const [dijkstra, aStar] = runs.map((run: { platforms_explored: number }) => run.platforms_explored);
  expect([dijkstra, aStar]).toEqual([241, 132]);
  await expect(trip(page)).toContainText(`Dijkstra a exploré ${dijkstra} quais et A* ${aStar}, soit ${dijkstra - aStar} de moins`);
  await expect(trip(page)).toContainText(`Le réseau compte ${network.platforms} quais`);
  expect(asked).toHaveLength(1);
});

test('replays the search in the order of the engine, and can be paused', async ({ page }) => {
  await open(page);
  await trip(page).getByRole('button', { name: 'Pause' }).click();
  const at = await slider(page).inputValue();
  await page.waitForTimeout(300);
  expect(await slider(page).inputValue()).toBe(at);

  await slider(page).fill('1');
  await expect(trip(page)).toContainText('Station de départ');
  await expect(explored(page)).toHaveCount(1);
  await slider(page).press('End');
  await expect(trip(page)).toContainText('Quai 241 sur 241');
  await expect(trip(page)).toContainText('Nation, ligne');
  // 81 stations according to the engine
  await expect(explored(page)).toHaveCount(81);
  await trip(page).getByRole('button', { name: 'Quai précédent' }).click();
  await expect(trip(page)).toContainText('Quai 240 sur 241');

  await trip(page).getByRole('radio', { name: 'A*' }).check();
  await trip(page).getByRole('button', { name: 'Pause' }).click();
  await slider(page).press('End');
  await expect(trip(page)).toContainText('Quai 132 sur 132');
  await expect(explored(page)).toHaveCount(48);
});

for (const [path, step, how] of [
  ['2009/1888', '3', 'atteint depuis Brochant, ligne 13'],
  ['2009/1888', '4', 'en changeant de sens à La Fourche'],
  ['1715/1722', '7', 'à pied depuis Saint-Augustin, ligne 9'],
  ['2036/2371', '41', 'par correspondance, depuis la ligne 1'],
]) {
  test(`tells how platform ${step} of ${path} was reached: ${how}`, async ({ page }) => {
    await open(page, `./route/${path}`);
    await slider(page).fill(step);
    await expect(trip(page)).toContainText(`Quai ${step} sur`);
    await expect(trip(page).locator('.now')).toContainText(new RegExp(`du départ, ${how}$`));
  });
}

test('does not credit A* with a gain it does not have', async ({ page }) => {
  // Le Kremlin-Bicêtre to Porte d'Italie: 7 platforms each
  await open(page, './route/1925/1808');
  await expect(trip(page)).toContainText('Dijkstra et A* ont exploré autant de quais : 7.');
  await expect(trip(page)).not.toContainText('de moins');
});

test('plays to the end by itself', async ({ page }) => {
  // Brochant to Guy-Môquet: 9 platforms
  await open(page, './route/2009/1888');
  await expect(trip(page)).toContainText('Quai 9 sur 9');
  await expect(trip(page).getByRole('button', { name: 'Lecture' })).toBeVisible();
});

test('shows the whole search at once when reduced motion is requested', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  await expect(trip(page)).toContainText('Quai 241 sur 241');
  await expect(trip(page).getByRole('button', { name: 'Lecture' })).toHaveCount(0);
  await trip(page).getByRole('button', { name: 'Quai précédent' }).click();
  await expect(trip(page)).toContainText('Quai 240 sur 241');
});

test('gives the journey and the focus back when closed', async ({ page }) => {
  await open(page);
  await expect(page.getByRole('heading', { name: 'Comment le moteur a cherché' })).toBeFocused();
  await trip(page).getByRole('button', { name: 'Revenir au trajet' }).click();
  await expect(trip(page)).toContainText('Ligne 14');
  await expect(trip(page).getByRole('button', { name: 'Voir le moteur chercher' })).toBeFocused();
  await expect(explored(page)).toHaveCount(0);
});

test('keeps the focus on the step buttons at both ends', async ({ page }) => {
  // Brochant to Guy-Môquet: 9 platforms
  await open(page, './route/2009/1888');
  for (const [name, before, end] of [['Quai suivant', '8', '9'], ['Quai précédent', '2', '1']]) {
    await slider(page).fill(before);
    const button = trip(page).getByRole('button', { name });
    await button.press('Enter');
    await expect(trip(page)).toContainText(`Quai ${end} sur 9`);
    await expect(button).toBeDisabled();
    await expect(button).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(trip(page)).toContainText(`Quai ${end} sur 9`);
  }
});

test('keeps the focus when the search is asked for again', async ({ page }) => {
  await page.route('**/api/route/exploration**', (route) => route.fulfill({ status: 502, body: '' }));
  await page.goto(LINK);
  await trip(page).getByRole('button', { name: 'Voir le moteur chercher' }).click();
  await expect(trip(page).getByRole('alert')).toBeVisible();
  await page.unroute('**/api/route/exploration**');
  await trip(page).getByRole('button', { name: 'Réessayer' }).press('Enter');
  await expect(slider(page)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Comment le moteur a cherché' })).toBeFocused();
});

test('says that it is working while the script of the view is on its way', async ({ page, request }) => {
  let arrive = () => {};
  const arrived = new Promise<void>((resolve) => { arrive = resolve; });
  await page.route('**/*.js', async (route) => {
    const body = await (await request.get(route.request().url())).text();
    if (body.includes('explored-by')) await arrived;
    await route.continue();
  });
  await page.goto(LINK);
  await trip(page).getByRole('button', { name: 'Voir le moteur chercher' }).click();
  await expect(trip(page).getByRole('status')).toHaveText('Le moteur refait la recherche…');
  arrive();
  await expect(slider(page)).toBeVisible();
  await expect(trip(page).getByText('Le moteur refait la recherche…')).toHaveCount(0);
});

test('says so, keeps the focus, and starts afresh with the journey, when the script of the view is missing', async ({ page, request }) => {
  await page.route('**/*.js', async (route) => {
    const body = await (await request.get(route.request().url())).text();
    if (body.includes('explored-by')) await route.abort();
    else await route.continue();
  });
  await page.goto(LINK);
  await trip(page).getByRole('button', { name: 'Voir le moteur chercher' }).press('Enter');
  await expect(trip(page).getByRole('alert')).toContainText('Rechargez la page pour réessayer : votre trajet sera conservé.');
  await expect(page.getByRole('heading', { name: 'Votre trajet' })).toBeFocused();
  // Nothing plays on the map without its controls
  await page.waitForTimeout(500);
  await expect(explored(page)).toHaveCount(0);
  await trip(page).getByRole('button', { name: 'Revenir au trajet' }).press('Enter');
  await expect(trip(page).getByRole('button', { name: 'Voir le moteur chercher' })).toBeFocused();

  await trip(page).getByRole('button', { name: 'Voir le moteur chercher' }).click();
  await page.unroute('**/*.js');
  await trip(page).getByRole('button', { name: 'Recharger la page' }).click();
  await expect(trip(page).getByRole('alert')).toHaveCount(0);
  await expect(trip(page)).toContainText('Ligne 14');
  await trip(page).getByRole('button', { name: 'Voir le moteur chercher' }).click();
  await expect(slider(page)).toBeVisible();
});

for (const [theme, dark, map] of [['light', 'false', 0.75], ['dark', 'true', 0.247]] as const) {
  test(`sets the ring off from the ${theme} base map, and draws the same one in the legend`, async ({ page }) => {
    await page.addInitScript((value) => localStorage.setItem('cm-dark-mode', value), dark);
    await open(page);
    const [halo, head, legend, legendHalo] = await page.evaluate(() => {
      const style = (selector: string) => getComputedStyle(document.querySelector(selector)!);
      return [style('.cm-explored-halo').stroke, style('.cm-explored-head').stroke, style('.legend .examined').borderTopColor, style('.legend .examined').outlineColor];
    });
    expect([legend, legendHalo]).toEqual([head, halo]);
    const luminance = (color: string) => {
      const [r, g, b] = color.match(/\d+/g)!.map((c) => (Number(c) / 255 <= 0.04045 ? Number(c) / 255 / 12.92 : ((Number(c) / 255 + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const contrast = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    // The median luminance measured on the tiles of the IGN, which the tests do not load
    expect(contrast(luminance(head), map)).toBeGreaterThanOrEqual(3);
    // Without tiles, one of the two still stands out
    expect(contrast(luminance(head), luminance(halo))).toBeGreaterThanOrEqual(3);
  });
}

test('keeps the controls in place from one step to the next', async ({ page }) => {
  // Nation to Opéra: long names among its 263 platforms
  await open(page, './route/1651/1846');
  await trip(page).getByRole('button', { name: 'Pause' }).click();
  const places = await slider(page).evaluate(async (input: HTMLInputElement) => {
    const found = new Set<number>();
    for (let step = 1; step <= Number(input.max); step++) {
      input.value = String(step);
      input.dispatchEvent(new Event('input'));
      await new Promise(requestAnimationFrame);
      const panel = input.closest('app-exploration')!.getBoundingClientRect();
      found.add(Math.round(input.getBoundingClientRect().top - panel.top));
    }
    return [...found];
  });
  expect(places).toHaveLength(1);
});

test('explains the marks of the map, and the steps that add none', async ({ page }) => {
  // Saint-Augustin to Saint-Lazare: 7 platforms, among them a walk
  await open(page, './route/1715/1722');
  await expect(trip(page).getByRole('listitem')).toHaveText(['Station atteinte', 'Quai examiné']);
  let marks = 0;
  for (let step = 1; step <= 7; step++) {
    await slider(page).fill(String(step));
    await expect(trip(page)).toContainText(`Quai ${step} sur 7`);
    const now = await explored(page).count();
    const said = (await trip(page).locator('.now').innerText()).includes('station déjà marquée');
    expect(said, `step ${step}`).toBe(now === marks);
    marks = now;
  }
  expect(marks).toBe(4);
});

test('closes when another journey is shown', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Inverser départ et arrivée' }).click();
  await expect(trip(page)).toContainText('Direction La Défense');
  await expect(slider(page)).toHaveCount(0);
  await expect(explored(page)).toHaveCount(0);
});

test('explains a failure, and tries again', async ({ page }) => {
  await page.route('**/api/route/exploration**', (route) => route.fulfill({ status: 502, body: '' }));
  await page.goto(LINK);
  await trip(page).getByRole('button', { name: 'Voir le moteur chercher' }).click();
  await expect(trip(page).getByRole('alert')).toContainText('Le service ne répond pas correctement');
  await page.unroute('**/api/route/exploration**');
  await trip(page).getByRole('button', { name: 'Réessayer' }).click();
  await expect(slider(page)).toBeVisible();
});

test('keeps the map and the controls in sight together, within reach of a finger', async ({ page }) => {
  await open(page);
  await expect(page.locator('app-map')).toBeInViewport({ ratio: 0.9 });
  await expect(trip(page).getByRole('button', { name: 'Quai suivant' })).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  const small = await page.evaluate(() =>
    [...document.querySelectorAll('app-exploration :is(button, label, .slider)')]
      .map((e) => ({ name: e.textContent, box: e.getBoundingClientRect() }))
      .filter(({ box }) => box.width < 44 || box.height < 44)
      .map(({ name, box }) => `${name}: ${box.width}x${box.height}`));
  expect(small).toEqual([]);
});

test('is told in English too', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('cm-language', 'en'));
  await page.goto(LINK);
  const panel = page.getByRole('region', { name: 'Your route' });
  await panel.getByRole('button', { name: 'Watch the engine search' }).click();
  await expect(panel).toContainText('Dijkstra explored 241 platforms and A* 132, 109 fewer');
  expect((await panel.innerText()).match(/quai|trajet|moteur|[A-Z]+\.[A-Z_]+/g) ?? []).toEqual([]);
});
