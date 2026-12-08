import { PLACEMENT_OFFSET_PX } from '../../src/constants';
import { test, expect, type Locator } from '@playwright/test';

const VB = 600;
const MARGIN = 42;

function coord(v: number, n: number): number {
  return MARGIN + v * ((VB - 2 * MARGIN) / (n - 1));
}

async function clickPoint(board: Locator, x: number, y: number, n: number) {
  const box = await board.boundingBox();
  if (!box) throw new Error('board has no bounding box');
  const relX = coord(x, n) / VB;
  const relY = coord(y, n) / VB;
  await board.click({ position: { x: box.width * relX, y: box.height * relY } });
}

async function pointClientCoords(board: Locator, x: number, y: number, n: number) {
  const box = await board.boundingBox();
  if (!box) throw new Error('board has no bounding box');
  const relX = coord(x, n) / VB;
  const relY = coord(y, n) / VB;
  return { clientX: box.x + box.width * relX, clientY: box.y + box.height * relY };
}

interface SyntheticPointerInit {
  clientX: number;
  clientY: number;
  pointerId: number;
  pointerType: 'touch' | 'mouse' | 'pen';
}

/**
 * Dispatches a real PointerEvent directly on an element. Used instead of
 * Playwright's touch/mouse APIs because those don't give
 * fine-grained control over pointerType + a specific drag path
 */
async function dispatchPointer(locator: Locator, type: string, init: SyntheticPointerInit) {
  await locator.evaluate((node, { type, init }) => {
    node.dispatchEvent(
      new PointerEvent(type, { bubbles: true, cancelable: true, isPrimary: true, ...init }),
    );
  }, { type, init });
}

const aimTouchAt = (p: { clientX: number; clientY: number }) => ({
  ...p,
  clientY: p.clientY + PLACEMENT_OFFSET_PX,
});

test('Play a full 9x9 game start-to-finish with real pointer taps', async ({ page }) => {
  await page.goto('/');

  const board = page.locator('#board');
  await expect(board).toBeVisible();
  await expect(page.getByText(/Black to move/i)).toBeVisible();

  const moves: Array<[number, number]> = [
    [2, 2],
    [0, 0],
    [1, 0],
    [6, 6],
    [0, 1], // Black should capture White stone at (0,0)
    [2, 6],
  ];
  for (const [x, y] of moves) {
    await clickPoint(board, x, y, 9);
  }

  await expect(page.getByText(/Black to move/i)).toBeVisible();
  await expect(page.locator('.stat-group')).toContainText('1'); // one Black capture recorded

  await page.getByRole('button', { name: 'Pass' }).click();
  await page.getByRole('button', { name: 'Pass' }).click();

  await expect(page.getByText(/^Scoring$/i)).toBeVisible();
  await expect(page.getByText(/tap stones to mark dead/i)).toBeVisible();

  await page.getByRole('button', { name: 'Finish scoring' }).click();

  const dialog = page.getByRole('dialog', { name: /final score/i });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText(/wins by/i)).toBeVisible();

  await dialog.getByRole('button', { name: 'New game' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText(/Black to move/i)).toBeVisible();
});


test('Zoom controls change the board scale', async ({ page }) => {
  await page.goto('/');
  const board = page.locator('#board');
  const initialTransform = await board.evaluate((el) => (el as SVGElement).style.transform);

  await page.getByRole('button', { name: 'Zoom in' }).click();
  await expect(async () => {
    const next = await board.evaluate((el) => (el as SVGElement).style.transform);
    expect(next).not.toBe(initialTransform);
  }).toPass();
});

test('Tap-to-place remains accurate on the correct intersection after zooming in', async ({ page }) => {
  await page.goto('/');
  const board = page.locator('#board');

  const zoomIn = page.getByRole('button', { name: 'Zoom in' });
  for (let i = 0; i < 4; i++) await zoomIn.click();

  const centerCell = page.getByRole('gridcell', { name: /^E5,/ });
  await expect(centerCell).toHaveAttribute('aria-label', 'E5, empty');

  await clickPoint(board, 4, 4, 9);

  await expect(centerCell).toHaveAttribute('aria-label', 'E5, Black stone');
  await expect(page.getByRole('gridcell', { name: /^D5,/ })).toHaveAttribute('aria-label', 'D5, empty');
  await expect(page.getByRole('gridcell', { name: /^E4,/ })).toHaveAttribute('aria-label', 'E4, empty');
});

test(' Dragging before release commits at the final target rather than initial press', async ({ page }) => {
  await page.goto('/');
  const board = page.locator('#board');
  const viewport = page.locator('#boardViewport');
  const preview = page.locator('[data-testid="placement-preview"]');

  const start = aimTouchAt(await pointClientCoords(board, 3, 3, 9));
  const end = aimTouchAt(await pointClientCoords(board, 5, 5, 9));
  const pointerId = 101;

  await dispatchPointer(viewport, 'pointerdown', { ...start, pointerId, pointerType: 'touch' });
  await expect(preview).toHaveAttribute('data-gx', '3');
  await expect(preview).toHaveAttribute('data-gy', '3');

  await dispatchPointer(viewport, 'pointermove', { ...end, pointerId, pointerType: 'touch' });
  await expect(preview).toHaveAttribute('data-gx', '5');
  await expect(preview).toHaveAttribute('data-gy', '5');

  await dispatchPointer(viewport, 'pointerup', { ...end, pointerId, pointerType: 'touch' });
  await expect(preview).toHaveCount(0);

  await expect(page.getByRole('gridcell', { name: /^F4,/ })).toHaveAttribute('aria-label', 'F4, Black stone');
  await expect(page.getByRole('gridcell', { name: /^D6,/ })).toHaveAttribute('aria-label', 'D6, empty');
});

test('Touch targets the point above the finger; a mouse targets the point under the cursor', async ({ page }) => {
  await page.goto('/');
  const board = page.locator('#board');
  const viewport = page.locator('#boardViewport');
  const preview = page.locator('[data-testid="placement-preview"]');
  const point = await pointClientCoords(board, 4, 4, 9);

  await dispatchPointer(viewport, 'pointerdown', { ...point, pointerId: 201, pointerType: 'touch' });
  await expect(preview).toHaveAttribute('data-gx', '4');
  const touchRow = Number(await preview.getAttribute('data-gy'));
  expect(touchRow).toBeLessThan(4); // above the finger
  await dispatchPointer(viewport, 'pointerup', { ...point, pointerId: 201, pointerType: 'touch' });
  await expect(preview).toHaveCount(0);

  await dispatchPointer(viewport, 'pointerdown', { ...point, pointerId: 202, pointerType: 'mouse' });
  await expect(preview).toHaveAttribute('data-gy', '4'); // no offset
  await dispatchPointer(viewport, 'pointerup', { ...point, pointerId: 202, pointerType: 'mouse' });
});
