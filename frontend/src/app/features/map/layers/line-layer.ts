import * as L from 'leaflet';
import { AccessibilityService } from '../../../core/services/accessibility.service';
import { Station } from '../../../core/models/station.model';
import { Track } from '../../../store/station/station.selectors';
import { lineNumberMarker } from './line-number';

/**
 * Leaflet layer that draws the network itself, from the track links of the engine.
 */
export class LineLayer {
  private readonly layerGroup = L.featureGroup();

  constructor(private readonly accessibility: AccessibilityService) {}

  /**
   * @param faded - Whether to step back behind a displayed route.
   */
  setTracks(tracks: readonly Track[], faded: boolean): void {
    this.layerGroup.clearLayers();

    const byLine = new Map<string, Track[]>();
    for (const track of tracks.filter(isPlaced)) {
      byLine.set(track.lineId, [...(byLine.get(track.lineId) ?? []), track]);
    }

    for (const [lineId, links] of byLine) {
      L.polyline(links.map(({ from, to }) => [toLatLng(from), toLatLng(to)]), {
        color: this.accessibility.getLineColor(lineId),
        dashArray: this.accessibility.getDashPattern(lineId) || undefined,
        lineCap: 'butt',
        weight: 3,
        opacity: faded ? 0.25 : 0.8,
        interactive: false,
      }).addTo(this.layerGroup);

      if (this.accessibility.isAccessibilityMode && !faded) {
        for (const end of findEnds(links)) {
          lineNumberMarker(toLatLng(end), lineId, this.accessibility).addTo(this.layerGroup);
        }
      }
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

/** The stations of a line that a single stretch of track leads to. */
function findEnds(links: readonly Track[]): Station[] {
  const stations = links.flatMap(({ from, to }) => [from, to]);
  return stations.filter((station) => stations.indexOf(station) === stations.lastIndexOf(station));
}

function isPlaced({ from, to }: Track): boolean {
  return from.latitude !== null && to.latitude !== null;
}

function toLatLng(station: Station): L.LatLng {
  return L.latLng(station.latitude!, station.longitude!);
}
