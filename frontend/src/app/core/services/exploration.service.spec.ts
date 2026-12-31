import { TestBed } from '@angular/core/testing';
import { MockStore, provideMockStore } from '@ngrx/store/testing';
import { NEVER, Observable, of, throwError } from 'rxjs';
import { selectArrival, selectCurrentRoute, selectDeparture } from '../../store/route/route.selectors';
import { Exploration } from '../models/exploration.model';
import { ExplorationService } from './exploration.service';
import { RouteService } from './route.service';

const run = (algorithm: string, count: number) => ({
  algorithm,
  visited: Array.from({ length: count }, (_, i) => ({ platformId: i + 1, fromId: i || null, seconds: i * 60 })),
});
const EXPLORATION: Exploration = { runs: [run('Dijkstra', 5), run('A*', 3)], totalDurationSeconds: 240, networkPlatforms: 759 };

function setup({ reduced = false, answer = of(EXPLORATION) as Observable<Exploration> } = {}) {
  vi.stubGlobal('matchMedia', () => ({ matches: reduced }));
  const explore = vi.fn(() => answer);
  TestBed.configureTestingModule({
    providers: [
      provideMockStore({
        selectors: [
          { selector: selectDeparture, value: { id: 2009 } },
          { selector: selectArrival, value: { id: 1888 } },
          { selector: selectCurrentRoute, value: null },
        ],
      }),
      { provide: RouteService, useValue: { explore } },
    ],
  });
  const service = TestBed.inject(ExplorationService);
  TestBed.tick();
  return { service, explore };
}

describe('ExplorationService', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('asks the engine only once the view is there, for the journey shown', () => {
    const { service, explore } = setup();
    service.open();
    expect(service.isOpen()).toBe(true);
    expect(explore).not.toHaveBeenCalled();
    service.load();
    expect(explore).toHaveBeenCalledExactlyOnceWith(2009, 1888);
  });

  it('replays the first search to its end, then stops', () => {
    const { service } = setup();
    service.load();
    expect(service.step()).toBe(1);
    expect(service.playing()).toBe(true);
    vi.advanceTimersByTime(60_000);
    expect(service.step()).toBe(5);
    expect(service.playing()).toBe(false);
    service.play();
    expect(service.step()).toBe(1);
  });

  it('shows the complete search, without moving, when motion is reduced', () => {
    const { service } = setup({ reduced: true });
    service.load();
    expect(service.canPlay()).toBe(false);
    expect(service.step()).toBe(5);
    service.select(1);
    vi.advanceTimersByTime(60_000);
    expect(service.run()?.algorithm).toBe('A*');
    expect(service.step()).toBe(3);
  });

  it('goes step by step within the search, pausing it', () => {
    const { service } = setup();
    service.load();
    service.goTo(4);
    expect(service.playing()).toBe(false);
    vi.advanceTimersByTime(60_000);
    expect(service.step()).toBe(4);
    service.goTo(99);
    expect(service.step()).toBe(5);
    service.goTo(0);
    expect(service.step()).toBe(1);
  });

  it('closes when the journey changes', () => {
    const { service } = setup();
    service.open();
    service.load();
    const store = TestBed.inject(MockStore);
    store.overrideSelector(selectCurrentRoute, { segments: [] } as never);
    store.refreshState();
    TestBed.tick();
    expect(service.isOpen()).toBe(false);
    expect(service.playing()).toBe(false);
    expect(service.run()).toBeNull();
  });

  it('says so when the engine does not answer', () => {
    const { service } = setup({ answer: throwError(() => new Error('down')) });
    service.open();
    service.load();
    expect(service.error()).toBe('SERVER');
    expect(service.isOpen()).toBe(true);
  });

  it('forgets a pending answer once closed', () => {
    const { service } = setup({ answer: NEVER });
    service.load();
    service.close();
    expect(service.exploration()).toBeNull();
  });
});
