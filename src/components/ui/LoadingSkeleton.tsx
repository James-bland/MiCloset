import './LoadingSkeleton.css';

interface LoadingSkeletonProps {
  lines?: number;
  cardCount?: number;
}

export function LoadingSkeleton({ lines = 3, cardCount = 0 }: LoadingSkeletonProps) {
  if (cardCount > 0) {
    return (
      <div className="skeleton-grid" aria-busy="true" aria-label="Cargando contenido">
        {Array.from({ length: cardCount }).map((_, idx) => (
          <div key={idx} className="skeleton-card">
            <div className="skeleton-block skeleton-media" />
            <div className="skeleton-block skeleton-line short" />
            <div className="skeleton-block skeleton-line" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="skeleton-stack" aria-busy="true" aria-label="Cargando contenido">
      {Array.from({ length: lines }).map((_, idx) => (
        <div
          key={idx}
          className={`skeleton-block skeleton-line ${idx === lines - 1 ? 'short' : ''}`}
        />
      ))}
    </div>
  );
}
