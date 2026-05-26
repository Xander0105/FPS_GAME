import type { CSSProperties } from "react";
import { formatTimer } from "../game/math";
import { useGameStore } from "../game/store";
import { useNow } from "../hooks/useNow";
import { Minimap } from "./Minimap";

export function HUD() {
  const started = useGameStore((state) => state.started);
  const health = useGameStore((state) => state.health);
  const armor = useGameStore((state) => state.armor);
  const weapon = useGameStore((state) => state.weapon);
  const abilities = useGameStore((state) => state.abilities);
  const timer = useGameStore((state) => state.timer);
  const roundNumber = useGameStore((state) => state.roundNumber);
  const playerSide = useGameStore((state) => state.playerSide);
  const phase = useGameStore((state) => state.phase);
  const attackerScore = useGameStore((state) => state.attackerScore);
  const defenderScore = useGameStore((state) => state.defenderScore);
  const roundMessage = useGameStore((state) => state.roundMessage);
  const interactionLabel = useGameStore((state) => state.interactionLabel);
  const interactionProgress = useGameStore((state) => state.interactionProgress);
  const crosshairBloom = useGameStore((state) => state.crosshairBloom);
  const hitMarkerUntil = useGameStore((state) => state.hitMarkerUntil);
  const headshotMarkerUntil = useGameStore((state) => state.headshotMarkerUntil);
  const killFeed = useGameStore((state) => state.killFeed);
  const setSettingsOpen = useGameStore((state) => state.setSettingsOpen);
  const now = useNow(50);

  const hitActive = now < hitMarkerUntil;
  const headActive = now < headshotMarkerUntil;
  const spread = 8 + crosshairBloom * 240;

  return (
    <div className={`hud ${started ? "is-active" : ""}`}>
      {started && (
        <>
          <div className="top-bar">
            <div className="score-block">
              <span className="score-label">ATK</span>
              <strong>{attackerScore}</strong>
            </div>
            <div className="round-clock">
              <span>R{roundNumber}</span>
              <strong>{formatTimer(timer)}</strong>
              <span>{playerSide.toUpperCase()}</span>
            </div>
            <div className="score-block defender">
              <strong>{defenderScore}</strong>
              <span className="score-label">DEF</span>
            </div>
          </div>

          <button className="settings-button" type="button" onClick={() => setSettingsOpen(true)} aria-label="Open settings">
            SET
          </button>

          <div className="kill-feed">
            {killFeed.map((item) => (
              <div className={`feed-item ${item.tone}`} key={item.id}>
                {item.text}
              </div>
            ))}
          </div>

          <Minimap />

          <div className="crosshair" style={{ "--spread": `${spread}px` } as CSSProperties}>
            <i className="crosshair-line top" />
            <i className="crosshair-line right" />
            <i className="crosshair-line bottom" />
            <i className="crosshair-line left" />
            {hitActive && <span className={`hit-marker ${headActive ? "headshot" : ""}`} />}
          </div>

          <div className="bottom-left">
            <div className="stat-row">
              <span>HP</span>
              <div className="bar">
                <i style={{ width: `${health}%` }} />
              </div>
              <strong>{Math.ceil(health)}</strong>
            </div>
            <div className="stat-row armor">
              <span>AR</span>
              <div className="bar">
                <i style={{ width: `${armor * 2}%` }} />
              </div>
              <strong>{Math.ceil(armor)}</strong>
            </div>
          </div>

          <div className="bottom-center">
            <div className="abilities">
              {abilities.map((ability) => {
                const remaining = Math.max(0, ability.readyAt - now);
                const progress = remaining > 0 ? remaining / ability.cooldown : 0;
                return (
                  <div className={`ability ${remaining > 0 ? "cooling" : ""}`} key={ability.id}>
                    <span className="ability-key">{ability.key}</span>
                    <strong>{ability.label}</strong>
                    <i style={{ transform: `scaleY(${progress})` }} />
                    {remaining > 0 && <em>{Math.ceil(remaining)}</em>}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bottom-right">
            <span className="weapon-name">{weapon.name}</span>
            <div className="ammo">
              <strong>{weapon.ammo}</strong>
              <span>/{weapon.magSize}</span>
              <small>{weapon.reserve}</small>
            </div>
            {weapon.reloading && <div className="reload-pill">Reloading</div>}
          </div>

          {interactionLabel && (
            <div className="interaction">
              <span>{interactionLabel}</span>
              <div>
                <i style={{ width: `${Math.min(1, interactionProgress) * 100}%` }} />
              </div>
            </div>
          )}

          {(phase === "buy" || phase === "roundEnd" || phase === "gameOver") && (
            <div className={`round-banner ${phase}`}>
              <strong>{phase === "gameOver" ? roundMessage : roundMessage || "Round starting"}</strong>
              {phase === "roundEnd" && <span>Next round loading</span>}
              {phase === "gameOver" && <span>Press N to restart match</span>}
            </div>
          )}
        </>
      )}
    </div>
  );
}
