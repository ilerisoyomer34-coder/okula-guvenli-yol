// Coğrafi koordinat: [enlem, boylam] - Leaflet'in beklediği sırada
export type LatLng = [number, number];

// Kullanıcının haritada seçtiği iki nokta
export type SelectionState = {
  start: LatLng | null;
  school: LatLng | null;
};

// OpenRouteService'ten dönen tek bir rota
export type Route = {
  id: string;
  coordinates: LatLng[];   // Rotanın çizilebilir noktaları
  distanceMeters: number;  // Toplam mesafe
  durationSeconds: number; // Tahmini süre
};

// OSM'den çektiğimiz güvenlik unsurları - discriminated union
export type SafetyFeature =
  | { kind: 'crossing';        position: LatLng; id: number }   // Yaya geçidi
  | { kind: 'traffic_signals'; position: LatLng; id: number }   // Trafik ışığı
  | { kind: 'sidewalk_segment'; coordinates: LatLng[]; id: number }; // Kaldırım parçası

// Skor sonucu - her rota için ayrı hesaplanır
export type SafetyScore = {
  routeId: string;
  totalScore: number;          // Ağırlıklı ham puan
  scorePerKm: number;          // Kilometre başına puan - rotalar arası fair karşılaştırma
  crossingsNear: number;       // Rotaya yakın geçit sayısı
  signalsNear: number;         // Rotaya yakın ışık sayısı
  sidewalkRatio: number;       // 0-1 arası: rota boyunca kaldırım kapsamı
  label: 'safe' | 'medium' | 'risky'; // 3 rotanın kendi içinde sıralamasından gelir
};
