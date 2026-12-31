import * as L from 'leaflet';
import { ExplorationRun } from '../../../core/models/exploration.model';
import { Station } from '../../../core/models/station.model';

/**
 * The stations an algorithm explored, each linked to the one it was reached from.
 */
export class ExplorationLayer {
  private readonly layerGroup = L.featureGroup();
  /** The platform being examined: a ring, over a wider one that sets it off from any background. */
  private readonly head = ['cm-explored-halo', 'cm-explored-head'].map((className) => L.circleMarker([0, 0], { className, fill: false, interactive: false }));
  /** What each step adds to the map: nothing when only another platform of a station is reached. */
  private steps: { at: L.LatLng | null; shapes: L.Path[] }[] = [];
  private shown = 0;
  private radius = 5;

  /**
   * @param byPlatform - The station of each platform.
   */
  setRun(run: ExplorationRun | null, byPlatform: ReadonlyMap<number, Station>): void {
    this.layerGroup.clearLayers();
    this.shown = 0;
    const seen = new Set<Station>();

    this.steps = (run?.visited ?? []).map(({ platformId, fromId }) => {
      const station = byPlatform.get(platformId);
      const at = toLatLng(station);
      if (!station || !at || seen.has(station)) return { at, shapes: [] };
      seen.add(station);

      const from = fromId === null ? null : toLatLng(byPlatform.get(fromId));
      const shapes: L.Path[] = [L.circleMarker(at, { className: 'cm-explored-station', radius: this.radius, weight: 1.5, fillOpacity: 1, interactive: false })];
      if (from) shapes.unshift(L.polyline([from, at], { className: 'cm-explored-link', weight: 3, interactive: false }));
      return { at, shapes };
    });
  }

  /** Draws the search as it stood after a number of platforms. */
  show(count: number): void {
    for (; this.shown < count && this.shown < this.steps.length; this.shown++) {
      this.steps[this.shown].shapes.forEach((shape) => this.layerGroup.addLayer(shape));
    }
    for (; this.shown > count; this.shown--) {
      this.steps[this.shown - 1].shapes.forEach((shape) => this.layerGroup.removeLayer(shape));
    }
    const at = this.steps[this.shown - 1]?.at;
    for (const ring of this.head) {
      if (at) ring.setLatLng(at).addTo(this.layerGroup).bringToFront();
      else ring.remove();
    }
  }

  /** Smaller marks when much of the network is in view. */
  scaleTo(zoom: number): void {
    this.radius = zoom < 13 ? 3 : 5;
    this.head.forEach((ring, i) => ring.setRadius(this.radius * 2.4).setStyle({ weight: this.radius + (i ? 0 : 4) }));
    for (const shape of this.steps.flatMap((step) => step.shapes)) {
      if (shape instanceof L.CircleMarker) shape.setRadius(this.radius);
    }
  }

  addTo(map: L.Map): void {
    this.layerGroup.addTo(map);
  }
}

function toLatLng(station: Station | undefined): L.LatLng | null {
  return station && station.latitude !== null && station.longitude !== null ? L.latLng(station.latitude, station.longitude) : null;
}
