import { createFeatureSelector, createSelector } from '@ngrx/store';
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

/** Track links within a line. The API also sends corridors between two lines. */
export const selectTracks = createSelector(selectStationState, ({ stations, connections }) => {
  const lineOf = new Map(stations.map((s) => [s.id, s.lineId]));
  return connections.filter((c) => lineOf.get(c.toId) === c.lineId);
});
