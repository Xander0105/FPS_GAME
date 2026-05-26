import { useEffect, useState } from "react";

export function useNow(intervalMs = 50) {
  const [now, setNow] = useState(() => performance.now() / 1000);

  useEffect(() => {
    const interval = window.setInterval(() => setNow(performance.now() / 1000), intervalMs);
    return () => window.clearInterval(interval);
  }, [intervalMs]);

  return now;
}
