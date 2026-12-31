import { createAction, props } from '@ngrx/store';
import { Station } from '../../core/models/station.model';
import { StationConnection } from '../../core/models/connection.model';
import { TripError } from '../../core/models/route.model';

// Load all stations
export const loadStations = createAction('[Station] Load Stations');
export const loadStationsSuccess = createAction(
  '[Station] Load Stations Success',
  props<{ stations: Station[] }>()
);
export const loadStationsFailure = createAction(
  '[Station] Load Stations Failure',
  props<{ error: TripError }>()
);

// Track links, loaded along with the stations. Journeys still work without them.
export const loadConnectionsSuccess = createAction(
  '[Station] Load Connections Success',
  props<{ connections: StationConnection[] }>()
);
