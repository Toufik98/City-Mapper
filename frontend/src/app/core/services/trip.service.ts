import { Injectable, inject, signal } from '@angular/core';
import { DOCUMENT, Location } from '@angular/common';
import { NavigationEnd, Router } from '@angular/router';
import { Store } from '@ngrx/store';
import { filter } from 'rxjs';
import { Algorithm } from '../models/route.model';
import { Station } from '../models/station.model';
import {
  clearRoute,
  openRoute,
  setAlgorithm,
  setArrival,
  setDeparture,
  swapStations,
} from '../../store/route/route.actions';
import { selectAlgorithm, selectArrival, selectDeparture } from '../../store/route/route.selectors';
import { loadStations } from '../../store/station/station.actions';
import { selectStationByPlatform, selectStationError } from '../../store/station/station.selectors';

/**
 * Keeps the URL and the journey in step. The URL decides: /route/:fromId/:toId shows a journey,
 * so reloading, going back and sharing the address all give the same result.
 */
@Injectable({ providedIn: 'root' })
export class TripService {
  private readonly router = inject(Router);
  private readonly store = inject(Store);
  private readonly location = inject(Location);
  private readonly document = inject(DOCUMENT);

  private readonly departure = this.store.selectSignal(selectDeparture);
  private readonly arrival = this.store.selectSignal(selectArrival);
  private readonly algorithm = this.store.selectSignal(selectAlgorithm);
  private readonly byPlatform = this.store.selectSignal(selectStationByPlatform);
  private readonly stationError = this.store.selectSignal(selectStationError);

  /** Whether the URL names a journey, be it pending, shown or impossible. */
  readonly isOpen = signal(false);

  /** Call once from the root component. */
  init(): void {
    this.router.events
      .pipe(filter((event) => event instanceof NavigationEnd))
      .subscribe(() => this.readUrl());
  }

  setStation(role: 'departure' | 'arrival', picked: Station | null): void {
    const station = picked && (this.byPlatform().get(picked.id) ?? picked);
    this.store.dispatch(role === 'departure' ? setDeparture({ station }) : setArrival({ station }));
    this.refresh();
  }

  swap(): void {
    this.store.dispatch(swapStations());
    this.refresh();
  }

  setAlgorithm(algorithm: Algorithm): void {
    this.store.dispatch(setAlgorithm({ algorithm }));
    this.refresh();
  }

  /** Shows the journey between the chosen stations. */
  find(): void {
    const from = this.departure();
    const to = this.arrival();
    if (from && to) this.open(from.id, to.id);
  }

  open(fromId: number, toId: number): void {
    // Two algorithms may pick different journeys of the same duration: the address says which.
    const queryParams = { algo: this.algorithm() };
    const url = this.router.createUrlTree(['/route', fromId, toId], { queryParams });
    // The router ignores a navigation to the current address.
    if (this.router.serializeUrl(url) === this.router.url) this.readUrl();
    else this.router.navigateByUrl(url);
  }

  close(): void {
    this.router.navigate(['/']);
  }

  /** Tries again after a network or server failure. */
  retry(): void {
    if (this.stationError()) this.store.dispatch(loadStations());
    this.readUrl();
  }

  /** Full address of the current page, including the path the application is served under. */
  shareUrl(): string {
    return this.document.location.origin + this.location.prepareExternalUrl(this.router.url);
  }

  /** While a journey is shown, any change of the request shows the new one. */
  private refresh(): void {
    if (!this.isOpen()) return;
    if (this.departure() && this.arrival()) this.find();
    else this.close();
  }

  private readUrl(): void {
    let route = this.router.routerState.snapshot.root;
    while (route.firstChild) route = route.firstChild;
    const { fromId, toId } = route.params;
    this.isOpen.set(fromId !== undefined);

    if (fromId === undefined) {
      this.store.dispatch(clearRoute());
      return;
    }
    const algorithm =
      route.queryParams['algo'] === Algorithm.DIJKSTRA ? Algorithm.DIJKSTRA : Algorithm.A_STAR;
    this.store.dispatch(openRoute({ fromId: Number(fromId), toId: Number(toId), algorithm }));
  }
}
