import { RouteSegment } from './segment.model';

/**
 * Available pathfinding algorithms, named as in the API.
 */
export enum Algorithm {
  DIJKSTRA = 'dijkstra',
  A_STAR = 'a_star',
}

/**
 * Result of a route computation from the backend.
 */
export interface Route {
  readonly segments: RouteSegment[];
  readonly totalDurationSeconds: number;
  /** Changes of line between two trains. */
  readonly totalTransfers: number;
  /** Changes of direction on a same line, which also mean another train. */
  readonly totalReversals: number;
  readonly algorithm: string;
  readonly computationTimeMs: number;
}

/**
 * Why no journey can be shown. Each value has a message in the translation files.
 */
export type TripError =
  | 'NETWORK'
  | 'SERVER'
  | 'NO_ROUTE'
  | 'SAME_STATION'
  | 'UNKNOWN_DEPARTURE'
  | 'UNKNOWN_ARRIVAL'
  | 'UNKNOWN_BOTH';
