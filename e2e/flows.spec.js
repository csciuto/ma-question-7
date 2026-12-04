const { test, expect } = require('@playwright/test');

test('every number in the text is filled in', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.chart svg circle.dot').first()).toBeAttached();
  const vals = await page.locator('[data-v]').allTextContents();
  expect(vals.length).toBe(42);
  expect(vals.filter((v) => v === '—')).toEqual([]);
  await expect(page.locator('.lede')).toContainText('Across 349† Massachusetts towns');
  await expect(page.locator('#median-voter')).toContainText('lost by just −0.7 points');
});

test('eight charts, one dot per town, with groups and the median voter', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.chart > svg')).toHaveCount(14);
  await expect(page.locator('#owner .chart > svg circle.dot')).toHaveCount(349);
  await expect(page.locator('#owner .chart circle.group')).toHaveCount(10);
  await expect(page.locator('#owner .chart line.median')).toHaveCount(1);
  await expect(page.locator('#overlap .chart line.median')).toHaveCount(0);   // not plotted against the Q7 margin
});

test('pointing at a town shows its numbers @desktop', async ({ page }) => {
  await page.goto('/');
  const dot = page.locator('#beacon .chart circle.dot').first();   // the biggest town is drawn first: Boston
  await dot.hover({ force: true });
  await expect(page.locator('#beacon .tip b')).toHaveText('Boston');
  await expect(page.locator('#beacon .tip')).toContainText('Q7 +');
});

test('fits a phone screen without sideways scrolling', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.chart svg').first()).toBeVisible();
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over).toBeLessThanOrEqual(0);
});

test('on a phone, tapping a town shows its numbers', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'phone only');
  await page.goto('/');
  const dot = page.locator('#owner .chart circle.dot').first();
  await dot.scrollIntoViewIfNeeded();
  const b = await dot.boundingBox();
  await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
  await expect(page.locator('#owner .tip')).toBeVisible();
});

test('the correlation table: every pair, shaded, blank on the diagonal', async ({ page }) => {
  await page.goto('/');
  const t = page.locator('#matrix');
  await expect(t.locator('tbody tr')).toHaveCount(9);
  await expect(t.locator('thead th')).toHaveCount(9);
  const owner = t.locator('tbody tr[data-key="owner_pct"] td');
  await expect(owner.nth(0)).toHaveText('');                          // itself
  await expect(owner.nth(5)).toHaveText('−0.66');                     // density
});

test('charts against something other than Q7 say both values @desktop', async ({ page }) => {
  await page.goto('/');
  const chart = page.locator('#renters .chart').nth(1);               // owner-occupancy against density
  await expect(chart.locator('line.median')).toHaveCount(0);
  await chart.locator('circle.dot').first().hover({ force: true });
  await expect(chart.locator('.tip')).toContainText('People per square mile: ');
  await expect(chart.locator('.tip')).toContainText('Owner-occupied households: ');
});

test('the dagger on 349 leads to a footnote naming the two towns left out', async ({ page }) => {
  await page.goto('/');
  await page.locator('.lede a.fn-ref').click();
  await expect(page).toHaveURL(/#fn-towns$/);
  await expect(page.locator('#fn-towns')).toHaveText('† Of 351. Gosnold and Monroe are left out of the charts: too few households and no Census income estimate. Their 107 Q7 votes are in the statewide totals.');
});

test('only the median-voter line is broken; reference lines are solid', async ({ page }) => {
  await page.goto('/');
  const chart = page.locator('#beacon .chart');
  const dashes = await chart.locator('svg line').evaluateAll((ls) => ls.map((l) => l.style.strokeDasharray).filter(Boolean));
  expect(dashes).toEqual(['2, 3']);                                     // the median voter
  await expect(chart.locator('line.ref')).toHaveCount(1);               // Healey 0
});

test('charts that cite a partial r are split by Healey margin underneath', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.chart .split')).toHaveCount(7);
  await expect(page.locator('#beacon .split')).toHaveCount(0);
  const panels = page.locator('#education .split .panel');
  await expect(panels).toHaveCount(4);
  await expect(panels.nth(0).locator('.panel-title')).toHaveText('Minogue won (77)r = −0.32');
  await expect(panels.nth(3).locator('.panel-title')).toHaveText('Healey +40 or more (84)r = −0.32');
  await expect(panels.nth(1).locator('circle.dot')).toHaveCount(101);
});

test('section 1 links the CommonWealth Beacon article it rebuilds', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#beacon h2 a')).toHaveAttribute('href', /commonwealthbeacon\.org\/ballot-questions\/what-doomed-question-7s/);
  await page.goto('/help.html');
  await expect(page.locator('#help')).toContainText('counts blank ballots in its margins');
});

test('the density chart marks the statewide average', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#density .chart > svg line.statewide')).toHaveCount(1);
  await expect(page.locator('#density .split line.statewide')).toHaveCount(4);          // and on each split panel
  await expect(page.locator('#density .chart > svg')).toContainText('Statewide: 903');
  await expect(page.locator('#density')).toContainText('nearly twice the statewide 903');
});

test('the sidebar lists every section and marks the one on screen @desktop', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/');
  const toc = page.locator('#toc');
  await expect(toc.locator('a')).toHaveCount(11);
  await expect(page.locator('#toc-toggle')).toBeHidden();
  await expect(toc.locator('a[aria-current="true"]')).toHaveText('Overview');
  await toc.getByRole('link', { name: '4. Density' }).click();
  await expect(page).toHaveURL(/#density$/);
  await expect(toc.locator('a[aria-current="true"]')).toHaveText('4. Density');
  const box = await toc.boundingBox();
  expect(box.y).toBeGreaterThanOrEqual(0);                              // still on screen after scrolling
});

test('on a phone, a Sections button opens the list and picking one closes it', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'phone only');
  await page.goto('/');
  const toggle = page.locator('#toc-toggle');
  await expect(toggle).toBeVisible();
  await expect(page.locator('#toc-list')).toBeHidden();
  await toggle.tap();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await page.locator('#toc-list').getByRole('link', { name: '8. Education' }).tap();
  await expect(page).toHaveURL(/#education$/);
  await expect(page.locator('#toc-list')).toBeHidden();
  await expect(page.locator('#toc-now')).toHaveText('8. Education');
  const top = await page.locator('#education h2').boundingBox();
  expect(top.y).toBeGreaterThan(40);                                    // not hidden under the bar
});

test('find a town: it is ringed and named on every chart, and the address keeps it', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/');
  const input = page.getByLabel('Find a town');
  await input.fill('fall');
  await expect(page.locator('#find-list li')).toHaveText(['Fall River']);
  await input.press('Enter');
  await expect(page).toHaveURL(/\?town=Fall%20River/);
  await expect(page.locator('#picked-text')).toHaveText('Fall River · Q7 −6.2');
  await expect(page.locator('#app')).toHaveClass(/has-town/);
  await expect(page.locator('.chart > svg text.mark-label')).toHaveCount(14);          // every main chart
  await expect(page.locator('.split text.mark-label')).toHaveCount(7);                 // one panel per split
  await expect(page.locator('#owner .chart > svg text.mark-label')).toHaveText('Fall River');
  await expect(page.locator('#owner .chart > svg circle.dot.picked')).toHaveCSS('opacity', '1');        // its own dot doesn't fade
  await page.reload();
  await expect(page.locator('#picked-text')).toHaveText('Fall River · Q7 −6.2');      // kept in the link
  await page.getByRole('button', { name: 'Clear the town' }).click();
  await expect(page.locator('.chart text.mark-label')).toHaveCount(0);
  await expect(page).not.toHaveURL(/town=/);
});

test('find a town by keyboard, and towns left out of the charts say so @desktop', async ({ page }) => {
  await page.goto('/');
  const input = page.getByLabel('Find a town');
  await input.fill('bedford');
  await expect(page.locator('#find-list li')).toHaveText(['Bedford', 'New Bedford']);
  await input.press('ArrowDown');
  await expect(page.locator('#find-list li').nth(1)).toHaveAttribute('aria-selected', 'true');
  await input.press('Enter');
  await expect(page.locator('#picked-text')).toContainText('New Bedford · Q7 ');
  await input.fill('gosnold');
  await input.press('Enter');
  await expect(page.locator('#picked-text')).toHaveText('Gosnold · not on the charts†');
  await input.fill('zzzz');
  await expect(page.locator('#find-list li')).toHaveText(['No town by that name']);
});

test('clicking a dot finds that town everywhere; clicking it again clears it @desktop', async ({ page }) => {
  await page.goto('/');
  await page.locator('#beacon .chart > svg circle.dot').first().click({ force: true });
  await expect(page.locator('#picked-text')).toContainText('Boston · Q7 +');
  await expect(page.locator('#density .chart > svg text.mark-label')).toHaveText('Boston');
  await page.locator('#beacon .chart > svg circle.dot').first().click({ force: true });
  await expect(page.locator('#picked')).toBeHidden();
});

test('on a phone, a second tap on a town finds it everywhere', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'phone only');
  await page.goto('/');
  const dot = page.locator('#owner .chart > svg circle.dot').first();
  await dot.scrollIntoViewIfNeeded();
  const b = await dot.boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
  await page.touchscreen.tap(x, y);
  await expect(page.locator('#owner .tip')).toContainText('Tap again to find it on every chart');
  await expect(page.locator('#picked')).toBeHidden();
  await page.touchscreen.tap(x, y);
  await expect(page).toHaveURL(/town=Boston/);
});
