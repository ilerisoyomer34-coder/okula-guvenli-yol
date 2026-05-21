import type { LatLng, Route } from '../types';
import { pointAtProgress } from '../lib/walker';

// ============================================================================
// Rota servisi - iki sağlayıcı + waypoint perturbation fallback'i
//   1. OSRM public demo (varsayılan, anahtar GEREKMEZ)
//   2. OpenRouteService (.env'de VITE_ORS_API_KEY varsa otomatik)
//   + Eğer 1'den az alternatif gelirse, sentezlenmiş alternatif üretir
// ============================================================================

const ORS_API_KEY = import.meta.env.VITE_ORS_API_KEY as string | undefined;
const OSRM_URL = 'https://routing.openstreetmap.de/routed-foot/route/v1/foot';

type OsrmResponse = {
  code: string;
  routes: Array<{
    geometry: { coordinates: [number, number][]; type: 'LineString' };
    distance: number;
    duration: number;
  }>;
};

async function osrmRequest(waypoints: LatLng[], alternatives: boolean): Promise<Route[]> {
  // OSRM koordinat sırası: lon,lat (GeoJSON ile aynı, Leaflet'in tersi)
  const coords = waypoints.map(p => `${p[1]},${p[0]}`).join(';');
  const params = `overview=full&geometries=geojson&alternatives=${alternatives ? 'true' : 'false'}&steps=false`;
  const url = `${OSRM_URL}/${coords}?${params}`;

  const response = await fetch(url);
  if (!response.ok) throw new Error(`OSRM isteği başarısız: ${response.status}`);
  const data = (await response.json()) as OsrmResponse;
  if (data.code !== 'Ok') throw new Error(`OSRM hatası: ${data.code}`);

  return data.routes.map((r, idx) => ({
    id: `route-${Date.now()}-${idx}`,
    coordinates: r.geometry.coordinates.map(([lon, lat]) => [lat, lon] as LatLng),
    distanceMeters: r.distance,
    durationSeconds: r.duration,
  }));
}

// Bir noktayı verilen yönde belirli metre kadar öteleyerek yeni nokta üret
function offsetByMeters(point: LatLng, dxMeters: number, dyMeters: number): LatLng {
  const latToM = 111320;
  const lonToM = 111320 * Math.cos((point[0] * Math.PI) / 180);
  return [point[0] + dyMeters / latToM, point[1] + dxMeters / lonToM];
}

// Rotanın t civarındaki yönü (unit vector) - perpendicular hesaplaması için
function directionAt(route: LatLng[], t: number): { dx: number; dy: number } {
  const p1 = pointAtProgress(route, Math.max(0, t - 0.05));
  const p2 = pointAtProgress(route, Math.min(1, t + 0.05));
  const latToM = 111320;
  const lonToM = 111320 * Math.cos((p1[0] * Math.PI) / 180);
  const dx = (p2[1] - p1[1]) * lonToM;
  const dy = (p2[0] - p1[0]) * latToM;
  const len = Math.hypot(dx, dy) || 1;
  return { dx: dx / len, dy: dy / len };
}

// İki rotanın koordinatları yeterince farklı mı? (basit ortalama uzaklık)
function areRoutesDifferent(a: Route, b: Route, minMetersAvg = 30): boolean {
  if (a.coordinates.length === 0 || b.coordinates.length === 0) return true;
  const sampleCount = Math.min(10, a.coordinates.length);
  let totalDelta = 0;
  for (let i = 0; i < sampleCount; i++) {
    const t = i / Math.max(1, sampleCount - 1);
    const pa = pointAtProgress(a.coordinates, t);
    const pb = pointAtProgress(b.coordinates, t);
    const latToM = 111320;
    const lonToM = 111320 * Math.cos((pa[0] * Math.PI) / 180);
    totalDelta += Math.hypot((pa[1] - pb[1]) * lonToM, (pa[0] - pb[0]) * latToM);
  }
  return totalDelta / sampleCount > minMetersAvg;
}

// Ana rotanın orta noktasından dik sapan iki yan rota sentezle
async function synthesizePerturbedRoutes(
  primary: Route,
  start: LatLng,
  school: LatLng,
  offsetMeters = 250,
): Promise<Route[]> {
  const midpoint = pointAtProgress(primary.coordinates, 0.5);
  const dir = directionAt(primary.coordinates, 0.5);
  // Perpendicular vector = (-dy, dx) yönünde
  const perpX = -dir.dy;
  const perpY = dir.dx;

  const sideA = offsetByMeters(midpoint, perpX * offsetMeters, perpY * offsetMeters);
  const sideB = offsetByMeters(midpoint, -perpX * offsetMeters, -perpY * offsetMeters);

  const results: Route[] = [];
  for (const via of [sideA, sideB]) {
    try {
      const [route] = await osrmRequest([start, via, school], false);
      if (route && areRoutesDifferent(route, primary)) {
        results.push(route);
      }
    } catch {
      // Bir alternatif başarısız olsa diğeri yine de denenir
    }
  }
  return results;
}

async function fetchRoutesViaOsrm(start: LatLng, school: LatLng): Promise<Route[]> {
  const routes = await osrmRequest([start, school], true);
  if (routes.length === 0) return [];
  if (routes.length >= 3) return routes.slice(0, 3);

  // OSRM yeterli alternatif vermediyse perturbation ile sentezle
  const synthesized = await synthesizePerturbedRoutes(routes[0], start, school);
  const combined = [...routes];
  for (const r of synthesized) {
    if (combined.every(existing => areRoutesDifferent(existing, r))) {
      combined.push(r);
    }
    if (combined.length >= 3) break;
  }
  return combined.slice(0, 3);
}

// --- ORS (anahtar verildiyse) ---------------------------------------------
const ORS_URL = 'https://api.openrouteservice.org/v2/directions/foot-walking/geojson';

type OrsResponse = {
  features: Array<{
    geometry: { coordinates: [number, number][] };
    properties: { summary: { distance: number; duration: number } };
  }>;
};

async function fetchRoutesViaOrs(start: LatLng, school: LatLng): Promise<Route[]> {
  const body = {
    coordinates: [[start[1], start[0]], [school[1], school[0]]],
    alternative_routes: { target_count: 3, share_factor: 0.6, weight_factor: 1.6 },
  };

  const response = await fetch(ORS_URL, {
    method: 'POST',
    headers: {
      'Accept': 'application/json, application/geo+json',
      'Content-Type': 'application/json',
      'Authorization': ORS_API_KEY!,
    },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`ORS isteği başarısız: ${response.status}`);
  const data = (await response.json()) as OrsResponse;

  return data.features.map((f, idx) => ({
    id: `route-${idx}`,
    coordinates: f.geometry.coordinates.map(([lon, lat]) => [lat, lon] as LatLng),
    distanceMeters: f.properties.summary.distance,
    durationSeconds: f.properties.summary.duration,
  }));
}

// --- Public API ----------------------------------------------------------
export async function fetchAlternativeRoutes(
  start: LatLng,
  school: LatLng,
): Promise<Route[]> {
  if (ORS_API_KEY && ORS_API_KEY !== 'buraya_anahtarinizi_yapistirin') {
    return fetchRoutesViaOrs(start, school);
  }
  return fetchRoutesViaOsrm(start, school);
}
