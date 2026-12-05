import { useId } from 'react';

interface ActivityRingsProps {
  move: number;
  moveGoal: number;
  exercise: number;
  exerciseGoal: number;
  stand: number;
  standGoal: number;
  size?: number;
  strokeWidth?: number;
}

export function ActivityRings({
  move,
  moveGoal,
  exercise,
  exerciseGoal,
  stand,
  standGoal,
  size = 200,
  strokeWidth = 17,
}: ActivityRingsProps) {
  const uid = useId().replace(/:/g, '');
  const center = size / 2;
  const gap = Math.max(3, Math.round(strokeWidth * 0.24));

  const outerRadius = center - strokeWidth / 2 - 2;
  const middleRadius = outerRadius - strokeWidth - gap;
  const innerRadius = Math.max(4, middleRadius - strokeWidth - gap);

  const rings = [
    {
      key: 'move',
      label: 'Moverse',
      radius: outerRadius,
      progress: moveGoal > 0 ? move / moveGoal : 0,
      trackColor: 'rgba(250, 17, 79, 0.16)',
      gradId: `move-grad-${uid}`,
      colorStart: '#FA114F',
      colorEnd: '#FF3B7F',
    },
    {
      key: 'exercise',
      label: 'Ejercicio',
      radius: middleRadius,
      progress: exerciseGoal > 0 ? exercise / exerciseGoal : 0,
      trackColor: 'rgba(34, 197, 94, 0.18)',
      gradId: `exercise-grad-${uid}`,
      colorStart: '#16A34A',
      colorEnd: '#84CC16',
    },
    {
      key: 'stand',
      label: 'Pararse',
      radius: innerRadius,
      progress: standGoal > 0 ? stand / standGoal : 0,
      trackColor: 'rgba(6, 182, 212, 0.18)',
      gradId: `stand-grad-${uid}`,
      colorStart: '#0284C7',
      colorEnd: '#22D3EE',
    },
  ];

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label={`Anillos de actividad: Moverse ${Math.round(
        (moveGoal > 0 ? move / moveGoal : 0) * 100
      )}%, Ejercicio ${Math.round(
        (exerciseGoal > 0 ? exercise / exerciseGoal : 0) * 100
      )}%, Pararse ${Math.round(
        (standGoal > 0 ? stand / standGoal : 0) * 100
      )}%`}
      className="activity-rings-svg"
    >
      <defs>
        {rings.map((ring) => (
          <linearGradient
            key={ring.gradId}
            id={ring.gradId}
            x1="0%"
            y1="0%"
            x2="100%"
            y2="100%"
          >
            <stop offset="0%" stopColor={ring.colorStart} />
            <stop offset="100%" stopColor={ring.colorEnd} />
          </linearGradient>
        ))}
      </defs>

      <g transform={`rotate(-90 ${center} ${center})`}>
        {rings.map((ring) => {
          const circumference = 2 * Math.PI * ring.radius;
          const clamped = Math.max(0, Math.min(1, ring.progress));
          // Mostrar una pequeña punta visible solo si progreso > 0
          const visualProgress = clamped > 0 ? Math.max(0.02, clamped) : 0;
          const offset = circumference * (1 - visualProgress);

          return (
            <g key={ring.key}>
              <circle
                cx={center}
                cy={center}
                r={ring.radius}
                fill="none"
                stroke={ring.trackColor}
                strokeWidth={strokeWidth}
              />
              {visualProgress > 0 && (
                <circle
                  cx={center}
                  cy={center}
                  r={ring.radius}
                  fill="none"
                  stroke={`url(#${ring.gradId})`}
                  strokeWidth={strokeWidth}
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={offset}
                  className="activity-ring-arc"
                />
              )}
            </g>
          );
        })}
      </g>
    </svg>
  );
}
