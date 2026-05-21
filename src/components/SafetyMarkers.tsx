import { Marker, Polyline, Tooltip } from 'react-leaflet';
import L from 'leaflet';
import type { SafetyFeature } from '../types';

const crossingIcon = L.divIcon({
  html: '<div style="font-size:16px;line-height:1;">🟢</div>',
  className: '',
  iconSize: [16, 16],
  iconAnchor: [8, 8],
});

const signalIcon = L.divIcon({
  html: '<div style="font-size:16px;line-height:1;">🚦</div>',
  className: '',
  iconSize: [16, 16],
  iconAnchor: [8, 8],
});

type SafetyMarkersProps = {
  features: SafetyFeature[];
};

export function SafetyMarkers({ features }: SafetyMarkersProps) {
  return (
    <>
      {features.map((f) => {
        if (f.kind === 'crossing') {
          return (
            <Marker key={`c-${f.id}`} position={f.position} icon={crossingIcon}>
              <Tooltip>Yaya geçidi</Tooltip>
            </Marker>
          );
        }
        if (f.kind === 'traffic_signals') {
          return (
            <Marker key={`s-${f.id}`} position={f.position} icon={signalIcon}>
              <Tooltip>Trafik ışığı</Tooltip>
            </Marker>
          );
        }
        // sidewalk_segment - kaldırım çizgisi olarak göster
        return (
          <Polyline
            key={`w-${f.id}`}
            positions={f.coordinates}
            pathOptions={{ color: '#3b82f6', weight: 2, opacity: 0.4, dashArray: '4 4' }}
          />
        );
      })}
    </>
  );
}
