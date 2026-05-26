import { useGameStore } from "../game/store";
import type { GraphicsQuality } from "../types/game";

export function SettingsPanel() {
  const sensitivity = useGameStore((state) => state.sensitivity);
  const graphicsQuality = useGameStore((state) => state.graphicsQuality);
  const setSensitivity = useGameStore((state) => state.setSensitivity);
  const setGraphicsQuality = useGameStore((state) => state.setGraphicsQuality);
  const setSettingsOpen = useGameStore((state) => state.setSettingsOpen);

  const qualityButton = (quality: GraphicsQuality, label: string) => (
    <button className={graphicsQuality === quality ? "selected" : ""} type="button" onClick={() => setGraphicsQuality(quality)}>
      {label}
    </button>
  );

  return (
    <aside className="settings-panel" role="dialog" aria-modal="true" aria-label="Settings">
      <div className="settings-card">
        <div className="settings-head">
          <h2>Settings</h2>
          <button type="button" onClick={() => setSettingsOpen(false)} aria-label="Close settings">
            x
          </button>
        </div>
        <label className="range-control">
          <span>Mouse sensitivity</span>
          <input min="0.35" max="2.2" step="0.05" value={sensitivity} type="range" onChange={(event) => setSensitivity(Number(event.target.value))} />
          <strong>{sensitivity.toFixed(2)}</strong>
        </label>
        <div className="segmented-control">
          <span>Graphics</span>
          <div>
            {qualityButton("high", "High")}
            {qualityButton("low", "Low")}
          </div>
        </div>
      </div>
    </aside>
  );
}
