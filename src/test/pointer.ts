import { act } from '@testing-library/react';
import { vi } from 'vitest';
import { MARGIN, PLACEMENT_OFFSET_PX, VB } from '../constants.js';

type PointerType = 'mouse' | 'touch' | 'pen';
type PointerEventName = 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel';

export interface PointerOptions {
  readonly pointerId?: number;
  readonly pointerType?: PointerType;
}

/**
 * jsdom has no layout, so every getBoundingClientRect() returns zeros and the
 * gesture hook ignores all input.
 * Pair with vi.restoreAllMocks() in afterEach.
 */
export function stubBoardRect(): void {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({
    x: 0,
    y: 0,
    left: 0,
    top: 0,
    right: VB,
    bottom: VB,
    width: VB,
    height: VB,
    toJSON: () => ({}),
  });
}

/**
 * Client coordinates that land on intersection (gx, gy) under stubBoardRect().
 * Touch and pen input is aimed PLACEMENT_OFFSET_PX lower
 */
export function gridToClient(
  gx: number,
  gy: number,
  size: number,
  pointerType: PointerType = 'mouse',
): { x: number; y: number } {
  const step = (VB - 2 * MARGIN) / (size - 1);
  const x = MARGIN + gx * step;
  const y = MARGIN + gy * step;
  return { x, y: pointerType === 'mouse' ? y : y + PLACEMENT_OFFSET_PX };
}

/**
 * Dispatches a pointer event.
 */
export function firePointer(
  target: Element,
  type: PointerEventName,
  x: number,
  y: number,
  { pointerId = 1, pointerType = 'mouse' }: PointerOptions = {},
): void {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y });
  Object.defineProperties(event, {
    pointerId: { value: pointerId },
    pointerType: { value: pointerType },
  });
  act(() => {
    target.dispatchEvent(event);
  });
}

export function tapPoint(
  target: Element,
  gx: number,
  gy: number,
  size: number,
  opts: PointerOptions = {},
): void {
  const { x, y } = gridToClient(gx, gy, size, opts.pointerType);
  firePointer(target, 'pointerdown', x, y, opts);
  firePointer(target, 'pointerup', x, y, opts);
}

export function getViewport(container: HTMLElement): HTMLElement {
  const el = container.querySelector<HTMLElement>('#boardViewport');
  if (!el) throw new Error('#boardViewport not found');
  return el;
}