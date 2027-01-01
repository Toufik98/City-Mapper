import { Component, ChangeDetectionStrategy } from '@angular/core';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { TranslateModule } from '@ngx-translate/core';

/**
 * Centered loading spinner, shown while a journey is computed.
 */
@Component({
  selector: 'app-loading-spinner',
  standalone: true,
  imports: [MatProgressSpinnerModule, TranslateModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="spinner-overlay">
      <mat-spinner diameter="48" aria-hidden="true" />
      <p>{{ 'SEARCH.COMPUTING' | translate }}</p>
    </div>
  `,
  styles: [`
    .spinner-overlay {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 12px;
      padding: var(--cm-spacing-lg);
    }
  `],
})
export class LoadingSpinnerComponent {}
