import { routeReducer, initialRouteState, RouteState } from './route.reducer';
import * as RouteActions from './route.actions';
import { Algorithm } from '../../core/models/route.model';

const mockStation = (id: number, name: string) => ({
  id,
  name,
  lineId: '1',
  lineName: 'Ligne 1',
  address: '',
  lines: ['1'],
  latitude: 48.8566,
  longitude: 2.3522,
});

const mockRoute = {
  segments: [],
  totalDurationSeconds: 600,
  totalTransfers: 1,
  totalReversals: 0,
  algorithm: 'A*',
  computationTimeMs: 5,
};

const opened = RouteActions.openRoute({ fromId: 1, toId: 2, algorithm: Algorithm.DIJKSTRA });

describe('Route Reducer', () => {
  it('should return the initial state', () => {
    const result = routeReducer(undefined, { type: 'unknown' });
    expect(result).toEqual(initialRouteState);
  });

  it('should set departure and drop the route it no longer matches', () => {
    const station = mockStation(1, 'Châtelet');
    const result = routeReducer(
      { ...initialRouteState, currentRoute: mockRoute },
      RouteActions.setDeparture({ station })
    );
    expect(result.departure).toEqual(station);
    expect(result.currentRoute).toBeNull();
  });

  it('should set arrival on setArrival', () => {
    const station = mockStation(2, 'Nation');
    const result = routeReducer(
      initialRouteState,
      RouteActions.setArrival({ station })
    );
    expect(result.arrival).toEqual(station);
  });

  it('should clear a station', () => {
    const state: RouteState = {
      ...initialRouteState,
      departure: mockStation(1, 'Châtelet'),
      arrival: mockStation(2, 'Nation'),
    };
    expect(routeReducer(state, RouteActions.setDeparture({ station: null })).departure).toBeNull();
    expect(routeReducer(state, RouteActions.setArrival({ station: null })).arrival).toBeNull();
  });

  it('should swap departure and arrival', () => {
    const dep = mockStation(1, 'Châtelet');
    const arr = mockStation(2, 'Nation');
    const state: RouteState = {
      ...initialRouteState,
      departure: dep,
      arrival: arr,
    };
    const result = routeReducer(state, RouteActions.swapStations());
    expect(result.departure).toEqual(arr);
    expect(result.arrival).toEqual(dep);
  });

  it('should set algorithm', () => {
    const result = routeReducer(
      initialRouteState,
      RouteActions.setAlgorithm({ algorithm: Algorithm.DIJKSTRA })
    );
    expect(result.algorithm).toBe(Algorithm.DIJKSTRA);
  });

  it('should wait on openRoute, with the algorithm of the link', () => {
    const result = routeReducer({ ...initialRouteState, currentRoute: mockRoute, error: 'SERVER' }, opened);
    expect(result).toMatchObject({ loading: true, error: null, currentRoute: null, algorithm: Algorithm.DIJKSTRA });
  });

  it('should set route on openRouteSuccess', () => {
    const result = routeReducer(
      { ...initialRouteState, loading: true },
      RouteActions.openRouteSuccess({ route: mockRoute })
    );
    expect(result.currentRoute).toEqual(mockRoute);
    expect(result.loading).toBe(false);
  });

  it('should set error on openRouteFailure', () => {
    const result = routeReducer(
      { ...initialRouteState, loading: true },
      RouteActions.openRouteFailure({ error: 'NO_ROUTE' })
    );
    expect(result.error).toBe('NO_ROUTE');
    expect(result.loading).toBe(false);
  });

  it('should clear route on clearRoute, even a pending one', () => {
    const state: RouteState = {
      ...initialRouteState,
      currentRoute: mockRoute,
      loading: true,
    };
    const result = routeReducer(state, RouteActions.clearRoute());
    expect(result.currentRoute).toBeNull();
    expect(result.loading).toBe(false);
  });
});
