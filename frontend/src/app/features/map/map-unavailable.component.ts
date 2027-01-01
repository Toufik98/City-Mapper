import { Component, ChangeDetectionStrategy, inject } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { TranslateModule } from '@ngx-translate/core';

/** Stands in for the map when its code does not come. The rest of the page works without. */
@Component({
  selector: 'app-map-unavailable',
  standalone: true,
  imports: [MatButtonModule, TranslateModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div role="alert">
      <p>{{ 'ERRORS.MAP' | translate }}</p>
      <button mat-stroked-button (click)="reload()">{{ 'ERRORS.RELOAD' | translate }}</button>
    </div>
  `,
  styles: [`
    :host {
      display: grid;
      place-items: center;
      height: 100%;
      padding: 24px;
      background: var(--cm-map-background);
      text-align: center;
    }

    p {
      margin-bottom: 12px;
    }

    /* Beside the panel on large screens */
    @media (min-width: 769px) {
      :host {
        padding-left: 420px;
      }
    }
  `],
})
export class MapUnavailableComponent {
  private readonly document = inject(DOCUMENT);

  reload(): void {
    this.document.location.reload();
  }
}
