// Outils pour fabriquer des polygones de test en mètres autour d'un point de Montpellier.
export const LNG0 = 3.88, LAT0 = 43.60;
const KX = 111320 * Math.cos((LAT0 * Math.PI) / 180), KY = 110540;

/** Convertit (x, y) en mètres depuis l'origine en [lng, lat]. */
export const pt = (x, y) => [LNG0 + x / KX, LAT0 + y / KY];

/** Anneau rectangulaire fermé (sens trigonométrique) de (x0, y0) à (x1, y1), en mètres. */
export const rect = (x0, y0, x1, y1) => [pt(x0, y0), pt(x1, y0), pt(x1, y1), pt(x0, y1), pt(x0, y0)];

export const polygon = (...anneaux) => ({ type: 'Polygon', coordinates: anneaux });
export const multi = (...polys) => ({ type: 'MultiPolygon', coordinates: polys });

export const secteur = (id, name, geometry) => ({ type: 'Feature', properties: { sector_id: String(id), name }, geometry });
export const collection = (...features) => ({ type: 'FeatureCollection', features });
