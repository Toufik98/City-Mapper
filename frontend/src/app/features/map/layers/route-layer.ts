import * as L from 'leaflet';
import { SegmentStation } from '../../../core/models/segment.model';
import { ItineraryStep } from '../../../core/utils/itinerary';
import { AccessibilityService } from '../../../core/services/accessibility.service';
import { lineNumberMarker } from './line-number';

const TRACE_MS = 4000;
/** Half the width of the marks of departure, arrival and changes, with their edge. */
const POINT_PX = 10;

/** Where a name stands from its point. */
type Side = 'top' | 'bottom' | 'left' | 'right';

/**
 * Route overlay: each ride in its line color, changes highlighted, and a dot that travels the
 * route once. The dot stays away when the visitor asked for reduced motion.
 */
export class RouteLayer {
  private readonly layerGroup = L.featureGroup();
  private animationFrame: number | null = null;
  /** By importance: when two names overlap, the first one stays. */
  private labels: { label: L.Tooltip; directions: Side[] }[] = [];
  /** Departure, arrival and changes. */
  private points: L.LatLng[] = [];
  /** Line numbers, with the places each may take along its ride, the middle first. */
  private numbers: { marker: L.Marker; places: L.LatLng[] }[] = [];
  private map: L.Map | null = null;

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
        const dashArray = this.accessibility.getDashPattern(step.lineId);
        // Between the dashes, white rather than the dark outline
        if (dashArray) L.polyline(points, { color: '#FFFFFF', lineCap: 'butt', weight: 6, interactive: false }).addTo(this.layerGroup);
        L.polyline(points, {
          color: this.accessibility.getLineColor(step.lineId),
          dashArray: dashArray || undefined,
          lineCap: 'butt',
          weight: 6,
          interactive: false,
        }).addTo(this.layerGroup);
        stops.push(...points);
        if (this.accessibility.isAccessibilityMode) {
          const places = middlesFirst(points);
          const marker = lineNumberMarker(places[0], step.lineId, this.accessibility, 'on-route').addTo(this.layerGroup);
          this.numbers.push({ marker, places });
        }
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
    // Changes are named below, the ends above: fewer names meet
    const named = changes.map(([at, name]) => this.addMarker(at, '#FFFFFF', '#333333', name, 'bottom', 'cm-change-label'));
    const departure = this.addMarker(path[0], '#00853E', '#FFFFFF', labels.departure, 'top');
    const arrival = this.addMarker(path[path.length - 1], '#C62828', '#FFFFFF', labels.arrival, 'top');
    this.labels = [
      { label: departure, directions: ['top'] },
      { label: arrival, directions: ['top'] },
      ...named.map((label) => ({ label, directions: ['bottom', 'top', 'left', 'right'] as Side[] })),
    ];
    this.points = [path[0], path[path.length - 1], ...changes.map(([at]) => at)];
    this.declutter();
    if (!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) this.trace(path);
  }

  /**
   * Keeps names off each other and off the controls: below its point, else on another side, else
   * hidden. Then line numbers, off all that and off the points. The panel gives them all.
   */
  declutter(): void {
    const controls = this.map?.getContainer().querySelectorAll('.leaflet-control-zoom, .cm-legend-control') ?? [];
    const taken = [...controls].map((control) => control.getBoundingClientRect());
    for (const { label, directions } of this.labels) {
      const free = directions.some((direction) => {
        label.options.direction = direction;
        label.options.offset = labelOffset(direction);
        label.update();
        const box = label.getElement()!.getBoundingClientRect();
        if (taken.some((other) => overlap(box, other))) return false;
        taken.push(box);
        return true;
      });
      label.getElement()!.style.visibility = free ? '' : 'hidden';
    }

    if (!this.map || !this.numbers.length) return;
    const { left, top } = this.map.getContainer().getBoundingClientRect();
    for (const point of this.points) {
      const { x, y } = this.map.latLngToContainerPoint(point);
      taken.push(new DOMRect(left + x - POINT_PX, top + y - POINT_PX, 2 * POINT_PX, 2 * POINT_PX));
    }
    for (const { marker, places } of this.numbers) {
      const free = places.some((place) => {
        const box = marker.setLatLng(place).getElement()!.getBoundingClientRect();
        if (taken.some((other) => overlap(box, other))) return false;
        taken.push(box);
        return true;
      });
      marker.getElement()!.style.visibility = free ? '' : 'hidden';
    }
  }

  /**
   * Get the bounding box of the displayed route for map fitting.
   */
  getBounds(): L.LatLngBounds | null {
    const bounds = this.layerGroup.getBounds();
    return bounds.isValid() ? bounds : null;
  }

  addTo(map: L.Map): void {
    this.map = map;
    map.on('moveend', () => this.declutter());
    this.layerGroup.addTo(map);
  }

  clear(): void {
    if (this.animationFrame !== null) cancelAnimationFrame(this.animationFrame);
    this.animationFrame = null;
    this.layerGroup.clearLayers();
    this.labels = [];
    this.points = [];
    this.numbers = [];
  }

  private addMarker(at: L.LatLng, fillColor: string, color: string, label: string, direction: Side, className = ''): L.Tooltip {
    const marker = L.circleMarker(at, { radius: 8, fillColor, color, weight: 3, fillOpacity: 1, interactive: false })
      .bindTooltip(label, { className, direction, permanent: true, offset: labelOffset(direction) })
      .addTo(this.layerGroup);
    return marker.getTooltip()!;
  }

  private trace(path: L.LatLng[]): void {
    const dot = L.circleMarker(path[0], {
      className: 'cm-route-dot', radius: 6, fillColor: '#003B8E', color: '#FFFFFF', weight: 2, fillOpacity: 1, interactive: false,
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

function overlap(a: DOMRect, b: DOMRect): boolean {
  return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}

/** The middle of each stretch between two stops, from the centre of the ride outwards. */
function middlesFirst(points: L.LatLng[]): L.LatLng[] {
  const centre = (points.length - 2) / 2;
  return points
    .slice(1)
    .map((to, i) => ({ at: L.latLng((points[i].lat + to.lat) / 2, (points[i].lng + to.lng) / 2), away: Math.abs(i - centre) }))
    .sort((a, b) => a.away - b.away)
    .map(({ at }) => at);
}

function labelOffset(direction: Side): L.Point {
  return { top: L.point(0, -8), bottom: L.point(0, 8), left: L.point(-8, 0), right: L.point(8, 0) }[direction];
}

function toLatLng(station: SegmentStation): L.LatLng {
  return L.latLng(station.latitude, station.longitude);
}
