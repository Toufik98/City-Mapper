import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { Store } from '@ngrx/store';
import { Subscription } from 'rxjs';
import { Exploration } from '../models/exploration.model';
import { serviceError } from '../utils/service-error';
import { selectArrival, selectCurrentRoute, selectDeparture } from '../../store/route/route.selectors';
import { RouteService } from './route.service';

/** Slow enough to follow; says nothing of the real speed of the engine. */
const MS_PER_PLATFORM = 40;

/**
 * Replays how the engine searched for the journey shown. The panel controls it, the map draws it.
 */
@Injectable({ providedIn: 'root' })
export class ExplorationService {
  private readonly routes = inject(RouteService);
  private readonly store = inject(Store);
  private readonly departure = this.store.selectSignal(selectDeparture);
  private readonly arrival = this.store.selectSignal(selectArrival);
  private readonly route = this.store.selectSignal(selectCurrentRoute);

  private request?: Subscription;
  private timer?: ReturnType<typeof setInterval>;

  readonly isOpen = signal(false);
  readonly exploration = signal<Exploration | null>(null);
  readonly error = signal<'NETWORK' | 'SERVER' | null>(null);
  readonly runIndex = signal(0);
  /** How many platforms are shown as explored. */
  readonly step = signal(0);
  readonly playing = signal(false);
  /** No animation for whoever asked for reduced motion: the steps and the slider remain. */
  readonly canPlay = signal(true);

  readonly run = computed(() => this.exploration()?.runs[this.runIndex()] ?? null);
  readonly total = computed(() => this.run()?.visited.length ?? 0);

  constructor() {
    // It belongs to one journey
    effect(() => {
      this.route();
      untracked(() => this.close());
    });
  }

  /** Shows the view, which then loads the search: nothing plays on the map without its controls. */
  open(): void {
    this.isOpen.set(true);
  }

  load(): void {
    const from = this.departure();
    const to = this.arrival();
    if (!from || !to) return;
    this.canPlay.set(!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    this.error.set(null);
    this.request?.unsubscribe();
    this.request = this.routes.explore(from.id, to.id).subscribe({
      next: (exploration) => {
        this.exploration.set(exploration);
        this.select(0);
      },
      error: (error) => this.error.set(serviceError(error)),
    });
  }

  close(): void {
    this.request?.unsubscribe();
    this.pause();
    this.isOpen.set(false);
    this.exploration.set(null);
    this.error.set(null);
  }

  /** Shows the search of one algorithm, from its start or, without animation, complete. */
  select(runIndex: number): void {
    this.pause();
    this.runIndex.set(runIndex);
    if (this.canPlay()) {
      this.step.set(1);
      this.play();
    } else {
      this.step.set(this.total());
    }
  }

  play(): void {
    if (this.playing()) return;
    if (this.step() >= this.total()) this.step.set(1);
    this.playing.set(true);
    this.timer = setInterval(() => {
      this.step.update((step) => Math.min(step + 1, this.total()));
      if (this.step() >= this.total()) this.pause();
    }, MS_PER_PLATFORM);
  }

  pause(): void {
    clearInterval(this.timer);
    this.playing.set(false);
  }

  goTo(step: number): void {
    this.pause();
    this.step.set(Math.max(1, Math.min(step, this.total())));
  }
}
