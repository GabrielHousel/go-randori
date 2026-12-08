// 1 = Black, 2 = White.
export type Player = 1 | 2;

// A single board intersection.
export type Point = 0 | Player;

export type BoardArray = ReadonlyArray<Point>;

export interface Coord {
  readonly x: number;
  readonly y: number;
}

export type Phase = 'play' | 'score';

export interface MoveAction {
  readonly type: 'move';
  readonly color: Player;
  readonly x: number;
  readonly y: number;
}

export interface PassAction {
  readonly type: 'pass';
  readonly color: Player;
}

export type Action = MoveAction | PassAction;

export interface GameState {
  readonly size: number;
  readonly board: BoardArray;
  readonly turn: Player;
  readonly capturedBy: Readonly<Record<Player, number>>;
  readonly komi: number;
  readonly passCount: number;
  readonly phase: Phase;
  readonly deadStones: ReadonlySet<number>;
  readonly lastMove: Coord | null;
  /**
   * The board exactly as it was before the previous player's move.
   * Used for simple-ko detection.
   */
  readonly koBoard: BoardArray | null;
  readonly handicapPoints: ReadonlyArray<readonly [number, number]>;
}

export type MoveResult =
  | { readonly ok: true; readonly state: GameState; readonly captured: number }
  | { readonly ok: false; readonly reason: string };

export interface ScoreResult {
  readonly blackScore: number;
  readonly whiteScore: number;
  readonly territory: Readonly<Record<Player, number>>;
  readonly stones: Readonly<Record<Player, number>>;
  readonly effectiveBoard: BoardArray;
  readonly territoryOwner: ReadonlyArray<Point>;
}
