import { ConnectionType, RouteSegment, SegmentStation } from '../models/segment.model';

/** A stretch on one line, without leaving the train. */
export interface RideStep {
  readonly kind: 'ride';
  readonly lineId: string;
  /** Ends of the line ahead: several while a fork is still to come. */
  readonly directions: string[];
  readonly from: SegmentStation;
  readonly to: SegmentStation;
  /** Stops after boarding, the last one being where to get off. */
  readonly stops: SegmentStation[];
  readonly durationSeconds: number;
}

/** Going to the platform of another line, in the same station or on foot to another one. */
export interface ChangeStep {
  readonly kind: 'change';
  readonly from: SegmentStation;
  readonly to: SegmentStation;
  readonly durationSeconds: number;
  readonly onFoot: boolean;
}

/** Taking the same line the other way. The data give it no duration. */
export interface ReversalStep {
  readonly kind: 'reversal';
  readonly at: SegmentStation;
  /** The data do not say whether the train goes on by itself, as on the loop of line 7bis. */
  readonly mayStayOnBoard: boolean;
}

export type ItineraryStep = RideStep | ChangeStep | ReversalStep;

/** Turns the platform-to-platform hops of the engine into what a rider does. */
export function buildItinerary(segments: readonly RouteSegment[]): ItineraryStep[] {
  const steps: ItineraryStep[] = [];
  for (const { type, fromStation: from, toStation: to, durationSeconds, direction } of segments) {
    const last = steps.at(-1);
    if (type === ConnectionType.REVERSAL) {
      steps.push({ kind: 'reversal', at: to, mayStayOnBoard: to.lineId === '7B' });
    } else if (type === ConnectionType.RIDE) {
      const ride = last?.kind === 'ride' ? last : null;
      if (ride) steps.pop();
      steps.push({
        kind: 'ride',
        lineId: to.lineId,
        directions: direction,
        from: ride?.from ?? from,
        to,
        stops: [...(ride?.stops ?? []), to],
        durationSeconds: (ride?.durationSeconds ?? 0) + durationSeconds,
      });
    } else {
      const change = last?.kind === 'change' ? last : null;
      if (change) steps.pop();
      steps.push({
        kind: 'change',
        from: change?.from ?? from,
        to,
        durationSeconds: (change?.durationSeconds ?? 0) + durationSeconds,
        onFoot: type === ConnectionType.WALK || (change?.onFoot ?? false),
      });
    }
  }
  return steps;
}
