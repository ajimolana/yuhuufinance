import { LOGO } from '../lib/logoPaths';

/**
 * The yuhuu finance wordmark. Colours come from CSS variables so it follows
 * light/dark mode; `knockout` is the colour behind the logo, used for the thin
 * gap that tucks the arrow behind the last "u".
 */
export default function Logo({ variant = 'oneLine', height, knockout = 'var(--surface)', title = 'yuhuu finance' }) {
  const v = LOGO[variant];
  return (
    <svg className={`logo logo-${variant}`} viewBox={v.viewBox} height={height} role="img" aria-label={title}>
      <g fill="none" stroke="var(--logo-neon)" strokeWidth={LOGO.stroke} strokeLinejoin="round">
        <path d={LOGO.arrowLine} />
        <path d={LOGO.arrowHead} strokeLinecap="round" />
      </g>
      <path d={LOGO.word} fill="var(--logo-ink)" stroke={knockout} strokeWidth="10" strokeLinejoin="round" paintOrder="stroke" />
      <path d={v.finance} fill="var(--logo-sub)" />
    </svg>
  );
}
