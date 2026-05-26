import { GameCanvas } from "./components/GameCanvas";
import { HUD } from "./components/HUD";
import { StartScreen } from "./components/StartScreen";
import { SettingsPanel } from "./components/SettingsPanel";
import { useGameStore } from "./game/store";

export default function App() {
  const started = useGameStore((state) => state.started);
  const settingsOpen = useGameStore((state) => state.settingsOpen);

  return (
    <main className="app-shell">
      <GameCanvas />
      <HUD />
      {!started && <StartScreen />}
      {settingsOpen && <SettingsPanel />}
    </main>
  );
}
