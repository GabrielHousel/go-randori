
import { applyMove, createInitialState, idx } from '../engine/board.js';
import type { GameState } from '../engine/types.js';
 
/**
 * Builds a position from an ASCII diagram. Rows run top to bottom (y = 0 first).
 *   X = Black, O = White, . = empty
 * The diagram must be square; its size becomes the board size.
 */
export function stateFrom(rows: readonly string[], overrides: Partial<GameState> = {}): GameState {
  const size = rows.length;
  const base = createInitialState(size, 0, 0);
  const board = base.board.slice();
  rows.forEach((row, y) => {
    if (row.length !== size) {
      throw new Error(`Row ${y} has length ${row.length}, expected ${size}`);
    }
    [...row].forEach((ch, x) => {
      if (ch === 'X') board[idx(x, y, size)] = 1;
      else if (ch === 'O') board[idx(x, y, size)] = 2;
      else if (ch !== '.') throw new Error(`Unknown diagram character "${ch}"`);
    });
  });
  return { ...base, board, ...overrides };
}
 
/** Plays a move that must be legal. Narrows the result so tests can use the new state directly. */
export function mustPlay(state: GameState, x: number, y: number): GameState {
  const r = applyMove(state, x, y);
  if (!r.ok) throw new Error(`Expected (${x},${y}) to be legal: ${r.reason}`);
  return r.state;
}
 
/** Attempts a move that must be rejected, and returns the reason. */
export function mustReject(state: GameState, x: number, y: number): string {
  const r = applyMove(state, x, y);
  if (r.ok) throw new Error(`Expected (${x},${y}) to be rejected`);
  return r.reason;
}
 