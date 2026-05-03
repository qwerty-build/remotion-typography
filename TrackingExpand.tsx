import { z } from 'zod';
import { zColor } from '@remotion/zod-types';
import { interpolate, Easing, AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';
import React from 'react';

// ─────────────────────────────────────────────
// ZOD SCHEMA
// ─────────────────────────────────────────────
export const TrackingExpandSchema = z.object({
  text: z.string().default('cinematic'),

  // Letter spacing (px — converted to em at render time)
  startLetterSpacing: z.number().default(0),
  endLetterSpacing: z.number().default(25),

  // Easing preset — maps to a named curve applied during interpolation
  easeCurve: z
    .enum([
      'ease-out-expo',
      'ease-out-cubic',
      'ease-out-circ',
      'ease-in-out-sine',
      'linear',
    ])
    .default('ease-out-expo'),

  // Fade
  fadeDuration: z.number().default(30),
  fadeStartFrame: z.number().default(0),

  // Optional exit: tracking continues but opacity fades out
  exitFade: z.boolean().default(true),
  exitFadeDuration: z.number().default(16),

  // Typography
  fontFamily: z.string().default('Helvetica'),
  fontSize: z.number().default(90),
  fontWeight: z.union([z.string(), z.number()]).default(300),
  color: zColor().default('#ffffff'),
  textTransform: z
    .enum(['uppercase', 'lowercase', 'capitalize', 'none'])
    .default('uppercase'),

  // Mask: optional top + bottom gradient fade at canvas edges so letters
  // that drift off-screen dissolve rather than hard-clip
  edgeFade: z.boolean().default(true),
  edgeFadeWidth: z.number().default(120),

  // Vertical position offset from center (px)
  yOffset: z.number().default(0),

  // Subtle Y drift — text floats upward as it expands (cinematic lift)
  yDrift: z.number().default(30),

  // Per-character stagger: each character's spacing starts slightly later
  // Set to 0 for a uniform expansion; > 0 for a wave-out effect
  characterStagger: z.number().default(2),
});

// ─────────────────────────────────────────────
// TYPE
// ─────────────────────────────────────────────
export type TrackingExpandProps = z.infer<typeof TrackingExpandSchema>;

// ─────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────

/**
 * Named easing curves.
 * All are built from Easing.bezier() so they are fully Remotion-compatible
 * (no browser CSS easing — headless Chromium would ignore it anyway).
 */
const EASING_MAP: Record<
  TrackingExpandProps['easeCurve'],
  (t: number) => number
> = {
  'ease-out-expo': Easing.bezier(0.16, 1, 0.3, 1),
  'ease-out-cubic': Easing.bezier(0.33, 1, 0.68, 1),
  'ease-out-circ': Easing.bezier(0, 0.55, 0.45, 1),
  'ease-in-out-sine': Easing.bezier(0.37, 0, 0.63, 1),
  linear: Easing.linear,
};

// ─────────────────────────────────────────────
// SUB-COMPONENT: single character span
// Isolated so each character can carry its own stagger-adjusted spacing
// without forcing a re-render of siblings.
// ─────────────────────────────────────────────
interface CharProps {
  char: string;
  letterSpacing: number;       // px, already resolved for this character
  opacity: number;
  color: string;
  isLast: boolean;             // last char gets no right-spacing (avoids ghost gap)
}

const Char: React.FC<CharProps> = ({ char, letterSpacing, opacity, color, isLast }) => (
  <span
    style={{
      display: 'inline-block',
      // Right-margin drives the visual spacing between characters.
      // letter-spacing in CSS adds space AFTER the glyph including the last one,
      // which creates a phantom gap. Using margin-right on all-but-last avoids this.
      marginRight: isLast ? 0 : letterSpacing,
      opacity,
      color,
      // willChange hints the compositor to promote each char to its own layer
      willChange: 'opacity, margin',
      whiteSpace: 'pre',
    }}
  >
    {char}
  </span>
);

// ─────────────────────────────────────────────
// MAIN COMPONENT
// ─────────────────────────────────────────────
export const TrackingExpand: React.FC<
  TrackingExpandProps & {
    children?: React.ReactNode;
  }
> = ({
  text = 'ZODIAC ENGINE',
  startLetterSpacing = 0,
  endLetterSpacing = 25,
  easeCurve = 'ease-out-expo',
  fadeDuration = 30,
  fadeStartFrame = 0,
  exitFade = true,
  exitFadeDuration = 16,
  fontFamily = 'monaco',
  fontSize = 90,
  fontWeight = 300,
  color = '#ffffff',
  textTransform = 'uppercase',
  edgeFade = true,
  edgeFadeWidth = 120,
  yOffset = 0,
  yDrift = 30,
  characterStagger = 2,
}) => {
    const relativeFrame = useCurrentFrame();
    const { fps, durationInFrames } = useVideoConfig();
    const easing = EASING_MAP[easeCurve];

    // ── Tracking progress (0 → 1 over full durationInFrames) ─────────────
    const trackProgress = interpolate(
      relativeFrame,
      [0, durationInFrames],
      [0, 1],
      {
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
        easing,
      }
    );

    // ── Global letter spacing (px) ─────────────────────────────────────
    const globalSpacing = interpolate(
      trackProgress,
      [0, 1],
      [startLetterSpacing, endLetterSpacing],
      { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
    );

    // ── Fade in ────────────────────────────────────────────────────────
    const fadeInOpacity = interpolate(
      relativeFrame,
      [fadeStartFrame, fadeStartFrame + Math.max(fadeDuration, 1)],
      [0, 1],
      { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
    );

    // ── Exit fade (optional) ───────────────────────────────────────────
    const exitStart = durationInFrames - exitFadeDuration;
    const exitOpacity = exitFade
      ? interpolate(
        relativeFrame,
        [exitStart, durationInFrames],
        [1, 0],
        { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
      )
      : 1;

    const globalOpacity = fadeInOpacity * exitOpacity;

    // ── Y drift (cinematic lift) ───────────────────────────────────────
    const liftY = interpolate(trackProgress, [0, 1], [0, -yDrift], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
      easing,
    });

    // ── Edge-fade mask ─────────────────────────────────────────────────
    // Horizontal gradient mask so characters that drift off-screen edges
    // dissolve rather than getting hard-clipped by overflow:hidden.
    const maskImage = edgeFade
      ? `linear-gradient(to right, transparent 0px, black ${edgeFadeWidth}px, black calc(100% - ${edgeFadeWidth}px), transparent 100%)`
      : undefined;

    // ── Character array ────────────────────────────────────────────────
    const chars = Array.from(text);

    return (
      <AbsoluteFill
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          pointerEvents: 'none',
          overflow: 'hidden',
          // Edge fade mask applied at the container level — one GPU pass
          WebkitMaskImage: maskImage,
          maskImage,
        }}
      >
        <div
          style={{
            transform: `translateY(${(yOffset + liftY).toFixed(3)}px)`,
            opacity: globalOpacity,
            // Layout container — flex row so characters sit inline
            display: 'flex',
            flexDirection: 'row',
            alignItems: 'baseline',
            justifyContent: 'center',
            willChange: 'transform, opacity',
          }}
        >
          {chars.map((char, i) => {
            const isLast = i === chars.length - 1;

            // Per-character stagger: each character's spacing wave starts
            // `characterStagger` frames later than its predecessor.
            // We recompute a stagger-shifted trackProgress per character.
            let charSpacing = globalSpacing;

            if (characterStagger > 0 && !isLast) {
              const staggerDelay = i * characterStagger;
              const charProgress = interpolate(
                relativeFrame,
                [staggerDelay, durationInFrames + staggerDelay],
                [0, 1],
                {
                  extrapolateLeft: 'clamp',
                  extrapolateRight: 'clamp',
                  easing,
                }
              );
              charSpacing = interpolate(
                charProgress,
                [0, 1],
                [startLetterSpacing, endLetterSpacing],
                { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
              );
            }

            return (
              <span
                key={i}
                style={{
                  fontFamily,
                  fontSize,
                  fontWeight: fontWeight as React.CSSProperties['fontWeight'],
                  textTransform: textTransform as React.CSSProperties['textTransform'],
                  lineHeight: 1,
                  display: 'inline-block',
                }}
              >
                <Char
                  char={char}
                  letterSpacing={charSpacing}
                  opacity={1}        // opacity is on the wrapper, not per-char
                  color={color}
                  isLast={isLast}
                />
              </span>
            );
          })}
        </div>
      </AbsoluteFill>
    );
  };

export default TrackingExpand;

/*
 * USAGE in Root.tsx:
 *
 * import { Composition, AbsoluteFill } from 'remotion';
 * import TrackingExpand, { TrackingExpandSchema } from './assets/kinetic-typography/TrackingExpand';
 *
 * const DemoWrapper: React.FC<any> = (props) => (
 *  <AbsoluteFill style={{ backgroundColor: 'black' }}>
 *   <TrackingExpand {...props} />
 *  </AbsoluteFill>
 * );
 *
 * export const RemotionRoot: React.FC = () => {
 *   return (
 *     <>
 *       <Composition
 *         id="TrackingExpandDemo"
 *         component={DemoWrapper}
 *         schema={TrackingExpandSchema}
 *         durationInFrames={180}
 *         fps={60}
 *         width={1920}
 *         height={1080}
 *         defaultProps={{
 *           text: "cinematic",
 *           startLetterSpacing: 0,
 *           endLetterSpacing: 115,
 *           easeCurve: "ease-out-expo",
 *           fadeDuration: 30,
 *           fadeStartFrame: 0,
 *           exitFade: true,
 *           exitFadeDuration: 16,
 *           fontFamily: "Helvetica",
 *           fontSize: 150,
 *           fontWeight: 300,
 *           color: "#ffffff",
 *           textTransform: "uppercase",
 *           edgeFade: true,
 *           edgeFadeWidth: 120,
 *           yOffset: 0,
 *           yDrift: 0,
 *           characterStagger: 2
 *         }}
 *       />
 *     </>
 *   );
 * };
 *
 * EASING GUIDE:
 *   ease-out-expo     → fast start, long tail — most cinematic (default)
 *   ease-out-cubic    → slightly softer fast start
 *   ease-out-circ     → near-instant burst then gentle decel
 *   ease-in-out-sine  → even S-curve, good for loops
 *   linear            → mechanical / robotic feel
 *
 * LETTER SPACING GUIDE (px at fontSize 96):
 *   0 → 20    tight accent word pop
 *   0 → 80    standard cinematic reveal (default)
 *   0 → 180   extreme wide drift — works at large font sizes (150+)
 *   -5 → 40   starts slightly compressed, feels more physical
 *
 * CHARACTER STAGGER GUIDE:
 *   0           → uniform expansion (all chars move as one)
 *   2–4 frames  → subtle left-to-right wave
 *   6–10 frames → pronounced cascade (more playful, less cinematic)
 */