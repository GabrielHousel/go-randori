import type { GameState } from '../engine/types.js';
import type { History, LogEntry } from '../engine/history.js';

const STORAGE_KEY = 'baduk-autosave-v1';

export interface Settings {
  readonly size: number;
  readonly komi: number;
  readonly handicap: number;
  readonly soundEnabled: boolean;
}

interface SerializedGameState extends Omit<GameState, 'deadStones'> {
  deadStones: number[];
}

interface SerializedSave {
  readonly version: 1;
  readonly settings: Settings;
  readonly snapshots: SerializedGameState[];
  readonly log: ReadonlyArray<LogEntry>;
  readonly index: number;
}

function serializeState(s: GameState): SerializedGameState {
  return { ...s, deadStones: [...s.deadStones] };
}

function deserializeState(s: SerializedGameState): GameState {
  return { ...s, deadStones: new Set(s.deadStones) };
}

export function saveGame(history: History, settings: Settings): void {
  try {
    const payload: SerializedSave = {
      version: 1,
      settings,
      snapshots: history.snapshots.map(serializeState),
      log: history.log,
      index: history.index,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {}
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null;
}

function isSettings(v: unknown): v is Settings {
  return (
    isObject(v) &&
    typeof v.size === 'number' &&
    typeof v.komi === 'number' &&
    typeof v.handicap === 'number' &&
    typeof v.soundEnabled === 'boolean'
  );
}

function isSerializedState(v: unknown): v is SerializedGameState {
  return (
    isObject(v) &&
    typeof v.size === 'number' &&
    Array.isArray(v.board) &&
    v.board.length === v.size * v.size &&
    v.board.every((p) => p === 0 || p === 1 || p === 2) &&
    (v.turn === 1 || v.turn === 2) &&
    Array.isArray(v.deadStones) &&
    v.deadStones.every((n) => typeof n === 'number')
  );
}

function isSerializedSave(v: unknown): v is SerializedSave {
  return (
    isObject(v) &&
    v.version === 1 &&
    isSettings(v.settings) &&
    Array.isArray(v.snapshots) &&
    v.snapshots.length > 0 &&
    v.snapshots.every(isSerializedState) &&
    Array.isArray(v.log) &&
    v.log.length === v.snapshots.length &&
    typeof v.index === 'number' &&
    Number.isInteger(v.index) &&
    v.index >= 0 &&
    v.index < v.snapshots.length
  );
}

export function loadGame(): { history: History; settings: Settings } | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const payload: unknown = JSON.parse(raw);
    if (!isSerializedSave(payload)) return null;
    return {
      history: {
        snapshots: payload.snapshots.map(deserializeState),
        log: payload.log,
        index: payload.index,
      },
      settings: payload.settings,
    };
  } catch {
    return null;
  }
}

export function clearSavedGame(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}
