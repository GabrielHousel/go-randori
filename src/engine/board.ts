/**
 * Represent the board and apply moves.
 */

import type { BoardArray, Coord, GameState, MoveResult, Player, Point } from './types.js';
import { getHandicapPoints } from './handicap.js';

export interface Group {
  readonly stones: ReadonlySet<number>;
  readonly liberties: ReadonlySet<number>;
}

export function idx(x: number, y: number, size: number): number {
  return y * size + x;
}

export function inBounds(x: number, y: number, size: number): boolean {
  return x >= 0 && y >= 0 && x < size && y < size;
}

export function neighbors(x: number, y: number, size: number): Coord[] {
  const out: Coord[] = [];
  if (x > 0) out.push({ x: x - 1, y });
  if (x < size - 1) out.push({ x: x + 1, y });
  if (y > 0) out.push({ x, y: y - 1 });
  if (y < size - 1) out.push({ x, y: y + 1 });
  return out;
}

export function getGroup(board: BoardArray, size: number, x: number, y: number): Group {
  const targetStone = board[idx(x, y, size)];
  const stones = new Set<number>();
  const liberties = new Set<number>();
  const stack: Coord[] = [{ x, y }];
  const visited = new Set<number>([idx(x, y, size)]);

  while (stack.length) {
    const cur = stack.pop() as Coord;
    stones.add(idx(cur.x, cur.y, size));
    for (const n of neighbors(cur.x, cur.y, size)) {
      const neighborIdx = idx(n.x, n.y, size);
      const v = board[neighborIdx];
      if (v === 0) {
        liberties.add(neighborIdx);
      } else if (v === targetStone && !visited.has(neighborIdx)) {
        visited.add(neighborIdx);
        stack.push(n);
      }
    }
  }
  return { stones, liberties };
}

function otherPlayer(p: Player): Player {
  return p === 1 ? 2 : 1;
}

export function createInitialState(size: number, komi: number, handicap: number): GameState {
  const board =  new Array<Point>(size * size).fill(0);
  const handicapPoints = getHandicapPoints(size, handicap);
  for (const [x, y] of handicapPoints) {
    board[idx(x, y, size)] = 1;
  }
  return {
    size,
    board,
    turn: handicapPoints.length > 0 ? 2 : 1,
    capturedBy: { 1: 0, 2: 0 },
    komi,
    passCount: 0,
    phase: 'play',
    deadStones: new Set<number>(),
    lastMove: null,
    koBoard: null,
    handicapPoints,
  };
}

export function applyMove(state: GameState, x: number, y: number): MoveResult {
  if (state.phase !== 'play') {
    return { ok: false, reason: 'Not in play phase.' };
  }
  if (!inBounds(x, y, state.size)) {
    return { ok: false, reason: 'Point is off the board.' };
  }
  if (state.board[idx(x, y, state.size)] !== 0) {
    return { ok: false, reason: 'That point is occupied.' };
  }

  const nextBoard = state.board.slice();
  const currentPlayer = state.turn;
  const opponent = otherPlayer(currentPlayer);
  nextBoard[idx(x, y, state.size)] = currentPlayer;

  let captured = 0;
  const uniqueRemoved = new Set<number>();
  for (const n of neighbors(x, y, state.size)) {
    if (nextBoard[idx(n.x, n.y, state.size)] === opponent) {
      const g = getGroup(nextBoard, state.size, n.x, n.y);
      if (g.liberties.size === 0) {
        for (const s of g.stones) uniqueRemoved.add(s);
      }
    }
  }
  for (const s of uniqueRemoved) {
    nextBoard[s] = 0;
    captured++;
  }

  const ownGroup = getGroup(nextBoard, state.size, x, y);
  if (ownGroup.liberties.size === 0) {
    return { ok: false, reason: 'Move would have no liberties.' };
  }

  if (state.koBoard && state.koBoard.join('') === nextBoard.join('')) {
    return { ok: false, reason: 'Move repeats a prior position.' };
  }

  const nextState: GameState = {
    ...state,
    board: nextBoard,
    capturedBy: { ...state.capturedBy, [currentPlayer]: state.capturedBy[currentPlayer] + captured },
    turn: opponent,
    passCount: 0,
    lastMove: { x, y },
    koBoard: state.board, // board as it was before this move, 2 moves back from whatever comes next
  };
  return { ok: true, state: nextState, captured };
}

export function applyPass(state: GameState): GameState {
  if (state.phase !== 'play') return state;
  const passCount = state.passCount + 1;
  const phase = passCount >= 2 ? 'score' : 'play';
  return {
    ...state,
    turn: otherPlayer(state.turn),
    passCount,
    phase,
    lastMove: null,
    deadStones: phase === 'score' ? new Set<number>() : state.deadStones,
    koBoard: state.board,
  };
}

export function resumePlay(state: GameState): GameState {
  return { ...state, phase: 'play', passCount: 0, deadStones: new Set<number>() };
}

export function toggleDeadGroup(state: GameState, x: number, y: number): GameState {
  if (state.board[idx(x, y, state.size)] === 0) return state;
  const g = getGroup(state.board, state.size, x, y);
  const anyAlive = [...g.stones].some((s) => !state.deadStones.has(s));
  const deadStones = new Set(state.deadStones);
  for (const s of g.stones) {
    if (anyAlive) deadStones.add(s);
    else deadStones.delete(s);
  }
  return { ...state, deadStones };
}
