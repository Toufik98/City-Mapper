import {
  Component,
  OnDestroy,
  ChangeDetectionStrategy,
  ElementRef,
  afterNextRender,
  afterRenderEffect,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Store } from '@ngrx/store';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import * as L from 'leaflet';
import { environment } from '../../../environments/environment';
import { METRO_LINE_COLORS } from '../../core/constants/metro-lines';
import { AccessibilityService } from '../../core/services/accessibility.service';
import { ExplorationService } from '../../core/services/exploration.service';
import { TripService } from '../../core/services/trip.service';
import { compareLines, lineLabel } from '../../core/utils/metro-line';
import { LegendControl } from './controls/legend-control';
import { ExplorationLayer } from './layers/exploration-layer';
import { LineLayer } from './layers/line-layer';
import { RouteLayer } from './layers/route-layer';
import { StationLayer } from './layers/station-layer';
import { selectDeparture, selectItinerary } from '../../store/route/route.selectors';
import { selectStationByPlatform, selectStationGroups, selectTracks } from '../../store/station/station.selectors';
import { setMapZoom } from '../../store/ui/ui.actions';
import { selectSidebarOpen } from '../../store/ui/ui.selectors';

/** Space the floating panel takes over the map, on large screens. */
const PANEL_WIDTH = 412;

@Component({
  selector: 'app-map',
  standalone: true,
  imports: [TranslateModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<div #mapContainer class="map-container" [class.exploring]="exploration.exploration()" role="region" [attr.aria-label]="'MAP.LABEL' | translate"></div>`,
  styles: [`
    :host {
      display: block;
      width: 100%;
      height: 100%;
      position: relative;
    }

    .map-container {
      width: 100%;
      height: 100%;
    }

    :host ::ng-deep .cm-legend-control {
      background: var(--cm-surface);
      color: var(--cm-on-surface);
      border-radius: var(--cm-radius-md);
      box-shadow: var(--cm-shadow-2);
      padding: 0 12px;
      max-height: min(300px, 32dvh);
      overflow-y: auto;
      font-size: 13px;
    }

    :host ::ng-deep .cm-legend-header {
      min-height: 44px;
      line-height: 44px;
      font-weight: 600;
      cursor: pointer;
    }

    :host ::ng-deep .cm-legend-body {
      list-style: none;
      padding-bottom: 8px;
    }

    :host ::ng-deep .cm-legend-item {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 2px 0;
    }

    :host ::ng-deep .cm-legend-color {
      width: 16px;
      height: 16px;
      border-radius: 50%;
      flex-shrink: 0;
    }

    :host ::ng-deep .cm-line-number span {
      display: grid;
      place-items: center;
      width: 20px;
      height: 20px;
      border-radius: 50%;
      box-shadow: 0 0 0 1.5px #ffffff;
      font-size: 11px;
      font-weight: 700;
    }

    :host ::ng-deep .cm-route-outline {
      stroke: var(--cm-on-surface);
    }

    :host ::ng-deep .exploring .cm-station {
      opacity: 0.3;
    }

    :host ::ng-deep .exploring :is(.cm-change-label, .cm-route-dot) {
      display: none;
    }

    @media (max-width: 768px) {
      :host ::ng-deep .exploring .cm-legend-control {
        display: none;
      }
    }

    /* No line of the network is black or white */
    :host ::ng-deep .cm-explored-link {
      stroke: var(--cm-on-surface);
    }

    :host ::ng-deep .cm-explored-station {
      fill: var(--cm-on-surface);
      stroke: var(--cm-surface);
    }

    :host ::ng-deep .cm-explored-halo {
      stroke: #FFFFFF;
    }

    :host ::ng-deep .cm-explored-head {
      stroke: var(--cm-examined);
    }
  `],
})
export class MapComponent implements OnDestroy {
  private readonly mapContainer = viewChild.required<ElementRef<HTMLDivElement>>('mapContainer');
  private readonly store = inject(Store);
  private readonly accessibility = inject(AccessibilityService);
  private readonly translate = inject(TranslateService);
  private readonly trip = inject(TripService);
  readonly exploration = inject(ExplorationService);

  private readonly stations = this.store.selectSignal(selectStationGroups);
  private readonly byPlatform = this.store.selectSignal(selectStationByPlatform);
  private readonly tracks = this.store.selectSignal(selectTracks);
  private readonly steps = this.store.selectSignal(selectItinerary);
  private readonly departure = this.store.selectSignal(selectDeparture);
  private readonly sidebarOpen = this.store.selectSignal(selectSidebarOpen);
  /** Emits once the texts are there, then at each change of language. */
  private readonly language = toSignal(this.translate.onLangChange);

  private readonly lineLayer = new LineLayer(this.accessibility);
  private readonly stationLayer = new StationLayer(this.accessibility);
  private readonly routeLayer = new RouteLayer(this.accessibility);
  private readonly explorationLayer = new ExplorationLayer();
  private readonly legend = new LegendControl({ position: 'bottomright' });
  private zoomControl: L.Control.Zoom | null = null;
  private readonly map = signal<L.Map | null>(null);
  private readonly resize = new ResizeObserver(() => {
    this.map()?.invalidateSize({ pan: false });
    if (!this.moved) this.fit();
  });
  /** The visitor chose what to look at: leave it alone until the next journey. */
  private moved = false;

  constructor() {
    afterNextRender(() => this.initMap());

    effect(() => {
      if (!this.map()) return;
      this.lineLayer.setTracks(this.tracks(), this.steps().length > 0);
      if (!this.moved) this.fit();
    });

    effect(() => {
      this.language();
      const map = this.map();
      if (!map) return;
      this.stationLayer.setStations(this.stations(), (station) => {
        const lines = station.lines.map((line) => this.lineText(line)).join(', ');
        return `<strong>${station.name}</strong><br>${lines}`;
      });
      this.stationLayer.scaleTo(map.getZoom());
    });

    effect(() => {
      this.language();
      if (!this.map()) return;
      this.routeLayer.displayRoute(this.steps(), {
        departure: this.translate.instant('MAP.DEPARTURE'),
        arrival: this.translate.instant('MAP.ARRIVAL'),
      });
    });

    effect(() => {
      if (!this.map()) return;
      this.explorationLayer.setRun(this.exploration.run(), this.byPlatform());
      this.explorationLayer.show(untracked(this.exploration.step));
    });

    effect(() => this.explorationLayer.show(this.exploration.step()));

    // A new journey, or none, is worth a new framing. Once the page shows it: names and legend that
    // the search of the engine still hides have no size, and names would be placed as if they were not there
    afterRenderEffect(() => {
      this.steps();
      this.sidebarOpen();
      this.exploration.exploration();
      this.moved = false;
      this.fit();
    });

    effect(() => {
      this.language();
      const map = this.map();
      if (map) this.labelControls(map);
    });
  }

  ngOnDestroy(): void {
    this.resize.disconnect();
    this.routeLayer.clear();
    this.map()?.remove();
  }

  private initMap(): void {
    const { center, defaultZoom, minZoom, maxZoom, tileUrl, tileAttribution } = environment.map;

    const map = L.map(this.mapContainer().nativeElement, {
      center: [center.lat, center.lng],
      zoom: defaultZoom,
      minZoom,
      maxZoom,
      zoomControl: false,
      // Quarter steps let the network fill the space available
      zoomSnap: 0.25,
      zoomDelta: 1,
    });

    // Drawn over the base map, the network stands on its own when the tiles do not come
    L.tileLayer(tileUrl, { attribution: tileAttribution }).addTo(map);
    this.lineLayer.addTo(map);
    this.stationLayer.addTo(map);
    this.routeLayer.addTo(map);
    this.explorationLayer.addTo(map);
    // Its texts are in the panel; the drawing has nothing to read out
    for (const pane of ['overlayPane', 'markerPane', 'tooltipPane']) map.getPane(pane)!.ariaHidden = 'true';
    this.legend.addTo(map);

    map.on('zoomend', () => {
      this.stationLayer.scaleTo(map.getZoom());
      this.explorationLayer.scaleTo(map.getZoom());
      this.store.dispatch(setMapZoom({ zoom: map.getZoom() }));
    });
    map.on('dragstart', () => (this.moved = true));
    map.on('click', (event) => {
      const station = this.stationLayer.nearest(map, event.containerPoint);
      if (station) this.trip.setStation(this.departure() ? 'arrival' : 'departure', station);
    });

    this.map.set(map);
    this.resize.observe(this.mapContainer().nativeElement);
  }

  /** Frames the journey, or the whole network, in the part of the map left visible. */
  private fit(): void {
    const route = this.routeLayer.getBounds();
    const bounds = route ?? this.lineLayer.getBounds();
    if (!bounds) return;
    // Room for everything both algorithms explored, so that the map holds still from one to the other
    for (const { platformId } of this.exploration.exploration()?.runs.flatMap((run) => run.visited) ?? []) {
      const station = this.byPlatform().get(platformId);
      if (station?.latitude && station.longitude) bounds.extend([station.latitude, station.longitude]);
    }
    const panelShown = this.sidebarOpen() || this.trip.isOpen();
    const wide = window.matchMedia('(min-width: 769px)').matches;
    const behindPanel = panelShown && wide;
    const exploring = this.exploration.exploration() !== null;
    this.map()?.fitBounds(bounds, {
      // A route needs room for its labels, and to stay clear of the controls: on the right of wide
      // screens, in the corners of narrow ones
      paddingTopLeft: [(behindPanel ? PANEL_WIDTH : 0) + (route ? 40 : 12), route ? 48 : 12],
      paddingBottomRight: !route ? [12, 12] : wide ? [190, 48] : exploring ? [84, 28] : [84, 84],
      animate: false,
    });
  }

  private labelControls(map: L.Map): void {
    this.zoomControl?.remove();
    this.zoomControl = L.control
      .zoom({
        position: 'topright',
        zoomInTitle: this.translate.instant('MAP.ZOOM_IN'),
        zoomOutTitle: this.translate.instant('MAP.ZOOM_OUT'),
      })
      .addTo(map);

    map.attributionControl
      .setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>')
      .getContainer()!.lang = this.translate.getCurrentLang();

    this.legend.update(
      this.translate.instant('MAP.LEGEND'),
      Object.keys(METRO_LINE_COLORS)
        .sort(compareLines)
        .map((line) => ({
          label: this.lineText(line),
          color: this.accessibility.getLineColor(line),
          dash: this.accessibility.isAccessibilityMode ? this.accessibility.getDashPattern(line) : undefined,
        })),
    );
  }

  private lineText(line: string): string {
    return this.translate.instant('LINE', { line: lineLabel(line) });
  }
}
