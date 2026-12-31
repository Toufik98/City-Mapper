import * as L from 'leaflet';
import { Station } from '../../../core/models/station.model';
import { AccessibilityService } from '../../../core/services/accessibility.service';

/** Half of a 44 px target, the smallest comfortable size for a finger. */
const REACH_PX = 22;

/**
 * Leaflet layer with one marker per station: its line color, or white where lines meet.
 */
export class StationLayer {
  private readonly layerGroup = L.featureGroup();
  private stations: Station[] = [];

  constructor(private readonly accessibility: AccessibilityService) {}

  /**
   * @param describe - Text of the tooltip, for a station.
   */
  setStations(stations: Station[], describe: (station: Station) => string): void {
    this.layerGroup.clearLayers();
    this.stations = stations.filter((s) => s.latitude !== null && s.longitude !== null);

    for (const station of this.stations) {
      const meeting = station.lines.length > 1;
      L.circleMarker([station.latitude!, station.longitude!], {
        radius: 5,
        fillColor: meeting ? '#FFFFFF' : this.accessibility.getLineColor(station.lineId),
        color: meeting ? '#333333' : '#FFFFFF',
        weight: 1.5,
        opacity: 1,
        fillOpacity: 1,
      })
        .bindTooltip(describe(station), { direction: 'top', offset: L.point(0, -8) })
        .addTo(this.layerGroup);
    }
  }

  /** Smaller dots when the whole network is in view, so that lines stay readable. */
  scaleTo(zoom: number): void {
    this.layerGroup.eachLayer((marker) => (marker as L.CircleMarker).setRadius(zoom < 12 ? 2.5 : 5));
  }

  /** The station closest to a point of the map, if within a finger's reach. */
  nearest(map: L.Map, point: L.Point): Station | null {
    let best: Station | null = null;
    let reach = REACH_PX;
    for (const station of this.stations) {
      const distance = map
        .latLngToContainerPoint([station.latitude!, station.longitude!])
        .distanceTo(point);
      if (distance <= reach) {
        best = station;
        reach = distance;
      }
    }
    return best;
  }

  addTo(map: L.Map): void {
    this.layerGroup.addTo(map);
  }
}
