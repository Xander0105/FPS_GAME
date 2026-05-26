import { COLLIDERS, SITES } from "../game/map";
import { useGameStore } from "../game/store";

const width = 220;
const height = 190;

export function Minimap() {
  const player = useGameStore((state) => state.playerPosition);
  const enemies = useGameStore((state) => state.radarEnemies);
  const core = useGameStore((state) => state.core);
  const botsAlive = useGameStore((state) => state.botsAlive);
  const totalBots = useGameStore((state) => state.totalBots);

  const point = (x: number, z: number) => ({
    x: ((x + 32) / 64) * width,
    y: ((z + 29) / 58) * height,
  });
  const playerPoint = point(player.x, player.z);
  const heading = `rotate(${(-player.yaw * 180) / Math.PI} ${playerPoint.x} ${playerPoint.y})`;

  return (
    <div className="minimap">
      <div className="minimap-header">
        <span>RADAR</span>
        <strong>
          {botsAlive}/{totalBots}
        </strong>
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Arena minimap">
        <rect className="map-bg" x="0" y="0" width={width} height={height} rx="8" />
        {COLLIDERS.filter((collider) => collider.blocksMovement).map((collider) => {
          const topLeft = point(collider.minX, collider.minZ);
          const bottomRight = point(collider.maxX, collider.maxZ);
          return (
            <rect
              className={collider.kind === "cover" ? "map-cover" : "map-wall"}
              key={collider.id}
              x={topLeft.x}
              y={topLeft.y}
              width={bottomRight.x - topLeft.x}
              height={bottomRight.y - topLeft.y}
            />
          );
        })}
        {SITES.map((site) => {
          const sitePoint = point(site.position.x, site.position.z);
          return (
            <g key={site.id}>
              <circle className={`map-site site-${site.id.toLowerCase()}`} cx={sitePoint.x} cy={sitePoint.y} r="16" />
              <text x={sitePoint.x} y={sitePoint.y + 4} textAnchor="middle">
                {site.id}
              </text>
            </g>
          );
        })}
        {core.planted && core.position && (
          <circle className={core.hostile ? "map-core hostile" : "map-core"} cx={point(core.position.x, core.position.z).x} cy={point(core.position.x, core.position.z).y} r="5" />
        )}
        {enemies.map((enemy) => {
          if (enemy.dead) return null;
          if (!enemy.visible && !enemy.revealed) return null;
          const enemyPoint = point(enemy.x, enemy.z);
          return <circle className={enemy.visible ? "map-enemy visible" : "map-enemy revealed"} key={enemy.id} cx={enemyPoint.x} cy={enemyPoint.y} r="4" />;
        })}
        <polygon className="map-player" points={`${playerPoint.x},${playerPoint.y - 8} ${playerPoint.x - 6},${playerPoint.y + 7} ${playerPoint.x + 6},${playerPoint.y + 7}`} transform={heading} />
      </svg>
    </div>
  );
}
