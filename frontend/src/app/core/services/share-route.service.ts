import { Injectable, inject } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { MatSnackBar } from '@angular/material/snack-bar';
import { TranslateService } from '@ngx-translate/core';
import { TripService } from './trip.service';

/**
 * Sends the address of the current journey: through the share sheet of the phone when there is
 * one, through the clipboard otherwise.
 */
@Injectable({ providedIn: 'root' })
export class ShareRouteService {
  private readonly trip = inject(TripService);
  private readonly document = inject(DOCUMENT);
  private readonly snackBar = inject(MatSnackBar);
  private readonly translate = inject(TranslateService);

  async shareCurrentRoute(): Promise<void> {
    const url = this.trip.shareUrl();
    const { navigator, matchMedia } = this.document.defaultView!;

    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
      // Rejects when the visitor closes the share sheet: nothing to report.
      await navigator.share({ title: this.document.title, url }).catch(() => undefined);
      return;
    }

    try {
      await navigator.clipboard.writeText(url);
      this.snackBar.open(this.translate.instant('SHARE.COPIED'), '✓', { duration: 3000 });
    } catch {
      this.snackBar.open(this.translate.instant('SHARE.COPY_FAILED', { url }), '✕');
    }
  }
}
