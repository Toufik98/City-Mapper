import { createFeatureSelector, createSelector } from '@ngrx/store';
import { Station } from '../../core/models/station.model';
import { groupStations } from '../../core/utils/station-group';
import { StationState, stationFeatureKey } from './station.reducer';

export const selectStationState = createFeatureSelector<StationState>(stationFeatureKey);

export const selectAllStations = createSelector(
  selectStationState,
  (state) => state.stations
);

export const selectStationError = createSelector(
  selectStationState,
  (state) => state.error
);

/** One entry per station, whatever its number of platforms. */
export const selectStationGroups = createSelector(selectAllStations, groupStations);

/** Finds the station a platform belongs to. */
export const selectStationByPlatform = createSelector(
  selectAllStations,
  selectStationGroups,
  (platforms, groups) => {
    const byName = new Map(groups.map((station) => [station.name, station]));
    return new Map(platforms.map((platform) => [platform.id, byName.get(platform.name)!]));
  }
);

/** A stretch of track of a line, whatever the direction of the trains. */
export interface Track {
  readonly lineId: string;
  readonly from: Station;
  readonly to: Station;
}

/** The network to draw: each stretch once, though the engine links the platforms of both directions. */
export const selectTracks = createSelector(
  selectStationState,
  selectStationByPlatform,
  ({ connections }, byPlatform): Track[] => {
    const tracks = new Map<string, Track>();
    for (const { fromId, toId, lineId } of connections) {
      const [from, to] = [byPlatform.get(fromId), byPlatform.get(toId)];
      if (!from || !to) continue;
      const key = [lineId, Math.min(from.id, to.id), Math.max(from.id, to.id)].join();
      if (!tracks.has(key)) tracks.set(key, { lineId, from, to });
    }
    return [...tracks.values()];
  }
);
