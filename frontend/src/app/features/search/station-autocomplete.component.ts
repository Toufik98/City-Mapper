import {
  Component,
  ChangeDetectionStrategy,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatAutocompleteModule, MatAutocompleteTrigger } from '@angular/material/autocomplete';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { Observable, Subject, catchError, concat, map, of, switchMap, timer } from 'rxjs';
import { TranslateModule } from '@ngx-translate/core';
import { Station } from '../../core/models/station.model';
import { StationService } from '../../core/services/station.service';
import { MetroLineBadgeComponent } from '../../shared/components/metro-line-badge.component';
import { VoiceInputComponent } from './voice-input.component';

const MAX_SUGGESTIONS = 10;

/** Stations to choose from, and why there are none or not all (a translation key). */
interface Suggestions {
  readonly stations: Station[];
  readonly message?: string;
}

/**
 * Text field that turns what the visitor types or says into one station.
 */
@Component({
  selector: 'app-station-autocomplete',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    MatFormFieldModule,
    MatInputModule,
    MatAutocompleteModule,
    MatIconModule,
    MatButtonModule,
    TranslateModule,
    MetroLineBadgeComponent,
    VoiceInputComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <mat-form-field appearance="outline" class="station-field" subscriptSizing="dynamic">
      <mat-label>{{ label() | translate }}</mat-label>
      <mat-icon matPrefix>{{ icon() }}</mat-icon>
      <input
        #field
        matInput
        [formControl]="searchControl"
        [matAutocomplete]="auto"
        [placeholder]="'SEARCH.PLACEHOLDER' | translate"
        (input)="query$.next(field.value)"
        (focus)="field.select()"
        (blur)="onBlur($event)"
        autocomplete="off"
        autocapitalize="off"
        spellcheck="false"
        enterkeyhint="done" />
      @if (searchControl.value) {
        <button
          mat-icon-button
          matSuffix
          type="button"
          (click)="onClear()"
          [attr.aria-label]="'SEARCH.CLEAR_FIELD' | translate: { field: label() | translate }">
          <mat-icon>close</mat-icon>
        </button>
      } @else {
        <app-voice-input matSuffix (transcript)="onVoice($event)" />
      }
      <mat-autocomplete
        #auto="matAutocomplete"
        [displayWith]="displayStation"
        [autoActiveFirstOption]="true"
        (optionSelected)="onOptionSelected($event.option.value)"
        (closed)="onLeave()">
        @for (station of suggestions().stations; track station.id) {
          <mat-option [value]="station">
            <span class="option-content">
              <span class="option-name">{{ station.name }}</span>
              <span class="option-badges">
                @for (line of station.lines; track line) {
                  <app-metro-line-badge [lineId]="line" />
                }
              </span>
            </span>
          </mat-option>
        }
        @if (suggestions().message; as message) {
          <mat-option disabled class="suggestion-message">{{ message | translate }}</mat-option>
          @if (message === 'SEARCH.FAILED') {
            <mat-option [value]="field.value"><mat-icon>refresh</mat-icon>{{ 'ERRORS.RETRY' | translate }}</mat-option>
          }
        }
      </mat-autocomplete>
      @if (unresolved()) {
        <mat-hint>{{ 'SEARCH.PICK_ONE' | translate }}</mat-hint>
      }
    </mat-form-field>
    <!-- The list is read out option by option; this says why there is none, or not all -->
    <span class="visually-hidden" role="status">{{ announcement() | translate }}</span>
  `,
  styles: [`
    .station-field {
      width: 100%;
    }

    .option-content {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px 8px;
      padding: 4px 0;
    }

    .option-badges {
      display: flex;
      flex-wrap: wrap;
      gap: 3px;
    }

    .option-name {
      font-weight: 500;
    }
  `],
})
export class StationAutocompleteComponent {
  private readonly stationService = inject(StationService);
  private readonly field = viewChild.required<ElementRef<HTMLInputElement>>('field');
  private readonly trigger = viewChild.required(MatAutocompleteTrigger);

  readonly label = input.required<string>();
  readonly icon = input('place');
  readonly selectedStation = input<Station | null>(null);

  readonly stationSelected = output<Station>();
  readonly stationCleared = output<void>();

  readonly searchControl = new FormControl('', { nonNullable: true });
  /** Text was left in the field without choosing a station. */
  readonly unresolved = signal(false);
  readonly query$ = new Subject<string>();
  readonly suggestions = toSignal(
    this.query$.pipe(switchMap((query) => this.suggest(query.trim()))),
    { initialValue: { stations: [] } as Suggestions },
  );

  /** A space when there is nothing to say: an empty key is an error for the translation. */
  readonly announcement = computed(() => {
    const { message } = this.suggestions();
    return !message || message === 'SEARCH.SEARCHING' ? ' ' : message;
  });

  private chosen: Station | null = null;

  constructor() {
    // The station may also come from the URL, the map, a recent search or a swap.
    effect(() => {
      this.chosen = this.selectedStation();
      this.searchControl.setValue(this.chosen?.name ?? '');
      this.unresolved.set(false);
    });
  }

  /** A station or, to try a failed search again, the text typed. */
  onOptionSelected(choice: Station | string): void {
    if (typeof choice !== 'string') return this.onStationSelected(choice);
    this.query$.next(choice);
    // Material closes the list after any choice
    setTimeout(() => this.trigger().openPanel());
  }

  private onStationSelected(station: Station): void {
    this.chosen = station;
    this.searchControl.setValue(station.name);
    this.unresolved.set(false);
    this.query$.next('');
    this.stationSelected.emit(station);
  }

  onClear(): void {
    this.chosen = null;
    this.searchControl.setValue('');
    this.unresolved.set(false);
    this.query$.next('');
    this.field().nativeElement.focus();
    this.stationCleared.emit();
  }

  onVoice(text: string): void {
    this.field().nativeElement.focus();
    this.searchControl.setValue(text);
    this.query$.next(text);
    this.trigger().openPanel();
  }

  /** The "next field" key of a phone keyboard moves the focus without closing the suggestions. */
  onBlur({ relatedTarget }: FocusEvent): void {
    const outside = relatedTarget instanceof HTMLElement && !relatedTarget.closest('[role=listbox]');
    if (outside) this.trigger().closePanel();
    this.onLeave();
  }

  /** What the field shows must be what will be searched. */
  onLeave(): void {
    if (this.trigger().panelOpen || document.activeElement === this.field().nativeElement) return;
    if (this.chosen) this.searchControl.setValue(this.chosen.name);
    this.unresolved.set(!this.chosen && this.searchControl.value !== '');
    this.query$.next('');
  }

  displayStation(station: Station | string | null): string {
    return typeof station === 'string' ? station : (station?.name ?? '');
  }

  private suggest(query: string): Observable<Suggestions> {
    if (query.length === 0) return of({ stations: [] });
    if (query.length < 2) return of({ stations: [], message: 'SEARCH.MIN_CHARS' });
    return concat(
      of({ stations: [], message: 'SEARCH.SEARCHING' }),
      timer(200).pipe(
        // One more than shown, to know whether some are left out
        switchMap(() => this.stationService.search(query, MAX_SUGGESTIONS + 1)),
        map((stations) => ({
          stations: stations.slice(0, MAX_SUGGESTIONS),
          message: !stations.length ? 'SEARCH.NO_RESULTS' : stations.length > MAX_SUGGESTIONS ? 'SEARCH.MORE' : undefined,
        })),
        catchError(() => of({ stations: [], message: 'SEARCH.FAILED' })),
      ),
    );
  }
}
