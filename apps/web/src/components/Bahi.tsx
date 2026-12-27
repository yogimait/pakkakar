'use client';

export type BahiState =
  | 'idle'
  | 'greeting'
  | 'listening'
  | 'thinking'
  | 'speaking'
  | 'encouraging'
  | 'celebrating'
  | 'rejected'
  | 'concerned'
  | 'sleepy'
  | 'waking';

interface BahiProps {
  state?: BahiState;
  size?: number;
  className?: string;
}

export function Bahi({ state = 'idle', size = 48, className = '' }: BahiProps) {
  const minimal = size <= 20;

  const tabClass =
    state === 'idle'
      ? 'bahi-tab-idle'
      : state === 'greeting'
        ? 'bahi-tab-greeting'
        : state === 'celebrating'
          ? 'bahi-tab-verified'
          : state === 'rejected'
            ? 'bahi-tab-rejected'
            : state === 'waking'
              ? 'bahi-tab-waking'
              : state === 'encouraging'
                ? '-rotate-[3deg]'
                : state === 'concerned'
                  ? 'rotate-[3deg]'
                  : '';

  const foldClass =
    state === 'greeting' || state === 'waking' || state === 'celebrating'
      ? 'bahi-fold-lift'
      : state === 'sleepy'
        ? 'opacity-85 translate-y-[1px]'
        : '';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 select-none ${className}`}
    >
      {/* Spread ledger base only on waking loader */}
      {state === 'waking' && !minimal && (
        <g opacity="0.9">
          <rect
            x="6"
            y="13"
            width="36"
            height="28"
            rx="3.5"
            fill="var(--bg-surface)"
            stroke="var(--border-hairline)"
            strokeWidth="1.5"
          />
          <line
            x1="24"
            y1="14"
            x2="24"
            y2="40"
            stroke="var(--border-hairline)"
            strokeWidth="1.2"
          />
        </g>
      )}

      {/* Main cloth ledger tab body (23x33 proportions) */}
      <g
        style={{ transformOrigin: '23px 26px' }}
        className={`transition-transform duration-200 ${tabClass}`}
      >
        <path
          d="M12.5 10.5C12.5 9.6 13.1 8.8 14 8.7L33.5 6.8C34.6 6.7 35.5 7.5 35.5 8.6V31.5L27 40H14.5C13.4 40 12.5 39.1 12.5 38V10.5Z"
          fill="var(--mascot-cloth)"
        />

        {/* Single left-edge saddle stitch */}
        <path
          d="M10.5 21.5H15.2"
          stroke="var(--mascot-stitch)"
          strokeWidth="2.2"
          strokeLinecap="round"
        />

        {!minimal && (
          <>
            {/* Ruled paper face inset for clear expression contrast across all 6 themes */}
            <rect
              x="16.5"
              y="13"
              width="16"
              height="18"
              rx="2.5"
              fill="var(--mascot-fold)"
            />

            {/* Expressions */}
            <g className={state === 'speaking' ? 'bahi-face-speak' : ''}>
              {state === 'sleepy' && (
                <>
                  <path
                    d="M19.5 20.5H22.5"
                    stroke="var(--mascot-face)"
                    strokeWidth="1.9"
                    strokeLinecap="round"
                  />
                  <path
                    d="M26 20.5H29"
                    stroke="var(--mascot-face)"
                    strokeWidth="1.9"
                    strokeLinecap="round"
                  />
                  <path
                    d="M22.5 25.8H26"
                    stroke="var(--mascot-face)"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                  />
                </>
              )}

              {state === 'celebrating' && (
                <>
                  <path
                    d="M19.5 21.2C20.2 19.6 21.8 19.6 22.5 21.2"
                    stroke="var(--mascot-face)"
                    strokeWidth="1.9"
                    strokeLinecap="round"
                  />
                  <path
                    d="M26 21.2C26.7 19.6 28.3 19.6 29 21.2"
                    stroke="var(--mascot-face)"
                    strokeWidth="1.9"
                    strokeLinecap="round"
                  />
                  <path
                    d="M21 25.2C22.4 27.3 26.1 27.3 27.5 25.2"
                    stroke="var(--mascot-face)"
                    strokeWidth="1.9"
                    strokeLinecap="round"
                  />
                </>
              )}

              {(state === 'rejected' || state === 'concerned') && (
                <>
                  <line
                    x1="21"
                    y1="19.2"
                    x2="21"
                    y2="21.6"
                    stroke="var(--mascot-face)"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                  <line
                    x1="27.5"
                    y1="19.2"
                    x2="27.5"
                    y2="21.6"
                    stroke="var(--mascot-face)"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                  {state === 'concerned' ? (
                    <path
                      d="M22 26L26.5 25.4"
                      stroke="var(--mascot-face)"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                    />
                  ) : (
                    <line
                      x1="22"
                      y1="26"
                      x2="26.5"
                      y2="26"
                      stroke="var(--mascot-face)"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                    />
                  )}
                </>
              )}

              {state !== 'sleepy' &&
                state !== 'celebrating' &&
                state !== 'rejected' &&
                state !== 'concerned' && (
                  <>
                    <line
                      x1="21"
                      y1="18.8"
                      x2="21"
                      y2="21.8"
                      stroke="var(--mascot-face)"
                      strokeWidth="2.1"
                      strokeLinecap="round"
                    />
                    <line
                      x1="27.5"
                      y1="18.8"
                      x2="27.5"
                      y2="21.8"
                      stroke="var(--mascot-face)"
                      strokeWidth="2.1"
                      strokeLinecap="round"
                    />
                    {state === 'speaking' ? (
                      <rect
                        x="22"
                        y="24.5"
                        width="4.5"
                        height="2.6"
                        rx="1.3"
                        fill="var(--mascot-face)"
                      />
                    ) : state === 'encouraging' || state === 'greeting' ? (
                      <path
                        d="M21.5 25.3C22.8 27 25.7 27 27 25.3"
                        stroke="var(--mascot-face)"
                        strokeWidth="1.9"
                        strokeLinecap="round"
                      />
                    ) : (
                      <line
                        x1="21.8"
                        y1="25.8"
                        x2="26.7"
                        y2="25.8"
                        stroke="var(--mascot-face)"
                        strokeWidth="1.9"
                        strokeLinecap="round"
                      />
                    )}
                  </>
                )}
            </g>
          </>
        )}

        {/* Asymmetric lower-right cream fold */}
        <g className={foldClass}>
          <path d="M27 40V31.5H35.5L27 40Z" fill="var(--mascot-fold)" />
          <path
            d="M27 31.5H35.5"
            stroke="var(--mascot-face)"
            strokeOpacity="0.22"
            strokeWidth="1.1"
          />
        </g>
      </g>

      {/* Motion cue group below tab */}
      {!minimal && state === 'listening' && (
        <g className="bahi-cue-ripple">
          <path
            d="M15 43.2H33"
            stroke="var(--accent-primary)"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <path
            d="M18.5 46H29.5"
            stroke="var(--accent-primary)"
            strokeOpacity="0.6"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </g>
      )}

      {!minimal && (state === 'thinking' || state === 'waking') && (
        <line
          x1="15"
          y1="43.8"
          x2="33"
          y2="43.8"
          stroke="var(--accent-primary)"
          strokeWidth="2"
          strokeLinecap="round"
          className="bahi-cue-sweep"
        />
      )}

      {!minimal && state === 'celebrating' && (
        <path
          d="M35.5 11.5L38 14L42.5 9"
          stroke="var(--state-verified)"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
}

export function BrandWordmark({ size = 'header' }: { size?: 'header' | 'loader' }) {
  const iconSize = size === 'loader' ? 28 : 24;
  return (
    <span
      aria-label="PakkaKar"
      className={`inline-flex items-center gap-1.5 font-display font-semibold leading-none tracking-tight text-[var(--accent-primary)] ${
        size === 'loader' ? 'text-[24px]' : 'text-[20px] sm:text-[22px]'
      }`}
    >
      <Bahi state="idle" size={iconSize} className="-mt-0.5 shrink-0" />
      <span>
        Pakka
        <span lang="hi" className="font-sans text-[0.88em] font-semibold">
          कर
        </span>
      </span>
    </span>
  );
}
