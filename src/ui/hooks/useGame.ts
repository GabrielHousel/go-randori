import { useCallback, useEffect, useRef, useState } from 'react';
import {
  isValidKomi,
  canRedo,
  canUndo,
  currentState,
  loadFromSgf,
  newGame as engineNewGame,
  playMove,
  playPass,
  redo as engineRedo,
  undo as engineUndo,
  type History,
} from '../../engine/history.js';
import { resumePlay as engineResumePlay, toggleDeadGroup } from '../../engine/board.js';
import { computeScore } from '../../engine/scoring.js';
import { encodeGame, parseSGF, type ParsedSgf } from '../../engine/sgf.js';
import type { Action } from '../../engine/types.js';
import { maxHandicapFor } from '../../engine/handicap.js';
import { loadGame, saveGame, type Settings } from '../persistence.js';
import {
  playCaptureSound,
  playChime,
  playIllegalSound,
  playPassSound,
  playStoneClick,
  setSoundEnabled,
} from '../../audio/sound.js';

const DEFAULT_SETTINGS: Settings = { size: 9, komi: 6.5, handicap: 0, soundEnabled: true };

function historyToActions(h: History): Action[] {
  return h.log.slice(1, h.index + 1).filter((e): e is Action => e.type !== 'root');
}

export function useGame() {
  const [initial] = useState(() => loadGame());
  const [settings, setSettings] = useState<Settings>(initial?.settings ?? DEFAULT_SETTINGS);
  const [history, setHistory] = useState<History>(
    initial?.history ??
      engineNewGame(DEFAULT_SETTINGS.size, DEFAULT_SETTINGS.komi, DEFAULT_SETTINGS.handicap),
  );
  const [message, setMessage] = useState('');
  const messageTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    setSoundEnabled(settings.soundEnabled);
  }, [settings.soundEnabled]);

  useEffect(() => {
    saveGame(history, settings);
  }, [history, settings]);

  const flash = useCallback((msg: string) => {
    setMessage(msg);
    if (messageTimer.current) window.clearTimeout(messageTimer.current);
    messageTimer.current = window.setTimeout(() => setMessage(''), 2200);
  }, []);

  const state = currentState(history);

  const place = useCallback(
    (x: number, y: number) => {
      const color = state.turn;
      const result = playMove(history, x, y);
      if (!result.ok) {
        flash(result.reason);
        playIllegalSound();
        return;
      }
      setHistory(result.history);
      setMessage('');
      result.captured < 1
        ? playStoneClick(color === 1 ? 0.95 : 1.08)
        : playCaptureSound(result.captured);
    },
    [history, state.turn, flash],
  );

  const pass = useCallback(() => {
    setHistory(playPass(history));
    setMessage('');
    playPassSound();
  }, [history]);

  const undo = useCallback(() => {
    setHistory(engineUndo(history));
    setMessage('');
  }, [history]);

  const redo = useCallback(() => {
    setHistory(engineRedo(history));
    setMessage('');
  }, [history]);

  const startNewGame = useCallback(
    (overrides?: Partial<Settings>) => {
      const next = { ...settings, ...overrides };
      // Handicap options depend on board size
      const clampedHandicap = next.handicap > maxHandicapFor(next.size) ? 0 : next.handicap;
      const finalSettings = { ...next, handicap: clampedHandicap };
      setSettings(finalSettings);
      setHistory(engineNewGame(finalSettings.size, finalSettings.komi, finalSettings.handicap));
      setMessage('');
    },
    [settings],
  );

  const resumePlay = useCallback(() => {
    setHistory((h) => {
      const snapshots = h.snapshots.slice();
      snapshots[h.index] = engineResumePlay(currentState(h));
      return { ...h, snapshots };
    });
  }, []);

  const toggleDead = useCallback((x: number, y: number) => {
    setHistory((h) => {
      const snapshots = h.snapshots.slice();
      snapshots[h.index] = toggleDeadGroup(currentState(h), x, y);
      return { ...h, snapshots };
    });
  }, []);

  const finishScoring = useCallback(() => {
    playChime();
  }, []);

  const setKomi = useCallback((v: number) => {
    if (!isValidKomi(v)) return;

    setSettings((s) => ({ ...s, komi: v }));

    setHistory((h) => ({
      ...h,
      snapshots: h.snapshots.map((s) => ({ ...s, komi: v })),
    }));
  }, []);

  const setHandicap = useCallback(
    (count: number) => {
      startNewGame({ handicap: count, komi: count > 0 ? 0.5 : 6.5 });
    },
    [startNewGame],
  );
  const setSize = useCallback((n: number) => startNewGame({ size: n }), [startNewGame]);
  const toggleSound = useCallback(
    () => setSettings((s) => ({ ...s, soundEnabled: !s.soundEnabled })),
    [],
  );

  const exportSgf = useCallback((): string => {
    return encodeGame(state, historyToActions(history));
  }, [state, history]);

  const importSgf = useCallback(
    (text: string) => {
      try {
        const parsed: ParsedSgf = parseSGF(text);
        const newHistory = loadFromSgf(parsed);
        const loadedState = currentState(newHistory);
        setHistory(newHistory);
        setSettings((s) => ({
          ...s,
          size: parsed.size,
          komi: loadedState.komi,
          handicap: loadedState.handicapPoints.length,
        }));
        flash('Game imported');
      } catch (err) {
        flash(
          'Could not read that SGF file: ' + (err instanceof Error ? err.message : String(err)),
        );
      }
    },
    [flash],
  );

  const score = state.phase === 'score' ? computeScore(state) : null;

  return {
    settings,
    state,
    history,
    message,
    score,
    canUndo: canUndo(history),
    canRedo: canRedo(history),
    place,
    pass,
    undo,
    redo,
    startNewGame,
    resumePlay,
    toggleDead,
    finishScoring,
    setKomi,
    setHandicap,
    setSize,
    toggleSound,
    exportSgf,
    importSgf,
  };
}
