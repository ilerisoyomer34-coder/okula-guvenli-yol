import { useEffect, useMemo } from 'react';
import { MapContainer, TileLayer, Marker, Polyline, useMapEvents, useMap } from 'react-leaflet';
import L from 'leaflet';
import type { LatLng, Route, SafetyFeature, SafetyScore } from '../types';
import { SafetyMarkers } from './SafetyMarkers';

// Erenköy, Kadıköy - pilot bölge merkezi (Erenköy meydanı civarı)
const ERENKOY_CENTER: LatLng = [40.969, 29.079];
const INITIAL_ZOOM = 16;

const startIcon = L.divIcon({
  html: '<div style="font-size:28px;line-height:1;text-shadow:0 0 4px white;">🏠</div>',
  className: '',
  iconSize: [28, 28],
  iconAnchor: [14, 14],
});

const schoolIcon = L.divIcon({
  html: '<div style="font-size:28px;line-height:1;text-shadow:0 0 4px white;">🏫</div>',
  className: '',
  iconSize: [28, 28],
  iconAnchor: [14, 14],
});

const walkerIcon = L.divIcon({
  html: `<div style="
    width:18px;height:18px;border-radius:50%;
    background:#2563eb;border:3px solid white;
    box-shadow:0 0 0 2px #2563eb, 0 0 12px rgba(37,99,235,0.6);
  "></div>`,
  className: '',
  iconSize: [18, 18],
  iconAnchor: [9, 9],
});

const ROUTE_COLORS = ['#22c55e', '#eab308', '#ef4444'];

type MapClickHandlerProps = {
  onMapClick: (latlng: LatLng) => void;
};

function MapClickHandler({ onMapClick }: MapClickHandlerProps) {
  useMapEvents({
    click: (e) => onMapClick([e.latlng.lat, e.latlng.lng]),
  });
  return null;
}

// Haritayı verilen rotaya/koordinatlara odakla - hover veya selection değişince
// targetKey stable bir string (id veya 'all' veya null) - referans değil değer karşılaştırılır
type AutoFitProps = {
  targetCoords: LatLng[] | null;
  targetKey: string | null;
};

function AutoFit({ targetCoords, targetKey }: AutoFitProps) {
  const map = useMap();
  useEffect(() => {
    if (!targetKey || !targetCoords || targetCoords.length === 0) return;
    try {
      const bounds = L.latLngBounds(targetCoords);
      if (!bounds.isValid()) return;
      map.fitBounds(bounds, { padding: [60, 60], maxZoom: 17, animate: true, duration: 0.5 });
    } catch {
      // Bounds invalid - sessizce yut, haritayı bozma
    }
    // Dep: targetKey - identity stable, sonsuz tetikleme yok
  }, [targetKey, map]);  // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

type MapViewProps = {
  start: LatLng | null;
  school: LatLng | null;
  routes: Route[];
  scores: SafetyScore[];
  safetyFeatures: SafetyFeature[];
  selectedRouteId: string | null;
  hoveredRouteId: string | null;
  walkerPosition: LatLng | null;
  onMapClick: (latlng: LatLng) => void;
  onRouteClick: (routeId: string) => void;
};

export function MapView({
  start,
  school,
  routes,
  scores,
  safetyFeatures,
  selectedRouteId,
  hoveredRouteId,
  walkerPosition,
  onMapClick,
  onRouteClick,
}: MapViewProps) {
  // Rotaları skora göre sıralı tut - useMemo ile referans stable
  const rankedRoutes = useMemo(() => {
    return [...routes].sort((a, b) => {
      const sa = scores.find(s => s.routeId === a.id)?.scorePerKm ?? 0;
      const sb = scores.find(s => s.routeId === b.id)?.scorePerKm ?? 0;
      return sb - sa;
    });
  }, [routes, scores]);

  // Odaklanma hedefi - hover > selected > tümü > yok
  const focusRoute =
    rankedRoutes.find(r => r.id === hoveredRouteId) ??
    rankedRoutes.find(r => r.id === selectedRouteId);

  // targetKey: stable string key, useEffect tetiklemesi için
  const targetKey = focusRoute
    ? `route-${focusRoute.id}`
    : (rankedRoutes.length > 0 ? `all-${rankedRoutes.map(r => r.id).join('|')}` : null);

  const targetCoords = useMemo(() => {
    if (focusRoute) return focusRoute.coordinates;
    if (rankedRoutes.length === 0) return null;
    return rankedRoutes.flatMap(r => r.coordinates);
  }, [focusRoute, rankedRoutes]);

  return (
    <MapContainer
      center={ERENKOY_CENTER}
      zoom={INITIAL_ZOOM}
      style={{ height: '100%', width: '100%' }}
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />

      <MapClickHandler onMapClick={onMapClick} />
      <AutoFit targetCoords={targetCoords} targetKey={targetKey} />

      {start && <Marker position={start} icon={startIcon} />}
      {school && <Marker position={school} icon={schoolIcon} />}

      {rankedRoutes.map((route, idx) => {
        if (route.coordinates.length < 2) return null; // defensive
        const isHovered = route.id === hoveredRouteId;
        const isSelected = route.id === selectedRouteId;
        const isFocused = isHovered || (isSelected && !hoveredRouteId);
        const anyFocus = !!hoveredRouteId || !!selectedRouteId;
        const opacity = isFocused ? 1 : (anyFocus ? 0.25 : 0.7);
        const weight = isFocused ? 8 : 4;
        const color = ROUTE_COLORS[idx] ?? '#6b7280';

        return (
          <Polyline
            key={route.id}
            positions={route.coordinates}
            pathOptions={{ color, weight, opacity }}
            eventHandlers={{ click: () => onRouteClick(route.id) }}
          />
        );
      })}

      <SafetyMarkers features={safetyFeatures} />

      {walkerPosition && <Marker position={walkerPosition} icon={walkerIcon} />}
    </MapContainer>
  );
}
