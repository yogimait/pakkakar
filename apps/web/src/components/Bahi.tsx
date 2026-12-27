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
  /** Enables subtle cursor-tracking eyes, tilt, and tap bounce. */
  interactive?: boolean;
  /** Renders a quiet ambient state glow behind larger companion instances. */
  showAura?: boolean;
}

function getAuraColor(state: BahiState): string {
  switch (state) {
    case 'celebrating':
      return 'var(--state-verified)';
    case 'rejected':
      return 'var(--state-danger)';
    case 'concerned':
      return 'var(--state-warn)';
    case 'sleepy':
      return 'var(--ink-muted)';
    default:
      return 'var(--accent-primary)';
  }
}

export function Bahi({
  state = 'idle',
  size = 48,
  className = '',
  interactive = false,
  showAura = false,
}: BahiProps) {
  const minimal = size <= 20;
  const wrapperRef = useRef<HTMLSpanElement | null>(null);
  const bodyTiltRef = useRef<SVGGElement | null>(null);
  const eyeTrackRef = useRef<SVGGElement | null>(null);
  const [poked, setPoked] = useState(false);
  const pokeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!interactive || minimal) return;
    if (typeof window === 'undefined') return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    let rafId = 0;
    let targetEyeX = 0;
    let targetEyeY = 0;
    let targetRot = 0;
    let currentEyeX = 0;
    let currentEyeY = 0;
    let currentRot = 0;

    const tick = () => {
      rafId = 0;
      currentEyeX += (targetEyeX - currentEyeX) * 0.22;
      currentEyeY += (targetEyeY - currentEyeY) * 0.22;
      currentRot += (targetRot - currentRot) * 0.16;

      if (eyeTrackRef.current) {
        eyeTrackRef.current.style.transform = `translate(${currentEyeX.toFixed(2)}px, ${currentEyeY.toFixed(2)}px)`;
      }
      if (bodyTiltRef.current) {
        bodyTiltRef.current.style.transform = `rotate(${currentRot.toFixed(2)}deg)`;
      }

      if (
        Math.abs(targetEyeX - currentEyeX) > 0.04 ||
        Math.abs(targetEyeY - currentEyeY) > 0.04 ||
        Math.abs(targetRot - currentRot) > 0.05
      ) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (document.documentElement.dataset.mood === 'focus') {
        targetEyeX = 0;
        targetEyeY = 0;
        targetRot = 0;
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
      const strength = Math.min(1, dist / 260);
      targetEyeX = (dx / dist) * strength * 1.9;
      targetEyeY = (dy / dist) * strength * 1.4;
      targetRot = Math.max(-4, Math.min(4, (dx / 320) * 3.5));

      if (!rafId) rafId = window.requestAnimationFrame(tick);
    };

    const onPointerLeave = () => {
      targetEyeX = 0;
      targetEyeY = 0;
      targetRot = 0;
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
      if (pokeTimerRef.current) window.clearTimeout(pokeTimerRef.current);
    };
  }, []);

  const handlePoke = () => {
    if (!interactive || minimal) return;
    if (pokeTimerRef.current) window.clearTimeout(pokeTimerRef.current);
    setPoked(false);
    window.requestAnimationFrame(() => {
      setPoked(true);
      pokeTimerRef.current = window.setTimeout(() => setPoked(false), 520);
    });
  };

  const tabClass = poked
    ? 'bahi-poke-bounce'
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
                ? '-rotate-[3deg]'
                : state === 'concerned'
                  ? 'rotate-[3deg]'
                  : '';

  const foldClass =
    poked || state === 'greeting' || state === 'waking' || state === 'celebrating'
      ? 'bahi-fold-lift'
      : state === 'sleepy'
        ? 'opacity-85 translate-y-[1px]'
        : '';

  const shouldBlink =
    !minimal &&
    !poked &&
    (state === 'idle' ||
      state === 'greeting' ||
      state === 'encouraging' ||
      state === 'thinking');

  const auraColor = getAuraColor(state);

  return (
    <span
      ref={wrapperRef}
      onClick={interactive ? handlePoke : undefined}
      style={{ width: size, height: size }}
      className={`relative inline-flex shrink-0 items-center justify-center select-none ${
        interactive ? 'cursor-pointer' : ''
      } ${className}`}
    >
      {showAura && !minimal && (
        <span
          aria-hidden="true"
          style={{
            background: `radial-gradient(circle, ${auraColor} 0%, transparent 68%)`,
          }}
          className={`pointer-events-none absolute -inset-2.5 rounded-full opacity-25 ${
            state === 'sleepy' ? 'opacity-10' : 'bahi-halo-pulse'
          }`}
        />
      )}

      <svg
        width={size}
        height={size}
        viewBox="0 0 48 48"
        fill="none"
        aria-hidden="true"
        className="relative z-10 h-full w-full shrink-0"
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
              x1="9"
              y1="26"
              x2="17"
              y2="26"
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
            <line
              x1="29"
              y1="26"
              x2="37"
              y2="26"
              stroke="var(--border-hairline)"
              strokeWidth="1"
              strokeLinecap="round"
            />
          </g>
        )}

        {/* Interactive pointer-tilt wrapper */}
        <g ref={bodyTiltRef} style={{ transformOrigin: '24px 36px' }}>
          {/* Main cloth ledger tab body */}
          <g
            style={{ transformOrigin: '23px 26px' }}
            className={`transition-transform duration-200 ${tabClass}`}
          >
            {/* Subtle cloth body */}
            <path
              d="M12.5 10.6C12.5 9.5 13.2 8.7 14.2 8.6L33.4 6.7C34.5 6.6 35.5 7.5 35.5 8.6V31.4L27 39.9H14.5C13.4 39.9 12.5 39 12.5 37.9V10.6Z"
              fill="var(--mascot-cloth)"
            />

            {/* Subtle top-edge stationery highlight */}
            {!minimal && (
              <path
                d="M14.3 9.7L33.1 7.8C33.8 7.7 34.4 8.2 34.4 8.9V10.2L13.7 12.1V10.8C13.7 10.2 13.9 9.8 14.3 9.7Z"
                fill="var(--mascot-cloth-hi)"
                opacity="0.35"
              />
            )}

            {/* Signature left-edge saddle stitch */}
            <path
              d="M10.2 21.5H15.1"
              stroke="var(--mascot-stitch)"
              strokeWidth="2.2"
              strokeLinecap="round"
            />

            {!minimal && (
              <>
                {/* Ruled paper face inset for clear expression contrast across all 6 themes */}
                <rect
                  x="16.5"
                  y="12.8"
                  width="16"
                  height="18.2"
                  rx="2.8"
                  fill="var(--mascot-fold)"
                />
                {/* Faint notebook line accent */}
                <line
                  x1="18.5"
                  y1="28.6"
                  x2="30.5"
                  y2="28.6"
                  stroke="var(--mascot-face)"
                  strokeOpacity="0.09"
                  strokeWidth="0.9"
                  strokeLinecap="round"
                />

                {/* Pointer-tracking eyes + expression group */}
                <g ref={eyeTrackRef}>
                  <g className={state === 'speaking' ? 'bahi-face-speak' : ''}>
                    {poked ? (
                      <>
                        {/* Playful wink on tap */}
                        <path
                          d="M19.4 20.6C20.2 19.2 21.8 19.2 22.6 20.6"
                          stroke="var(--mascot-face)"
                          strokeWidth="1.9"
                          strokeLinecap="round"
                        />
                        <line
                          x1="27.4"
                          y1="18.8"
                          x2="27.4"
                          y2="21.6"
                          stroke="var(--mascot-face)"
                          strokeWidth="2.1"
                          strokeLinecap="round"
                        />
                        <path
                          d="M21.2 24.9C22.6 26.8 26 26.8 27.4 24.9"
                          stroke="var(--mascot-face)"
                          strokeWidth="1.9"
                          strokeLinecap="round"
                        />
                      </>
                    ) : state === 'sleepy' ? (
                      <>
                        <path
                          d="M19.5 20.4H22.5"
                          stroke="var(--mascot-face)"
                          strokeWidth="1.9"
                          strokeLinecap="round"
                        />
                        <path
                          d="M26 20.4H29"
                          stroke="var(--mascot-face)"
                          strokeWidth="1.9"
                          strokeLinecap="round"
                        />
                        <path
                          d="M22.5 25.5H26"
                          stroke="var(--mascot-face)"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                        />
                      </>
                    ) : state === 'celebrating' ? (
                      <>
                        <path
                          d="M19.4 21C20.1 19.3 21.8 19.3 22.5 21"
                          stroke="var(--mascot-face)"
                          strokeWidth="1.9"
                          strokeLinecap="round"
                        />
                        <path
                          d="M26 21C26.7 19.3 28.4 19.3 29.1 21"
                          stroke="var(--mascot-face)"
                          strokeWidth="1.9"
                          strokeLinecap="round"
                        />
                        <path
                          d="M20.8 24.8C22.3 27.1 26.2 27.1 27.7 24.8"
                          stroke="var(--mascot-face)"
                          strokeWidth="1.9"
                          strokeLinecap="round"
                        />
                      </>
                    ) : state === 'rejected' || state === 'concerned' ? (
                      <>
                        <line
                          x1="21"
                          y1="19"
                          x2="21"
                          y2="21.6"
                          stroke="var(--mascot-face)"
                          strokeWidth="2"
                          strokeLinecap="round"
                        />
                        <line
                          x1="27.5"
                          y1="19"
                          x2="27.5"
                          y2="21.6"
                          stroke="var(--mascot-face)"
                          strokeWidth="2"
                          strokeLinecap="round"
                        />
                        {state === 'concerned' ? (
                          <path
                            d="M22 25.6L26.6 24.9"
                            stroke="var(--mascot-face)"
                            strokeWidth="1.8"
                            strokeLinecap="round"
                          />
                        ) : (
                          <line
                            x1="22"
                            y1="25.5"
                            x2="26.5"
                            y2="25.5"
                            stroke="var(--mascot-face)"
                            strokeWidth="1.8"
                            strokeLinecap="round"
                          />
                        )}
                      </>
                    ) : (
                      <>
                        <g className={shouldBlink ? 'bahi-eye-blink' : ''}>
                          <rect
                            x="19.9"
                            y="18.3"
                            width="2.2"
                            height="3.5"
                            rx="1.1"
                            fill="var(--mascot-face)"
                          />
                          <rect
                            x="26.4"
                            y="18.3"
                            width="2.2"
                            height="3.5"
                            rx="1.1"
                            fill="var(--mascot-face)"
                          />
                        </g>
                        {state === 'speaking' ? (
                          <rect
                            x="22"
                            y="24.2"
                            width="4.5"
                            height="2.7"
                            rx="1.35"
                            fill="var(--mascot-face)"
                          />
                        ) : state === 'encouraging' || state === 'greeting' ? (
                          <path
                            d="M21.4 24.9C22.8 26.8 25.7 26.8 27.1 24.9"
                            stroke="var(--mascot-face)"
                            strokeWidth="1.9"
                            strokeLinecap="round"
                          />
                        ) : state === 'thinking' ? (
                          <path
                            d="M22.2 25.4H26.4"
                            stroke="var(--mascot-face)"
                            strokeWidth="1.8"
                            strokeLinecap="round"
                          />
                        ) : (
                          <path
                            d="M21.7 25.1C23.1 26.2 25.4 26.2 26.8 25.1"
                            stroke="var(--mascot-face)"
                            strokeWidth="1.8"
                            strokeLinecap="round"
                          />
                        )}
                      </>
                    )}
                  </g>
                </g>
              </>
            )}

            {/* Asymmetric lower-right cream fold with subtle inner crease shadow */}
            <g className={foldClass}>
              <path d="M27 39.9V31.4H35.5L27 39.9Z" fill="var(--mascot-fold)" />
              <path
                d="M27 31.4L35.5 31.4L27 34.1Z"
                fill="var(--mascot-fold-shade)"
                opacity="0.55"
              />
              <path
                d="M27 31.4H35.5"
                stroke="var(--mascot-face)"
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
              { x: 16.5, h: 4, delay: '0ms' },
              { x: 20.5, h: 6, delay: '120ms' },
              { x: 24.5, h: 5, delay: '240ms' },
              { x: 28.5, h: 6.5, delay: '360ms' },
              { x: 32.5, h: 4, delay: '480ms' },
            ].map((bar) => (
              <rect
                key={bar.x}
                x={bar.x - 1}
                y={46.5 - bar.h}
                width="2"
                height={bar.h}
                rx="1"
                fill="var(--accent-primary)"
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
            stroke="var(--accent-primary)"
            strokeWidth="2"
            strokeLinecap="round"
            className="bahi-cue-sweep"
          />
        )}

        {/* Celebrating verified check + quiet sparkle dots */}
        {!minimal && state === 'celebrating' && (
          <g>
            <path
              d="M35.2 11.4L37.8 14L42.2 8.8"
              stroke="var(--state-verified)"
              strokeWidth="2.3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="9.5" cy="11.5" r="1.4" fill="var(--state-verified)" className="bahi-sparkle-1" />
            <circle cx="40.5" cy="20.5" r="1.2" fill="var(--accent-gold)" className="bahi-sparkle-2" />
            <circle cx="10.5" cy="31" r="1.1" fill="var(--accent-primary)" className="bahi-sparkle-3" />
          </g>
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
