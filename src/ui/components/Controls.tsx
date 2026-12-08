import { useRef } from 'react';
import { BOARD_SIZES } from '../../constants.js';
import type { useGame } from '../hooks/useGame.js';

type Game = ReturnType<typeof useGame>;

export function HeaderControls({ game }: { game: Game }) {
  const handicapSeq = game.settings.size >= 13 ? [2, 3, 4, 5, 6, 7, 8, 9] : [2, 3, 4, 5];

  return (
    <header>
      <h1>
        Go Randori
      </h1>
      <div className="size-select" id="sizeSelect">
        {BOARD_SIZES.map((n) => (
          <button
            key={n}
            data-n={n}
            className={game.settings.size === n ? 'active' : ''}
            onClick={() => game.setSize(n)}
          >
            {n}x{n}
          </button>
        ))}
      </div>
      <div className="settings-group">
        <label className="setting-label">
          Komi
          <input
            type="number"
            step={0.5}
            value={game.settings.komi}
            style={{ width: '68px' }} 
            onChange={(e) => {
              const v = parseFloat(e.target.value);
              if (!isNaN(v) && Math.abs(v * 2 - Math.round(v * 2)) < 0.000001) {
                game.setKomi(v);
              }
            }}
          />
        </label>
        <label className="setting-label">
          Handicap
          <select
            value={game.settings.handicap}
            onChange={(e) => game.setHandicap(parseInt(e.target.value, 10) || 0)}
          >
            <option value={0}>None</option>
            {handicapSeq.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
        <button
          className="zoom-btn"
          aria-label="Toggle sound"
          title="Toggle sound"
          style={{ fontSize: 15, opacity: game.settings.soundEnabled ? 1 : 0.5 }}
          onClick={game.toggleSound}
        >
          {game.settings.soundEnabled ? '🔊' : '🔇'}
        </button>
      </div>
    </header>
  );
}

export function GameControls({
  game,
  onFinishScoring,
}: {
  game: Game;
  onFinishScoring: () => void;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  function handleExport() {
    const sgf = game.exportSgf();
    const blob = new Blob([sgf], { type: 'application/x-go-sgf' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const date = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `baduk-${game.settings.size}x${game.settings.size}-${date}.sgf`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function handleImportChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = () => game.importSgf(String(reader.result));
      reader.readAsText(file);
    }
    e.target.value = '';
  }

  return (
    <>
      <div className="controls">
        {game.state.phase === 'play' ? (
          <>
            <button className="action" onClick={game.pass}>
              Pass
            </button>
            <button className="action" onClick={game.undo} disabled={!game.canUndo}>
              Undo
            </button>
            <button className="action" onClick={game.redo} disabled={!game.canRedo}>
              Redo
            </button>
            <button className="action" onClick={() => game.startNewGame()}>
              New game
            </button>
          </>
        ) : (
          <>
            <button className="action" onClick={game.resumePlay}>
              Resume play
            </button>
            <button className="action primary" onClick={onFinishScoring}>
              Finish scoring
            </button>
            <button className="action" onClick={() => game.startNewGame()}>
              New game
            </button>
          </>
        )}
      </div>
      <div className="controls">
        <button className="action" onClick={() => fileInputRef.current?.click()}>
          Import SGF
        </button>
        <button className="action" onClick={handleExport}>
          Export SGF
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".sgf,application/x-go-sgf"
          style={{ display: 'none' }}
          onChange={handleImportChange}
        />
      </div>
    </>
  );
}

export function StatusBar({ game }: { game: Game }) {
  const { state } = game;
  return (
    <div className="statusbar">
      <div className="turn-indicator">
        {state.phase === 'play' ? (
          <>
            <span className={`turn-dot ${state.turn === 1 ? 'b' : 'w'}`}></span>{' '}
            {state.turn === 1 ? 'Black' : 'White'} to move
          </>
        ) : (
          <span style={{ color: 'var(--gold-bright)', fontWeight: 600 }}> Tap stones to mark as dead</span>
        )}
      </div>
      <div className="stat-group">
        <span>
          Captures: B <b>{state.capturedBy[1]}</b> / W <b>{state.capturedBy[2]}</b>
        </span>
      </div>
    </div>
    
  );
}

export function MessageBar({ message }: { message: string }) {
  return <div className={'message' + (message ? ' warn' : '')}>{message}</div>;
}
