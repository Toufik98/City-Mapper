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

for (const dark of [false, true]) {
  test(`writes the messages of the list readably, ${dark ? 'dark' : 'light'}`, async ({ page }) => {
    await page.addInitScript((value) => localStorage.setItem('cm-dark-mode', value), String(dark));
    await page.goto('./');
    for (const [text, message] of [['z', 'Tapez au moins'], ['zzzz', 'Aucune station'], ['porte', "D'autres stations"]]) {
      await departure(page).fill(text);
      const option = page.getByRole('option').filter({ hasText: message });
      await expect(option).toBeVisible();
      const contrast = await option.evaluate((element) => {
        const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
        const paint = (color: string, opacity = 1) => {
          canvas.globalAlpha = opacity;
          canvas.fillStyle = color;
          canvas.fillRect(0, 0, 1, 1);
          const [r, g, b] = [...canvas.getImageData(0, 0, 1, 1).data].map((c) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4));
          return 0.2126 * r + 0.7152 * g + 0.0722 * b;
        };
        let opacity = 1;
        const words = element.querySelector('.mdc-list-item__primary-text')!;
        for (let e: Element | null = words; e && !e.matches('[role=listbox]'); e = e.parentElement) opacity *= Number(getComputedStyle(e).opacity);
        const back = paint(getComputedStyle(element.closest('[role=listbox]')!).backgroundColor);
        const front = paint(getComputedStyle(words).color, opacity);
        return (Math.max(front, back) + 0.05) / (Math.min(front, back) + 0.05);
      });
      expect(contrast, message).toBeGreaterThanOrEqual(4.5);
    }
  });
}

test('keeps the focus near the journey that opens or closes', async ({ page }) => {
  await page.goto('./');
  for (const [field, text] of [[departure(page), 'chatelet'], [arrival(page), 'nation']] as const) {
    await field.fill(text);
    await page.getByRole('option', { disabled: false }).first().click();
  }
  await expect(page.getByRole('button', { name: 'Trouver un trajet' })).toBeEnabled();
  await page.getByRole('button', { name: 'Trouver un trajet' }).press('Enter');
  await expect(page.getByRole('heading', { name: 'Votre trajet' })).toBeFocused();
  await expect(trip(page)).toContainText('Ligne 14');
  await page.getByRole('button', { name: 'Fermer le trajet' }).press('Enter');
  await expect(page.getByRole('button', { name: 'Trouver un trajet' })).toBeFocused();
});

test('leaves the focus alone when a link opens a journey', async ({ page }) => {
  // Any question to the page counts as a gesture of the visitor: none before the journey is there
  await page.goto(LINK, { waitUntil: 'networkidle' });
  await expect(trip(page)).toContainText('Ligne 14');
  expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
});

test('prints the whole journey, its note and the credits', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('cm-dark-mode', 'true'));
  const countPages = async (path: string) => {
    await page.goto(path);
    await expect(trip(page).getByText('Descente').last()).toBeVisible();
    return (await page.pdf({ format: 'A4' })).toString('latin1').match(/\/Type\s*\/Page\b/g)?.length;
  };
  // Nation to Opéra: the credits fit under the journey, instead of alone on a second page
  expect(await countPages('./route/1651/1846')).toBe(1);
  // Pointe du Lac to Asnières-Gennevilliers Les Courtilles: longer than a page
  expect(await countPages('./route/3343819/1662797')).toBeGreaterThan(1);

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

for (const path of ['1651/1846', '1964/1752', '2036/2371']) {
  test(`keeps line numbers clear of points and names on route ${path}`, async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('cm-accessibility', 'true'));
    await page.goto(`./route/${path}`);
    await expect(page.locator('.leaflet-tooltip').filter({ hasText: 'Arrivée' })).toBeVisible();
    const { numbers, covered } = await page.evaluate(() => {
      const boxes = (selector: string) => [...document.querySelectorAll(selector)]
        .filter((e) => getComputedStyle(e).visibility === 'visible')
        .map((e) => ({ name: e.textContent || e.getAttribute('fill') || e.className.toString(), box: e.getBoundingClientRect() }));
      const numbers = boxes('.cm-line-number.on-route');
      // Departure, arrival and changes are the marks 3 px thick
      const others = boxes('.leaflet-tooltip, .leaflet-control-zoom, .cm-legend-control, .leaflet-overlay-pane path[fill="#00853E"], .leaflet-overlay-pane path[fill="#C62828"], .leaflet-overlay-pane path[stroke="#333333"][stroke-width="3"]');
      const covered = numbers.flatMap((a, i) => [...others, ...numbers.slice(i + 1)]
        .filter((b) => a.box.left < b.box.right && b.box.left < a.box.right && a.box.top < b.box.bottom && b.box.top < a.box.bottom)
        .map((b) => `${a.name} / ${b.name}`));
      return { numbers: numbers.length, covered };
    });
    expect(covered).toEqual([]);
    expect(numbers).toBeGreaterThan(0);
  });
}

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

for (const [language, study, code, address] of [
  ['fr', 'Étude de cas du projet', 'Code source sur GitHub', 'https://tferhat.com/me/fr/projets/city-mapper'],
  ['en', 'Project case study', 'Source code on GitHub', 'https://tferhat.com/me/en/projects/city-mapper'],
]) {
  test(`leads to the case study and to the code, ${language}`, async ({ page }) => {
    await page.addInitScript((value) => localStorage.setItem('cm-language', value), language);
    await page.goto(LINK);
    const links = [page.getByRole('link', { name: study }), page.getByRole('link', { name: code })];
    await expect(links[0]).toHaveAttribute('href', address);
    await expect(links[1]).toHaveAttribute('href', 'https://github.com/Toufik98/City-Mapper');

    await links[0].focus();
    for (const link of links) {
      await expect(link).toBeFocused();
      await expect(link).toBeInViewport({ ratio: 1 });
      expect(await link.evaluate((e) => getComputedStyle(e).outlineStyle)).toBe('solid');
      expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await page.keyboard.press('Tab');
    }

    // The links lead nowhere on paper
    await page.emulateMedia({ media: 'print' });
    for (const link of links) await expect(link).toBeHidden();
  });
}

test('has a banner, and headings without a missing level', async ({ page }) => {
  await page.goto(LINK);
  await expect(page.getByRole('banner').getByRole('heading', { level: 1 })).toBeVisible();
  await page.getByRole('button', { name: 'Paramètres' }).click();
  await expect(page.getByRole('dialog').getByRole('heading', { level: 2, name: 'Paramètres' })).toBeVisible();
  const levels = await page.locator('h1, h2, h3').evaluateAll((all) =>
    all.filter((h) => (h as HTMLElement).offsetParent !== null).map((h) => Number(h.tagName[1])));
  expect(levels.filter((level, i) => level - (levels[i - 1] ?? 0) > 1)).toEqual([]);
});
