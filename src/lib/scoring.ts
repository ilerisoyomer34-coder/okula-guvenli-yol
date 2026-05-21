// ============================================================================
// GÜVENLİK SKOR ALGORİTMASI
// ============================================================================
// Sunumdaki "güçlü savunma cümlesi"ni destekleyen algoritmik kalp.
// Ağırlıkları ve eşikleri kolay değiştirilebilir tuttum - sunumda
// "okul yaşına göre ayarlanabilir parametreler" diyebilirsin.
// ============================================================================

import type { Route, SafetyFeature, SafetyScore } from '../types';
import { pointToRouteMeters } from './geometry';

// Bir özelliğin "bu rotaya ait" sayılması için en fazla kaç metre uzakta olabilir?
// 25m = yaklaşık bir blok / caddenin diğer tarafı - okul yolu için makul
export const PROXIMITY_THRESHOLD_M = 25;

// Kaldırım segmenti için daha sıkı eşik - kaldırım rotanın hemen yanında olmalı
const SIDEWALK_THRESHOLD_M = 10;

// Skor ağırlıkları - sunumda anlatımı kolay sayılar seçildi
export const WEIGHTS = {
  crossing: 3,      // Her yaya geçidi +3 puan
  signal: 2,        // Her trafik ışığı +2 puan
  sidewalkRatio: 10, // Kaldırım oranı (0-1) × 10 → maks +10 puan
};

// ----------------------------------------------------------------------------
// Rotaya yakın point-tipli güvenlik unsurlarını sayar (geçit + ışık).
// pointToRouteMeters: bir noktanın polyline'a en kısa mesafesi.
// PROXIMITY_THRESHOLD_M'den yakınsa o rotaya "ait" kabul edilir.
// ----------------------------------------------------------------------------
export function countNearbyFeatures(
  route: Route,
  features: SafetyFeature[],
): { crossings: number; signals: number } {
  let crossings = 0;
  let signals = 0;

  for (const f of features) {
    if (f.kind !== 'crossing' && f.kind !== 'traffic_signals') continue;
    const distance = pointToRouteMeters(f.position, route.coordinates);
    if (distance <= PROXIMITY_THRESHOLD_M) {
      if (f.kind === 'crossing') crossings++;
      else signals++;
    }
  }
  return { crossings, signals };
}

// ----------------------------------------------------------------------------
// Rotanın kaldırımla "örtüşme" oranını (0-1) tahmin eder.
// Yaklaşım: rota üzerindeki her nokta için en yakın kaldırım segmentine olan
// mesafeyi bul; SIDEWALK_THRESHOLD_M altındaysa "kapsanmış" say. Oranı döndür.
//
// NOT: OSRM rotaları yoğun nokta verir (her ~10m bir nokta) - bu yüzden basit
// nokta-bazlı yaklaşım yeterince hassas. Daha rafine bir yöntem: segment
// uzunluklarını ağırlık olarak kullanmak. Sunumda "v1 implementation" denebilir.
// ----------------------------------------------------------------------------
export function computeSidewalkRatio(
  route: Route,
  features: SafetyFeature[],
): number {
  const sidewalks = features.filter((f) => f.kind === 'sidewalk_segment');
  if (sidewalks.length === 0 || route.coordinates.length === 0) return 0;

  let coveredPoints = 0;
  for (const point of route.coordinates) {
    // Bu nokta herhangi bir kaldırım segmentine yakın mı?
    let minDistance = Infinity;
    for (const s of sidewalks) {
      if (s.kind !== 'sidewalk_segment') continue;
      const d = pointToRouteMeters(point, s.coordinates);
      if (d < minDistance) {
        minDistance = d;
        if (minDistance < SIDEWALK_THRESHOLD_M) break; // erken çıkış
      }
    }
    if (minDistance <= SIDEWALK_THRESHOLD_M) coveredPoints++;
  }
  return coveredPoints / route.coordinates.length;
}

// ----------------------------------------------------------------------------
// Ham skoru kullanıcı dostu etikete çevirir.
// Tipik bir Moda yolculuğunda (800m): 2-3 geçit + 1-2 ışık + %80 kaldırım
// ≈ 6 + 3 + 8 = ~17 puan. Eşikleri buna göre kalibre ettim:
//   ≥15 puan -> safe
//   ≥8 puan  -> medium
//   <8 puan  -> risky
// ----------------------------------------------------------------------------
export function getSafetyLabel(totalScore: number): 'safe' | 'medium' | 'risky' {
  if (totalScore >= 15) return 'safe';
  if (totalScore >= 8) return 'medium';
  return 'risky';
}

// ----------------------------------------------------------------------------
// Ana skor fonksiyonu - yukarıdaki üçünü birleştirir
// ----------------------------------------------------------------------------
export function calculateSafetyScore(
  route: Route,
  features: SafetyFeature[],
): SafetyScore {
  const { crossings, signals } = countNearbyFeatures(route, features);
  const sidewalkRatio = computeSidewalkRatio(route, features);

  const totalScore =
    WEIGHTS.crossing * crossings +
    WEIGHTS.signal * signals +
    WEIGHTS.sidewalkRatio * sidewalkRatio;

  return {
    routeId: route.id,
    totalScore: Math.round(totalScore * 10) / 10,
    crossingsNear: crossings,
    signalsNear: signals,
    sidewalkRatio,
    label: getSafetyLabel(totalScore),
  };
}
