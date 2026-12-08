/**
 * Undo/redo history.
 */

import type { Action, GameState } from './types.js';
import { applyMove, applyPass, createInitialState } from './board.js';
import type { ParsedSgf } from './sgf.js';

export interface RootEntry {
  readonly type: 'root';
}

export type LogEntry = Action | RootEntry;

export interface History {
  readonly snapshots: ReadonlyArray<GameState>;
  readonly log: ReadonlyArray<LogEntry>;
  readonly index: number;
}

export function currentState(h: History): GameState {
  return h.snapshots[h.index];
}

export function createHistory(state: GameState): History {
  return { snapshots: [state], log: [{ type: 'root' }], index: 0 };
}

function pushEntry(h: History, state: GameState, entry: LogEntry): History {
  const snapshots = h.snapshots.slice(0, h.index + 1).concat(state);
  const log = h.log.slice(0, h.index + 1).concat(entry);
  return { snapshots, log, index: snapshots.length - 1 };
}

export type HistoryMoveResult =
  | { readonly ok: true; readonly history: History; readonly captured: number }
  | { readonly ok: false; readonly reason: string };

// Komi must be a whole or half number
export function isValidKomi(v: number): boolean {
  return Number.isFinite(v) && Number.isInteger(v * 2);
}

export function playMove(h: History, x: number, y: number): HistoryMoveResult {
  const before = currentState(h);
  const result = applyMove(before, x, y);
  if (!result.ok) return { ok: false, reason: result.reason };
  const entry: Action = { type: 'move', color: before.turn, x, y };
  return { ok: true, history: pushEntry(h, result.state, entry), captured: result.captured };
}

export function playPass(h: History): History {
  const before = currentState(h);
  if (before.phase !== 'play') return h;
  const next = applyPass(before);
  const entry: Action = { type: 'pass', color: before.turn };
  return pushEntry(h, next, entry);
}

function withTurn(h: History, turn: GameState['turn']): History {
  const snapshots = h.snapshots.slice();
  snapshots[h.index] = { ...currentState(h), turn };
  return { ...h, snapshots };
}

export function undo(h: History): History {
  if (h.index <= 0) return h;
  return { ...h, index: h.index - 1 };
}

export function redo(h: History): History {
  if (h.index >= h.snapshots.length - 1) return h;
  return { ...h, index: h.index + 1 };
}

export function canUndo(h: History): boolean {
  return h.index > 0;
}

export function canRedo(h: History): boolean {
  return h.index < h.snapshots.length - 1;
}

export function newGame(size: number, komi: number, handicap: number): History {
  return createHistory(createInitialState(size, komi, handicap));
}

export function loadFromSgf(parsed: ParsedSgf): History {
  const komi = typeof parsed.komi === 'number' ? parsed.komi : 6.5;
  const blackSetup = parsed.setup.filter((s) => s.color === 1);
  let state = createInitialState(parsed.size, komi, 0);
  const board = state.board.slice() as Array<0 | 1 | 2>;
  for (const s of parsed.setup) board[s.y * parsed.size + s.x] = s.color;
  const handicapPoints = blackSetup.map((s) => [s.x, s.y] as const);
  state = {
    ...state,
    board,
    handicapPoints,
    turn: parsed.moves.length > 0 ? parsed.moves[0].color : handicapPoints.length > 0 ? 2 : 1,
  };

  let h = createHistory(state);
  let moveNum = 0;
  for (const mv of parsed.moves) {
    moveNum++;
    h = withTurn(h, mv.color);

    if (mv.type === 'pass') {
      h = playPass(h);
    } else {
      const result = playMove(h, mv.x, mv.y);
      if (!result.ok) {
        const label = mv.color === 1 ? 'Black' : 'White';
        throw new Error(
          `Move ${moveNum} (${label} at ${mv.x},${mv.y}) is illegal in this position.`,
        );
      }
      h = result.history;
    }
  }
  return h;
}
