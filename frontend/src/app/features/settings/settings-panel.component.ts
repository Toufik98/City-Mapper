import { Component, ChangeDetectionStrategy, inject, output } from '@angular/core';
import { Store } from '@ngrx/store';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatDividerModule } from '@angular/material/divider';
import { MatRadioModule } from '@angular/material/radio';
import { FormsModule } from '@angular/forms';
import { TranslateModule } from '@ngx-translate/core';
import { LanguageSelectorComponent } from './language-selector.component';
import { AccessibilityToggleComponent } from './accessibility-toggle.component';
import { Algorithm } from '../../core/models/route.model';
import { TripService } from '../../core/services/trip.service';
import { selectAlgorithm } from '../../store/route/route.selectors';

@Component({
  selector: 'app-settings-panel',
  standalone: true,
  imports: [
    MatButtonModule,
    MatCardModule,
    MatIconModule,
    MatDividerModule,
    MatRadioModule,
    FormsModule,
    TranslateModule,
    LanguageSelectorComponent,
    AccessibilityToggleComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <mat-card appearance="outlined" class="settings-card">
      <mat-card-header>
        <mat-card-title class="settings-title">
          <mat-icon>settings</mat-icon>
          {{ 'SETTINGS.TITLE' | translate }}
        </mat-card-title>
        <button mat-icon-button class="settings-close" (click)="closed.emit()" [attr.aria-label]="'SETTINGS.CLOSE' | translate">
          <mat-icon>close</mat-icon>
        </button>
      </mat-card-header>

      <mat-card-content class="settings-content">
        <app-language-selector />

        <mat-divider />

        <div class="section">
          <h3 class="section-label">{{ 'SETTINGS.ACCESSIBILITY' | translate }}</h3>
          <app-accessibility-toggle />
        </div>

        <mat-divider />

        <div class="section">
          <h3 class="section-label" id="algorithm-title">{{ 'SETTINGS.ALGORITHM.TITLE' | translate }}</h3>
          <mat-radio-group
            aria-labelledby="algorithm-title"
            [ngModel]="currentAlgorithm()"
            (ngModelChange)="trip.setAlgorithm($event)"
            class="algorithm-group">
            <mat-radio-button [value]="Algorithm.DIJKSTRA">
              {{ 'SETTINGS.ALGORITHM.DIJKSTRA' | translate }}
            </mat-radio-button>
            <mat-radio-button [value]="Algorithm.A_STAR">
              {{ 'SETTINGS.ALGORITHM.A_STAR' | translate }}
            </mat-radio-button>
          </mat-radio-group>
        </div>
      </mat-card-content>
    </mat-card>
  `,
  styles: [`
    .settings-card {
      border-radius: var(--cm-panel-radius);
      box-shadow: var(--cm-glass-shadow);
      background: var(--cm-surface);
      border: 1px solid var(--cm-glass-border);
    }

    .settings-title {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 18px;
      font-weight: 700;
      background: var(--cm-gradient-text);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;

      mat-icon {
        color: var(--cm-primary);
        -webkit-text-fill-color: var(--cm-primary);
      }
    }

    .settings-close {
      margin: -12px -12px 0 auto;
    }

    .settings-content {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding-top: 16px;
    }

    .section {
      padding: 8px 0;
    }

    .section-label {
      display: block;
      font-weight: 600;
      font-size: 13px;
      color: var(--cm-on-surface-variant);
      text-transform: uppercase;
      letter-spacing: 0.5px;
      margin-bottom: 8px;
    }

    .algorithm-group {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
  `],
})
export class SettingsPanelComponent {
  private readonly store = inject(Store);
  readonly trip = inject(TripService);
  readonly closed = output<void>();

  readonly Algorithm = Algorithm;
  readonly currentAlgorithm = this.store.selectSignal(selectAlgorithm);
}
