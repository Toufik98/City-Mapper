import { Component, Input, ChangeDetectionStrategy, inject } from '@angular/core';
import { AccessibilityService } from '../../core/services/accessibility.service';
import { TranslateModule } from '@ngx-translate/core';
import { lineLabel, lineNumber } from '../../core/utils/metro-line';

/**
 * Colored circle badge displaying a metro line number.
 * Adapts colors based on accessibility mode.
 *
 * Usage: `<app-metro-line-badge lineId="4" />`
 */
@Component({
  selector: 'app-metro-line-badge',
  standalone: true,
  imports: [TranslateModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span
      class="line-badge"
      [style.background-color]="backgroundColor"
      [style.color]="textColor"
      [attr.aria-label]="'LINE' | translate: { line: lineLabel(lineId) }"
      role="img">
      {{ displayId }}
    </span>
  `,
  styles: [`
    .line-badge {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 24px;
      height: 24px;
      border-radius: 50%;
      font-size: 11px;
      font-weight: 700;
      line-height: 1;
      flex-shrink: 0;
      user-select: none;
    }

    :host(.large) .line-badge {
      width: 32px;
      height: 32px;
      font-size: 14px;
    }
  `],
})
export class MetroLineBadgeComponent {
  private readonly accessibility = inject(AccessibilityService);

  @Input({ required: true }) lineId!: string;
  @Input() size: 'small' | 'large' = 'small';

  readonly lineLabel = lineLabel;

  get displayId(): string {
    return lineNumber(this.lineId);
  }

  get backgroundColor(): string {
    return this.accessibility.getLineColor(this.lineId);
  }

  get textColor(): string {
    return this.accessibility.getTextColor(this.lineId);
  }
}
