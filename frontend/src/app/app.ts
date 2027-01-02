import { Component, ElementRef, Injector, OnInit, OnDestroy, afterNextRender, computed, effect, inject, Renderer2 } from '@angular/core';
import { A11yModule } from '@angular/cdk/a11y';
import { Title } from '@angular/platform-browser';
import { RouterOutlet } from '@angular/router';
import { Store } from '@ngrx/store';
import { Subject, takeUntil } from 'rxjs';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatTooltipModule } from '@angular/material/tooltip';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { SearchPanelComponent } from './features/search/search-panel.component';
import { RouteDetailsComponent } from './features/route-details/route-details.component';
import { SettingsPanelComponent } from './features/settings/settings-panel.component';
import { NETWORK_BEFORE } from './core/constants/network';
import { DurationPipe } from './shared/pipes/duration.pipe';
import { loadStations } from './store/station/station.actions';
import {
  selectArrival,
  selectCurrentRoute,
  selectDeparture,
  selectRouteError,
  selectRouteLoading,
} from './store/route/route.selectors';
import { selectSidebarOpen, selectDarkMode, selectLanguage } from './store/ui/ui.selectors';
import { toggleSidebar, toggleDarkMode } from './store/ui/ui.actions';
import { KeyboardShortcutService } from './core/services/keyboard-shortcut.service';
import { LanguageService } from './core/services/language.service';
import { ExplorationService } from './core/services/exploration.service';
import { TripService } from './core/services/trip.service';

@Component({
  selector: 'app-root',
  imports: [
    A11yModule,
    RouterOutlet,
    MatToolbarModule,
    MatIconModule,
    MatButtonModule,
    MatTooltipModule,
    TranslateModule,
    SearchPanelComponent,
    RouteDetailsComponent,
    SettingsPanelComponent,
    DurationPipe,
  ],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App implements OnInit, OnDestroy {
  private readonly store = inject(Store);
  private readonly renderer = inject(Renderer2);
  private readonly keyboard = inject(KeyboardShortcutService);
  private readonly title = inject(Title);
  private readonly destroy$ = new Subject<void>();
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  readonly trip = inject(TripService);
  readonly exploration = inject(ExplorationService);
  readonly languages = inject(LanguageService);

  readonly departure = this.store.selectSignal(selectDeparture);
  readonly arrival = this.store.selectSignal(selectArrival);
  readonly route = this.store.selectSignal(selectCurrentRoute);
  readonly loading = this.store.selectSignal(selectRouteLoading);
  readonly error = this.store.selectSignal(selectRouteError);
  readonly sidebarOpen = this.store.selectSignal(selectSidebarOpen);
  private readonly language = this.store.selectSignal(selectLanguage);
  readonly darkMode = this.store.selectSignal(selectDarkMode);

  readonly networkDate = computed(() =>
    new Intl.DateTimeFormat(this.language(), { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(NETWORK_BEFORE),
  );

  readonly caseStudyUrl = computed(() =>
    this.language() === 'en' ? 'https://tferhat.com/me/en/projects/city-mapper' : 'https://tferhat.com/me/fr/projets/city-mapper',
  );

  showSettings = false;

  constructor(private translate: TranslateService) {
    // The button that opened or closed the journey is gone, and the focus with it
    effect(() => {
      const targets = this.trip.isOpen() ? ['#route-title'] : ['.find-route-btn:enabled', 'app-search-panel input', '.app-toolbar button'];
      afterNextRender(() => this.recoverFocus(targets), { injector: this.injector });
    });

    // So is the button that tried a language again
    effect(() => {
      if (!this.languages.failed()) afterNextRender(() => this.recoverFocus(['.settings-btn']), { injector: this.injector });
    });

    // Names the journey in the tab and in the browser history
    effect((onCleanup) => {
      const from = this.departure()?.name;
      const to = this.arrival()?.name;
      const journey = this.trip.isOpen() && from && to ? `${from} → ${to} — ` : '';
      const subscription = this.translate
        .stream(['APP.NAME', 'APP.SCOPE'])
        .subscribe((t) => this.title.setTitle(journey + (journey ? t['APP.NAME'] : `${t['APP.NAME']} — ${t['APP.SCOPE']}`)));
      onCleanup(() => subscription.unsubscribe());
    });
  }

  ngOnInit(): void {
    // Subscribe to language changes
    this.store.select(selectLanguage).pipe(takeUntil(this.destroy$)).subscribe(lang => {
      this.renderer.setAttribute(document.documentElement, 'lang', lang);
    });

    this.store.dispatch(loadStations());
    this.trip.init();
    this.keyboard.init();

    // Apply dark mode class to <html> reactively
    this.store
      .select(selectDarkMode)
      .pipe(takeUntil(this.destroy$))
      .subscribe((isDark) => {
        if (isDark) {
          this.renderer.addClass(document.documentElement, 'dark-theme');
        } else {
          this.renderer.removeClass(document.documentElement, 'dark-theme');
        }
      });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    this.keyboard.destroy();
  }

  private recoverFocus(targets: string[]): void {
    // A page that just opened has no focus to recover
    if (document.activeElement !== document.body || !navigator.userActivation?.hasBeenActive) return;
    const found = targets.map((target) => this.host.nativeElement.querySelector<HTMLElement>(target)).find(Boolean);
    found?.focus({ preventScroll: true });
  }

  toggleSettings(): void {
    this.showSettings = !this.showSettings;
  }

  toggleSidebar(): void {
    this.store.dispatch(toggleSidebar());
  }

  toggleDarkMode(): void {
    this.store.dispatch(toggleDarkMode());
  }
}
