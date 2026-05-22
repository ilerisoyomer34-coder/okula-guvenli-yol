import type { Route, SafetyScore } from '../types';

type RouteCardProps = {
  route: Route;
  score: SafetyScore;
  rank: number;        // 0 = en güvenli
  isSelected: boolean;
  isPlaying: boolean;
  onClick: () => void;
  onHover: (id: string | null) => void;
  onTogglePlay: () => void;
};

const RANK_COLOR = ['#22c55e', '#eab308', '#ef4444'];

const LABEL_TEXT: Record<SafetyScore['label'], string> = {
  safe:   'En güvenli ✓',
  medium: 'Orta',
  risky:  'En az güvenli ⚠',
};

export function RouteCard({
  route, score, rank, isSelected, isPlaying, onClick, onHover, onTogglePlay,
}: RouteCardProps) {
  const color = RANK_COLOR[rank] ?? '#6b7280';
  const minutes = Math.round(route.durationSeconds / 60);
  const km = (route.distanceMeters / 1000).toFixed(2);

  return (
    <div
      onMouseEnter={() => onHover(route.id)}
      onMouseLeave={() => onHover(null)}
      onClick={onClick}
      style={{
        textAlign: 'left',
        background: isSelected ? '#fff' : '#fafbfc',
        border: `2px solid ${isSelected ? color : '#e5e7eb'}`,
        borderRadius: 12,
        padding: '14px 16px',
        boxShadow: isSelected ? '0 4px 12px rgba(0,0,0,0.08)' : 'none',
        transition: 'all 0.15s',
        width: '100%',
        cursor: 'pointer',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <div style={{ fontWeight: 600, fontSize: 16 }}>
          <span style={{
            display: 'inline-block', width: 12, height: 12, borderRadius: '50%',
            background: color, marginRight: 8,
          }} />
          Rota {rank + 1}
        </div>
        <div style={{ fontSize: 13, color: '#6b7280' }}>
          {km} km · {minutes} dk
        </div>
      </div>

      <div style={{ marginTop: 10, fontSize: 28, fontWeight: 700, color }}>
        {score.scorePerKm.toFixed(1)}
        <span style={{ fontSize: 12, fontWeight: 400, color: '#6b7280', marginLeft: 6 }}>
          puan/km · {LABEL_TEXT[score.label]}
        </span>
      </div>

      <div style={{ marginTop: 8, fontSize: 13, color: '#4b5563', display: 'flex', gap: 12 }}>
        <span>🟢 {score.crossingsNear} geçit</span>
        <span>🚦 {score.signalsNear} ışık</span>
        <span>🚶 %{Math.round(score.sidewalkRatio * 100)} kaldırım</span>
      </div>

      {isSelected && (
        <button
          onClick={(e) => {
            e.stopPropagation(); // kart onClick'ini tetikleme
            onTogglePlay();
          }}
          style={{
            marginTop: 12, width: '100%',
            padding: '8px 12px',
            background: isPlaying ? '#ef4444' : color,
            color: '#fff', border: 'none', borderRadius: 8,
            fontSize: 13, fontWeight: 600,
          }}
        >
          {isPlaying ? '⏸ Durdur' : '▶ Bu rotayı oynat'}
        </button>
      )}
    </div>
  );
}
