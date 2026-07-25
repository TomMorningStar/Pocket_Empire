import { useId, type CSSProperties } from 'react';

import styles from './LogIcon.module.css';

type LogIconProps = {
  size?: number;
  animated?: boolean;
  className?: string;
  label?: string;
};

/** Ring radii (outside in) for the cut-end tree rings, alternating stroke tones. */
const RINGS: ReadonlyArray<{ rx: number; ry: number }> = [
  { rx: 15, ry: 23 },
  { rx: 11, ry: 17.5 },
  { rx: 7, ry: 10.8 },
  { rx: 3.5, ry: 5.2 },
];

/** Short diagonal bark ridges scattered across the barrel, clipped to its silhouette. */
const BARK_RIDGES: ReadonlyArray<{ d: string; width: number; opacity: number }> = [
  { d: 'M46 45 q6 9 -1 20', width: 3, opacity: 0.38 },
  { d: 'M60 42 q5 10 -2 22', width: 2.6, opacity: 0.3 },
  { d: 'M75 47 q6 9 -1 21', width: 3.2, opacity: 0.36 },
  { d: 'M90 43 q5 10 -2 22', width: 2.6, opacity: 0.3 },
  { d: 'M52 76 q6 9 -1 19', width: 2.8, opacity: 0.34 },
  { d: 'M83 78 q6 8 -1 18', width: 2.8, opacity: 0.34 },
  { d: 'M98 68 q6 9 -1 20', width: 2.6, opacity: 0.3 },
];

export function LogIcon({ size, animated = false, className = '', label }: LogIconProps) {
  const uid = useId();
  const style = size === undefined ? undefined : ({ '--icon-size': `${size}px` } as CSSProperties);

  const rootClassName = [styles.root, animated ? styles.animated : styles.static, className]
    .filter(Boolean)
    .join(' ');

  return (
    <span
      className={rootClassName}
      style={style}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <span className={styles.shadow} aria-hidden="true" />

      <svg
        className={styles.icon}
        viewBox="0 0 128 128"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        focusable="false"
      >
        <defs>
          <linearGradient
            id={`${uid}-log-bark`}
            x1="32"
            y1="40"
            x2="106"
            y2="96"
            gradientUnits="userSpaceOnUse"
          >
            <stop className={styles.barkA} offset="0" />
            <stop className={styles.barkB} offset="0.55" />
            <stop className={styles.barkC} offset="1" />
          </linearGradient>
          <radialGradient
            id={`${uid}-log-rings`}
            cx="0"
            cy="0"
            r="1"
            gradientUnits="userSpaceOnUse"
            gradientTransform="translate(33 68) scale(19 29)"
          >
            <stop className={styles.ringA} offset="0" />
            <stop className={styles.ringB} offset="0.55" />
            <stop className={styles.ringC} offset="1" />
          </radialGradient>
          <clipPath id={`${uid}-log-body-clip`}>
            <rect x="32" y="40" width="74" height="56" rx="28" />
          </clipPath>
          <filter id={`${uid}-log-drop`} x="-30%" y="-25%" width="160%" height="155%">
            <feDropShadow dx="0" dy="4" stdDeviation="4" floodColor="#2a1608" floodOpacity="0.46" />
          </filter>
        </defs>

        <g className={styles.float}>
          <g className={styles.breathe}>
            <g className={styles.tilt} filter={`url(#${uid}-log-drop)`}>
              {/* trunk */}
              <rect
                x="32"
                y="40"
                width="74"
                height="56"
                rx="28"
                fill={`url(#${uid}-log-bark)`}
                stroke="#2e1608"
                strokeWidth="3"
              />

              {/* bark ridges + knots, clipped to the trunk silhouette */}
              <g clipPath={`url(#${uid}-log-body-clip)`}>
                {BARK_RIDGES.map((ridge, index) => (
                  <path
                    key={index}
                    d={ridge.d}
                    fill="none"
                    stroke="#5a3315"
                    strokeWidth={ridge.width}
                    strokeLinecap="round"
                    opacity={ridge.opacity}
                  />
                ))}

                {/* knots: a single dark mark plus a partial grain arc reads as bark
                    texture; a full ring around it would look like an eye instead. */}
                <ellipse
                  cx="74"
                  cy="52"
                  rx="4.4"
                  ry="3"
                  transform="rotate(-18 74 52)"
                  fill="#5a3315"
                  opacity="0.75"
                />
                <path
                  d="M68 50 q6 -3.5 12 0"
                  fill="none"
                  stroke="#3a2010"
                  strokeWidth="1.1"
                  strokeLinecap="round"
                  opacity="0.4"
                />
                <ellipse
                  cx="93"
                  cy="83"
                  rx="2.6"
                  ry="1.8"
                  transform="rotate(12 93 83)"
                  fill="#5a3315"
                  opacity="0.65"
                />

                {/* gloss streak along the top */}
                <path
                  d="M42 47 Q70 39 102 48"
                  fill="none"
                  stroke="#ffe8ab"
                  strokeWidth="4"
                  strokeLinecap="round"
                  opacity="0.4"
                />
              </g>

              {/* cut end with growth rings */}
              <ellipse
                cx="33"
                cy="68"
                rx="19"
                ry="29"
                fill={`url(#${uid}-log-rings)`}
                stroke="#2e1608"
                strokeWidth="3"
              />
              {RINGS.map((ring, index) => (
                <ellipse
                  key={index}
                  cx="33"
                  cy="68"
                  rx={ring.rx}
                  ry={ring.ry}
                  fill="none"
                  stroke={index % 2 === 0 ? '#fbe3ab' : '#8a5424'}
                  strokeWidth="1.4"
                  opacity={index % 2 === 0 ? 0.55 : 0.5}
                />
              ))}
              <path
                d="M33 68 q3 -2.4 5 0.6 q1.6 3 -1.6 4.6 q-3 1.6 -5 -1.2"
                fill="none"
                stroke="#7a4a1e"
                strokeWidth="1.1"
                strokeLinecap="round"
                opacity="0.55"
              />
              {/* glossy highlight on the end grain */}
              <ellipse
                cx="27"
                cy="56"
                rx="6.5"
                ry="10"
                transform="rotate(-12 27 56)"
                fill="#fff6de"
                opacity="0.3"
              />
            </g>
          </g>
        </g>
      </svg>
    </span>
  );
}
