import { Injectable, inject } from '@angular/core';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import { EMPTY, of } from 'rxjs';
import { catchError, map, switchMap } from 'rxjs/operators';
import { StationService } from '../../core/services/station.service';
import { serviceError } from '../../core/utils/service-error';
import * as StationActions from './station.actions';

@Injectable()
export class StationEffects {
  private readonly actions$ = inject(Actions);
  private readonly stationService = inject(StationService);

  readonly loadStations$ = createEffect(() =>
    this.actions$.pipe(
      ofType(StationActions.loadStations),
      switchMap(() =>
        this.stationService.getAll().pipe(
          map((stations) => StationActions.loadStationsSuccess({ stations })),
          catchError((error) => of(StationActions.loadStationsFailure({ error: serviceError(error) })))
        )
      )
    )
  );

  readonly loadConnections$ = createEffect(() =>
    this.actions$.pipe(
      ofType(StationActions.loadStations),
      switchMap(() =>
        this.stationService.getConnections().pipe(
          map((connections) => StationActions.loadConnectionsSuccess({ connections })),
          catchError(() => EMPTY)
        )
      )
    )
  );
}
