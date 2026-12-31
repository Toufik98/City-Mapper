import { Component, ChangeDetectionStrategy, ElementRef, afterNextRender, afterRenderEffect, computed, inject, output, signal, viewChild } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { TranslateModule } from '@ngx-translate/core';
import { Store } from '@ngrx/store';
import { ExplorationService } from '../../core/services/exploration.service';
import { lineLabel } from '../../core/utils/metro-line';
import { Station } from '../../core/models/station.model';
import { DurationPipe } from '../../shared/pipes/duration.pipe';
import { selectAllStations, selectStationByPlatform } from '../../store/station/station.selectors';

/**
 * How the engine searched, platform by platform: figures, controls, and each step in words.
 */
@Component({
  selector: 'app-exploration',
  standalone: true,
  imports: [MatButtonModule, MatIconModule, TranslateModule, DurationPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h3 #heading tabindex="-1">{{ 'EXPLORATION.TITLE' | translate }}</h3>

    @if (search.error(); as code) {
      <p class="failure" role="alert">{{ 'ERRORS.' + code | translate }}</p>
      <button mat-stroked-button (click)="heading.focus(); search.load()">{{ 'ERRORS.RETRY' | translate }}</button>
    } @else if (search.exploration(); as found) {
      <fieldset>
        <legend class="visually-hidden">{{ 'SETTINGS.ALGORITHM.TITLE' | translate }}</legend>
        @for (run of found.runs; track run.algorithm) {
          <label [class.selected]="$index === search.runIndex()">
            <input type="radio" name="explored-by" [checked]="$index === search.runIndex()" (change)="search.select($index)">
            <span>
              <strong>{{ run.algorithm }}</strong>
              {{ 'EXPLORATION.PLATFORMS' | translate: { count: run.visited.length } }}
            </span>
          </label>
        }
      </fieldset>

      @if (current(); as now) {
        <p class="now" [attr.aria-live]="stepping() ? 'polite' : 'off'">
          <span>
            {{ 'EXPLORATION.STEP' | translate: { step: search.step(), total: search.total() } }}
            @if (now.sameSpot) {
              · {{ 'EXPLORATION.SAME_SPOT' | translate }}
            }
          </span>
          <strong>{{ 'EXPLORATION.PLATFORM' | translate: { station: now.name, line: now.line } }}</strong>
          @if (now.from; as from) {
            <span>{{ reached() | translate: { duration: now.seconds | duration, station: from.name, line: from.line } }}</span>
          } @else {
            <span>{{ 'EXPLORATION.START' | translate }}</span>
          }
        </p>
      }

      <input class="slider" type="range" min="1" [max]="search.total()" [value]="search.step()" (input)="slide($event)"
             [attr.aria-label]="'EXPLORATION.SLIDER' | translate"
             [attr.aria-valuetext]="('EXPLORATION.STEP' | translate: { step: search.step(), total: search.total() }) + ' ' + current()?.name">

      <div class="controls">
        <button mat-icon-button (click)="move(-1)" [disabled]="search.step() <= 1" disabledInteractive [attr.aria-label]="'EXPLORATION.PREVIOUS' | translate">
          <mat-icon>skip_previous</mat-icon>
        </button>
        @if (search.canPlay()) {
          <button mat-flat-button (click)="toggle()">
            <mat-icon>{{ search.playing() ? 'pause' : 'play_arrow' }}</mat-icon>
            {{ (search.playing() ? 'EXPLORATION.PAUSE' : 'EXPLORATION.PLAY') | translate }}
          </button>
        }
        <button mat-icon-button (click)="move(1)" [disabled]="search.step() >= search.total()" disabledInteractive [attr.aria-label]="'EXPLORATION.NEXT' | translate">
          <mat-icon>skip_next</mat-icon>
        </button>
      </div>

      <ul class="legend">
        <li><i class="reached"></i>{{ 'EXPLORATION.LEGEND_REACHED' | translate }}</li>
        <li><i class="examined"></i>{{ 'EXPLORATION.LEGEND_EXAMINED' | translate }}</li>
      </ul>

      <p>
        {{ (fewer() ? 'EXPLORATION.FEWER' : 'EXPLORATION.SAME') | translate: { dijkstra: counts()[0], aStar: counts()[1], fewer: fewer() } }}
        {{ 'EXPLORATION.BOTH' | translate: { duration: found.totalDurationSeconds | duration: 'compact', network: found.networkPlatforms } }}
      </p>
      <p class="note">{{ 'EXPLORATION.NOTE' | translate }}</p>
    } @else {
      <p role="status">{{ 'EXPLORATION.LOADING' | translate }}</p>
    }

    <button mat-stroked-button class="back" (click)="closed.emit()">{{ 'EXPLORATION.BACK' | translate }}</button>
  `,
  styles: [`
    :host {
      display: flex;
      flex-direction: column;
      gap: 12px;
      font-size: 14px;
      line-height: 1.5;
    }

    h3 {
      font-size: 16px;
      font-weight: 700;
      /* Below the map, which stays at the top of small screens */
      scroll-margin-top: calc(40dvh + 8px);

      &:focus {
        outline: none;
      }
    }

    .failure {
      color: var(--cm-error);
    }

    fieldset {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 8px;
      border: 0;
    }

    label {
      display: flex;
      align-items: center;
      gap: 8px;
      min-height: 56px;
      padding: 4px 12px;
      border: 1px solid var(--cm-outline);
      border-radius: var(--cm-radius-sm);
      cursor: pointer;

      &.selected {
        border-color: var(--cm-primary);
        box-shadow: inset 0 0 0 1px var(--cm-primary);
      }

      strong {
        display: block;
      }
    }

    input {
      accent-color: var(--cm-primary);
    }

    /* Room for a station name and an explanation of two lines each: the controls below must not move.
       Only the longest name, at Villejuif, takes one more */
    .now {
      min-height: 111px;

      @media (max-width: 340px) {
        min-height: 132px;
      }

      span,
      strong {
        display: block;
      }

      strong {
        font-size: 16px;
      }

      span {
        color: var(--cm-on-surface-variant);
      }
    }

    .slider {
      width: 100%;
      height: 44px;
      margin: 0;
      cursor: pointer;
    }

    .controls {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 12px;

      [mat-flat-button] {
        min-width: 128px;
      }
    }

    .legend {
      display: flex;
      flex-wrap: wrap;
      gap: 0 16px;
      padding: 0;
      list-style: none;
      font-size: 13px;

      li {
        display: flex;
        align-items: center;
        gap: 6px;
      }

      i {
        flex: none;
        border-radius: 50%;
      }

      /* Same marks as on the map */
      .reached {
        width: 10px;
        height: 10px;
        background: var(--cm-on-surface);
      }

      .examined {
        width: 16px;
        height: 16px;
        border: 4px solid var(--cm-examined);
        outline: 2px solid #FFFFFF;
        box-shadow: inset 0 0 0 2px #FFFFFF;
      }
    }

    .note {
      font-size: 13px;
      color: var(--cm-on-surface-variant);
    }
  `],
})
export class ExplorationComponent {
  readonly search = inject(ExplorationService);
  readonly closed = output<void>();

  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');
  private readonly platforms = inject(Store).selectSignal(selectAllStations);
  private readonly byId = computed(() => new Map(this.platforms().map((p) => [p.id, { name: p.name, line: lineLabel(p.lineId) }])));

  private readonly stationOf = inject(Store).selectSignal(selectStationByPlatform);

  /** For each step, whether its station was already marked on the map, from another platform. */
  private readonly sameSpots = computed(() => {
    const marked = new Set<Station | undefined>();
    return this.search.run()?.visited.map(({ platformId }) => {
      const station = this.stationOf().get(platformId);
      const already = marked.has(station);
      marked.add(station);
      return already;
    });
  });

  /** Whether the steps are gone through one by one: only then is each worth reading out. */
  readonly stepping = signal(false);

  readonly counts = computed(() => this.search.exploration()?.runs.map((run) => run.visited.length) ?? []);
  readonly fewer = computed(() => this.counts()[0] - this.counts()[1]);

  readonly current = computed(() => {
    const explored = this.search.run()?.visited[this.search.step() - 1];
    const platform = explored && this.byId().get(explored.platformId);
    if (!platform) return null;
    return { ...platform, sameSpot: this.sameSpots()?.[this.search.step() - 1], seconds: explored.seconds, from: explored.fromId === null ? null : this.byId().get(explored.fromId) };
  });

  /** By train, on foot, from another line of the station, or from the other direction of the line. */
  readonly reached = computed(() => {
    const now = this.current();
    if (!now?.from) return 'EXPLORATION.START';
    const sameStation = now.from.name === now.name;
    if (now.from.line === now.line) return sameStation ? 'EXPLORATION.REACHED_BY_REVERSAL' : 'EXPLORATION.REACHED';
    return sameStation ? 'EXPLORATION.REACHED_BY_CHANGE' : 'EXPLORATION.REACHED_ON_FOOT';
  });

  constructor() {
    this.search.load();
    // The button that opened this view is gone
    afterNextRender(() => this.heading().nativeElement.focus({ preventScroll: true }));
    // Once at full height, as the page may be too short to scroll before
    afterRenderEffect(() => {
      if (this.search.exploration() && window.matchMedia('(max-width: 768px)').matches) {
        this.heading().nativeElement.scrollIntoView({ block: 'start' });
      }
    });
  }

  toggle(): void {
    this.stepping.set(false);
    if (this.search.playing()) this.search.pause();
    else this.search.play();
  }

  move(by: number): void {
    this.stepping.set(true);
    this.search.goTo(this.search.step() + by);
  }

  slide(event: Event): void {
    this.stepping.set(false);
    this.search.goTo((event.target as HTMLInputElement).valueAsNumber);
  }
}
