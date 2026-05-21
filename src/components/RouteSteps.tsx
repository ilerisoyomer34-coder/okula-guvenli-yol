import type { RouteStep } from '../lib/steps';

type RouteStepsProps = {
  steps: RouteStep[];
};

function renderStep(step: RouteStep, idx: number) {
  switch (step.kind) {
    case 'start':
      return { icon: '🏠', text: 'Başlangıç', tone: '#2563eb' };
    case 'arrive':
      return { icon: '🏫', text: 'Okula varış', tone: '#22c55e' };
    case 'walk':
      return { icon: '🚶', text: `${step.meters} m yürü`, tone: '#6b7280' };
    case 'crossing':
      return { icon: '🟢', text: 'Yaya geçidinden geç', tone: '#22c55e' };
    case 'signal':
      return { icon: '🚦', text: 'Işıkta geç', tone: '#eab308' };
    default:
      return { icon: '·', text: `Adım ${idx + 1}`, tone: '#6b7280' };
  }
}

export function RouteSteps({ steps }: RouteStepsProps) {
  if (steps.length === 0) return null;

  return (
    <div style={{
      marginTop: 14, padding: 14, background: '#f9fafb',
      border: '1px solid #e5e7eb', borderRadius: 10,
    }}>
      <div style={{
        fontSize: 12, fontWeight: 600, color: '#374151',
        marginBottom: 10, textTransform: 'uppercase', letterSpacing: 0.5,
      }}>
        Adım adım
      </div>
      <ol style={{ listStyle: 'none', padding: 0, margin: 0 }}>
        {steps.map((step, idx) => {
          const { icon, text, tone } = renderStep(step, idx);
          const isLast = idx === steps.length - 1;
          return (
            <li key={idx} style={{ display: 'flex', alignItems: 'flex-start', gap: 10, paddingBottom: isLast ? 0 : 10 }}>
              <div style={{
                width: 24, height: 24, borderRadius: '50%',
                background: '#fff', border: `2px solid ${tone}`,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 12, flexShrink: 0,
              }}>
                {icon}
              </div>
              <div style={{ flex: 1, paddingTop: 2 }}>
                <div style={{ fontSize: 13, color: '#1f2937' }}>{text}</div>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
