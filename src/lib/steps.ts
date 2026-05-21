import type { LatLng, Route, SafetyFeature } from '../types';
import { haversineMeters } from './geometry';
import { PROXIMITY_THRESHOLD_M } from './scoring';

// Bir adım: ya yürüyüş segmenti ya da bir güvenlik unsurundan geçiş
export type RouteStep =
  | { kind: 'walk'; meters: number }
  | { kind: 'crossing' }
  | { kind: 'signal' }
  | { kind: 'start' }
  | { kind: 'arrive' };

// Bir noktanın rotada hangi indekse en yakın olduğunu bulur (segment endpoint)
function nearestRouteIndex(point: LatLng, route: LatLng[]): { index: number; distance: number } {
  let best = { index: 0, distance: Infinity };
  for (let i = 0; i < route.length; i++) {
    const d = haversineMeters(point, route[i]);
    if (d < best.distance) best = { index: i, distance: d };
  }
  return best;
}

// Rotaya yakın point-tipi özellikleri (geçit + ışık) rota sırasında diziyor
export function generateRouteSteps(route: Route, features: SafetyFeature[]): RouteStep[] {
  const points = features.filter(
    (f): f is Extract<SafetyFeature, { kind: 'crossing' | 'traffic_signals' }> =>
      f.kind === 'crossing' || f.kind === 'traffic_signals',
  );

  // Rotaya yakın olanları, hangi indekse düştüklerini bularak topla
  const eventsByIndex: { index: number; kind: 'crossing' | 'signal' }[] = [];
  for (const f of points) {
    const { index, distance } = nearestRouteIndex(f.position, route.coordinates);
    if (distance <= PROXIMITY_THRESHOLD_M) {
      eventsByIndex.push({
        index,
        kind: f.kind === 'crossing' ? 'crossing' : 'signal',
      });
    }
  }
  // Aynı noktada birden fazla varsa duplicate'leri ele (~10m hassasiyet)
  eventsByIndex.sort((a, b) => a.index - b.index);
  const deduped: typeof eventsByIndex = [];
  for (const ev of eventsByIndex) {
    const last = deduped[deduped.length - 1];
    if (!last || last.index !== ev.index || last.kind !== ev.kind) deduped.push(ev);
  }

  // Şimdi rota üzerinde dolaşıp adım listesini kur
  const steps: RouteStep[] = [{ kind: 'start' }];
  let cursor = 0; // route.coordinates indeksi
  let pendingMeters = 0;

  for (const ev of deduped) {
    // Olaya kadar yürünen mesafeyi topla
    while (cursor < ev.index && cursor < route.coordinates.length - 1) {
      pendingMeters += haversineMeters(route.coordinates[cursor], route.coordinates[cursor + 1]);
      cursor++;
    }
    if (pendingMeters > 5) {
      steps.push({ kind: 'walk', meters: Math.round(pendingMeters) });
      pendingMeters = 0;
    }
    steps.push({ kind: ev.kind });
  }

  // Olaylardan sonra kalan mesafe
  while (cursor < route.coordinates.length - 1) {
    pendingMeters += haversineMeters(route.coordinates[cursor], route.coordinates[cursor + 1]);
    cursor++;
  }
  if (pendingMeters > 5) {
    steps.push({ kind: 'walk', meters: Math.round(pendingMeters) });
  }
  steps.push({ kind: 'arrive' });

  return steps;
}
