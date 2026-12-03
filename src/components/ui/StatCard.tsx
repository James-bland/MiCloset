import type { ReactNode } from 'react';
import './StatCard.css';

type StatTone = 'neutral' | 'accent' | 'clean' | 'dirty' | 'laundry';

interface StatCardProps {
  label: string;
  value: string | number;
  icon: ReactNode;
  tone?: StatTone;
  hint?: string;
}

export function StatCard({
  label,
  value,
  icon,
  tone = 'neutral',
  hint,
}: StatCardProps) {
  return (
    <article className={`stat-card stat-card-${tone}`}>
      <div className="stat-card-top">
        <span className="stat-card-label">{label}</span>
        <span className="stat-card-icon" aria-hidden="true">
          {icon}
        </span>
      </div>
      <div className="stat-card-value">{value}</div>
      {hint && <div className="stat-card-hint">{hint}</div>}
    </article>
  );
}
