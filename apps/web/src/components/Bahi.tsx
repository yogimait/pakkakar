'use client';

import { useEffect, useRef, useState } from 'react';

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
  /** Enables bold pointer-tracking lean + the signature big flip-leap click reaction. */
  interactive?: boolean;
  /** Renders a soft ambient state glow behind companion instances. */
  showAura?: boolean;
  /** Uses high-contrast ivory cloth styling when perched on a dark jewel hero surface. */
  onDark?: boolean;
}

function getAuraColor(state: BahiState, onDark: boolean): string {
  switch (state) {
    case 'celebrating':
      return onDark ? 'var(--hero-ring-done)' : 'var(--state-verified)';
    case 'rejected':
      return onDark ? 'var(--hero-ring-urgent)' : 'var(--state-danger)';
    case 'concerned':
      return onDark ? 'var(--hero-ring-active)' : 'var(--state-warn)';
    case 'sleepy':
      return onDark ? 'var(--hero-muted)' : 'var(--ink-muted)';
    default:
      return onDark ? 'var(--hero-ring-active)' : 'var(--accent-primary)';
  }
}

export function Bahi({
  state = 'idle',
  size = 48,
  className = '',
  interactive = false,
  showAura = false,
  onDark = false,
}: BahiProps) {
  const minimal = size <= 20;
  const wrapperRef = useRef<HTMLSpanElement | null>(null);
  const bodyTiltRef = useRef<SVGGElement | null>(null);
  const eyeTrackRef = useRef<SVGGElement | null>(null);
  const [hovered, setHovered] = useState(false);
  const [leaping, setLeaping] = useState(false);
  const [leapSeq, setLeapSeq] = useState(0);
  const leapTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!interactive || minimal) return;
    if (typeof window === 'undefined') return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    let rafId = 0;
    let targetEyeX = 0;
    let targetEyeY = 0;
    let targetRot = 0;
    let targetShiftX = 0;
    let targetShiftY = 0;
    let currentEyeX = 0;
    let currentEyeY = 0;
    let currentRot = 0;
    let currentShiftX = 0;
    let currentShiftY = 0;

    const tick = () => {
      rafId = 0;
      currentEyeX += (targetEyeX - currentEyeX) * 0.25;
      currentEyeY += (targetEyeY - currentEyeY) * 0.25;
      currentRot += (targetRot - currentRot) * 0.18;
      currentShiftX += (targetShiftX - currentShiftX) * 0.18;
      currentShiftY += (targetShiftY - currentShiftY) * 0.18;

      if (eyeTrackRef.current) {
        eyeTrackRef.current.style.transform = `translate(${currentEyeX.toFixed(2)}px, ${currentEyeY.toFixed(2)}px)`;
      }
      if (bodyTiltRef.current) {
        bodyTiltRef.current.style.transform = `translate(${currentShiftX.toFixed(2)}px, ${currentShiftY.toFixed(2)}px) rotate(${currentRot.toFixed(2)}deg)`;
      }

      if (
        Math.abs(targetEyeX - currentEyeX) > 0.04 ||
        Math.abs(targetEyeY - currentEyeY) > 0.04 ||
        Math.abs(targetRot - currentRot) > 0.05 ||
        Math.abs(targetShiftX - currentShiftX) > 0.04 ||
        Math.abs(targetShiftY - currentShiftY) > 0.04
      ) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (document.documentElement.dataset.mood === 'focus') {
        targetEyeX = 0;
        targetEyeY = 0;
        targetRot = 0;
        targetShiftX = 0;
        targetShiftY = 0;
        return;
      }
      const el = wrapperRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = e.clientX - cx;
      const dy = e.clientY - cy;
      const dist = Math.hypot(dx, dy) || 1;
      const strength = Math.min(1, dist / 240);
      targetEyeX = (dx / dist) * strength * 3.6;
      targetEyeY = (dy / dist) * strength * 2.6;
      targetRot = Math.max(-10, Math.min(10, (dx / 280) * 9.5));
      targetShiftX = Math.max(-4, Math.min(4, (dx / 280) * 3.8));
      targetShiftY = Math.max(-3, Math.min(3, (dy / 280) * 2.6));

      if (!rafId) rafId = window.requestAnimationFrame(tick);
    };

    const onPointerLeave = () => {
      targetEyeX = 0;
      targetEyeY = 0;
      targetRot = 0;
      targetShiftX = 0;
      targetShiftY = 0;
      if (!rafId) rafId = window.requestAnimationFrame(tick);
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerleave', onPointerLeave, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerleave', onPointerLeave);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [interactive, minimal]);

  useEffect(() => {
    return () => {
      if (leapTimerRef.current) window.clearTimeout(leapTimerRef.current);
    };
  }, []);

  const triggerBigLeap = () => {
    if (!interactive || minimal) return;
    if (leapTimerRef.current) window.clearTimeout(leapTimerRef.current);
    setLeaping(false);
    window.requestAnimationFrame(() => {
      setLeaping(true);
      setLeapSeq((s) => s + 1);
      leapTimerRef.current = window.setTimeout(() => setLeaping(false), 1100);
    });
  };

  const tabClass = leaping
    ? 'bahi-big-leap'
    : state === 'idle'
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
                ? '-rotate-[6deg]'
                : state === 'concerned'
                  ? 'rotate-[6deg]'
                  : '';

  const foldClass =
    leaping || hovered || state === 'greeting' || state === 'waking' || state === 'celebrating'
      ? 'bahi-fold-lift'
      : state === 'idle'
        ? 'bahi-fold-breeze'
        : state === 'sleepy'
          ? 'opacity-85 translate-y-[1px]'
          : '';

  const auraColor = getAuraColor(state, onDark);
  const clothFill = onDark ? '#eef3ff' : 'var(--mascot-cloth)';
  const clothHighlight = onDark ? '#ffffff' : 'var(--mascot-cloth-hi)';
  const facePaper = onDark ? '#f6e7cb' : 'var(--mascot-fold)';
  const foldShade = onDark ? '#d9c49d' : 'var(--mascot-fold-shade)';
  const stitchColor = onDark ? '#e86f54' : 'var(--mascot-stitch)';
  const faceInk = onDark ? '#141e36' : 'var(--mascot-face)';
  const cueColor = onDark ? 'var(--hero-ring-active)' : 'var(--accent-primary)';
  const accentSpark = onDark ? 'var(--hero-ring-done)' : 'var(--state-verified)';

  return (
    <span
      ref={wrapperRef}
      onClick={interactive ? triggerBigLeap : undefined}
      onPointerEnter={interactive ? () => setHovered(true) : undefined}
      onPointerLeave={interactive ? () => setHovered(false) : undefined}
      style={{ width: size, height: size }}
      className={`relative inline-flex shrink-0 items-center justify-center overflow-visible select-none transition-transform duration-200 ${
        interactive ? 'cursor-pointer hover:scale-[1.12] active:scale-[0.94]' : ''
      } ${className}`}
    >
      {showAura && !minimal && (
        <span
          aria-hidden="true"
          style={{
            background: `radial-gradient(circle, ${auraColor} 0%, transparent 68%)`,
          }}
          className={`pointer-events-none absolute -inset-4 rounded-full transition-opacity duration-200 ${
            hovered || leaping
              ? 'opacity-55'
              : state === 'sleepy'
                ? 'opacity-10'
                : 'opacity-32 bahi-halo-pulse'
          }`}
        />
      )}

      {/* Double shockwave rings during the signature big flip-leap */}
      {!minimal && leaping && (
        <>
          <span
            key={`ring1-${leapSeq}`}
            aria-hidden="true"
            style={{ borderColor: auraColor }}
            className="bahi-ring-burst pointer-events-none absolute inset-0 rounded-full border-2"
          />
          <span
            key={`ring2-${leapSeq}`}
            aria-hidden="true"
            style={{ borderColor: accentSpark }}
            className="bahi-ring-burst-2 pointer-events-none absolute inset-0 rounded-full border"
          />
        </>
      )}

      <svg
        width={size}
        height={size}
        viewBox="0 0 48 48"
        fill="none"
        aria-hidden="true"
        className="relative z-10 h-full w-full shrink-0 overflow-visible"
      >
        {/* Minimal spread ledger base on waking loader */}
        {state === 'waking' && !minimal && (
          <g opacity="0.92">
            <rect
              x="5"
              y="13"
              width="38"
              height="28"
              rx="4"
              fill="var(--bg-elevated)"
              stroke="var(--border-hairline)"
              strokeWidth="1.2"
            />
            <line
              x1="24"
              y1="14.5"
              x2="24"
              y2="39.5"
              stroke="var(--border-hairline)"
              strokeWidth="1"
            />
            <line
              x1="9"
              y1="21"
              x2="19"
              y2="21"
              stroke="var(--border-hairline)"
              strokeWidth="1"
              strokeLinecap="round"
            />
            <line
              x1="29"
              y1="21"
              x2="39"
              y2="21"
              stroke="var(--border-hairline)"
              strokeWidth="1"
              strokeLinecap="round"
            />
          </g>
        )}

        {/* Radial 4-corner star burst during the big flip-leap */}
        {!minimal && leaping && (
          <g key={`burst-${leapSeq}`}>
            <circle cx="14" cy="14" r="2.2" fill={accentSpark} className="bahi-burst-tl" />
            <circle cx="34" cy="14" r="2.4" fill={cueColor} className="bahi-burst-tr" />
            <circle cx="14" cy="30" r="1.9" fill={onDark ? '#ffffff' : 'var(--accent-primary)'} className="bahi-burst-bl" />
            <circle cx="34" cy="30" r="2.1" fill={accentSpark} className="bahi-burst-br" />
          </g>
        )}

        {/* Interactive pointer-tilt wrapper */}
        <g ref={bodyTiltRef} style={{ transformOrigin: '24px 36px' }}>
          {/* Main animated tab body */}
          <g
            key={leaping ? `leap-${leapSeq}` : state}
            style={{ transformOrigin: '24px 27px' }}
            className={tabClass}
          >
            {/* Cloth body */}
            <path
              d="M12.5 10.6C12.5 9.5 13.2 8.7 14.2 8.6L33.4 6.7C34.5 6.6 35.5 7.5 35.5 8.6V31.4L27 39.9H14.5C13.4 39.9 12.5 39 12.5 37.9V10.6Z"
              fill={clothFill}
            />

            {/* Top-edge sheen */}
            {!minimal && (
              <path
                d="M14.3 9.7L33.1 7.8C33.8 7.7 34.4 8.2 34.4 8.9V10.2L13.7 12.1V10.8C13.7 10.2 13.9 9.8 14.3 9.7Z"
                fill={clothHighlight}
                opacity={onDark ? '0.5' : '0.35'}
              />
            )}

            {/* Signature left-edge saddle stitch */}
            <path
              d="M9.8 21.5H15.2"
              stroke={stitchColor}
              strokeWidth="2.4"
              strokeLinecap="round"
            />

            {!minimal && (
              <>
                {/* Ruled paper face inset */}
                <rect
                  x="16.3"
                  y="12.6"
                  width="16.4"
                  height="18.6"
                  rx="3"
                  fill={facePaper}
                />

                {/* Rosy cheeks on hover / big leap / celebrating */}
                {(hovered || leaping || state === 'celebrating') && (
                  <>
                    <ellipse
                      cx="19.3"
                      cy="23.6"
                      rx="2"
                      ry="1.15"
                      fill="#e87a6b"
                      opacity="0.56"
                    />
                    <ellipse
                      cx="29.3"
                      cy="23.6"
                      rx="2"
                      ry="1.15"
                      fill="#e87a6b"
                      opacity="0.56"
                    />
                  </>
                )}

                {/* Pointer-tracking eyes + expressions */}
                <g ref={eyeTrackRef}>
                  <g
                    className={
                      state === 'speaking'
                        ? 'bahi-face-speak'
                        : state === 'thinking' && !leaping
                          ? 'bahi-think-glance'
                          : ''
                    }
                  >
                    {leaping || state === 'celebrating' ? (
                      <>
                        <path
                          d="M19.1 21.1C19.9 19 22 19 22.8 21.1"
                          stroke={faceInk}
                          strokeWidth="2.15"
                          strokeLinecap="round"
                        />
                        <path
                          d="M25.8 21.1C26.6 19 28.7 19 29.5 21.1"
                          stroke={faceInk}
                          strokeWidth="2.15"
                          strokeLinecap="round"
                        />
                        <path
                          d="M20.3 24.3C22.2 27.9 26.4 27.9 28.3 24.3"
                          stroke={faceInk}
                          strokeWidth="2.15"
                          strokeLinecap="round"
                        />
                      </>
                    ) : hovered ? (
                      <>
                        <circle cx="21" cy="19.7" r="1.7" fill={faceInk} />
                        <circle cx="27.6" cy="19.7" r="1.7" fill={faceInk} />
                        <circle cx="21.5" cy="19" r="0.5" fill={facePaper} />
                        <circle cx="28.1" cy="19" r="0.5" fill={facePaper} />
                        <path
                          d="M20.8 24.5C22.6 27.1 26 27.1 27.8 24.5"
                          stroke={faceInk}
                          strokeWidth="2"
                          strokeLinecap="round"
                        />
                      </>
                    ) : state === 'sleepy' ? (
                      <>
                        <path
                          d="M19.5 20.4H22.5"
                          stroke={faceInk}
                          strokeWidth="1.95"
                          strokeLinecap="round"
                        />
                        <path
                          d="M26 20.4H29"
                          stroke={faceInk}
                          strokeWidth="1.95"
                          strokeLinecap="round"
                        />
                        <path
                          d="M22.5 25.4H26"
                          stroke={faceInk}
                          strokeWidth="1.8"
                          strokeLinecap="round"
                        />
                      </>
                    ) : state === 'rejected' || state === 'concerned' ? (
                      <>
                        <line
                          x1="21"
                          y1="19"
                          x2="21"
                          y2="21.7"
                          stroke={faceInk}
                          strokeWidth="2.1"
                          strokeLinecap="round"
                        />
                        <line
                          x1="27.5"
                          y1="19"
                          x2="27.5"
                          y2="21.7"
                          stroke={faceInk}
                          strokeWidth="2.1"
                          strokeLinecap="round"
                        />
                        {state === 'concerned' ? (
                          <path
                            d="M22 25.6L26.6 24.8"
                            stroke={faceInk}
                            strokeWidth="1.85"
                            strokeLinecap="round"
                          />
                        ) : (
                          <line
                            x1="22"
                            y1="25.5"
                            x2="26.5"
                            y2="25.5"
                            stroke={faceInk}
                            strokeWidth="1.85"
                            strokeLinecap="round"
                          />
                        )}
                      </>
                    ) : (
                      <>
                        <rect
                          x="19.8"
                          y="18.1"
                          width="2.4"
                          height="3.8"
                          rx="1.2"
                          fill={faceInk}
                        />
                        <rect
                          x="26.4"
                          y="18.1"
                          width="2.4"
                          height="3.8"
                          rx="1.2"
                          fill={faceInk}
                        />
                        {state === 'speaking' ? (
                          <rect
                            x="22"
                            y="24.2"
                            width="4.5"
                            height="2.8"
                            rx="1.4"
                            fill={faceInk}
                          />
                        ) : state === 'encouraging' || state === 'greeting' ? (
                          <path
                            d="M21.2 24.7C22.8 26.9 25.8 26.9 27.4 24.7"
                            stroke={faceInk}
                            strokeWidth="1.95"
                            strokeLinecap="round"
                          />
                        ) : state === 'thinking' ? (
                          <path
                            d="M22.2 25.3H26.4"
                            stroke={faceInk}
                            strokeWidth="1.85"
                            strokeLinecap="round"
                          />
                        ) : (
                          <path
                            d="M21.5 24.9C23 26.3 25.6 26.3 27.1 24.9"
                            stroke={faceInk}
                            strokeWidth="1.85"
                            strokeLinecap="round"
                          />
                        )}
                      </>
                    )}
                  </g>
                </g>
              </>
            )}

            {/* Asymmetric lower-right cream fold with subtle crease shadow */}
            <g className={foldClass}>
              <path d="M27 39.9V31.4H35.5L27 39.9Z" fill={facePaper} />
              <path
                d="M27 31.4L35.5 31.4L27 34.3Z"
                fill={foldShade}
                opacity="0.6"
              />
              <path
                d="M27 31.4H35.5"
                stroke={faceInk}
                strokeOpacity="0.18"
                strokeWidth="1"
              />
            </g>
          </g>
        </g>

        {/* Listening / speaking audio equalizer cue */}
        {!minimal && (state === 'listening' || state === 'speaking') && (
          <g>
            {[
              { x: 16.5, h: 5, delay: '0ms' },
              { x: 20.5, h: 7.5, delay: '110ms' },
              { x: 24.5, h: 6, delay: '220ms' },
              { x: 28.5, h: 8, delay: '330ms' },
              { x: 32.5, h: 4.5, delay: '440ms' },
            ].map((bar) => (
              <rect
                key={bar.x}
                x={bar.x - 1}
                y={47 - bar.h}
                width="2.1"
                height={bar.h}
                rx="1"
                fill={cueColor}
                style={{ animationDelay: bar.delay }}
                className="bahi-wave-bar"
              />
            ))}
          </g>
        )}

        {/* Thinking / waking sweeping beam */}
        {!minimal && (state === 'thinking' || state === 'waking') && (
          <line
            x1="15"
            y1="44"
            x2="33"
            y2="44"
            stroke={cueColor}
            strokeWidth="2.2"
            strokeLinecap="round"
            className="bahi-cue-sweep"
          />
        )}

        {/* Verified checkmark */}
        {!minimal && state === 'celebrating' && (
          <path
            d="M35.2 10.8L37.8 13.4L42.4 8.2"
            stroke={accentSpark}
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
      </svg>
    </span>
  );
}

export function BrandWordmark({ size = 'header' }: { size?: 'header' | 'loader' }) {
  const iconSize = size === 'loader' ? 28 : 22;
  return (
    <span
      aria-label="PakkaKar"
      className={`inline-flex items-center gap-1.5 font-display font-semibold leading-none tracking-[-0.02em] text-[var(--ink-primary)] ${
        size === 'loader' ? 'text-[26px]' : 'text-[19px] sm:text-[21px]'
      }`}
    >
      <Bahi state="idle" size={iconSize} className="-mt-0.5 shrink-0" />
      <span>
        Pakka
        <span lang="hi" className="font-sans text-[0.88em] font-semibold text-[var(--accent-primary)]">
          कर
        </span>
      </span>
    </span>
  );
}
