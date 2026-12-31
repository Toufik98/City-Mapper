import { Component, ChangeDetectionStrategy, computed, inject } from '@angular/core';
import { Store } from '@ngrx/store';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatTooltipModule } from '@angular/material/tooltip';
import { TranslateModule } from '@ngx-translate/core';
import { ItineraryComponent } from './itinerary.component';
import { LoadingSpinnerComponent } from '../../shared/components/loading-spinner.component';
import { DurationPipe } from '../../shared/pipes/duration.pipe';
import { ShareRouteService } from '../../core/services/share-route.service';
import { TripService } from '../../core/services/trip.service';
import { rideCount } from '../../core/utils/itinerary';
import {
  selectCurrentRoute,
  selectItinerary,
  selectRouteLoading,
  selectRouteError,
} from '../../store/route/route.selectors';
import { selectLanguage } from '../../store/ui/ui.selectors';

@Component({
  selector: 'app-route-details',
  standalone: true,
  imports: [
    MatCardModule,
    MatIconModule,
    MatButtonModule,
    MatTooltipModule,
    TranslateModule,
    ItineraryComponent,
    LoadingSpinnerComponent,
    DurationPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <mat-card class="route-card" appearance="outlined" role="region" aria-labelledby="route-title">
      <div class="route-header">
        <h2 id="route-title">{{ 'ROUTE.TITLE' | translate }}</h2>
        @if (route()) {
          <button mat-icon-button (click)="share.shareCurrentRoute()"
                  [matTooltip]="'SHARE.SHARE_ROUTE' | translate"
                  [attr.aria-label]="'SHARE.SHARE_ROUTE' | translate">
            <mat-icon>share</mat-icon>
          </button>
        }
        <button mat-icon-button (click)="trip.close()" [attr.aria-label]="'ROUTE.CLOSE' | translate">
          <mat-icon>close</mat-icon>
        </button>
      </div>

      @if (isLoading()) {
        <app-loading-spinner />
      } @else if (error(); as code) {
        <div class="route-error">
          <mat-icon aria-hidden="true">error_outline</mat-icon>
          <p>{{ 'ERRORS.' + code | translate }}</p>
        </div>
        @if (code === 'NETWORK' || code === 'SERVER') {
          <button mat-stroked-button (click)="trip.retry()">{{ 'ERRORS.RETRY' | translate }}</button>
        }
      } @else if (route(); as found) {
        <p class="total">
          <strong>{{ found.totalDurationSeconds | duration: 'compact' }}</strong>
          {{ 'ROUTE.THEORETICAL' | translate }}
        </p>
        <p class="changes">{{ changesKey() | translate: { count: changes() } }}</p>

        <app-itinerary [steps]="steps()" />

        <p class="note">{{ 'ROUTE.NOTE' | translate }}</p>
        <p class="note">
          {{ 'ROUTE.ALGORITHM' | translate: { name: found.algorithm } }}
          @if (found.computationTimeMs) {
            · {{ 'ROUTE.COMPUTATION_TIME' | translate: { time: milliseconds().format(found.computationTimeMs) } }}
          }
        </p>
      }
    </mat-card>
  `,
  styles: [`
    .route-card {
      border-radius: var(--cm-panel-radius);
      box-shadow: var(--cm-glass-shadow);
      background: var(--cm-surface);
      border: 1px solid var(--cm-glass-border);
      padding: 8px 16px 16px;
    }

    .route-header {
      display: flex;
      align-items: center;

      h2 {
        flex: 1;
        font-size: 18px;
        font-weight: 700;
        color: var(--cm-primary);
      }

      :last-child {
        margin-right: -12px;
      }
    }

    .route-error {
      display: flex;
      gap: 12px;
      padding: 12px 0 16px;

      mat-icon {
        flex-shrink: 0;
        color: var(--cm-error);
      }
    }

    .total strong {
      font-size: 32px;
      font-weight: 700;
      line-height: 1.2;
    }

    .changes {
      margin-bottom: 20px;
      color: var(--cm-on-surface-variant);
    }

    .note {
      margin-top: 16px;
      font-size: 13px;
      line-height: 1.5;
      color: var(--cm-on-surface-variant);
    }

    @media (max-width: 768px) {
      .route-card {
        border-radius: 0;
        box-shadow: none;
      }
    }
  `],
})
export class RouteDetailsComponent {
  private readonly store = inject(Store);
  readonly share = inject(ShareRouteService);
  readonly trip = inject(TripService);

  readonly route = this.store.selectSignal(selectCurrentRoute);
  readonly steps = this.store.selectSignal(selectItinerary);
  readonly isLoading = this.store.selectSignal(selectRouteLoading);
  readonly error = this.store.selectSignal(selectRouteError);
  private readonly language = this.store.selectSignal(selectLanguage);

  /** Trains to change for, including on the same line. -1 when there is no train at all. */
  readonly changes = computed(() => rideCount(this.steps()) - 1);
  readonly changesKey = computed(
    () => ['ROUTE.ON_FOOT', 'ROUTE.DIRECT', 'ROUTE.ONE_CHANGE'][this.changes() + 1] ?? 'ROUTE.CHANGES',
  );
  readonly milliseconds = computed(() => new Intl.NumberFormat(this.language(), { maximumFractionDigits: 2 }));
}
