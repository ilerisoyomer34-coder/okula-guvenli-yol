import type { LatLng } from '../types';

const EARTH_RADIUS_M = 6371000;

// Haversine - iki coğrafi nokta arası metre cinsinden mesafe
export function haversineMeters(a: LatLng, b: LatLng): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b[0] - a[0]);
  const dLon = toRad(b[1] - a[1]);
  const lat1 = toRad(a[0]);
  const lat2 = toRad(b[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h));
}

// Bir noktanın bir doğru parçasına (segment) en yakın mesafesi - metre
// Düz Kartezyen yaklaşım: küçük mesafelerde (<1km) yeterince doğru
function pointToSegmentMeters(p: LatLng, a: LatLng, b: LatLng): number {
  // Boylam derecesini metreye çevirme - enleme bağlı
  const latToM = 111320;
  const lonToM = 111320 * Math.cos((a[0] * Math.PI) / 180);

  const px = p[1] * lonToM, py = p[0] * latToM;
  const ax = a[1] * lonToM, ay = a[0] * latToM;
  const bx = b[1] * lonToM, by = b[0] * latToM;

  const dx = bx - ax, dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - ax, py - ay);

  // Segmentin başlangıcından projeksiyon parametresi t [0,1] arası clamplenir
  let t = ((px - ax) * dx + (py - ay) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const cx = ax + t * dx, cy = ay + t * dy;
  return Math.hypot(px - cx, py - cy);
}

// Bir noktanın rotaya (polyline) en kısa mesafesi
export function pointToRouteMeters(point: LatLng, route: LatLng[]): number {
  if (route.length < 2) return Infinity;
  let min = Infinity;
  for (let i = 0; i < route.length - 1; i++) {
    const d = pointToSegmentMeters(point, route[i], route[i + 1]);
    if (d < min) min = d;
  }
  return min;
}

// Rotanın toplam uzunluğu (metre) - segment segment haversine toplanır
export function routeLengthMeters(route: LatLng[]): number {
  let total = 0;
  for (let i = 0; i < route.length - 1; i++) {
    total += haversineMeters(route[i], route[i + 1]);
  }
  return total;
}
