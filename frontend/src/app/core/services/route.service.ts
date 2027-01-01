import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { ApiService } from './api.service';
import { Exploration } from '../models/exploration.model';
import { Algorithm, Route } from '../models/route.model';
import { ConnectionType, SegmentStation } from '../models/segment.model';

interface ApiStation {
  id: number;
  name: string;
  line_id: string;
  latitude: number;
  longitude: number;
}

interface RouteApiResponse {
  segments: {
    from_station: ApiStation;
    to_station: ApiStation;
    duration_seconds: number;
    type: ConnectionType;
    direction?: string[];
  }[];
  total_duration_seconds: number;
  total_transfers: number;
  total_reversals: number;
  algorithm: string;
  computation_time_ms: number;
}

interface ExplorationApiResponse {
  total_duration_seconds: number;
  network: { platforms: number };
  runs: { algorithm: string; visited: [id: number, fromId: number, seconds: number][] }[];
}

/**
 * Service for route computation API calls.
 */
@Injectable({ providedIn: 'root' })
export class RouteService {
  private readonly api = inject(ApiService);

  /**
   * Compute the optimal route between two stations, each given by any of its platforms.
   */
  computeRoute(fromId: number, toId: number, algorithm: Algorithm): Observable<Route> {
    return this.api
      .post<RouteApiResponse>('/api/route', { from_id: fromId, to_id: toId, algorithm })
      .pipe(
        map((response) => ({
          segments: response.segments.map((s) => ({
            fromStation: this.mapStation(s.from_station),
            toStation: this.mapStation(s.to_station),
            durationSeconds: s.duration_seconds,
            type: s.type,
            direction: s.direction ?? [],
          })),
          totalDurationSeconds: response.total_duration_seconds,
          totalTransfers: response.total_transfers,
          totalReversals: response.total_reversals,
          algorithm: response.algorithm,
          computationTimeMs: response.computation_time_ms,
        })),
      );
  }

  /** Has the engine search the journey with each algorithm, and tell what it explored. */
  explore(fromId: number, toId: number): Observable<Exploration> {
    return this.api
      .get<ExplorationApiResponse>('/api/route/exploration', { from_id: fromId, to_id: toId })
      .pipe(
        map((response) => ({
          runs: response.runs.map(({ algorithm, visited }) => ({
            algorithm,
            visited: visited.map(([platformId, from, seconds]) => ({ platformId, fromId: from || null, seconds })),
          })),
          totalDurationSeconds: response.total_duration_seconds,
          networkPlatforms: response.network.platforms,
        })),
      );
  }

  private mapStation(s: ApiStation): SegmentStation {
    return { id: s.id, name: s.name, lineId: s.line_id, latitude: s.latitude, longitude: s.longitude };
  }
}
