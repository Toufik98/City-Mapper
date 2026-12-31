import { StationConnection } from '../models/connection.model';
import { RouteSegment, SegmentStation } from '../models/segment.model';

/** A stretch on one line, without leaving the train. */
export interface RideStep {
  readonly kind: 'ride';
  readonly lineId: string;
  /** Ends of the line ahead. Several while a fork is still to come, none when unknown. */
  readonly directions: string[];
  readonly from: SegmentStation;
  readonly to: SegmentStation;
  /** Stops after boarding, the last one being where to get off. */
  readonly stops: SegmentStation[];
  readonly durationSeconds: number;
}

/** Going from one platform to another. */
export interface ChangeStep {
  readonly kind: 'change';
  readonly from: SegmentStation;
  readonly to: SegmentStation;
  readonly durationSeconds: number;
  readonly sameLine: boolean;
  /** The next platform belongs to another station. */
  readonly onFoot: boolean;
}

export type ItineraryStep = RideStep | ChangeStep;

/**
 * Turns the platform-to-platform hops of the engine into what a rider does.
 * @param edges - Track links between platforms of a same line.
 * @param names - Station name by platform id.
 */
export function buildItinerary(
  segments: readonly RouteSegment[],
  edges: readonly StationConnection[],
  names: ReadonlyMap<number, string>,
): ItineraryStep[] {
  const next = new Map<number, number[]>();
  for (const { fromId, toId } of edges) {
    next.set(fromId, [...(next.get(fromId) ?? []), toId]);
  }

  const steps: ItineraryStep[] = [];
  for (const { fromStation: from, toStation: to, durationSeconds } of segments) {
    const last = steps.at(-1);
    // The engine types the corridor between two stations "RIDE": only the line tells them apart.
    if (from.lineId === to.lineId && from.name !== to.name) {
      const ride = last?.kind === 'ride' ? last : null;
      if (ride) steps.pop();
      steps.push({
        kind: 'ride',
        lineId: to.lineId,
        directions: lineEnds(to.id, next, names),
        from: ride?.from ?? from,
        to,
        stops: [...(ride?.stops ?? []), to],
        durationSeconds: (ride?.durationSeconds ?? 0) + durationSeconds,
      });
    } else {
      const change = last?.kind === 'change' ? last : null;
      if (change) steps.pop();
      const start = change?.from ?? from;
      steps.push({
        kind: 'change',
        from: start,
        to,
        durationSeconds: (change?.durationSeconds ?? 0) + durationSeconds,
        sameLine: start.lineId === to.lineId,
        onFoot: start.name !== to.name,
      });
    }
  }
  return steps;
}

export function rideCount(steps: readonly ItineraryStep[]): number {
  return steps.filter((step) => step.kind === 'ride').length;
}

/** Follows the track from a platform and returns the stations where it ends. */
function lineEnds(
  platformId: number,
  next: ReadonlyMap<number, number[]>,
  names: ReadonlyMap<number, string>,
): string[] {
  if (next.size === 0) return [];
  const seen = new Set([platformId]);
  const ends = new Set<string>();
  // A Set visits the items added while it is being walked.
  for (const id of seen) {
    const ahead = next.get(id) ?? [];
    const name = names.get(id);
    if (ahead.length === 0 && name) ends.add(name);
    ahead.forEach((other) => seen.add(other));
  }
  return [...ends];
}
