import * as L from 'leaflet';

export interface LegendEntry {
  readonly label: string;
  readonly color: string;
  /** Dash pattern, empty for a solid line. Given when colours alone are not enough. */
  readonly dash?: string;
}

/**
 * Custom Leaflet control displaying the metro line color legend. Folded on small screens.
 */
export class LegendControl extends L.Control {
  private container: HTMLDetailsElement | null = null;

  override onAdd(_map: L.Map): HTMLElement {
    this.container = L.DomUtil.create('details', 'cm-legend-control') as HTMLDetailsElement;
    this.container.open = window.matchMedia('(min-width: 769px)').matches;

    // Prevent map interactions when clicking the legend
    L.DomEvent.disableClickPropagation(this.container);
    L.DomEvent.disableScrollPropagation(this.container);

    return this.container;
  }

  override onRemove(_map: L.Map): void {
    this.container = null;
  }

  update(title: string, entries: LegendEntry[]): void {
    if (!this.container) return;
    this.container.innerHTML = '';
    L.DomUtil.create('summary', 'cm-legend-header', this.container).textContent = title;
    const list = L.DomUtil.create('ul', 'cm-legend-body', this.container);
    for (const { label, color, dash } of entries) {
      const item = L.DomUtil.create('li', 'cm-legend-item', list);
      if (dash === undefined) {
        L.DomUtil.create('span', 'cm-legend-color', item).style.backgroundColor = color;
      } else {
        item.innerHTML =
          `<svg width="36" height="6" aria-hidden="true"><line x2="36" y1="3" y2="3" stroke="${color}" stroke-width="5" stroke-dasharray="${dash}"/></svg>`;
      }
      L.DomUtil.create('span', 'cm-legend-label', item).textContent = label;
    }
  }
}
