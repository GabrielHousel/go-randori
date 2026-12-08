import type { ComponentProps } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Board } from './Board.js';
import { createInitialState } from '../../engine/board.js';
import { computeScore } from '../../engine/scoring.js';
import { mustPlay, stateFrom } from '../../test/fixtures.js';
import { firePointer, getViewport, gridToClient, stubBoardRect, tapPoint } from '../../test/pointer.js';

function renderBoard(props: Partial<ComponentProps<typeof Board>> = {}) {
  const onPlace = vi.fn();
  const onToggleDead = vi.fn();
  const state = props.state ?? createInitialState(9, 6.5, 0);
  const utils = render(
    <Board state={state} onPlace={onPlace} onToggleDead={onToggleDead} {...props} />,
  );
  return { ...utils, onPlace, onToggleDead, size: state.size, viewport: getViewport(utils.container) };
}

beforeEach(() => stubBoardRect());
afterEach(() => vi.restoreAllMocks());

describe('Board: rendering', () => {
  it('renders one grid cell per intersection', () => {
    renderBoard();
    expect(screen.getAllByRole('gridcell')).toHaveLength(81);
  });

  it('renders the right number of cells for other sizes', () => {
    renderBoard({ state: createInitialState(13, 6.5, 0) });
    expect(screen.getAllByRole('gridcell')).toHaveLength(169);
  });

  it('labels empty points and stones for screen readers', () => {
    renderBoard({ state: mustPlay(createInitialState(9, 6.5, 0), 4, 4) });
    const cells = screen.getAllByRole('gridcell');

    expect(cells[0].getAttribute('aria-label')).toMatch(/9, empty$/);
    expect(cells[80].getAttribute('aria-label')).toMatch(/1, empty$/);
    expect(cells[4 * 9 + 4].getAttribute('aria-label')).toMatch(/Black stone$/);
  });

  it('marks only the last move', () => {
    let state = mustPlay(createInitialState(9, 6.5, 0), 2, 2);
    state = mustPlay(state, 6, 6);
    const { container } = renderBoard({ state });
    expect(container.querySelectorAll('.stone-drop')).toHaveLength(1);
    expect(container.querySelectorAll('.stone')).toHaveLength(2);
  });
});

describe('Board: territory overlay', () => {
  const scoringState = stateFrom(['.X...', 'X.X..', '.X...', '.....', '....O'], { phase: 'score' });

  function circleCount(score: ReturnType<typeof computeScore> | null): number {
    const { container, unmount } = render(
      <Board state={scoringState} score={score} onPlace={() => {}} onToggleDead={() => {}} />,
    );
    const count = container.querySelectorAll('circle').length;
    unmount();
    return count;
  }

  it('draws one marker per territory point supplied by the engine', () => {
    const score = computeScore(scoringState);
    const owned = score.territory[1] + score.territory[2];
    expect(owned).toBe(2);
    expect(circleCount(score) - circleCount(null)).toBe(owned);
  });
});

describe('Board: pointer input', () => {
  it('commits a tap on an intersection through onPlace', () => {
    const { viewport, onPlace, onToggleDead, size } = renderBoard();
    tapPoint(viewport, 2, 3, size);
    expect(onPlace.mock.calls).toEqual([[2, 3]]);   
    expect(onToggleDead).not.toHaveBeenCalled();
  });

  it('accounts for the finger offset on touch input', () => {
    const { viewport, onPlace, size } = renderBoard();
    tapPoint(viewport, 4, 4, size, { pointerType: 'touch' });
    expect(onPlace.mock.calls).toEqual([[4, 4]]); 
  });

  it('shows a preview while pressed and removes it on release', () => {
    const { viewport, size } = renderBoard();
    const { x, y } = gridToClient(5, 1, size);

    firePointer(viewport, 'pointerdown', x, y);
    const preview = screen.getByTestId('placement-preview');
    expect(preview.getAttribute('data-gx')).toBe('5');
    expect(preview.getAttribute('data-gy')).toBe('1');

    firePointer(viewport, 'pointerup', x, y);
    expect(screen.queryByTestId('placement-preview')).toBeNull();
  });

  it('places at the intersection under the pointer on release, not where it was first pressed', () => {
    const { viewport, onPlace, size } = renderBoard();
    const start = gridToClient(2, 3, size);
    const end = gridToClient(4, 4, size);

    firePointer(viewport, 'pointerdown', start.x, start.y);
    firePointer(viewport, 'pointermove', end.x, end.y);
    firePointer(viewport, 'pointerup', end.x, end.y);

    expect(onPlace.mock.calls).toEqual([[4, 4]]); 
  });

  it('never places a stone during a two-finger pinch', () => {
    const { viewport, onPlace, size } = renderBoard();
    const a = gridToClient(2, 2, size);
    const b = gridToClient(6, 6, size);

    firePointer(viewport, 'pointerdown', a.x, a.y, { pointerId: 1, pointerType: 'touch' });
    firePointer(viewport, 'pointerdown', b.x, b.y, { pointerId: 2, pointerType: 'touch' });
    firePointer(viewport, 'pointerup', a.x, a.y, { pointerId: 1, pointerType: 'touch' });
    firePointer(viewport, 'pointerup', b.x, b.y, { pointerId: 2, pointerType: 'touch' });

    expect(onPlace).not.toHaveBeenCalled();
  });

  it('a cancelled pointer places nothing', () => {
    const { viewport, onPlace, size } = renderBoard();
    const { x, y } = gridToClient(3, 3, size);
    firePointer(viewport, 'pointerdown', x, y);
    firePointer(viewport, 'pointercancel', x, y);
    expect(onPlace).not.toHaveBeenCalled();
    expect(screen.queryByTestId('placement-preview')).toBeNull();
  });

  it('ignores a press outside the board', () => {
    const { viewport, onPlace } = renderBoard();
    firePointer(viewport, 'pointerdown', -50, -50);
    firePointer(viewport, 'pointerup', -50, -50);
    expect(onPlace).not.toHaveBeenCalled();
  });

  it('routes taps to onToggleDead during scoring', () => {
    const state = { ...createInitialState(9, 6.5, 0), phase: 'score' as const };
    const { viewport, onPlace, onToggleDead, size } = renderBoard({ state });
    tapPoint(viewport, 4, 4, size);
    expect(onToggleDead.mock.calls).toEqual([[4, 4]]); 
    expect(onPlace).not.toHaveBeenCalled();
  });

  it('ignores input while disabled', () => {
    const { viewport, onPlace, onToggleDead, size } = renderBoard({ disabled: true });
    tapPoint(viewport, 4, 4, size);
    expect(onPlace).not.toHaveBeenCalled();
    expect(onToggleDead).not.toHaveBeenCalled();
    expect(screen.queryByTestId('placement-preview')).toBeNull();
  });
});
