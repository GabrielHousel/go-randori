import { describe, it, expect } from 'vitest';
import {
  applyMove,
  applyPass,
  createInitialState,
  idx,
  resumePlay,
  toggleDeadGroup,
} from './board.js';
import { computeScore } from './scoring.js';
import { getHandicapPoints, maxHandicapFor } from './handicap.js';
import { coordFromSgf, encodeGame, parseSGF, sgfCoordOf } from './sgf.js';
import {
  canRedo,
  canUndo,
  createHistory,
  currentState,
  isValidKomi,
  loadFromSgf,
  newGame,
  playMove,
  playPass,
  redo,
  undo,
  type History,
} from './history.js';
import type { Action } from './types.js';
import { mustPlay, mustReject, stateFrom } from '../test/fixtures.js';

// ---------- helpers ----------

type XY = readonly [number, number];

function playAll(h: History, moves: readonly XY[]): History {
  return moves.reduce((acc, [x, y]) => {
    const r = playMove(acc, x, y);
    if (!r.ok) throw new Error(`Expected (${x},${y}) to be legal: ${r.reason}`);
    return r.history;
  }, h);
}

function actionsOf(h: History): Action[] {
  return h.log.slice(1, h.index + 1).filter((e): e is Action => e.type !== 'root');
}

/** Black captures the White stone at (1,1) on the last move. */
const CAPTURE_SEQUENCE: readonly XY[] = [
  [1, 0], [1, 1], [0, 1], [8, 8], [2, 1], [7, 8], [1, 2],
];

// ---------- board basics ----------

describe('board basics', () => {
  it('creates an empty 9x9 board with Black to move', () => {
    const s = createInitialState(9, 6.5, 0);
    expect(s.board).toHaveLength(81);
    expect(s.board.every((p) => p === 0)).toBe(true);
    expect(s.turn).toBe(1);
    expect(s.phase).toBe('play');
    expect(s.komi).toBe(6.5);
  });

  it('rejects an occupied point', () => {
    const s = mustPlay(createInitialState(9, 6.5, 0), 4, 4);
    expect(mustReject(s, 4, 4)).toMatch(/occupied/i);
  });

  it.each([[-1, 0], [0, -1], [9, 0], [0, 9]])('rejects off-board point (%i,%i)', (x, y) => {
    expect(mustReject(createInitialState(9, 6.5, 0), x, y)).toMatch(/off the board/i);
  });

  it('rejects moves outside the play phase', () => {
    const s = stateFrom(['.....', '.....', '.....', '.....', '.....'], { phase: 'score' });
    expect(mustReject(s, 2, 2)).toMatch(/play phase/i);
  });

  it('alternates turns after a legal move', () => {
    const s1 = mustPlay(createInitialState(9, 6.5, 0), 2, 2);
    expect(s1.turn).toBe(2);
    expect(mustPlay(s1, 3, 3).turn).toBe(1);
  });

  it('records the last move', () => {
    const s = mustPlay(createInitialState(9, 6.5, 0), 2, 5);
    expect(s.lastMove).toEqual({ x: 2, y: 5 });
  });

  it('does not mutate the previous state', () => {
    const before = createInitialState(9, 6.5, 0);
    const snapshot = [...before.board];
    mustPlay(before, 4, 4);
    expect([...before.board]).toEqual(snapshot);
    expect(before.turn).toBe(1);
  });
});

// ---------- captures and suicide ----------

describe('captures and suicide', () => {
  it('captures a single stone with no liberties', () => {
    const h = playAll(newGame(9, 6.5, 0), CAPTURE_SEQUENCE);
    const s = currentState(h);
    expect(s.board[idx(1, 1, 9)]).toBe(0);
    expect(s.capturedBy[1]).toBe(1);
    expect(s.capturedBy[2]).toBe(0);
  });

  it('captures every stone in a multi-stone group at once', () => {
    const s = stateFrom(['OO...', 'XX...', '.....', '.....', '.....']);
    const r = applyMove(s, 2, 0);
    if (!r.ok) throw new Error(r.reason);
    expect(r.captured).toBe(2);
    expect(r.state.board[idx(0, 0, 5)]).toBe(0);
    expect(r.state.board[idx(1, 0, 5)]).toBe(0);
    expect(r.state.capturedBy[1]).toBe(2);
  });

  it('does not capture a group that still has a liberty', () => {
    const s = stateFrom(['O....', 'X....', '.....', '.....', '.....']);
    const r = applyMove(s, 0, 2);
    if (!r.ok) throw new Error(r.reason);
    expect(r.captured).toBe(0);
    expect(r.state.board[idx(0, 0, 5)]).toBe(2);
  });

  it('rejects a suicidal move', () => {
    // Black at the corner would have no liberties
    const s = stateFrom(['.O...', 'O....', '.....', '.....', '.....']);
    expect(mustReject(s, 0, 0)).toMatch(/liberties/i);
  });

  it('allows a move that fills its own last liberty if it captures', () => {
    const s = stateFrom(['O....', 'X....', '.....', '.....', '.....']);
    const r = applyMove(s, 1, 0);
    if (!r.ok) throw new Error(r.reason);
    expect(r.captured).toBe(1);
    expect(r.state.board[idx(0, 0, 5)]).toBe(0);
  });
});

// ---------- ko ----------

describe('ko', () => {
  const koPosition = () => stateFrom(['.XO.', 'XO.O', '.XO.', '....']);

  it('forbids immediate recapture that repeats the position', () => {
    const afterCapture = applyMove(koPosition(), 2, 1);
    if (!afterCapture.ok) throw new Error(afterCapture.reason);
    expect(afterCapture.captured).toBe(1);
    expect(afterCapture.state.board[idx(1, 1, 4)]).toBe(0);

    expect(mustReject(afterCapture.state, 1, 1)).toMatch('Move repeats a prior position.');
  });

  it('allows the recapture after each side plays elsewhere', () => {
    let s = mustPlay(koPosition(), 2, 1); // Black captures
    s = mustPlay(s, 3, 3); // White ko threat elsewhere
    s = mustPlay(s, 0, 3); // Black answers
    const r = applyMove(s, 1, 1); // White retakes
    if (!r.ok) throw new Error(r.reason);
    expect(r.captured).toBe(1);
    expect(r.state.board[idx(2, 1, 4)]).toBe(0);
  });

  it('a rejected ko move leaves the original state usable', () => {
    const afterCapture = mustPlay(koPosition(), 2, 1);
    mustReject(afterCapture, 1, 1);
    expect(afterCapture.turn).toBe(2);
    expect(mustPlay(afterCapture, 3, 3).turn).toBe(1);
  });
});

// ---------- passing ----------

describe('passing', () => {
  it('flips the turn and counts the pass', () => {
    const s = applyPass(createInitialState(9, 6.5, 0));
    expect(s.turn).toBe(2);
    expect(s.passCount).toBe(1);
    expect(s.phase).toBe('play');
    expect(s.lastMove).toBeNull();
  });

  it('a move after a pass resets the pass count', () => {
    const s = mustPlay(applyPass(createInitialState(9, 6.5, 0)), 4, 4);
    expect(s.passCount).toBe(0);
  });

  it('two consecutive passes enter the scoring phase with no dead stones', () => {
    const s = applyPass(applyPass(createInitialState(9, 6.5, 0)));
    expect(s.phase).toBe('score');
    expect(s.deadStones.size).toBe(0);
  });

  it('passing in the scoring phase changes nothing', () => {
    const scoring = applyPass(applyPass(createInitialState(9, 6.5, 0)));
    expect(applyPass(scoring)).toBe(scoring);
  });
});

// ---------- scoring ----------

describe('scoring', () => {
  it('an empty board scores 0 for Black and komi for White', () => {
    const score = computeScore(createInitialState(9, 6.5, 0));
    expect(score.blackScore).toBe(0);
    expect(score.whiteScore).toBe(6.5);
  });

  it('a lone stone owns the whole empty board', () => {
    const score = computeScore(mustPlay(createInitialState(9, 6.5, 0), 4, 4));
    expect(score.stones[1]).toBe(1);
    expect(score.territory[1]).toBe(80);
    expect(score.blackScore).toBe(81);
    expect(score.whiteScore).toBe(6.5);
  });

  it('counts enclosed points as territory and leaves shared areas neutral', () => {
    const s = stateFrom(['.X...', 'X.X..', '.X...', '.....', '....O']);
    const score = computeScore(s);

    expect(score.territory[1]).toBe(2);
    expect(score.territory[2]).toBe(0);
    expect(score.stones[1]).toBe(4);
    expect(score.stones[2]).toBe(1);
    expect(score.blackScore).toBe(6);
    expect(score.whiteScore).toBe(1);

    expect(score.territoryOwner[idx(1, 1, 5)]).toBe(1);
    expect(score.territoryOwner[idx(0, 0, 5)]).toBe(1);
    expect(score.territoryOwner[idx(3, 3, 5)]).toBe(0); // touches both colors
    expect(score.territoryOwner[idx(0, 2, 5)]).toBe(0); // part of the big neutral region
    expect(score.territoryOwner[idx(1, 0, 5)]).toBe(0); // a stone, not territory
  });

  describe('dead stones', () => {
    const wall = () =>
      stateFrom(['..X..', '..X..', '..X.O', '..X..', '..X..'], { komi: 0.5, phase: 'score' });

    it('a live White stone keeps the right side neutral', () => {
      const score = computeScore(wall());
      expect(score.territory[1]).toBe(10);
      expect(score.blackScore).toBe(15);
      expect(score.whiteScore).toBe(1.5);
    });

    it('marking the White stone dead gives Black the right side too', () => {
      const score = computeScore(toggleDeadGroup(wall(), 4, 2));
      expect(score.stones[2]).toBe(0);
      expect(score.territory[1]).toBe(20);
      expect(score.blackScore).toBe(25);
      expect(score.whiteScore).toBe(0.5);
    });

    it('toggling any stone marks its whole group, and toggling again restores it', () => {
      const marked = toggleDeadGroup(wall(), 2, 0);
      expect(marked.deadStones.size).toBe(5);
      expect(toggleDeadGroup(marked, 2, 4).deadStones.size).toBe(0);
    });

    it('toggling an empty point does nothing', () => {
      const s = wall();
      expect(toggleDeadGroup(s, 0, 0)).toBe(s);
    });

    it('resumePlay clears dead marks and returns to the play phase', () => {
      const resumed = resumePlay(toggleDeadGroup(wall(), 4, 2));
      expect(resumed.phase).toBe('play');
      expect(resumed.passCount).toBe(0);
      expect(resumed.deadStones.size).toBe(0);
    });
  });
});

// ---------- handicap ----------

describe('handicap', () => {
  it('caps 9x9 at 4 corners + center, and larger boards at 9', () => {
    expect(maxHandicapFor(9)).toBe(5);
    expect(maxHandicapFor(13)).toBe(9);
    expect(maxHandicapFor(19)).toBe(9);
    expect(getHandicapPoints(9, 9)).toHaveLength(5);
  });

  it('returns no stones for a count below 2', () => {
    expect(getHandicapPoints(19, 0)).toEqual([]);
    expect(getHandicapPoints(19, 1)).toEqual([]);
  });

  it('uses the right corner points on 9x9', () => {
    expect(getHandicapPoints(9, 2)).toEqual([[6, 2], [2, 6]]);
  });

  it('places side points only when the count needs them (19x19)', () => {
    const four = getHandicapPoints(19, 4);
    expect(four).toEqual(expect.arrayContaining([[3, 3], [15, 3], [3, 15], [15, 15]]));
    expect(getHandicapPoints(19, 5)).toContainEqual([9, 9]);
    expect(getHandicapPoints(19, 6)).not.toContainEqual([9, 9]);
    expect(getHandicapPoints(19, 6)).toEqual(expect.arrayContaining([[3, 9], [15, 9]]));
    expect(getHandicapPoints(19, 8)).not.toContainEqual([9, 9]);
    expect(getHandicapPoints(19, 9)).toContainEqual([9, 9]);
  });

  it.each([9, 13, 19])('every handicap layout on %ix%i is distinct and on the board', (n) => {
    for (let count = 2; count <= maxHandicapFor(n); count++) {
      const pts = getHandicapPoints(n, count);
      expect(pts).toHaveLength(count);
      expect(new Set(pts.map(([x, y]) => `${x},${y}`)).size).toBe(count);
      for (const [x, y] of pts) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThan(n);
        expect(y).toBeLessThan(n);
      }
    }
  });

  it('places Black stones and gives White the first move', () => {
    const s = createInitialState(9, 0.5, 4);
    expect(s.turn).toBe(2);
    expect(s.handicapPoints).toHaveLength(4);
    expect(s.board.filter((p) => p === 1)).toHaveLength(4);
    expect(s.board.filter((p) => p === 2)).toHaveLength(0);
  });
});

// ---------- SGF ----------

describe('SGF coordinates', () => {
  it('encodes corners', () => {
    expect(sgfCoordOf(0, 0)).toBe('aa');
    expect(sgfCoordOf(18, 18)).toBe('ss');
    expect(sgfCoordOf(2, 6)).toBe('cg');
  });

  it('decodes what it encodes for every point on a 19x19 board', () => {
    for (let y = 0; y < 19; y++) {
      for (let x = 0; x < 19; x++) {
        expect(coordFromSgf(sgfCoordOf(x, y))).toEqual({ x, y });
      }
    }
  });
});

describe('SGF round-trip', () => {
  it('encodes and re-parses moves and passes', () => {
    const h = playPass(playAll(newGame(9, 6.5, 0), [[2, 2], [6, 6]]));
    const parsed = parseSGF(encodeGame(currentState(h), actionsOf(h)));

    expect(parsed.size).toBe(9);
    expect(parsed.komi).toBe(6.5);
    expect(parsed.moves).toHaveLength(3);
    expect(parsed.moves[0]).toMatchObject({ type: 'move', color: 1, x: 2, y: 2 });
    expect(parsed.moves[1]).toMatchObject({ type: 'move', color: 2, x: 6, y: 6 });
    expect(parsed.moves[2]).toMatchObject({ type: 'pass', color: 1 });
  });

  it('replays a game with a capture to the identical board', () => {
    const original = playAll(newGame(9, 6.5, 0), CAPTURE_SEQUENCE);
    const sgf = encodeGame(currentState(original), actionsOf(original));
    const replayed = loadFromSgf(parseSGF(sgf));

    expect(currentState(replayed).board).toEqual(currentState(original).board);
    expect(currentState(replayed).capturedBy).toEqual({ 1: 1, 2: 0 });
  });

  it('round-trips a handicap game', () => {
    const h = playAll(newGame(9, 0.5, 4), [[4, 4]]); // White moves first
    const parsed = parseSGF(encodeGame(currentState(h), actionsOf(h)));

    expect(parsed.handicapCount).toBe(4);
    expect(parsed.komi).toBe(0.5);
    expect(parsed.setup).toHaveLength(4);
    expect(parsed.setup.every((s) => s.color === 1)).toBe(true);
    expect(parsed.moves[0]).toMatchObject({ type: 'move', color: 2, x: 4, y: 4 });

    const s = currentState(loadFromSgf(parsed));
    expect(s.board.filter((p) => p === 1)).toHaveLength(4);
    expect(s.board[idx(4, 4, 9)]).toBe(2);
    expect(s.handicapPoints).toHaveLength(4);
    expect(s.turn).toBe(1);
  });
});

describe('SGF parsing and loading', () => {
  it('replays a hand-written SGF into a playable history', () => {
    const s = currentState(loadFromSgf(parseSGF('(;GM[1]FF[4]SZ[9]KM[6.5];B[cc];W[gg])')));
    expect(s.board[idx(2, 2, 9)]).toBe(1);
    expect(s.board[idx(6, 6, 9)]).toBe(2);
    expect(s.turn).toBe(1);
  });

  it('loads setup stones from AB', () => {
    const s = currentState(loadFromSgf(parseSGF('(;GM[1]SZ[9]KM[0.5]HA[2]AB[gc][cg];W[ee])')));
    expect(s.board[idx(6, 2, 9)]).toBe(1);
    expect(s.board[idx(2, 6, 9)]).toBe(1);
    expect(s.board[idx(4, 4, 9)]).toBe(2);
    expect(s.komi).toBe(0.5);
  });

  it('trusts the file about whose move each node is', () => {
    const s = currentState(loadFromSgf(parseSGF('(;GM[1]SZ[9];B[cc];B[gg])')));
    expect(s.board[idx(2, 2, 9)]).toBe(1);
    expect(s.board[idx(6, 6, 9)]).toBe(1);
  });

  it('defaults to a 19x19 board when SZ is missing', () => {
    expect(parseSGF('(;GM[1])').size).toBe(19);
  });

  it('throws on an illegal move and names which move it was', () => {
    const parsed = parseSGF('(;GM[1]FF[4]SZ[9]KM[6.5];B[cc];W[cc])');
    expect(() => loadFromSgf(parsed)).toThrow(/Move 2/);
  });

  it('throws on empty input and on unsupported sizes', () => {
    expect(() => parseSGF('')).toThrow();
    expect(() => parseSGF('(;GM[1]SZ[99])')).toThrow(/size/i);
  });
});

// ---------- history ----------

describe('history: undo / redo', () => {
  it('undo restores the previous snapshot and redo restores the move', () => {
    let h = playAll(newGame(9, 6.5, 0), [[3, 3]]);
    expect(currentState(h).board[idx(3, 3, 9)]).toBe(1);
    h = undo(h);
    expect(currentState(h).board[idx(3, 3, 9)]).toBe(0);
    h = redo(h);
    expect(currentState(h).board[idx(3, 3, 9)]).toBe(1);
  });

  it('undo at the start and redo at the end change nothing', () => {
    const start = newGame(9, 6.5, 0);
    expect(undo(start)).toBe(start);
    const end = playAll(start, [[3, 3]]);
    expect(redo(end)).toBe(end);
  });

  it('canUndo / canRedo track the index', () => {
    const start = newGame(9, 6.5, 0);
    expect(canUndo(start)).toBe(false);
    expect(canRedo(start)).toBe(false);
    const moved = playAll(start, [[3, 3]]);
    expect(canUndo(moved)).toBe(true);
    expect(canRedo(moved)).toBe(false);
    expect(canRedo(undo(moved))).toBe(true);
  });

  it('a new move after undo discards the old future', () => {
    let h = playAll(newGame(9, 6.5, 0), [[3, 3]]);
    h = playAll(undo(h), [[5, 5]]);
    expect(h.snapshots).toHaveLength(2);
    expect(h.log).toHaveLength(2);
    expect(currentState(h).board[idx(3, 3, 9)]).toBe(0);
    expect(currentState(h).board[idx(5, 5, 9)]).toBe(1);
  });

  it('a rejected move returns the same history, unchanged', () => {
    const h = playAll(newGame(9, 6.5, 0), [[3, 3]]);
    const r = playMove(h, 3, 3);
    expect(r.ok).toBe(false);
    if (r.ok) throw new Error('expected rejection');
    expect(r.reason).toMatch(/occupied/i);
  });

  it('two consecutive passes move the game to the scoring phase', () => {
    const h = playPass(playPass(createHistory(createInitialState(9, 6.5, 0))));
    expect(currentState(h).phase).toBe('score');
  });

  it('passing during scoring changes nothing', () => {
    const scoring = playPass(playPass(newGame(9, 6.5, 0)));
    expect(playPass(scoring)).toBe(scoring);
  });
});


describe('history: komi', () => {
  it.each([[6.5, true], [7, true], [0.5, true], [0, true], [0.3, false], [NaN, false], [Infinity, false]])(
    'isValidKomi(%s) is %s',
    (value, expected) => {
      expect(isValidKomi(value)).toBe(expected);
    },
  );
});