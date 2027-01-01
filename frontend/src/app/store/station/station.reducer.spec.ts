import { stationReducer, initialStationState } from './station.reducer';
import * as StationActions from './station.actions';
import { Station } from '../../core/models/station.model';

describe('Station Reducer', () => {
  it('should return the initial state', () => {
    const result = stationReducer(undefined, { type: 'unknown' });
    expect(result).toEqual(initialStationState);
  });

  it('should set loading on loadStations', () => {
    const result = stationReducer(
      initialStationState,
      StationActions.loadStations()
    );
    expect(result.loading).toBe(true);
    expect(result.error).toBeNull();
  });

  it('should populate stations on loadStationsSuccess', () => {
    const stations: Station[] = [
      { id: 1, name: 'Châtelet', lineId: '1', lineName: 'Ligne 1', address: '', latitude: 0, longitude: 0, lines: ['1'] },
      { id: 2, name: 'Nation', lineId: '1', lineName: 'Ligne 1', address: '', latitude: 0, longitude: 0, lines: ['1'] },
    ];
    const result = stationReducer(
      { ...initialStationState, loading: true },
      StationActions.loadStationsSuccess({ stations })
    );
    expect(result.stations).toEqual(stations);
    expect(result.loading).toBe(false);
    expect(result.error).toBeNull();
  });

  it('should set error on loadStationsFailure', () => {
    const result = stationReducer(
      { ...initialStationState, loading: true },
      StationActions.loadStationsFailure({ error: 'NETWORK' })
    );
    expect(result.loading).toBe(false);
    expect(result.error).toBe('NETWORK');
  });

  it('should keep the track links', () => {
    const connections = [
      { fromId: 1, toId: 2, fromLat: 0, fromLon: 0, toLat: 0, toLon: 0, lineId: '1' },
    ];
    const result = stationReducer(
      initialStationState,
      StationActions.loadConnectionsSuccess({ connections })
    );
    expect(result.connections).toEqual(connections);
  });
});
