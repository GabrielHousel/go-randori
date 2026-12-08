import type { Action, GameState, Player } from './types.js';

export function sgfLetter(v: number): string {
  return String.fromCharCode(97 + v); // 0 -> 'a', 25 -> 'z'
}

export function sgfCoordOf(x: number, y: number): string {
  return sgfLetter(x) + sgfLetter(y);
}

export function coordFromSgf(v: string): { x: number; y: number } {
  return { x: v.charCodeAt(0) - 97, y: v.charCodeAt(1) - 97 };
}

type SgfPropertyMap = Record<string, string[]>;

function buildSgfProperties(nodeText: string): SgfPropertyMap {
  const map: SgfPropertyMap = {};
  const re = /([A-Za-z]+)((?:\[[^\]]*\])+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(nodeText))) {
    const key = m[1].toUpperCase();
    const values = [...m[2].matchAll(/\[([^\]]*)\]/g)].map((v) => v[1]);
    map[key] = values;
  }
  return map;
}

export interface ParsedSetupStone {
  readonly color: Player;
  readonly x: number;
  readonly y: number;
}

export interface ParsedSgf {
  readonly size: number;
  readonly setup: ReadonlyArray<ParsedSetupStone>;
  readonly moves: ReadonlyArray<Action>;
  readonly komi: number | null;
  readonly handicapCount: number | null;
}

export function parseSGF(text: string): ParsedSgf {
  const inner = text
    .replace(/^\uFEFF/, '')
    .trim()
    .replace(/^\(/, '')
    .replace(/\)\s*$/, '');
  const nodeTexts = inner
    .split(';')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  if (nodeTexts.length === 0) throw new Error('The file has no game data.');

  const root = buildSgfProperties(nodeTexts[0]);
  const size = root.SZ ? parseInt(root.SZ[0], 10) : 19;
  if (!size || size < 2 || size > 25) throw new Error('Unsupported board size.');

  const setup: ParsedSetupStone[] = [];
  if (root.AB)
    for (const v of root.AB) {
      const c = coordFromSgf(v);
      setup.push({ color: 1, x: c.x, y: c.y });
    }
  if (root.AW)
    for (const v of root.AW) {
      const c = coordFromSgf(v);
      setup.push({ color: 2, x: c.x, y: c.y });
    }

  const komiParsed = root.KM ? parseFloat(root.KM[0]) : null;
  const handicapParsed = root.HA ? parseInt(root.HA[0], 10) : null;

  const moves: Action[] = [];
  for (let i = 1; i < nodeTexts.length; i++) {
    const p = buildSgfProperties(nodeTexts[i]);
    if (p.B) {
      const v = p.B[0];
      moves.push(
        v === '' ? { type: 'pass', color: 1 } : { type: 'move', color: 1, ...coordFromSgf(v) },
      );
    } else if (p.W) {
      const v = p.W[0];
      moves.push(
        v === '' ? { type: 'pass', color: 2 } : { type: 'move', color: 2, ...coordFromSgf(v) },
      );
    }
  }

  return {
    size,
    setup,
    moves,
    komi: komiParsed !== null && !isNaN(komiParsed) ? komiParsed : null,
    handicapCount: handicapParsed !== null && !isNaN(handicapParsed) ? handicapParsed : null,
  };
}

export function encodeGame(state: GameState, actions: ReadonlyArray<Action>): string {
  let sgf = `(;GM[1]FF[4]CA[UTF-8]AP[Baduk:1]SZ[${state.size}]KM[${state.komi}]`;
  if (state.handicapPoints.length > 0) {
    sgf += `HA[${state.handicapPoints.length}]`;
    sgf += 'AB' + state.handicapPoints.map(([x, y]) => `[${sgfCoordOf(x, y)}]`).join('');
  }
  for (const action of actions) {
    const tag = action.color === 1 ? 'B' : 'W';
    if (action.type === 'pass') sgf += `;${tag}[]`;
    else sgf += `;${tag}[${sgfCoordOf(action.x, action.y)}]`;
  }
  sgf += ')';
  return sgf;
}
