import { useState, useMemo, useEffect } from 'react';
import type { LatLng, Route, SafetyFeature, SafetyScore } from './types';
import { MapView } from './components/MapView';
import { RouteCard } from './components/RouteCard';
import { RouteSteps } from './components/RouteSteps';
import { fetchAlternativeRoutes } from './services/routing';
import { fetchSafetyFeatures } from './services/overpass';
import { calculateSafetyScore, assignRelativeLabels } from './lib/scoring';
import { generateRouteSteps } from './lib/steps';
import { pointAtProgress } from './lib/walker';

type Phase = 'pick-start' | 'pick-school' | 'ready';

// Animasyon: tüm rotayı yaklaşık 8 saniyede tamamlasın (jüri demo'su için kısa)
const WALKER_DURATION_MS = 8000;

function App() {
  const [start, setStart] = useState<LatLng | null>(null);
  const [school, setSchool] = useState<LatLng | null>(null);
  const [routes, setRoutes] = useState<Route[]>([]);
  const [features, setFeatures] = useState<SafetyFeature[]>([]);
  const [scores, setScores] = useState<SafetyScore[]>([]);
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(null);
  const [hoveredRouteId, setHoveredRouteId] = useState<string | null>(null);
  const [playingRouteId, setPlayingRouteId] = useState<string | null>(null);
  const [walkerPosition, setWalkerPosition] = useState<LatLng | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const phase: Phase = !start ? 'pick-start' : !school ? 'pick-school' : 'ready';

  function handleMapClick(latlng: LatLng) {
    if (phase === 'pick-start') setStart(latlng);
    else if (phase === 'pick-school') setSchool(latlng);
  }

  async function handleAnalyze() {
    if (!start || !school) return;
    setLoading(true);
    setError(null);
    try {
      const rs = await fetchAlternativeRoutes(start, school);
      setRoutes(rs);
      const f = await fetchSafetyFeatures(rs);
      setFeatures(f);
      const rawScores = rs.map(r => calculateSafetyScore(r, f));
      const sc = assignRelativeLabels(rawScores);
      setScores(sc);
      // En yüksek scorePerKm'li rotayı otomatik seç - distance-fair karşılaştırma
      const best = [...sc].sort((a, b) => b.scorePerKm - a.scorePerKm)[0];
      setSelectedRouteId(best?.routeId ?? null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }

  function handleReset() {
    setStart(null);
    setSchool(null);
    setRoutes([]);
    setFeatures([]);
    setScores([]);
    setSelectedRouteId(null);
    setHoveredRouteId(null);
    setPlayingRouteId(null);
    setWalkerPosition(null);
    setError(null);
  }

  function handleTogglePlay(routeId: string) {
    setPlayingRouteId(prev => (prev === routeId ? null : routeId));
  }

  // Skora göre sıralı rotalar
  const rankedRoutes = useMemo(() => {
    return [...routes].sort((a, b) => {
      const sa = scores.find(s => s.routeId === a.id)?.scorePerKm ?? 0;
      const sb = scores.find(s => s.routeId === b.id)?.scorePerKm ?? 0;
      return sb - sa;
    });
  }, [routes, scores]);

  const selectedRoute = routes.find(r => r.id === selectedRouteId) ?? null;

  // Seçili rotanın step listesi
  const selectedSteps = useMemo(() => {
    if (!selectedRoute) return [];
    return generateRouteSteps(selectedRoute, features);
  }, [selectedRoute, features]);

  // Walker animasyonu - playingRouteId değiştiğinde başlat/durdur
  useEffect(() => {
    if (!playingRouteId) {
      setWalkerPosition(null);
      return;
    }
    const route = routes.find(r => r.id === playingRouteId);
    if (!route || route.coordinates.length < 2) {
      setPlayingRouteId(null);
      return;
    }

    const startTime = Date.now();
    const intervalId = setInterval(() => {
      const elapsed = Date.now() - startTime;
      const t = Math.min(1, elapsed / WALKER_DURATION_MS);
      setWalkerPosition(pointAtProgress(route.coordinates, t));
      if (t >= 1) {
        clearInterval(intervalId);
        // Bitince 800ms sonra durduralım, bitiş noktası görünsün
        setTimeout(() => setPlayingRouteId(null), 800);
      }
    }, 50);

    return () => clearInterval(intervalId);
  }, [playingRouteId, routes]);

  return (
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden' }}>
      <aside style={{
        width: 400, flexShrink: 0, background: '#fff',
        borderRight: '1px solid #e5e7eb',
        display: 'flex', flexDirection: 'column', overflow: 'hidden',
      }}>
        <div style={{ padding: '20px 20px 16px', borderBottom: '1px solid #e5e7eb' }}>
          <h1 style={{ fontSize: 20, fontWeight: 700, margin: 0 }}>Okula Güvenli Yol</h1>
          <p style={{ fontSize: 13, color: '#6b7280', marginTop: 4 }}>
            En kısa değil, en güvenli rotayı bul.
          </p>
        </div>

        <div style={{ padding: 20, overflowY: 'auto', flex: 1 }}>
          <div style={{ marginBottom: 16 }}>
            <StepIndicator
              done={!!start}
              active={phase === 'pick-start'}
              label="1. Başlangıç noktasını seç 🏠"
              hint="Haritada evinin/durağın olduğu yeri tıkla"
            />
            <StepIndicator
              done={!!school}
              active={phase === 'pick-school'}
              label="2. Okul noktasını seç 🏫"
              hint="Haritada okulun bulunduğu yeri tıkla"
            />
            <StepIndicator
              done={routes.length > 0}
              active={phase === 'ready' && routes.length === 0}
              label="3. Rotaları analiz et"
              hint="3 alternatif rota + güvenlik skoru"
            />
          </div>

          {phase === 'ready' && routes.length === 0 && (
            <button
              onClick={handleAnalyze}
              disabled={loading}
              style={{
                width: '100%', padding: '12px 16px',
                background: loading ? '#9ca3af' : '#2563eb',
                color: '#fff', border: 'none', borderRadius: 8,
                fontSize: 15, fontWeight: 600,
              }}
            >
              {loading ? 'Analiz ediliyor…' : 'Rotaları Analiz Et'}
            </button>
          )}

          {error && (
            <div style={{
              marginTop: 12, padding: 12, background: '#fef2f2',
              border: '1px solid #fecaca', borderRadius: 8,
              fontSize: 13, color: '#991b1b',
            }}>
              ⚠ {error}
            </div>
          )}

          {rankedRoutes.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 8 }}>
              {rankedRoutes.map((r, idx) => {
                const score = scores.find(s => s.routeId === r.id);
                if (!score) return null;
                return (
                  <RouteCard
                    key={r.id}
                    route={r}
                    score={score}
                    rank={idx}
                    isSelected={selectedRouteId === r.id}
                    isPlaying={playingRouteId === r.id}
                    onClick={() => setSelectedRouteId(r.id)}
                    onHover={setHoveredRouteId}
                    onTogglePlay={() => handleTogglePlay(r.id)}
                  />
                );
              })}

              {selectedSteps.length > 0 && <RouteSteps steps={selectedSteps} />}
            </div>
          )}

          {(start || school) && (
            <button
              onClick={handleReset}
              style={{
                width: '100%', marginTop: 16, padding: '10px 14px',
                background: 'transparent', border: '1px solid #e5e7eb',
                borderRadius: 8, fontSize: 13, color: '#6b7280',
              }}
            >
              Sıfırla
            </button>
          )}
        </div>
      </aside>

      <main style={{ flex: 1, position: 'relative' }}>
        <MapView
          start={start}
          school={school}
          routes={routes}
          scores={scores}
          safetyFeatures={features}
          selectedRouteId={selectedRouteId}
          hoveredRouteId={hoveredRouteId}
          walkerPosition={walkerPosition}
          onMapClick={handleMapClick}
          onRouteClick={setSelectedRouteId}
        />
      </main>
    </div>
  );
}

function StepIndicator({
  done, active, label, hint,
}: { done: boolean; active: boolean; label: string; hint: string }) {
  const color = done ? '#22c55e' : active ? '#2563eb' : '#9ca3af';
  return (
    <div style={{ marginBottom: 10, opacity: done || active ? 1 : 0.5 }}>
      <div style={{ fontSize: 14, fontWeight: 600, color }}>
        {done ? '✓ ' : ''}{label}
      </div>
      <div style={{ fontSize: 12, color: '#6b7280', marginTop: 2 }}>{hint}</div>
    </div>
  );
}

export default App;
