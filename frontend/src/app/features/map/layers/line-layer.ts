import * as L from 'leaflet';
import { StationConnection } from '../../../core/models/connection.model';
import { AccessibilityService } from '../../../core/services/accessibility.service';

/**
 * Leaflet layer that draws the network itself, from the track links of the engine.
 */
export class LineLayer {
  private readonly layerGroup = L.featureGroup();

  constructor(private readonly accessibility: AccessibilityService) {}

  /**
   * @param faded - Whether to step back behind a displayed route.
   */
  setTracks(tracks: StationConnection[], faded: boolean): void {
    this.layerGroup.clearLayers();

    const byLine = new Map<string, L.LatLngExpression[][]>();
    for (const track of tracks) {
      const link: L.LatLngExpression[] = [[track.fromLat, track.fromLon], [track.toLat, track.toLon]];
      byLine.set(track.lineId, [...(byLine.get(track.lineId) ?? []), link]);
    }

    for (const [lineId, links] of byLine) {
      L.polyline(links, {
        color: this.accessibility.getLineColor(lineId),
        weight: 3,
        opacity: faded ? 0.25 : 0.8,
        interactive: false,
      }).addTo(this.layerGroup);
    }
  }

  getBounds(): L.LatLngBounds | null {
    const bounds = this.layerGroup.getBounds();
    return bounds.isValid() ? bounds : null;
  }

  addTo(map: L.Map): void {
    this.layerGroup.addTo(map);
  }
}
