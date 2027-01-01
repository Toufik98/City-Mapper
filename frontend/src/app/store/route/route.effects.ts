import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import { Action, Store } from '@ngrx/store';
import { EMPTY, Observable, concat, of } from 'rxjs';
import { catchError, filter, map, switchMap, take, tap, withLatestFrom } from 'rxjs/operators';
import { Station } from '../../core/models/station.model';
import { TripError } from '../../core/models/route.model';
import { RecentSearchService } from '../../core/services/recent-search.service';
import { RouteService } from '../../core/services/route.service';
import { serviceError } from '../../core/utils/service-error';
import { selectStationByPlatform, selectStationState } from '../station/station.selectors';
import * as RouteActions from './route.actions';
import { selectArrival, selectDeparture } from './route.selectors';

type OpenRoute = ReturnType<typeof RouteActions.openRoute>;

@Injectable()
export class RouteEffects {
  private readonly actions$ = inject(Actions);
  private readonly store = inject(Store);
  private readonly routeService = inject(RouteService);
  private readonly recentSearches = inject(RecentSearchService);

  /**
   * Shows the journey named by the URL. Opening another one, or leaving, drops the pending one.
   */
  readonly openRoute$ = createEffect(() =>
    this.actions$.pipe(
      ofType(RouteActions.openRoute, RouteActions.clearRoute),
      switchMap((action) => (action.type === RouteActions.openRoute.type ? this.open(action) : EMPTY))
    )
  );

  readonly remember$ = createEffect(
    () =>
      this.actions$.pipe(
        ofType(RouteActions.openRouteSuccess),
        withLatestFrom(this.store.select(selectDeparture), this.store.select(selectArrival)),
        tap(([, from, to]) => {
          if (from && to) this.recentSearches.add(from.id, from.name, to.id, to.name);
        })
      ),
    { dispatch: false }
  );

  private open({ fromId, toId, algorithm }: OpenRoute): Observable<Action> {
    return this.store.select(selectStationState).pipe(
      filter(({ stations, error }) => stations.length > 0 || error !== null),
      take(1),
      withLatestFrom(this.store.select(selectStationByPlatform)),
      switchMap(([{ error }, byPlatform]) => {
        if (error) return of(RouteActions.openRouteFailure({ error }));

        const departure = byPlatform.get(fromId) ?? null;
        const arrival = byPlatform.get(toId) ?? null;
        const invalid = findProblem(departure, arrival);
        return concat(
          of(
            RouteActions.setDeparture({ station: departure }),
            RouteActions.setArrival({ station: arrival })
          ),
          invalid
            ? of(RouteActions.openRouteFailure({ error: invalid }))
            : this.routeService.computeRoute(fromId, toId, algorithm).pipe(
                map((route) => RouteActions.openRouteSuccess({ route })),
                catchError((e) => of(RouteActions.openRouteFailure({ error: routeError(e) })))
              )
        );
      })
    );
  }
}

function findProblem(departure: Station | null, arrival: Station | null): TripError | null {
  if (!departure && !arrival) return 'UNKNOWN_BOTH';
  if (!departure) return 'UNKNOWN_DEPARTURE';
  if (!arrival) return 'UNKNOWN_ARRIVAL';
  return departure.id === arrival.id ? 'SAME_STATION' : null;
}

function routeError(error: unknown): TripError {
  const noRoute = error instanceof HttpErrorResponse && error.status === 404 && error.error?.found === false;
  return noRoute ? 'NO_ROUTE' : serviceError(error);
}
