import type { Coord, GameState, Player, Point, ScoreResult } from './types.js';
import { idx, neighbors } from './board.js';

export function computeScore(state: GameState): ScoreResult {
  const { size } = state;
  const eff: Point[] = state.board.slice();
  for (const s of state.deadStones) eff[s] = 0;

  const visited = new Set<number>();
  const territory: Record<Player, number> = { 1: 0, 2: 0 };
  const territoryOwner = new Array<Point>(size * size).fill(0);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = idx(x, y, size);
      if (eff[i] !== 0 || visited.has(i)) continue;

      const region: number[] = [];
      let touchesBlack = false;
      let touchesWhite = false;
      const stack: Coord[] = [{ x, y }];
      visited.add(i);

      for (let cur = stack.pop(); cur; cur = stack.pop()) {
        region.push(idx(cur.x, cur.y, size));
        for (const n of neighbors(cur.x, cur.y, size)) {
          const ni = idx(n.x, n.y, size);
          const v = eff[ni];
          if (v === 0) {
            if (!visited.has(ni)) {
              visited.add(ni);
              stack.push(n);
            }
          } else if (v === 1) {
            touchesBlack = true;
          } else {
            touchesWhite = true;
          }
        }
      }

      if (touchesBlack !== touchesWhite) {
        const owner: Player = touchesBlack ? 1 : 2;
        territory[owner] += region.length;
        for (const p of region) territoryOwner[p] = owner;
      }
    }
  }

  const stones: Record<Player, number> = { 1: 0, 2: 0 };
  for (const v of eff) {
    if (v === 1) stones[1]++;
    else if (v === 2) stones[2]++;
  }

  return {
    blackScore: stones[1] + territory[1],
    whiteScore: stones[2] + territory[2] + state.komi,
    territory,
    stones,
    effectiveBoard: eff,
    territoryOwner,
  };
}
