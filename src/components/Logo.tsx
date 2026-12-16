/** Glass Daily mark: a small glass tile with a check stroked across it. */
export function Logo({ size = 28 }: { size?: number }) {
  const radius = Math.round(size * 0.32);
  return (
    <span className="logo" style={{ width: size, height: size, borderRadius: radius }} aria-hidden="true">
      <svg width={size * 0.72} height={size * 0.72} viewBox="0 0 20 20">
        <path d="M4.17 10 7.58 13.42 15.83 5.42" />
      </svg>
    </span>
  );
}
