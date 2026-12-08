/**
 * Handicap stone placement
 *
 * Points are identified by role (corner/side/center) so this works correctly regardless of board size.
 */

export interface StarOffsets {
  readonly edge: number;
  readonly mid: number;
}

export function handicapStarOffsets(n: number): StarOffsets {
  if (n >= 19) return { edge: 3, mid: 9 };
  if (n >= 13) return { edge: 3, mid: 6 };
  return { edge: 2, mid: 4 };
}

export interface ClassicHandicapPoints {
  readonly corners: {
    readonly TL: readonly [number, number];
    readonly TR: readonly [number, number];
    readonly BL: readonly [number, number];
    readonly BR: readonly [number, number];
  };
  readonly sides: {
    readonly top: readonly [number, number];
    readonly bottom: readonly [number, number];
    readonly left: readonly [number, number];
    readonly right: readonly [number, number];
  };
  readonly center: readonly [number, number];
}

export function classicHandicapPoints(n: number): ClassicHandicapPoints {
  const { edge, mid } = handicapStarOffsets(n);
  const far = n - 1 - edge;
  return {
    corners: { TL: [edge, edge], TR: [far, edge], BL: [edge, far], BR: [far, far] },
    sides: { top: [mid, edge], bottom: [mid, far], left: [edge, mid], right: [far, mid] },
    center: [mid, mid],
  };
}

// 9x9 has no side star points, so it caps at 4 corners + center.
export function maxHandicapFor(n: number): number {
  return n >= 13 ? 9 : 5;
}

export function getHandicapPoints(n: number, count: number): Array<readonly [number, number]> {
  if (count < 2) return [];
  const { corners, sides, center } = classicHandicapPoints(n);
  const base = [corners.TR, corners.BL, corners.TL, corners.BR, center];
  if (count <= 5 || n < 13) return base.slice(0, Math.min(count, maxHandicapFor(n)));
  if (count === 6) return [corners.TR, corners.BL, corners.TL, corners.BR, sides.left, sides.right];
  if (count === 7)
    return [corners.TR, corners.BL, corners.TL, corners.BR, sides.left, sides.right, center];
  if (count === 8) {
    return [
      corners.TR,
      corners.BL,
      corners.TL,
      corners.BR,
      sides.left,
      sides.right,
      sides.top,
      sides.bottom,
    ];
  }
  return [
    corners.TR,
    corners.BL,
    corners.TL,
    corners.BR,
    sides.left,
    sides.right,
    sides.top,
    sides.bottom,
    center,
  ]; // 9
}
