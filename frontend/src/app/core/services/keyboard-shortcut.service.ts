import { Injectable, inject, NgZone } from '@angular/core';
import { Store } from '@ngrx/store';
import { fromEvent, filter, Subject, takeUntil } from 'rxjs';
import { DOCUMENT } from '@angular/common';
import { toggleSidebar, toggleDarkMode } from '../../store/ui/ui.actions';
import { TripService } from './trip.service';

/**
 * Global keyboard shortcuts:
 * - `/` or `Ctrl+K` → Focus search input
 * - `Escape`        → Close the journey
 * - `Ctrl+D`        → Toggle dark mode
 * - `Ctrl+Shift+A`  → Toggle sidebar
 */
@Injectable({ providedIn: 'root' })
export class KeyboardShortcutService {
  private readonly store = inject(Store);
  private readonly trip = inject(TripService);
  private readonly zone = inject(NgZone);
  private readonly document = inject(DOCUMENT);
  private readonly destroy$ = new Subject<void>();

  /**
   * Initialize keyboard listener. Call once from root component.
   */
  init(): void {
    this.zone.runOutsideAngular(() => {
      fromEvent<KeyboardEvent>(this.document, 'keydown')
        .pipe(
          filter((e) => !this.isTyping(e)),
          takeUntil(this.destroy$)
        )
        .subscribe((event) => this.handleKeydown(event));
    });
  }

  destroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private handleKeydown(event: KeyboardEvent): void {
    // `/` or Ctrl+K → Focus departure search
    if (event.key === '/' || (event.ctrlKey && event.key === 'k')) {
      event.preventDefault();
      this.zone.run(() => this.focusSearch());
      return;
    }

    // Escape → Close the journey
    if (event.key === 'Escape') {
      this.zone.run(() => this.trip.close());
      return;
    }

    // Ctrl+D → Toggle dark mode
    if (event.ctrlKey && event.key === 'd') {
      event.preventDefault();
      this.zone.run(() => this.store.dispatch(toggleDarkMode()));
      return;
    }

    // Ctrl+Shift+A → Toggle sidebar
    if (event.ctrlKey && event.shiftKey && event.key === 'A') {
      event.preventDefault();
      this.zone.run(() => this.store.dispatch(toggleSidebar()));
      return;
    }
  }

  private focusSearch(): void {
    const input = this.document.querySelector<HTMLInputElement>(
      'app-station-autocomplete input'
    );
    input?.focus();
    input?.select();
  }

  /** In a field, "/" is text and Escape closes the suggestions. Ctrl shortcuts work everywhere. */
  private isTyping(event: KeyboardEvent): boolean {
    const target = event.target as HTMLElement;
    return !event.ctrlKey && ['INPUT', 'TEXTAREA'].includes(target.tagName);
  }
}
