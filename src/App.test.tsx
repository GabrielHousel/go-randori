import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App.js';
import { playChime, playIllegalSound } from './audio/sound.js';
import { getViewport, stubBoardRect, tapPoint } from './test/pointer.js';

vi.mock('./audio/sound.js');

const SIZE = 9;

function renderApp() {
  const utils = render(<App />);
  const viewport = getViewport(utils.container);
  return { ...utils, tap: (x: number, y: number) => tapPoint(viewport, x, y, SIZE) };
}

const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>('button', { name });

function stonesOf(color: 'Black' | 'White') {
  return screen
    .getAllByRole('gridcell')
    .filter((cell) => cell.getAttribute('aria-label')?.includes(`${color} stone`));
}

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  stubBoardRect();
});
afterEach(() => vi.restoreAllMocks());

describe('App: new game', () => {
  it('starts a fresh 9x9 game with Black to move', () => {
    renderApp();
    expect(screen.getAllByRole('gridcell')).toHaveLength(81);
    expect(screen.getByText(/Black to move/)).toBeTruthy();
    expect(stonesOf('Black')).toHaveLength(0);
  });

  it('switching board size starts a new game at that size', async () => {
    const user = userEvent.setup();
    renderApp();
    await user.click(button('13x13'));
    expect(screen.getAllByRole('gridcell')).toHaveLength(169);
  });
});

describe('App: playing', () => {
  it('places a stone and alternates the turn indicator', () => {
    const { tap } = renderApp();
    tap(4, 4);
    expect(stonesOf('Black')).toHaveLength(1);
    expect(screen.getByText(/White to move/)).toBeTruthy();
    tap(2, 2);
    expect(stonesOf('White')).toHaveLength(1);
    expect(screen.getByText(/Black to move/)).toBeTruthy();
  });

  it('rejects an occupied point with a message and the illegal-move sound', () => {
    const { tap } = renderApp();
    tap(4, 4);
    tap(4, 4);
    expect(screen.getByText(/occupied/i)).toBeTruthy();
    expect(playIllegalSound).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/White to move/)).toBeTruthy(); // turn did not change
    expect(stonesOf('Black')).toHaveLength(1);
  });

  it('undo restores the previous turn and redo restores the move', async () => {
    const user = userEvent.setup();
    const { tap } = renderApp();
    tap(4, 4);

    await user.click(button('Undo'));
    expect(stonesOf('Black')).toHaveLength(0);
    expect(screen.getByText(/Black to move/)).toBeTruthy();

    await user.click(button('Redo'));
    expect(stonesOf('Black')).toHaveLength(1);
    expect(screen.getByText(/White to move/)).toBeTruthy();
  });

  it('disables Undo at the start and Redo until something has been undone', async () => {
    const user = userEvent.setup();
    const { tap } = renderApp();
    expect(button('Undo').disabled).toBe(true);
    expect(button('Redo').disabled).toBe(true);

    tap(4, 4);
    expect(button('Undo').disabled).toBe(false);
    expect(button('Redo').disabled).toBe(true);

    await user.click(button('Undo'));
    expect(button('Redo').disabled).toBe(false);
  });
});

describe('App: scoring', () => {
  it('two passes enter scoring mode and Resume play returns to play', async () => {
    const user = userEvent.setup();
    renderApp();
  await user.click(button('Pass'));
  await user.click(button('Pass'));
  expect(button('Finish scoring')).toBeTruthy();
  expect(button('Resume play')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Pass' })).toBeNull();
  expect(screen.getByText(/mark as dead/i)).toBeTruthy();

  await user.click(button('Resume play'));
  expect(screen.getByText(/Black to move/)).toBeTruthy();
  });

  it('Finish scoring opens the score modal and plays the chime', async () => {
    const user = userEvent.setup();
    const { tap } = renderApp();
    tap(4, 4);
    await user.click(button('Pass'));
    await user.click(button('Pass'));
    await user.click(button('Finish scoring'));

    const dialog = screen.getByRole('dialog', { name: 'Final score' });
    expect(within(dialog).getByText(/Black wins by 74\.5/)).toBeTruthy();
    expect(playChime).toHaveBeenCalledTimes(1);
  });

  it('marking a group dead changes the result', async () => {
    const user = userEvent.setup();
    const { tap } = renderApp();
    tap(4, 4);
    await user.click(button('Pass'));
    await user.click(button('Pass'));

    tap(4, 4);
    await user.click(button('Finish scoring'));

    const dialog = screen.getByRole('dialog', { name: 'Final score' });
    expect(within(dialog).getByText(/White wins by 6\.5/)).toBeTruthy(); // 0 vs 6.5 komi
  });

  it('New game from the score modal starts a fresh board and closes the modal', async () => {
    const user = userEvent.setup();
    const { tap } = renderApp();
    tap(4, 4);
    await user.click(button('Pass'));
    await user.click(button('Pass'));
    await user.click(button('Finish scoring'));

    const dialog = screen.getByRole('dialog', { name: 'Final score' });
    await user.click(within(dialog).getByRole('button', { name: 'New game' }));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(stonesOf('Black')).toHaveLength(0);
    expect(screen.getByText(/Black to move/)).toBeTruthy();
  });
});

describe('App: autosave', () => {
  it('restores the game after the app is closed and reopened', () => {
    const first = renderApp();
    first.tap(4, 4);
    first.unmount();

    renderApp();
    expect(stonesOf('Black')).toHaveLength(1);
    expect(screen.getByText(/White to move/)).toBeTruthy();
  });

  it('New game replaces the saved game', async () => {
    const user = userEvent.setup();
    const first = renderApp();
    first.tap(4, 4);
    await user.click(button('New game'));
    first.unmount();

    renderApp();
    expect(stonesOf('Black')).toHaveLength(0);
  });
});