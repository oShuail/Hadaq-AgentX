// Pictures of one wall zone of Qasr Salwa, taken from the live 3D map (owner: Omar). The Twin registers itself here,
// so React code outside the map (the agent chat's damage cards) can ask for a picture without holding the Twin.
export interface ZoneShotSource {
  snapshotZone(zoneId: string, color: string): Promise<string | null>;
}

let source: ZoneShotSource | null = null;

export const setZoneShotSource = (s: ZoneShotSource) => {
  source = s;
};

/** Forget a source that is going away (only if it is still the current one). */
export const clearZoneShotSource = (s: ZoneShotSource) => {
  if (source === s) source = null;
};

/** A JPEG data URL of the zone on the real model with the zone outlined in `color`, or null (no map, map hidden, model
 * never loaded). The picture waits for the model to load (a few seconds on a first visit); the caller shows its own
 * drawing meanwhile and keeps it on null. */
export function zoneShot(zoneId: string, color: string, timeoutMs = 90_000): Promise<string | null> {
  if (!source) return Promise.resolve(null);
  return Promise.race([source.snapshotZone(zoneId, color), new Promise<null>((r) => setTimeout(() => r(null), timeoutMs))]);
}
