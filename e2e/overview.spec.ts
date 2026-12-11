import { expect, test } from './fixtures';

test.describe('overview', () => {
  test('shows the key metrics, the charts and the lists', async ({ signedIn: page }) => {
    await page.goto('/overview');
    const metrics = page.getByRole('region', { name: 'Key metrics' });
    for (const label of ['Revenue', 'Orders', 'Average order value', 'Returning customers', 'Refunds']) {
      await expect(metrics.getByText(label, { exact: true })).toBeVisible();
    }
    await expect(metrics).toContainText('vs previous 30 days');
    // Each chart has a text summary for screen readers.
    await expect(page.getByRole('img', { name: /^Revenue over time, by day/ })).toBeVisible();
    await expect(page.getByRole('img', { name: /^Revenue by sales channel:/ })).toBeVisible();
    await expect(page.getByRole('img', { name: /^Sales by product category:/ })).toBeVisible();
    for (const list of ['Top products', 'Orders to ship', 'Low stock']) {
      await expect(page.getByRole('list', { name: list }).getByRole('listitem').first()).toBeVisible();
    }
  });

  test('the period is kept in the URL and changes the numbers', async ({ signedIn: page }) => {
    await page.goto('/overview');
    const metrics = page.getByRole('region', { name: 'Key metrics' });
    await expect(metrics.getByText('Revenue', { exact: true })).toBeVisible();
    const revenue30 = await metrics.locator('app-kpi-card').first().innerText();

    await page.getByRole('radio', { name: '90D' }).click();
    await expect(page).toHaveURL(/[?&]period=90d/);
    await expect(metrics).toContainText('vs previous 90 days');
    await expect(page.getByRole('img', { name: /^Revenue over time, by week/ })).toBeVisible();
    await expect.poll(() => metrics.locator('app-kpi-card').first().innerText()).not.toBe(revenue30);

    // The URL is the source of truth: a reload keeps the period.
    await page.reload();
    await expect(page.getByRole('radio', { name: '90D' })).toHaveAttribute('aria-checked', 'true');
    await page.getByRole('radio', { name: '7D' }).click();
    await expect(page).toHaveURL(/[?&]period=7d/);
    await expect(metrics).toContainText('vs previous 7 days');
  });

  test('top products and orders to ship link to their pages', async ({ signedIn: page }) => {
    await page.goto('/overview');
    const top = page.getByRole('list', { name: 'Top products' }).getByRole('link').first();
    const name = (await top.innerText()).trim();
    await top.click();
    await expect(page).toHaveURL(/\/products\/prd_\d+$/);
    await expect(page.getByRole('heading', { level: 1 }).first()).toContainText(name);

    await page.goto('/overview');
    const order = page.getByRole('list', { name: 'Orders to ship' }).getByRole('link').first();
    const number = (await order.innerText()).trim();
    await order.click();
    await expect(page).toHaveURL(/\/orders\/ord_\d+$/);
    await expect(page.getByRole('heading', { level: 1 }).first()).toContainText(number);

    await page.goto('/overview');
    await page.getByRole('link', { name: 'View all' }).nth(1).click();
    await expect(page).toHaveURL(/\/orders\?status=unfulfilled$/);
  });

  test('low stock links to the inventory', async ({ signedIn: page }) => {
    await page.goto('/overview');
    await page.getByRole('list', { name: 'Low stock' }).getByRole('link').first().click();
    await expect(page).toHaveURL(/\/inventory\?q=/);
  });

  test('does not scroll horizontally, also after rotating the screen', async ({ signedIn: page }) => {
    await page.goto('/overview');
    await expect(page.getByRole('img', { name: /^Revenue over time/ })).toBeVisible();
    const { width, height } = page.viewportSize()!;
    const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    for (const size of [{ width, height }, { width: height, height: width }, { width, height }]) {
      await page.setViewportSize(size);
      await page.waitForTimeout(400); // the charts resize on the next frame
      expect(await overflow(), `${size.width}x${size.height}`).toBeLessThanOrEqual(0);
    }
    // The chart is still as wide as its card, not left over from the wider layout.
    const chart = await page.getByRole('img', { name: /^Revenue over time/ }).boundingBox();
    expect(chart!.width).toBeLessThanOrEqual(width);
  });

  for (const width of [1280, 1440]) {
    test(`the 5 KPI cards stay on one row at ${width}px, values not wrapped`, async ({ signedIn: page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/overview');
      const cards = page.getByRole('region', { name: 'Key metrics' }).locator('app-kpi-card');
      await expect(cards).toHaveCount(5);
      await expect(cards.first()).toContainText('€');
      const boxes = await cards.evaluateAll((els) =>
        els.map((el) => {
          const value = el.querySelector('p.font-semibold')!.getBoundingClientRect();
          const card = el.getBoundingClientRect();
          return { top: Math.round(card.top), height: value.height, overflow: value.right > card.right - 8 };
        }),
      );
      expect(new Set(boxes.map((b) => b.top)).size).toBe(1);
      for (const b of boxes) {
        expect(b.height).toBeLessThan(40); // a single line
        expect(b.overflow).toBe(false);
      }
    });
  }

  test('the charts use the accent color of the theme', async ({ signedIn: page }) => {
    await page.goto('/overview');
    const accent = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--app-accent').trim());
    // The charts are canvas: look for a bar of the accent color in the pixels.
    const chartHasColor = (hex: string) =>
      page.evaluate((h) => {
        const canvas = document.querySelector<HTMLCanvasElement>('app-categories-chart canvas');
        if (!canvas) return false;
        const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
        const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
        for (let i = 0; i < data.length; i += 4) {
          if (Math.abs(data[i] - r) < 6 && Math.abs(data[i + 1] - g) < 6 && Math.abs(data[i + 2] - b) < 6 && data[i + 3] > 250) return true;
        }
        return false;
      }, hex);
    const first = await accent();
    await expect.poll(() => chartHasColor(first)).toBe(true);
    await page.evaluate(() => localStorage.setItem('emporia.accent', JSON.stringify('emerald')));
    await page.reload();
    const second = await accent();
    expect(second).not.toBe(first);
    await expect.poll(() => chartHasColor(second)).toBe(true);
  });
});
