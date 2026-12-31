import { createAction, props } from '@ngrx/store';
import { Station } from '../../core/models/station.model';
import { Algorithm, Route, TripError } from '../../core/models/route.model';

// Set departure / arrival
export const setDeparture = createAction(
  '[Route] Set Departure',
  props<{ station: Station | null }>()
);
export const setArrival = createAction(
  '[Route] Set Arrival',
  props<{ station: Station | null }>()
);

// Swap stations
export const swapStations = createAction('[Route] Swap Stations');

// Set algorithm
export const setAlgorithm = createAction(
  '[Route] Set Algorithm',
  props<{ algorithm: Algorithm }>()
);

// Show the journey named by the URL
export const openRoute = createAction(
  '[Route] Open Route',
  props<{ fromId: number; toId: number; algorithm: Algorithm }>()
);
export const openRouteSuccess = createAction(
  '[Route] Open Route Success',
  props<{ route: Route }>()
);
export const openRouteFailure = createAction(
  '[Route] Open Route Failure',
  props<{ error: TripError }>()
);

// Clear route
export const clearRoute = createAction('[Route] Clear Route');
