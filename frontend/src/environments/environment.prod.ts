export const environment = {
  production: true,
  apiUrl: '/projects/city-mapper/api',
  defaultLanguage: 'fr',
  cacheSize: 500,
  map: {
    center: { lat: 48.8566, lng: 2.3522 } as const,
    defaultZoom: 12,
    minZoom: 10,
    maxZoom: 18,
    tileUrl:
      'https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0' +
      '&LAYER=GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2&STYLE=normal&FORMAT=image/png' +
      '&TILEMATRIXSET=PM&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}',
    tileAttribution:
      '&copy; <a href="https://cartes.gouv.fr/">IGN – Géoplateforme</a>, <a href="https://github.com/etalab/licence-ouverte/blob/master/LO.md">Licence Ouverte</a>',
  },
};
