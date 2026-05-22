// ============================================================================
// GÜVENLİK SKOR ALGORİTMASI
// ============================================================================
// 3 prensip:
//   1. Ham puan = ağırlıklı toplam (geçit + ışık + kaldırım oranı)
//   2. Distance-normalize: skor/km - kısa/uzun rotaları adil karşılaştırmak için
//   3. Relative label: 3 rotanın kendi içinde sıralamasıyla "güvenli/orta/riskli"
// ============================================================================

import type { Route, SafetyFeature, SafetyScore } from '../types';
import { pointToRouteMeters } from './geometry';

export const PROXIMITY_THRESHOLD_M = 25;
const SIDEWALK_THRESHOLD_M = 15; // 10m'den 15m'e açtık - OSM kaldırım node'ları seyrek olabiliyor

export const WEIGHTS = {
  crossing: 3,
  signal: 2,
  sidewalkRatio: 10,
};

// Rotaya yakın point-tipli unsurları say (geçit + ışık)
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

// Rotanın kaldırımla örtüşme oranı (0-1)
export function computeSidewalkRatio(
  route: Route,
  features: SafetyFeature[],
): number {
  const sidewalks = features.filter((f) => f.kind === 'sidewalk_segment');
  if (sidewalks.length === 0 || route.coordinates.length === 0) return 0;

  let coveredPoints = 0;
  for (const point of route.coordinates) {
    let minDistance = Infinity;
    for (const s of sidewalks) {
      if (s.kind !== 'sidewalk_segment') continue;
      const d = pointToRouteMeters(point, s.coordinates);
      if (d < minDistance) {
        minDistance = d;
        if (minDistance < SIDEWALK_THRESHOLD_M) break;
      }
    }
    if (minDistance <= SIDEWALK_THRESHOLD_M) coveredPoints++;
  }
  return coveredPoints / route.coordinates.length;
}

// Tek rota için ham skor + scorePerKm - etiketleme YOK, batch sonrası yapılır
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

  const km = Math.max(0.1, route.distanceMeters / 1000); // 0'a bölme koruması
  const scorePerKm = totalScore / km;

  return {
    routeId: route.id,
    totalScore: Math.round(totalScore * 10) / 10,
    scorePerKm: Math.round(scorePerKm * 10) / 10,
    crossingsNear: crossings,
    signalsNear: signals,
    sidewalkRatio,
    label: 'medium', // geçici - assignRelativeLabels üzerine yazacak
  };
}

// 3 rotanın kendi içinde sıralamasına göre etiket atar.
// En yüksek scorePerKm -> safe, en düşük -> risky, ortası -> medium.
// Skorlar çok yakınsa hepsine "medium" verir (yanıltıcı ayrım yapmaz).
export function assignRelativeLabels(scores: SafetyScore[]): SafetyScore[] {
  if (scores.length === 0) return scores;
  if (scores.length === 1) {
    return [{ ...scores[0], label: 'medium' }];
  }

  const sorted = [...scores].sort((a, b) => b.scorePerKm - a.scorePerKm);
  const max = sorted[0].scorePerKm;
  const min = sorted[sorted.length - 1].scorePerKm;
  const spread = max - min;

  // Skor farkı çok küçükse (relative %20 altı veya mutlak <1 puan/km) ayrım anlamsız
  const significantSpread = spread > 1 && (max === 0 || spread / max > 0.15);

  if (!significantSpread) {
    // Hepsi benzer - hepsi medium, abartılı ayrım yapma
    return scores.map(s => ({ ...s, label: 'medium' as const }));
  }

  // İki rota varsa: en iyi safe, diğeri risky
  // Üç+ rota varsa: en iyi safe, en kötü risky, arası medium
  return scores.map(s => {
    if (s.scorePerKm === max) return { ...s, label: 'safe' as const };
    if (s.scorePerKm === min && scores.length >= 2) return { ...s, label: 'risky' as const };
    return { ...s, label: 'medium' as const };
  });
}
