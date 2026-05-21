import type { LatLng } from '../types';
import { haversineMeters } from './geometry';

// Rota üzerinde t ∈ [0, 1] parametresine göre coğrafi konum döndürür.
// Kümülatif segment uzunluklarına göre lineer interpolate eder.
export function pointAtProgress(route: LatLng[], t: number): LatLng {
  if (route.length === 0) return [0, 0];
  if (route.length === 1) return route[0];

  const clamped = Math.max(0, Math.min(1, t));
  if (clamped === 0) return route[0];
  if (clamped === 1) return route[route.length - 1];

  // Toplam ve segment-segment uzunlukları
  const segLens: number[] = [];
  let total = 0;
  for (let i = 0; i < route.length - 1; i++) {
    const d = haversineMeters(route[i], route[i + 1]);
    segLens.push(d);
    total += d;
  }

  // Hedef mesafe hangi segmente düşüyor?
  const target = clamped * total;
  let cumulative = 0;
  for (let i = 0; i < segLens.length; i++) {
    if (cumulative + segLens[i] >= target) {
      const local = (target - cumulative) / segLens[i];
      const a = route[i];
      const b = route[i + 1];
      return [a[0] + (b[0] - a[0]) * local, a[1] + (b[1] - a[1]) * local];
    }
    cumulative += segLens[i];
  }
  return route[route.length - 1];
}
