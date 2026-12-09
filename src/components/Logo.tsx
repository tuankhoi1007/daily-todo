import { useId } from "react";

/** Glass Daily mark: a glossy accent drop with a check carved into it. */
export function Logo({ size = 26 }: { size?: number }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg className="logo" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-fill`} x1="4" y1="3" x2="28" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0" style={{ stopColor: "var(--accent-from)" }} />
          <stop offset="1" style={{ stopColor: "var(--accent-to)" }} />
        </linearGradient>
        <radialGradient id={`${id}-shine`} cx="11" cy="7" r="14" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#fff" stopOpacity="0.75" />
          <stop offset="0.55" stopColor="#fff" stopOpacity="0.08" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect x="2" y="2" width="28" height="28" rx="10" fill={`url(#${id}-fill)`} />
      <rect x="2" y="2" width="28" height="28" rx="10" fill={`url(#${id}-shine)`} />
      <rect x="2.5" y="2.5" width="27" height="27" rx="9.5" fill="none" stroke="#fff" strokeOpacity="0.45" />
      <path
        d="M10 16.4 14.2 20.4 22.4 11.8"
        fill="none"
        stroke="#fff"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
