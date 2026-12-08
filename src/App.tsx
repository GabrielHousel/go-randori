import { useState } from 'react';
import { useGame } from './ui/hooks/useGame.js';
import { Board } from './ui/components/Board.js';
import { HeaderControls, GameControls, StatusBar, MessageBar } from './ui/components/Controls.js';
import { ScoreModal } from './ui/components/ScoreModal.js';

export default function App() {
  const game = useGame();
  const [modalOpen, setModalOpen] = useState(false);

  function handleFinishScoring() {
    game.finishScoring();
    setModalOpen(true);
  }

  function handleNewGameFromModal() {
    setModalOpen(false);
    game.startNewGame();
  }

  return (
    <div id="app">
      <HeaderControls game={game} />
      <StatusBar game={game} />
      <Board
        state={game.state}
        score={game.score}
        onPlace={game.place}
        onToggleDead={game.toggleDead}
      />
      <MessageBar message={game.message} />
      <GameControls game={game} onFinishScoring={handleFinishScoring} />

      {game.score && (
        <ScoreModal
          score={game.score}
          komi={game.settings.komi}
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          onNewGame={handleNewGameFromModal}
        />
      )}
    </div>
  );
}
