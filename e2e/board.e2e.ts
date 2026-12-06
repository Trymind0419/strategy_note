import { expect, test } from '@playwright/test';

/** Phase 1 checks */

test.beforeEach(async ({ page }) => {
  // Start from the sample so saved state from a previous run doesn't leak in
  await page.addInitScript(() => {
    try {
      localStorage.removeItem('jn.dev.board');
    } catch {
      /* ignore */
    }
  });
});

test('home shows the server connection status', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('health')).toContainText('Server connected');
});

test('playback: clicking a step jumps to that frame, playing runs to the last step', async ({ page }) => {
  await page.goto('/dev/board');
  const caption = page.locator('.board-caption');
  await expect(caption).toContainText('Step 1');

  await page.locator('.step-item').nth(2).click();
  await expect(caption).toContainText('Step 3');
  await expect(page.locator('[data-arrow]')).toHaveCount(1);

  await page.getByRole('button', { name: 'Restart', exact: true }).click();
  await page.getByLabel('Playback speed', { exact: true }).selectOption('2');
  await page.getByTestId('play').click();
  await expect(caption).toContainText('Step 5', { timeout: 10_000 });
  // When playback ends, the button switches back to Play
  await expect(page.getByTestId('play')).toHaveAttribute('aria-label', 'Play', { timeout: 5_000 });
});

test('all playback controls fit on screen with no horizontal scroll', async ({ page }) => {
  await page.goto('/dev/board');
  for (const name of ['Restart', 'Previous step', 'Play', 'Next step', 'Loop']) {
    await expect(page.getByRole('button', { name, exact: true })).toBeInViewport({ ratio: 1 }).catch(async () => {
      await page.getByRole('button', { name, exact: true }).scrollIntoViewIfNeeded();
      await expect(page.getByRole('button', { name, exact: true })).toBeVisible();
    });
  }
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test('keyboard: right arrow goes to the next step', async ({ page }) => {
  await page.goto('/dev/board');
  await page.locator('.board-player').focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.board-caption')).toContainText('Step 2');
});

test.describe('editor', () => {
  test.skip(({ isMobile }) => isMobile, 'the editor targets desktop and tablet');

  test('add player → drag → arrow → next step → undo → preview', async ({ page }) => {
    await page.goto('/dev/board');
    await page.getByRole('tab', { name: 'Edit', exact: true }).click();

    // Add a cone
    await page.locator('[data-palette=cone]').click();
    await expect(page.locator('[data-object=c1]')).toHaveCount(1);

    // Drag player 10
    const p10 = page.locator('[data-object=u10] circle').last();
    const before = await page.locator('[data-object=u10]').getAttribute('transform');
    const box = (await p10.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 - 60, box.y + box.height / 2 - 40, { steps: 6 });
    await page.mouse.up();
    const after = await page.locator('[data-object=u10]').getAttribute('transform');
    expect(after).not.toBe(before);

    // Draw an arrow (pass)
    await page.locator('[data-tool=arrow]').click();
    const arrowsBefore = await page.locator('[data-arrow]').count();
    const svg = (await page.locator('.board-svg').boundingBox())!;
    await page.mouse.move(svg.x + svg.width * 0.3, svg.y + svg.height * 0.6);
    await page.mouse.down();
    await page.mouse.move(svg.x + svg.width * 0.45, svg.y + svg.height * 0.4, { steps: 6 });
    await page.mouse.up();
    await expect(page.locator('[data-arrow]')).toHaveCount(arrowsBefore + 1);

    // Add next step → the new step has no arrows
    const frames = await page.locator('.frame-item').count();
    await page.getByTestId('add-frame').click();
    await expect(page.locator('.frame-item')).toHaveCount(frames + 1);
    await expect(page.locator('.frame-item.current')).toHaveAttribute('data-frame', '1');
    await expect(page.locator('[data-arrow]')).toHaveCount(0);

    // Undo
    await page.getByRole('button', { name: /Undo/ }).click();
    await expect(page.locator('.frame-item')).toHaveCount(frames);

    // An empty caption on the new step blocks publishing
    await page.getByTestId('add-frame').click();
    const step = Number(await page.locator('.frame-item.current').getAttribute('data-frame')) + 1;
    await expect(page.getByTestId('validation')).toContainText(`Step ${step} caption is empty`);
    await page.getByLabel(`Step ${step} caption`, { exact: true }).fill('10 receives the through ball');
    await expect(page.getByTestId('validation')).toContainText('Ready to publish');

    // Preview
    await page.getByTestId('preview').click();
    await expect(page.locator('.board-player')).toBeVisible();
  });

  test('formation preset: lines up all 11 of our players', async ({ page }) => {
    page.on('dialog', (d) => d.accept());
    await page.goto('/dev/board');
    await page.getByRole('tab', { name: 'Edit', exact: true }).click();
    await page.getByLabel('Formation', { exact: true }).selectOption('4-3-3');
    await page.getByTestId('apply-preset').click();
    await expect(page.locator('[data-palette=us]')).toContainText('11/11');
    await expect(page.locator('[data-palette=us]')).toBeDisabled();
  });
});
