import { Component, ChangeDetectionStrategy, Injector, afterNextRender, computed, inject, viewChild } from '@angular/core';
import { Store } from '@ngrx/store';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatButton, MatButtonModule } from '@angular/material/button';
import { MatTooltipModule } from '@angular/material/tooltip';
import { TranslateModule } from '@ngx-translate/core';
import { ExplorationComponent } from './exploration.component';
import { ItineraryComponent } from './itinerary.component';
import { LoadingSpinnerComponent } from '../../shared/components/loading-spinner.component';
import { DurationPipe } from '../../shared/pipes/duration.pipe';
import { ExplorationService } from '../../core/services/exploration.service';
import { ShareRouteService } from '../../core/services/share-route.service';
import { TripService } from '../../core/services/trip.service';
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
    ExplorationComponent,
    ItineraryComponent,
    LoadingSpinnerComponent,
    DurationPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <mat-card class="route-card" appearance="outlined" role="region" aria-labelledby="route-title">
      <div class="route-header">
        <h2 id="route-title" tabindex="-1" #title>{{ 'ROUTE.TITLE' | translate }}</h2>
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
          <button mat-stroked-button (click)="title.focus(); trip.retry()">{{ 'ERRORS.RETRY' | translate }}</button>
        }
      } @else if (exploration.isOpen()) {
        @defer (on immediate) {
          <app-exploration (closed)="closeExploration()" />
        } @loading {
          <!-- The words of the view itself while it waits for the engine: no change when its script comes -->
          <p role="status">{{ 'EXPLORATION.LOADING' | translate }}</p>
        } @error {
          <div class="missing">
            <!-- The browser does not ask again for a script that failed: only a new page does. Its address keeps the journey -->
            <p role="alert">{{ 'EXPLORATION.MISSING' | translate }}</p>
            <button mat-stroked-button (click)="reload()">{{ 'ERRORS.RELOAD' | translate }}</button>
            <button mat-stroked-button (click)="closeExploration()">{{ 'EXPLORATION.BACK' | translate }}</button>
          </div>
        }
      } @else if (route(); as found) {
        <p class="total">
          <strong>{{ found.totalDurationSeconds | duration: 'compact' }}</strong>
          {{ 'ROUTE.THEORETICAL' | translate }}
        </p>
        <p class="changes">
          @for (change of changes(); track change.key) {
            <span>{{ change.key | translate: { count: change.count } }}</span>
          }
        </p>

        <app-itinerary [steps]="steps()" />

        <p class="note">{{ 'ROUTE.NOTE' | translate }}</p>
        <p class="note">
          {{ 'ROUTE.ALGORITHM' | translate: { name: found.algorithm } }}
          @if (found.computationTimeMs) {
            · {{ 'ROUTE.COMPUTATION_TIME' | translate: { time: milliseconds().format(found.computationTimeMs) } }}
          }
        </p>
        <button mat-stroked-button class="explore" #explore (click)="openExploration(title)">{{ 'EXPLORATION.OPEN' | translate }}</button>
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

        &:focus {
          outline: none;
        }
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

      span + span::before {
        content: ' · ';
      }
    }

    .note {
      margin-top: 16px;
      font-size: 13px;
      line-height: 1.5;
      color: var(--cm-on-surface-variant);
    }

    .missing {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    .explore {
      margin-top: 16px;
    }

    @media (max-width: 768px) {
      .route-card {
        border-radius: 0;
        box-shadow: none;
      }
    }

    /* Plain blocks: a page can only end inside those */
    @media print {
      :host,
      .route-card {
        display: block;
        box-shadow: none;
      }

      /* With the end of the journey, not on a page of their own */
      .note {
        break-before: avoid;
        break-inside: avoid;
      }
    }
  `],
})
export class RouteDetailsComponent {
  private readonly store = inject(Store);
  readonly share = inject(ShareRouteService);
  readonly trip = inject(TripService);
  readonly exploration = inject(ExplorationService);
  private readonly injector = inject(Injector);
  private readonly exploreButton = viewChild<MatButton>('explore');

  readonly route = this.store.selectSignal(selectCurrentRoute);
  readonly steps = this.store.selectSignal(selectItinerary);
  readonly isLoading = this.store.selectSignal(selectRouteLoading);
  readonly error = this.store.selectSignal(selectRouteError);
  private readonly language = this.store.selectSignal(selectLanguage);

  /** What to expect besides sitting in one train. */
  readonly changes = computed(() => {
    const { totalTransfers = 0, totalReversals = 0 } = this.route() ?? {};
    if (!this.steps().some((step) => step.kind === 'ride')) return [{ key: 'ROUTE.ON_FOOT', count: 0 }];
    const found = [
      { key: totalTransfers === 1 ? 'ROUTE.ONE_CHANGE' : 'ROUTE.CHANGES', count: totalTransfers },
      { key: totalReversals === 1 ? 'ROUTE.ONE_REVERSAL' : 'ROUTE.REVERSALS', count: totalReversals },
    ].filter(({ count }) => count > 0);
    return found.length ? found : [{ key: 'ROUTE.DIRECT', count: 0 }];
  });
  readonly milliseconds = computed(() => new Intl.NumberFormat(this.language(), { maximumFractionDigits: 2 }));

  openExploration(title: HTMLElement): void {
    // The button goes away. The view takes the focus once loaded; if it cannot be, it stays here
    title.focus({ preventScroll: true });
    this.exploration.open();
  }

  reload(): void {
    location.reload();
  }

  closeExploration(): void {
    this.exploration.close();
    afterNextRender(() => this.exploreButton()?.focus(), { injector: this.injector });
  }
}
