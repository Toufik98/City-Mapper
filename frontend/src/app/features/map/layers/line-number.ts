import * as L from 'leaflet';
import { AccessibilityService } from '../../../core/services/accessibility.service';
import { lineNumber } from '../../../core/utils/metro-line';

/** The number of a line, written on the map where its colour is not enough. */
export function lineNumberMarker(at: L.LatLngExpression, lineId: string, accessibility: AccessibilityService, className = ''): L.Marker {
  const text = document.createElement('span');
  text.textContent = lineNumber(lineId);
  text.style.backgroundColor = accessibility.getLineColor(lineId);
  text.style.color = accessibility.getTextColor(lineId);
  return L.marker(at, {
    icon: L.divIcon({ className: `cm-line-number ${className}`, html: text, iconSize: [20, 20] }),
    interactive: false,
    keyboard: false,
  });
}
