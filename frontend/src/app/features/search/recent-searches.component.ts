import { Component, ChangeDetectionStrategy, inject, Output, EventEmitter } from '@angular/core';
import { MatListModule } from '@angular/material/list';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatDividerModule } from '@angular/material/divider';
import { TranslateModule } from '@ngx-translate/core';
import { RecentSearchService, RecentSearch } from '../../core/services/recent-search.service';

/**
 * Displays recent route searches. Emits selected search for re-execution.
 */
@Component({
  selector: 'app-recent-searches',
  standalone: true,
  imports: [MatListModule, MatIconModule, MatButtonModule, MatDividerModule, TranslateModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (recentSearches().length > 0) {
      <div class="recent-searches">
        <details [open]="startsOpen">
        <summary class="recent-title">{{ 'SEARCH.RECENT' | translate }} ({{ recentSearches().length }})</summary>
        <mat-divider />
        <mat-nav-list [attr.aria-label]="'SEARCH.RECENT' | translate">
          @for (search of recentSearches(); track search.timestamp) {
            <button mat-list-item (click)="select(search)">
              <mat-icon matListItemIcon>history</mat-icon>
              <span matListItemTitle class="search-route">
                {{ search.departureName }}
              </span>
              <span matListItemLine class="search-destination">
                → {{ search.arrivalName }}
              </span>
            </button>
          }
        </mat-nav-list>
        <button mat-button (click)="clearAll()" class="clear-btn">
          <mat-icon>delete_sweep</mat-icon>
          {{ 'SEARCH.CLEAR_HISTORY' | translate }}
        </button>
        </details>
      </div>
    }
  `,
  styles: [`
    .recent-searches {
      margin-top: var(--cm-spacing-sm);
    }

    .recent-title {
      padding: 12px var(--cm-spacing-md);
      min-height: 44px;
      cursor: pointer;
      font-size: 13px;
      font-weight: 600;
      color: var(--cm-on-surface-variant);
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }

    .clear-btn {
      color: var(--cm-on-surface-variant);
    }

    button[mat-list-item] {
      width: 100%;
      border: 0;
      background: none;
      text-align: left;
    }

    .search-route {
      font-weight: 500;
    }

    .search-destination {
      color: var(--cm-on-surface-variant);
      font-size: 13px;
    }
  `],
})
export class RecentSearchesComponent {
  @Output() searchSelected = new EventEmitter<RecentSearch>();

  private readonly recentService = inject(RecentSearchService);
  readonly recentSearches = this.recentService.searches;
  /** Folded on small screens, where the list would push the map out of sight. */
  readonly startsOpen = window.matchMedia?.('(min-width: 769px)').matches ?? true;

  select(search: RecentSearch): void {
    this.searchSelected.emit(search);
  }

  clearAll(): void {
    this.recentService.clear();
  }
}
