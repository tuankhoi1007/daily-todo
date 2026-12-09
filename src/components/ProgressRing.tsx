export function ProgressRing({
  done,
  total,
  size = 28,
  stroke = 3,
}: {
  done: number;
  total: number;
  size?: number;
  stroke?: number;
}) {
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const progress = total === 0 ? 0 : done / total;
  const center = size / 2;
  return (
    <svg className="progress-ring" width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
      <circle className="pr-track" cx={center} cy={center} r={radius} strokeWidth={stroke} />
      <circle
        className="pr-fill"
        cx={center}
        cy={center}
        r={radius}
        strokeWidth={stroke}
        strokeDasharray={`${circumference * progress} ${circumference}`}
        transform={`rotate(-90 ${center} ${center})`}
      />
    </svg>
  );
}
