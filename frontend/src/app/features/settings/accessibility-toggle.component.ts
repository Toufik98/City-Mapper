import { Component, ChangeDetectionStrategy, inject } from '@angular/core';
import { Store } from '@ngrx/store';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { TranslateModule } from '@ngx-translate/core';
import { toggleAccessibility } from '../../store/ui/ui.actions';
import { selectIsAccessible } from '../../store/ui/ui.selectors';

/**
 * Toggle switch for colorblind-safe accessibility mode.
 */
@Component({
  selector: 'app-accessibility-toggle',
  standalone: true,
  imports: [MatSlideToggleModule, TranslateModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <mat-slide-toggle
      labelPosition="before"
      [checked]="isAccessible()"
      (change)="onToggle()"
      aria-describedby="colorblind-description">
      {{ 'SETTINGS.COLORBLIND_MODE' | translate }}
    </mat-slide-toggle>
    <p id="colorblind-description">{{ 'SETTINGS.COLORBLIND_DESCRIPTION' | translate }}</p>
  `,
  styles: [`
    /* The words are part of the target */
    mat-slide-toggle {
      display: block;
      --mat-slide-toggle-label-text-size: 14px;
      --mat-slide-toggle-label-text-weight: 500;

      ::ng-deep .mdc-form-field {
        display: flex;
        justify-content: space-between;
      }

      ::ng-deep label {
        flex: 1;
        margin: 0;
        padding: 12px 0;
        cursor: pointer;
      }
    }

    p {
      font-size: 12px;
      color: var(--cm-on-surface-variant);
    }
  `],
})
export class AccessibilityToggleComponent {
  private readonly store = inject(Store);

  readonly isAccessible = this.store.selectSignal(selectIsAccessible);

  onToggle(): void {
    this.store.dispatch(toggleAccessibility());
  }
}
