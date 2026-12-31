/**
 * Type of connection between two stations.
 */
export enum ConnectionType {
  RIDE = 'RIDE',
  TRANSFER = 'TRANSFER',
  WALK = 'WALK',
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
}
