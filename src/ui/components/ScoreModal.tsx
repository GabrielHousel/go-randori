import type { ScoreResult } from '../../engine/types.js';

interface ScoreModalProps {
  score: ScoreResult;
  komi: number;
  open: boolean;
  onClose: () => void;
  onNewGame: () => void;
}

export function ScoreModal({ score, komi, open, onClose, onNewGame }: ScoreModalProps) {
  if (!open) return null;
  const { blackScore, whiteScore, territory, stones } = score;
  const diff = Math.abs(blackScore - whiteScore);
  const winner = blackScore > whiteScore ? 'Black' : 'White';

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Final score">
      <div className="modal">
        <h2>Final score</h2>
        <div>
          <div className="score-row">
            <span>Black stones</span>
            <b>{stones[1]}</b>
          </div>
          <div className="score-row">
            <span>Black territory</span>
            <b>{territory[1]}</b>
          </div>
          <div className="score-row">
            <span>White stones</span>
            <b>{stones[2]}</b>
          </div>
          <div className="score-row">
            <span>White territory</span>
            <b>{territory[2]}</b>
          </div>
          <div className="score-row">
            <span>Komi</span>
            <b>{komi}</b>
          </div>
          <div className="score-total">
            <span>Black</span>
            <span>{blackScore}</span>
          </div>
          <div className="score-total"> 
            <span>White</span>
            <span>{whiteScore.toFixed(1)}</span>
          </div>
        </div>
        <div className="winner-line">
          {winner} wins by {diff.toFixed(1)}
        </div>
        <div className="modal-actions">
          <button className="action" onClick={onClose}>
            Close
          </button>
          <button className="action primary" onClick={onNewGame}>
            New game
          </button>
        </div>
      </div>
    </div>
  );
}
