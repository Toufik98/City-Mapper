import * as L from 'leaflet';
import { SegmentStation } from '../../../core/models/segment.model';
import { ItineraryStep } from '../../../core/utils/itinerary';
import { AccessibilityService } from '../../../core/services/accessibility.service';

const TRACE_MS = 4000;

/**
 * Route overlay: each ride in its line color, changes highlighted, and a dot that travels the
 * route once. The dot stays away when the visitor asked for reduced motion.
 */
export class RouteLayer {
  private readonly layerGroup = L.featureGroup();
  private animationFrame: number | null = null;

  constructor(private readonly accessibility: AccessibilityService) {}

  /**
   * @param labels - Texts of the first and last markers.
   */
  displayRoute(steps: readonly ItineraryStep[], labels: { departure: string; arrival: string }): void {
    this.clear();
    const path: L.LatLng[] = [];
    // Drawn last: markers stay above every line
    const changes: [L.LatLng, string][] = [];
    const stops: L.LatLng[] = [];

    for (const step of steps) {
      if (step.kind === 'reversal') {
        changes.push([toLatLng(step.at), step.at.name]);
        continue;
      }
      const points = (step.kind === 'ride' ? [step.from, ...step.stops] : [step.from, step.to]).map(toLatLng);
      path.push(...points);

      if (step.kind === 'ride') {
        // The outline keeps yellow readable on a light background and purple on a dark one.
        L.polyline(points, { className: 'cm-route-outline', weight: 10, interactive: false }).addTo(this.layerGroup);
        L.polyline(points, {
          color: this.accessibility.getLineColor(step.lineId),
          dashArray: this.accessibility.getDashPattern(step.lineId) || undefined,
          lineCap: 'butt',
          weight: 6,
          interactive: false,
        }).addTo(this.layerGroup);
        stops.push(...points);
      } else {
        if (step.onFoot) {
          L.polyline(points, { className: 'cm-route-outline', dashArray: '2 8', weight: 4, interactive: false }).addTo(this.layerGroup);
        }
        changes.push([points[1], step.to.name]);
      }
    }

    if (path.length < 2) return;
    for (const stop of stops) {
      L.circleMarker(stop, { radius: 3, fillColor: '#FFFFFF', color: '#333333', weight: 1, fillOpacity: 1, interactive: false }).addTo(this.layerGroup);
    }
    changes.forEach(([at, name]) => this.addMarker(at, '#FFFFFF', '#333333', name));
    this.addMarker(path[0], '#00853E', '#FFFFFF', labels.departure);
    this.addMarker(path[path.length - 1], '#C62828', '#FFFFFF', labels.arrival);
    if (!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) this.trace(path);
  }

  /**
   * Get the bounding box of the displayed route for map fitting.
   */
  getBounds(): L.LatLngBounds | null {
    const bounds = this.layerGroup.getBounds();
    return bounds.isValid() ? bounds : null;
  }

  addTo(map: L.Map): void {
    this.layerGroup.addTo(map);
  }

  clear(): void {
    if (this.animationFrame !== null) cancelAnimationFrame(this.animationFrame);
    this.animationFrame = null;
    this.layerGroup.clearLayers();
  }

  private addMarker(at: L.LatLng, fillColor: string, color: string, label: string): void {
    L.circleMarker(at, { radius: 8, fillColor, color, weight: 3, fillOpacity: 1, interactive: false })
      .bindTooltip(label, { direction: 'top', permanent: true, offset: L.point(0, -8) })
      .addTo(this.layerGroup);
  }

  private trace(path: L.LatLng[]): void {
    const dot = L.circleMarker(path[0], {
      radius: 6, fillColor: '#003B8E', color: '#FFFFFF', weight: 2, fillOpacity: 1, interactive: false,
    }).addTo(this.layerGroup);
    let start: number | null = null;

    const step = (now: number) => {
      start ??= now;
      const progress = ((now - start) / TRACE_MS) * (path.length - 1);
      const index = Math.floor(progress);
      if (index >= path.length - 1) {
        this.animationFrame = null;
        dot.remove();
        return;
      }
      const [from, to] = [path[index], path[index + 1]];
      const along = progress - index;
      dot.setLatLng([from.lat + (to.lat - from.lat) * along, from.lng + (to.lng - from.lng) * along]);
      this.animationFrame = requestAnimationFrame(step);
    };
    this.animationFrame = requestAnimationFrame(step);
  }
}

function toLatLng(station: SegmentStation): L.LatLng {
  return L.latLng(station.latitude, station.longitude);
}
