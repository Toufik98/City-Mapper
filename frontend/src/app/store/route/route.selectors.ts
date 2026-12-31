import { createFeatureSelector, createSelector } from '@ngrx/store';
import { buildItinerary } from '../../core/utils/itinerary';
import { selectAllStations, selectTracks } from '../station/station.selectors';
import { RouteState, routeFeatureKey } from './route.reducer';

export const selectRouteState = createFeatureSelector<RouteState>(routeFeatureKey);

export const selectDeparture = createSelector(
  selectRouteState,
  (state) => state.departure
);

export const selectArrival = createSelector(
  selectRouteState,
  (state) => state.arrival
);

export const selectAlgorithm = createSelector(
  selectRouteState,
  (state) => state.algorithm
);

export const selectCurrentRoute = createSelector(
  selectRouteState,
  (state) => state.currentRoute
);

/** The journey as a rider lives it: one step per line, and the changes in between. */
export const selectItinerary = createSelector(
  selectCurrentRoute,
  selectTracks,
  selectAllStations,
  (route, tracks, stations) =>
    route ? buildItinerary(route.segments, tracks, new Map(stations.map((s) => [s.id, s.name]))) : []
);

export const selectRouteLoading = createSelector(
  selectRouteState,
  (state) => state.loading
);

export const selectRouteError = createSelector(
  selectRouteState,
  (state) => state.error
);

export const selectHasValidSelection = createSelector(
  selectDeparture,
  selectArrival,
  (departure, arrival) => departure !== null && arrival !== null
);
