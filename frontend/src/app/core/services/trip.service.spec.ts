import { APP_BASE_HREF, Location } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { provideEffects } from '@ngrx/effects';
import { Store, provideStore } from '@ngrx/store';
import { loadStations } from '../../store/station/station.actions';
import { StationEffects } from '../../store/station/station.effects';
import { stationFeatureKey, stationReducer } from '../../store/station/station.reducer';
import { RouteEffects } from '../../store/route/route.effects';
import { routeFeatureKey, routeReducer } from '../../store/route/route.reducer';
import { selectRouteState } from '../../store/route/route.selectors';
import { Algorithm } from '../models/route.model';
import { TripService } from './trip.service';

const platform = (id: number, name: string, line_id: string) => ({
  id, name, line_id, line_name: '', address: '', latitude: 48.8, longitude: 2.3,
});
// Châtelet and Nation both have several platforms.
const STATIONS = [platform(10, 'Châtelet', '1'), platform(11, 'Châtelet', '4'), platform(20, 'Nation', '1'), platform(21, 'Nation', '9'), platform(30, 'Bastille', '1')];

describe('TripService', () => {
  let trip: TripService;
  let http: HttpTestingController;
  let router: Router;
  let store: Store;
  const state = () => store.selectSignal(selectRouteState)();

  const loadNetwork = () => {
    store.dispatch(loadStations());
    http.expectOne((r) => r.url.endsWith('/api/stations')).flush({ stations: STATIONS });
    http.expectOne((r) => r.url.endsWith('/api/connections')).flush({ connections: [] });
  };
  const answerRoute = (from_id: number, to_id: number, seconds = 600) => {
    const request = http.expectOne((r) => r.url.endsWith('/api/route'));
    expect(request.request.body).toMatchObject({ from_id, to_id });
    request.flush({ segments: [], total_duration_seconds: seconds, algorithm: 'A*', computation_time_ms: 1 });
    return request.request.body;
  };

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: '', pathMatch: 'full', children: [] }, { path: 'route/:fromId/:toId', children: [] }]),
        provideStore({ [stationFeatureKey]: stationReducer, [routeFeatureKey]: routeReducer }),
        provideEffects([StationEffects, RouteEffects]),
        { provide: APP_BASE_HREF, useValue: '/projects/city-mapper/' },
      ],
    });
    trip = TestBed.inject(TripService);
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    store = TestBed.inject(Store);
    trip.init();
  });

  it('shows the journey of a shared link, even when the stations load after it', async () => {
    await router.navigateByUrl('/route/11/21');
    expect(state().loading).toBe(true);
    loadNetwork();
    answerRoute(11, 21, 778);
    expect(state()).toMatchObject({
      departure: { name: 'Châtelet', lines: ['1', '4'] },
      arrival: { name: 'Nation' },
      currentRoute: { totalDurationSeconds: 778 },
      loading: false,
    });
  });

  it('shares an address that keeps the path the application is served under', async () => {
    loadNetwork();
    await router.navigateByUrl('/route/10/20');
    answerRoute(10, 20);
    const prepared = TestBed.inject(Location).prepareExternalUrl('/route/10/20');
    expect(trip.shareUrl()).toBe(document.location.origin + prepared);
    expect(trip.shareUrl()).toContain('/projects/city-mapper/route/10/20');
  });

  it('keeps the algorithm in the link: two shortest journeys may differ', async () => {
    loadNetwork();
    await router.navigateByUrl('/route/10/20');
    answerRoute(10, 20);
    trip.setAlgorithm(Algorithm.DIJKSTRA);
    await vi.waitFor(() => expect(answerRoute(10, 20).algorithm).toBe('dijkstra'));
    expect(router.url).toBe('/route/10/20?algo=dijkstra');
  });

  it.each([
    ['/route/999/20', 'UNKNOWN_DEPARTURE'],
    ['/route/10/abc', 'UNKNOWN_ARRIVAL'],
    ['/route/x/y', 'UNKNOWN_BOTH'],
    ['/route/10/11', 'SAME_STATION'],
  ])('explains %s without asking the engine', async (url, error) => {
    loadNetwork();
    await router.navigateByUrl(url);
    http.expectNone((r) => r.url.endsWith('/api/route'));
    expect(state()).toMatchObject({ error, loading: false });
  });

  it('keeps the valid station of a broken link, then recovers with the other one', async () => {
    loadNetwork();
    await router.navigateByUrl('/route/999/20');
    expect(state()).toMatchObject({ departure: null, arrival: { name: 'Nation' } });
    trip.setStation('departure', state().arrival && { ...STATIONS[4], lineId: '1', lineName: '', lines: ['1'] });
    await vi.waitFor(() => answerRoute(30, 20));
  });

  it('computes the opposite journey when swapping a shown one', async () => {
    loadNetwork();
    await router.navigateByUrl('/route/10/20');
    answerRoute(10, 20);
    trip.swap();
    await vi.waitFor(() => answerRoute(20, 10));
    expect(router.url).toBe('/route/20/10?algo=a_star');
  });

  it('only swaps the fields when no journey is shown', () => {
    loadNetwork();
    trip.setStation('departure', { ...STATIONS[1], lineId: '4', lineName: '', lines: ['4'] });
    trip.swap();
    expect(state()).toMatchObject({ departure: null, arrival: { id: 10, name: 'Châtelet' } });
    http.expectNone((r) => r.url.endsWith('/api/route'));
  });

  it('drops the pending answer when leaving the journey', async () => {
    loadNetwork();
    await router.navigateByUrl('/route/10/20');
    const pending = http.expectOne((r) => r.url.endsWith('/api/route'));
    await router.navigateByUrl('/');
    expect(pending.cancelled).toBe(true);
    expect(state()).toMatchObject({ currentRoute: null, loading: false, departure: { name: 'Châtelet' } });
  });

  it.each([
    [0, null, 'NETWORK'],
    [502, null, 'SERVER'],
    [404, { found: false }, 'NO_ROUTE'],
  ])('tells a %s answer apart', async (status, body, error) => {
    loadNetwork();
    await router.navigateByUrl('/route/10/20');
    const request = http.expectOne((r) => r.url.endsWith('/api/route'));
    if (status === 0) request.error(new ProgressEvent('error'));
    else request.flush(body, { status, statusText: 'x' });
    expect(state().error).toBe(error);
  });

  it('loads the stations again when retrying after they failed', async () => {
    store.dispatch(loadStations());
    http.expectOne((r) => r.url.endsWith('/api/stations')).flush(null, { status: 503, statusText: 'x' });
    http.expectOne((r) => r.url.endsWith('/api/connections')).flush(null, { status: 503, statusText: 'x' });
    await router.navigateByUrl('/route/10/20');
    expect(state().error).toBe('SERVER');
    trip.retry();
    http.expectOne((r) => r.url.endsWith('/api/stations')).flush({ stations: STATIONS });
    answerRoute(10, 20);
    expect(state().error).toBeNull();
  });
});
