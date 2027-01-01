import { Component, ChangeDetectionStrategy, inject } from '@angular/core';
import { Store } from '@ngrx/store';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { TranslateModule } from '@ngx-translate/core';
import { StationAutocompleteComponent } from './station-autocomplete.component';
import { SwapButtonComponent } from './swap-button.component';
import { RecentSearchesComponent } from './recent-searches.component';
import { TripService } from '../../core/services/trip.service';
import { selectDeparture, selectArrival, selectHasValidSelection } from '../../store/route/route.selectors';
import { selectStationError } from '../../store/station/station.selectors';

@Component({
  selector: 'app-search-panel',
  standalone: true,
  imports: [
    MatCardModule,
    MatButtonModule,
    MatIconModule,
    TranslateModule,
    StationAutocompleteComponent,
    SwapButtonComponent,
    RecentSearchesComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <mat-card class="search-card" appearance="outlined">
      <h2 class="search-title">{{ 'APP.SUBTITLE' | translate }}</h2>

      <div class="search-fields">
        <app-station-autocomplete
          label="SEARCH.DEPARTURE"
          icon="trip_origin"
          [selectedStation]="departure()"
          (stationSelected)="trip.setStation('departure', $event)"
          (stationCleared)="trip.setStation('departure', null)" />
        <app-station-autocomplete
          label="SEARCH.ARRIVAL"
          icon="location_on"
          [selectedStation]="arrival()"
          (stationSelected)="trip.setStation('arrival', $event)"
          (stationCleared)="trip.setStation('arrival', null)" />
        <app-swap-button class="search-swap" (swap)="trip.swap()" />
      </div>

      <!-- Once a journey is shown, any change above updates it -->
      @if (!trip.isOpen()) {
        <button mat-flat-button [disabled]="!canCompute()" (click)="trip.find()" class="find-route-btn">
          <mat-icon>search</mat-icon>
          {{ 'SEARCH.FIND_ROUTE' | translate }}
        </button>

        @if (stationError(); as error) {
          <div class="network-error" role="alert">
            <p>{{ 'ERRORS.' + error | translate }}</p>
            <button mat-stroked-button (click)="trip.retry()">{{ 'ERRORS.RETRY' | translate }}</button>
          </div>
        }

        <app-recent-searches (searchSelected)="trip.open($event.departureId, $event.arrivalId)" />
      }
    </mat-card>
  `,
  styles: [`
    .search-card {
      border-radius: var(--cm-panel-radius);
      box-shadow: var(--cm-glass-shadow);
      background: var(--cm-glass-bg);
      backdrop-filter: var(--cm-glass-blur);
      -webkit-backdrop-filter: var(--cm-glass-blur);
      border: 1px solid var(--cm-glass-border);
      padding: 16px;
    }

    .search-title {
      margin-bottom: 16px;
      font-size: 18px;
      font-weight: 700;
      color: var(--cm-primary);
    }

    .search-fields {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      align-items: center;
      gap: 12px 4px;
    }

    .search-swap {
      grid-column: 2;
      grid-row: 1 / span 2;
    }

    .find-route-btn {
      height: 48px;
      margin-top: 16px;
      font-size: 16px;
      font-weight: 600;
    }

    .network-error {
      margin-top: 16px;

      p {
        margin-bottom: 8px;
      }
    }

    @media (max-width: 768px) {
      .search-card {
        border-radius: 0;
        box-shadow: none;
        padding: 12px;
      }

      .search-title {
        display: none;
      }

      .search-swap {
        margin-right: -8px;
      }
    }
  `],
})
export class SearchPanelComponent {
  private readonly store = inject(Store);
  readonly trip = inject(TripService);

  readonly departure = this.store.selectSignal(selectDeparture);
  readonly arrival = this.store.selectSignal(selectArrival);
  readonly canCompute = this.store.selectSignal(selectHasValidSelection);
  readonly stationError = this.store.selectSignal(selectStationError);
}
