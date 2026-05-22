import type { LatLng, Route, SafetyFeature } from '../types';

const OVERPASS_URL = 'https://overpass-api.de/api/interpreter';

// Overpass QL response için tip - sadece ihtiyacımız olan alanlar
type OverpassElement =
  | { type: 'node'; id: number; lat: number; lon: number; tags?: Record<string, string> }
  | {
      type: 'way';
      id: number;
      geometry: { lat: number; lon: number }[];
      tags?: Record<string, string>;
    };

type OverpassResponse = {
  elements: OverpassElement[];
};

// Birden fazla rotanın koordinatlarını sarmalayan bbox + biraz padding (50m ~ 0.00045°)
function computeBbox(routes: Route[]): [number, number, number, number] {
  const allPoints = routes.flatMap(r => r.coordinates);
  let minLat = Infinity, maxLat = -Infinity, minLon = Infinity, maxLon = -Infinity;
  for (const [lat, lon] of allPoints) {
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
    if (lon < minLon) minLon = lon;
    if (lon > maxLon) maxLon = lon;
  }
  const pad = 0.00045; // ~50m
  return [minLat - pad, minLon - pad, maxLat + pad, maxLon + pad];
}

export async function fetchSafetyFeatures(routes: Route[]): Promise<SafetyFeature[]> {
  if (routes.length === 0) return [];

  const [south, west, north, east] = computeBbox(routes);
  const bbox = `${south},${west},${north},${east}`;

  // Tek Overpass sorgusu - 3 farklı tag türünü birleştirerek alır
  // out body geometry; -> way'ler için tam geometriyi getirir
  // Genişletilmiş sorgu - Türkiye'de OSM yaya altyapısı tag çeşitliliğini yakalar
  const query = `
    [out:json][timeout:25];
    (
      node["highway"="crossing"](${bbox});
      node["crossing"~"marked|zebra|traffic_signals|uncontrolled"](${bbox});
      node["highway"="traffic_signals"](${bbox});
      way["highway"="footway"](${bbox});
      way["highway"="pedestrian"](${bbox});
      way["footway"="sidewalk"](${bbox});
      way["highway"="path"]["foot"!="no"](${bbox});
      way["sidewalk"~"yes|both|left|right|separate"](${bbox});
      way["sidewalk:left"~"yes|separate"](${bbox});
      way["sidewalk:right"~"yes|separate"](${bbox});
      way["sidewalk:both"~"yes|separate"](${bbox});
    );
    out geom;
  `;

  const response = await fetch(OVERPASS_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'data=' + encodeURIComponent(query),
  });

  if (!response.ok) {
    throw new Error(`Overpass isteği başarısız: ${response.status}`);
  }

  const data = (await response.json()) as OverpassResponse;
  const features: SafetyFeature[] = [];

  // Aynı node'un iki farklı tag yüzünden iki kez sayılmasını önle
  const seenNodes = new Set<number>();

  for (const el of data.elements) {
    if (el.type === 'node') {
      if (seenNodes.has(el.id)) continue;
      const tags = el.tags ?? {};
      const isCrossing =
        tags.highway === 'crossing' ||
        tags.crossing === 'marked' ||
        tags.crossing === 'zebra' ||
        tags.crossing === 'uncontrolled';
      const isSignal =
        tags.highway === 'traffic_signals' || tags.crossing === 'traffic_signals';

      if (isSignal) {
        features.push({ kind: 'traffic_signals', id: el.id, position: [el.lat, el.lon] });
        seenNodes.add(el.id);
      } else if (isCrossing) {
        features.push({ kind: 'crossing', id: el.id, position: [el.lat, el.lon] });
        seenNodes.add(el.id);
      }
    } else if (el.type === 'way' && el.geometry) {
      features.push({
        kind: 'sidewalk_segment',
        id: el.id,
        coordinates: el.geometry.map(g => [g.lat, g.lon] as LatLng),
      });
    }
  }

  return features;
}
