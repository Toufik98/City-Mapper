import { createReducer, on } from '@ngrx/store';
import { Station } from '../../core/models/station.model';
import { StationConnection } from '../../core/models/connection.model';
import { TripError } from '../../core/models/route.model';
import * as StationActions from './station.actions';

export const stationFeatureKey = 'station';

export interface StationState {
  /** One entry per platform, as sent by the API. */
  stations: Station[];
  connections: StationConnection[];
  loading: boolean;
  error: TripError | null;
}

export const initialStationState: StationState = {
  stations: [],
  connections: [],
  loading: false,
  error: null,
};

export const stationReducer = createReducer(
  initialStationState,

  on(StationActions.loadStations, (state) => ({
    ...state,
    loading: true,
    error: null,
  })),
  on(StationActions.loadStationsSuccess, (state, { stations }) => ({
    ...state,
    stations,
    loading: false,
  })),
  on(StationActions.loadStationsFailure, (state, { error }) => ({
    ...state,
    loading: false,
    error,
  })),
  on(StationActions.loadConnectionsSuccess, (state, { connections }) => ({
    ...state,
    connections,
  }))
);
