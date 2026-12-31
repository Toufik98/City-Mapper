/**
 * Type of connection between two stations.
 */
export enum ConnectionType {
  RIDE = 'RIDE',
  /** To another line of the same station. */
  TRANSFER = 'TRANSFER',
  /** To another station, in the street or a corridor. */
  WALK = 'WALK',
  /** To a train of the same line going the other way. */
  REVERSAL = 'REVERSAL',
}

/** A platform, as the engine describes it inside a route. */
export interface SegmentStation {
  readonly id: number;
  readonly name: string;
  readonly lineId: string;
  readonly latitude: number;
  readonly longitude: number;
}

/**
 * A single hop of a computed route, between two consecutive platforms.
 */
export interface RouteSegment {
  readonly fromStation: SegmentStation;
  readonly toStation: SegmentStation;
  readonly durationSeconds: number;
  readonly type: ConnectionType;
  /** Ends of the line this ride leads to. Empty for anything but a ride. */
  readonly direction: string[];
}
