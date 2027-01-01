import { Component, ChangeDetectionStrategy, inject } from '@angular/core';
import { Store } from '@ngrx/store';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonToggleGroup, MatButtonToggleModule } from '@angular/material/button-toggle';
import { TranslateModule } from '@ngx-translate/core';
import { LanguageService } from '../../core/services/language.service';
import { selectLanguage } from '../../store/ui/ui.selectors';

/**
 * Language selector toggle buttons (FR / EN).
 */
@Component({
  selector: 'app-language-selector',
  standalone: true,
  imports: [MatButtonModule, MatIconModule, MatButtonToggleModule, TranslateModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="language-section">
      <span class="section-label" id="language-title">{{ 'SETTINGS.LANGUAGE' | translate }}</span>
      <span class="loading" role="status">{{ languages.loading() ? ('SETTINGS.LANGUAGE_LOADING' | translate) : '' }}</span>
      <mat-button-toggle-group
        [value]="currentLang()"
        (change)="onLanguageChange($event.value, $event.source.buttonToggleGroup)"
        aria-labelledby="language-title">
        <mat-button-toggle value="fr" (click)="onClick('fr')" aria-label="Français">FR</mat-button-toggle>
        <mat-button-toggle value="en" (click)="onClick('en')" aria-label="English">EN</mat-button-toggle>
      </mat-button-toggle-group>
    </div>
  `,
  styles: [`
    .language-section {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 8px 0;
    }

    .loading {
      margin: 0 12px 0 auto;
      font-size: 13px;
      color: var(--cm-on-surface-variant);
    }

    .section-label {
      font-weight: 500;
      font-size: 14px;
    }
  `],
})
export class LanguageSelectorComponent {
  private readonly store = inject(Store);
  readonly languages = inject(LanguageService);

  readonly currentLang = this.store.selectSignal(selectLanguage);

  /** Choosing the language already shown says that it will do: no change, but no more message. */
  onClick(language: string): void {
    if (language === this.currentLang()) this.languages.choose(language);
  }

  onLanguageChange(language: string, group: MatButtonToggleGroup): void {
    // Shows the language of the page: the new one is only selected once it is there
    group.value = this.currentLang();
    this.languages.choose(language);
  }
}
