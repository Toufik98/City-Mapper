import { Station } from '../models/station.model';
import { compareLines } from './metro-line';

/**
 * Turns platforms into stations: one entry per name, as the engine groups them.
 * The smallest platform id stands for the station, so a journey always has the same URL.
 */
export function groupStations(platforms: Station[]): Station[] {
  const byName = new Map<string, Station[]>();
  for (const platform of platforms) {
    byName.set(platform.name, [...(byName.get(platform.name) ?? []), platform]);
  }

  return [...byName.values()].map((group) => {
    const first = group.reduce((a, b) => (b.id < a.id ? b : a));
    const placed = group.filter((p) => p.latitude !== null && p.longitude !== null);
    const mean = (pick: (p: Station) => number) =>
      placed.length ? placed.reduce((sum, p) => sum + pick(p), 0) / placed.length : null;
    return {
      ...first,
      lines: [...new Set(group.flatMap((p) => p.lines))].sort(compareLines),
      latitude: mean((p) => p.latitude!),
      longitude: mean((p) => p.longitude!),
    };
  });
}
