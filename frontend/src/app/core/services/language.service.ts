import { Injectable, inject, signal } from '@angular/core';
import { Store } from '@ngrx/store';
import { TranslateLoader, TranslateService } from '@ngx-translate/core';
import { Observable, Subscription, catchError, map, of, tap, throwError } from 'rxjs';
import { setLanguage } from '../../store/ui/ui.actions';
import { selectLanguage } from '../../store/ui/ui.selectors';
import { storage } from '../utils/storage';

const FALLBACK = 'fr';

/**
 * The language of the state is always the one on screen: it changes, and is remembered, only once
 * its texts are there.
 */
@Injectable({ providedIn: 'root' })
export class LanguageService {
  private readonly store = inject(Store);
  private readonly loader = inject(TranslateLoader);
  private readonly translate = inject(TranslateService);
  private readonly current = this.store.selectSignal(selectLanguage);
  private request?: Subscription;

  /** The language whose texts could not be loaded: the previous one stays. */
  readonly failed = signal<string | null>(null);

  /** Whether the texts of the language chosen are on their way. */
  readonly loading = signal(false);

  /** Before the first display: the language of the visitor, else French. Fails without either. */
  start(): Observable<void> {
    const wanted = this.current();
    return this.load(wanted).pipe(
      map(() => this.show(wanted)),
      catchError((error) => {
        if (wanted === FALLBACK) return throwError(() => error);
        // The choice of the visitor stays remembered, for the next visit
        return this.load(FALLBACK).pipe(map(() => {
          this.show(FALLBACK);
          this.failed.set(wanted);
        }));
      }),
    );
  }

  choose(language: string): void {
    this.request?.unsubscribe();
    this.loading.set(true);
    this.request = this.load(language).subscribe({
      next: () => {
        this.loading.set(false);
        this.failed.set(null);
        storage.set('cm-language', language);
        this.show(language);
      },
      error: () => {
        this.loading.set(false);
        this.failed.set(language);
      },
    });
  }

  private show(language: string): void {
    this.translate.use(language);
    this.store.dispatch(setLanguage({ language }));
  }

  /**
   * Not left to TranslateService.use(): it leaves new texts blank until the answer, and keeps a
   * failed request, after which the language only shows its keys.
   */
  private load(language: string): Observable<unknown> {
    if (this.translate.getLangs().includes(language)) return of(null);
    return this.loader.getTranslation(language).pipe(tap((texts) => this.translate.setTranslation(language, texts)));
  }
}
