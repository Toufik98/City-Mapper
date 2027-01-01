import { Component, ChangeDetectionStrategy, computed, inject, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { TranslateModule } from '@ngx-translate/core';
import { Store } from '@ngrx/store';
import { AccessibilityService } from '../../core/services/accessibility.service';
import { ItineraryStep } from '../../core/utils/itinerary';
import { lineLabel } from '../../core/utils/metro-line';
import { MetroLineBadgeComponent } from '../../shared/components/metro-line-badge.component';
import { DurationPipe } from '../../shared/pipes/duration.pipe';
import { selectLanguage } from '../../store/ui/ui.selectors';

/**
 * The journey in words, one item per line taken and one per change. Needs no map.
 */
@Component({
  selector: 'app-itinerary',
  standalone: true,
  imports: [MatIconModule, TranslateModule, MetroLineBadgeComponent, DurationPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ol class="steps">
      @for (step of steps(); track $index) {
        @if (step.kind === 'ride') {
          <li class="ride" [style.--line-color]="accessibility.getLineColor(step.lineId)">
            <div class="ride-header">
              <app-metro-line-badge class="large" [lineId]="step.lineId" aria-hidden="true" />
              <div class="ride-title">
                <h3>{{ 'LINE' | translate: { line: lineLabel(step.lineId) } }}</h3>
                @if (step.directions.length) {
                  <p>{{ 'ROUTE.DIRECTION' | translate: { stations: either().format(step.directions) } }}</p>
                }
              </div>
              <span class="step-duration">{{ step.durationSeconds | duration: 'compact' }}</span>
            </div>
            <p class="stop-end"><span>{{ 'ROUTE.BOARD' | translate }}</span> <strong>{{ step.from.name }}</strong></p>
            @if (step.stops.length > 1) {
              <details>
                <summary>{{ 'ROUTE.STOPS' | translate: { count: step.stops.length } }}</summary>
                <ol class="stops">
                  @for (stop of step.stops; track stop.id) {
                    <li>{{ stop.name }}</li>
                  }
                </ol>
              </details>
            } @else {
              <p class="single-stop">{{ 'ROUTE.STOP' | translate }}</p>
            }
            <p class="stop-end"><span>{{ 'ROUTE.GET_OFF' | translate }}</span> <strong>{{ step.to.name }}</strong></p>
          </li>
        } @else if (step.kind === 'reversal') {
          <li class="change">
            <mat-icon aria-hidden="true">swap_vert</mat-icon>
            <div>
              <p>{{ 'ROUTE.REVERSAL' | translate: { station: step.at.name } }}</p>
              @if (step.mayStayOnBoard) {
                <p>{{ 'ROUTE.MAY_STAY_ON_BOARD' | translate }}</p>
              }
            </div>
          </li>
        } @else {
          <li class="change">
            <mat-icon aria-hidden="true">directions_walk</mat-icon>
            <span>{{ (step.onFoot ? 'ROUTE.WALK' : 'ROUTE.CHANGE') | translate: { station: step.to.name } }}</span>
            <span class="step-duration">{{ step.durationSeconds | duration: 'compact' }}</span>
          </li>
        }
      }
    </ol>
  `,
  styles: [`
    ol {
      list-style: none;
    }

    .ride {
      position: relative;
      padding: 4px 0 4px 24px;
    }

    /* The line itself, running along the text as on a metro map */
    .ride::before {
      content: '';
      position: absolute;
      inset: 0 auto 0 4px;
      width: 8px;
      border-radius: 4px;
      background: var(--line-color);
    }

    .ride-header {
      display: flex;
      align-items: center;
      gap: 12px;
    }

    .ride-title {
      flex: 1;
      min-width: 0;

      h3 {
        font-size: 16px;
        font-weight: 700;
      }

      p {
        color: var(--cm-on-surface-variant);
        font-size: 14px;
      }
    }

    .step-duration {
      margin-left: auto;
      white-space: nowrap;
      font-weight: 600;
    }

    .stop-end {
      padding: 8px 0;

      span {
        display: block;
        font-size: 13px;
        color: var(--cm-on-surface-variant);
      }
    }

    summary,
    .single-stop {
      display: flex;
      align-items: center;
      min-height: 44px;
      font-size: 14px;
    }

    summary {
      cursor: pointer;
      color: var(--cm-primary);
      font-weight: 600;
    }

    summary::before {
      content: '';
      width: 8px;
      height: 8px;
      margin: 0 12px 0 4px;
      border: solid currentColor;
      border-width: 0 2px 2px 0;
      transform: rotate(-45deg);
    }

    details[open] > summary::before {
      transform: rotate(45deg);
    }

    .stops li {
      padding: 4px 0 4px 24px;
      font-size: 14px;
    }

    @media print {
      :host {
        display: block;
      }

      /* No finger on paper */
      summary,
      .single-stop {
        min-height: 0;
      }

      .ride-header,
      .stop-end,
      .change {
        break-inside: avoid;
      }
    }

    .change {
      display: flex;
      align-items: center;
      gap: 8px;
      margin: 12px 0;
      padding: 12px;
      border: 1px dashed var(--cm-outline);
      border-radius: var(--cm-radius-sm);
      font-size: 14px;

      mat-icon {
        flex-shrink: 0;
      }
    }
  `],
})
export class ItineraryComponent {
  readonly accessibility = inject(AccessibilityService);
  private readonly language = inject(Store).selectSignal(selectLanguage);

  readonly steps = input.required<readonly ItineraryStep[]>();
  readonly either = computed(() => new Intl.ListFormat(this.language(), { type: 'disjunction' }));
  readonly lineLabel = lineLabel;
}
