/** A platform whose shortest time from the departure the engine has settled. */
export interface ExploredPlatform {
  readonly platformId: number;
  /** The platform it was reached from; none for those of the departure station. */
  readonly fromId: number | null;
  readonly seconds: number;
}

/** What one algorithm did to find the journey, in order. */
export interface ExplorationRun {
  readonly algorithm: string;
  readonly visited: readonly ExploredPlatform[];
}

/** The same journey searched by Dijkstra, then by A*. */
export interface Exploration {
  readonly runs: readonly ExplorationRun[];
  readonly totalDurationSeconds: number;
  readonly networkPlatforms: number;
}
