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

/** Track links between the platforms of a line. */
export const selectConnections = createSelector(selectStationState, (state) => state.connections);
