import { useGameStore } from "../game/store";

export function StartScreen() {
  const startGame = useGameStore((state) => state.startGame);
  const setSettingsOpen = useGameStore((state) => state.setSettingsOpen);

  const start = () => {
    startGame();
    const canvas = document.querySelector(".game-canvas") as HTMLCanvasElement | null;
    if (!canvas) return;
    try {
      const lockRequest = canvas.requestPointerLock();
      if (lockRequest instanceof Promise) void lockRequest.catch(() => undefined);
    } catch {
      // Browsers can reject pointer lock from embedded or automated contexts.
    }
  };

  return (
    <section className="start-screen">
      <div className="start-copy">
        <span className="eyebrow">Tactical training prototype</span>
        <h1>Corebreak</h1>
        <p>Plant or defuse the core, clear a five-bot squad, and rotate through attacker and defender rounds in a procedural sci-fi arena.</p>
        <div className="start-actions">
          <button type="button" className="primary-action" onClick={start}>
            Begin Round
          </button>
          <button type="button" className="ghost-action" onClick={() => setSettingsOpen(true)}>
            Settings
          </button>
        </div>
      </div>
      <div className="control-grid" aria-label="Core controls">
        <span>WASD</span>
        <span>Mouse</span>
        <span>Fire</span>
        <span>R</span>
        <span>1 2 3</span>
        <span>E Q X C</span>
        <span>Shift</span>
        <span>Space</span>
        <span>F</span>
      </div>
    </section>
  );
}
