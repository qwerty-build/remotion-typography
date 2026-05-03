import { z } from 'zod';
import { zColor } from '@remotion/zod-types';
import { spring, interpolate, AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';
import React from 'react';

// ─────────────────────────────────────────────
// ZOD SCHEMA
// ─────────────────────────────────────────────
export const SlotMachineCarouselSchema = z.object({
  staticPrefix: z.string().default('Software that is '),
  rotatingWords: z
    .array(z.string())
    .default(['FAST', 'SECURE', 'SCALABLE']),
  holdDuration: z.number().default(48),

  // Spring config for the spin
  spinMass: z.number().default(0.7),
  spinDamping: z.number().default(14),
  spinStiffness: z.number().default(180),

  motionBlur: z.boolean().default(true),
  motionBlurMax: z.number().default(8),

  // Typography
  fontFamily: z.string().default('monaco'),
  fontSize: z.number().default(65),
  fontWeight: z.union([z.string(), z.number()]).default(700),
  letterSpacing: z.number().default(-0.75),
  prefixColor: zColor().default('#e2e8f0'),
  wordColor: zColor().default('#16a2ffff'),
  backgroundColor: zColor().default('transparent'),

  // Word highlight pill
  highlightPill: z.boolean().default(false),
  pillColor: zColor().default('#ffffff'),
  pillPaddingX: z.number().default(20),
  pillPaddingY: z.number().default(6),
  pillRadius: z.number().default(12),

  // Layout
  textAlign: z.enum(['left', 'center', 'right']).default('center'),

  // ANIMATION TIMING (all in frames at 30fps)
  statementFadeInDuration: z.number().default(15), // How long statement fades in
  statementHoldDuration: z.number().default(20),   // How long statement stays centered before sliding
  statementSlideDuration: z.number().default(20),  // How long slide animation takes
  wordsRevealDelay: z.number().default(0),         // Delay after slide starts before words appear
  wordsRevealDuration: z.number().default(15),     // How long words take to fade in

  // CONTAINER POSITIONING (configure manually if needed)
  wordContainerOffsetX: z.number().default(25),     // Additional horizontal offset for word container
  wordContainerOffsetY: z.number().default(15),     // Vertical offset for word container

  // STATEMENT POSITIONING (in pixels, relative to center)
  statementStartX: z.number().default(120),          // Starting X position (0 = centered)
  statementStartY: z.number().default(0),          // Starting Y position (0 = centered vertically)
  statementEndX: z.number().default(20),         // Ending X position after slide (-200 = 200px left of center)
  statementEndY: z.number().default(0),            // Ending Y position after slide
});

// ─────────────────────────────────────────────
// TYPE
// ─────────────────────────────────────────────
export type SlotMachineCarouselProps = z.infer<typeof SlotMachineCarouselSchema>;

// ─────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────

function resolveSlotState(
  relativeFrame: number,
  wordCount: number,
  holdDuration: number
): {
  currentIndex: number;
  previousIndex: number;
  spinFrame: number;
  velocityProxy: number;
} {
  const cycleDuration = holdDuration;
  const cycleFrame = relativeFrame % cycleDuration;
  const cycleIndex = Math.floor(relativeFrame / cycleDuration);

  const currentIndex = cycleIndex % wordCount;
  const previousIndex = (cycleIndex - 1 + wordCount) % wordCount;
  const spinFrame = cycleFrame;

  const blurWindowFrames = 12;
  const velocityProxy = interpolate(
    spinFrame,
    [0, 3, blurWindowFrames],
    [0, 1, 0],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
  );

  return { currentIndex, previousIndex, spinFrame, velocityProxy };
}

// ─────────────────────────────────────────────
// SUB-COMPONENT: the spinning word column
// ─────────────────────────────────────────────
interface SpinColumnProps {
  words: string[];
  currentIndex: number;
  previousIndex: number;
  spinFrame: number;
  velocityProxy: number;
  fps: number;
  spinMass: number;
  spinDamping: number;
  spinStiffness: number;
  motionBlur: boolean;
  motionBlurMax: number;
  fontSize: number;
  fontFamily: string;
  fontWeight: string | number;
  letterSpacing: number;
  wordColor: string;
  highlightPill: boolean;
  pillColor: string;
  pillPaddingX: number;
  pillPaddingY: number;
  pillRadius: number;
}

const SpinColumn: React.FC<SpinColumnProps> = ({
  words,
  currentIndex,
  previousIndex,
  spinFrame,
  velocityProxy,
  fps,
  spinMass,
  spinDamping,
  spinStiffness,
  motionBlur,
  motionBlurMax,
  fontSize,
  fontFamily,
  fontWeight,
  letterSpacing,
  wordColor,
  highlightPill,
  pillColor,
  pillPaddingX,
  pillPaddingY,
  pillRadius,
}) => {
  const springProgress = spring({
    frame: spinFrame,
    fps,
    config: {
      mass: spinMass,
      damping: spinDamping,
      stiffness: spinStiffness,
      overshootClamping: false,
    },
  });

  const lineHeight = fontSize * 1.2;
  const newWordY = interpolate(springProgress, [0, 1], [lineHeight, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const oldWordY = interpolate(springProgress, [0, 1], [0, -lineHeight], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const blurPx = motionBlur
    ? interpolate(velocityProxy, [0, 1], [0, motionBlurMax], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    })
    : 0;

  const filterId = `smb-${Math.round(blurPx * 10)}`;

  const wordStyle = (translateY: number): React.CSSProperties => ({
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    transform: `translateY(${translateY.toFixed(3)}px)`,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'flex-start',
    willChange: 'transform',
    filter: blurPx > 0.3 ? `url(#${filterId})` : undefined,
  });

  const textStyle: React.CSSProperties = {
    fontFamily,
    fontSize,
    fontWeight,
    letterSpacing,
    color: wordColor,
    whiteSpace: 'nowrap',
    lineHeight: 1,
    position: 'relative',
  };

  const pillStyle: React.CSSProperties = highlightPill
    ? {
      position: 'absolute',
      inset: `${-pillPaddingY}px ${-pillPaddingX}px`,
      background: pillColor,
      borderRadius: pillRadius,
      zIndex: 0,
    }
    : {};

  return (
    <>
      {blurPx > 0.3 && (
        <svg
          width="0"
          height="0"
          style={{ position: 'absolute', pointerEvents: 'none' }}
        >
          <defs>
            <filter id={filterId} x="-20%" y="-50%" width="140%" height="200%">
              <feGaussianBlur
                in="SourceGraphic"
                stdDeviation={`0 ${blurPx.toFixed(2)}`}
              />
            </filter>
          </defs>
        </svg>
      )}

      <div style={wordStyle(oldWordY)}>
        <span style={{ position: 'relative', display: 'inline-block' }}>
          {highlightPill && <span style={pillStyle} />}
          <span style={{ ...textStyle, position: 'relative', zIndex: 1 }}>
            {words[previousIndex]}
          </span>
        </span>
      </div>

      <div style={wordStyle(newWordY)}>
        <span style={{ position: 'relative', display: 'inline-block' }}>
          {highlightPill && <span style={pillStyle} />}
          <span style={{ ...textStyle, position: 'relative', zIndex: 1 }}>
            {words[currentIndex]}
          </span>
        </span>
      </div>
    </>
  );
};

// ─────────────────────────────────────────────
// MAIN COMPONENT
// ─────────────────────────────────────────────
export const SlotMachineCarousel: React.FC<
  SlotMachineCarouselProps & {
    children?: React.ReactNode;
  }
> = ({
  staticPrefix = 'Software that is ',
  statementStartX = 0,
  statementStartY = 0,
  statementEndX = -200,
  statementEndY = 0,
  rotatingWords = ['FAST', 'SECURE', 'SCALABLE'],
  holdDuration = 48,
  spinMass = 0.7,
  spinDamping = 14,
  spinStiffness = 180,
  motionBlur = true,
  motionBlurMax = 8,
  fontFamily = 'monaco',
  fontSize = 65,
  fontWeight = 700,
  letterSpacing = -0.75,
  prefixColor = '#e2e8f0',
  wordColor = '#16a2ffff',
  highlightPill = false,
  pillColor = '#ffffff',
  pillPaddingX = 20,
  pillPaddingY = 6,
  pillRadius = 12,
  textAlign = 'center',
  statementFadeInDuration = 15,
  statementHoldDuration = 20,
  statementSlideDuration = 20,
  wordsRevealDelay = 0,
  wordsRevealDuration = 15,
  wordContainerOffsetX = 0,
  wordContainerOffsetY = 0,
}) => {
    const relativeFrame = useCurrentFrame();
    const { fps, durationInFrames } = useVideoConfig();
    const wordCount = rotatingWords.length;

    // ──────────────────────────────────────────────────────────────
    // ANIMATION TIMELINE (all frame numbers)
    // ──────────────────────────────────────────────────────────────
    // Phase 1: Statement fades in (0 → statementFadeInDuration)
    // Phase 2: Statement holds centered (statementFadeInDuration → statementFadeInDuration + statementHoldDuration)
    // Phase 3: Statement slides left (statementFadeInDuration + statementHoldDuration → ... + statementSlideDuration)
    // Phase 4: Words reveal (statementFadeInDuration + statementHoldDuration + wordsRevealDelay → ... + wordsRevealDuration)

    const fadeInEnd = statementFadeInDuration;
    const holdEnd = fadeInEnd + statementHoldDuration;
    const slideEnd = holdEnd + statementSlideDuration;
    const wordsRevealStart = holdEnd + wordsRevealDelay;
    const wordsRevealEnd = wordsRevealStart + wordsRevealDuration;

    // ── Statement fade in ──
    const statementOpacity = interpolate(
      relativeFrame,
      [0, fadeInEnd],
      [0, 1],
      { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
    );

    // ── Statement slide (only happens during slide phase) ──
    const statementSlideX = interpolate(
      relativeFrame,
      [holdEnd, slideEnd],
      [statementStartX, statementEndX],
      { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
    );

    const statementSlideY = interpolate(
      relativeFrame,
      [holdEnd, slideEnd],
      [statementStartY, statementEndY],
      { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
    );

    // ── Words reveal (fade in during reveal phase) ──
    const wordsOpacity = interpolate(
      relativeFrame,
      [wordsRevealStart, wordsRevealEnd],
      [0, 1],
      { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
    );

    // ── Slot state (for rotation) ──
    // Only start rotating AFTER words are revealed
    const rotationFrame = Math.max(0, relativeFrame - wordsRevealEnd);
    const { currentIndex, previousIndex, spinFrame, velocityProxy } =
      resolveSlotState(rotationFrame, wordCount, holdDuration);

    const lineHeight = fontSize * 1.2;
    const clipHeight = lineHeight + pillPaddingY * 2;

    // Calculate width for word container
    const maxWordLength = Math.max(...rotatingWords.map((w) => w.length));
    const avgCharWidth = fontSize * 0.6;
    const wordContainerWidth = maxWordLength * avgCharWidth + pillPaddingX * 2;

    const sharedTextStyle: React.CSSProperties = {
      fontFamily,
      fontSize,
      fontWeight,
      letterSpacing,
      lineHeight: 1,
      whiteSpace: 'nowrap',
    };

    return (
      <AbsoluteFill
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          pointerEvents: 'none',
        }}
      >
        {/* STATEMENT CONTAINER (slides from center) - FIXED POSITIONING */}
        <div
          style={{
            position: 'absolute',
            left: '50%',
            top: '50%',
            display: 'flex',
            flexDirection: 'row',
            alignItems: 'center',
            flexWrap: 'nowrap',
            gap: 0,
            opacity: statementOpacity,
            // CRITICAL FIX: Use calc() to offset from center properly
            transform: `translate(calc(-50% + ${statementSlideX}px), calc(-50% + ${statementSlideY}px))`,
          }}
        >
          {/* Static prefix */}
          {staticPrefix.length > 0 && (
            <span
              style={{
                ...sharedTextStyle,
                color: prefixColor,
                display: 'inline-block',
                paddingRight: highlightPill ? pillPaddingX * 0.5 : 0,
              }}
            >
              {staticPrefix}
            </span>
          )}

          {/* ROTATING WORDS CONTAINER (reveals separately) */}
          <div
            style={{
              position: 'relative',
              width: wordContainerWidth,
              height: clipHeight,
              overflow: 'hidden',
              opacity: wordsOpacity,
              // MANUAL POSITIONING CONTROLS (applied on top of slide position)
              transform: `translate(${wordContainerOffsetX}px, ${wordContainerOffsetY}px)`,
            }}
          >
            <SpinColumn
              words={rotatingWords}
              currentIndex={currentIndex}
              previousIndex={previousIndex}
              spinFrame={spinFrame}
              velocityProxy={velocityProxy}
              fps={fps}
              spinMass={spinMass}
              spinDamping={spinDamping}
              spinStiffness={spinStiffness}
              motionBlur={motionBlur}
              motionBlurMax={motionBlurMax}
              fontSize={fontSize}
              fontFamily={fontFamily}
              fontWeight={fontWeight}
              letterSpacing={letterSpacing}
              wordColor={wordColor}
              highlightPill={highlightPill}
              pillColor={pillColor}
              pillPaddingX={pillPaddingX}
              pillPaddingY={pillPaddingY}
              pillRadius={pillRadius}
            />
          </div>
        </div>
      </AbsoluteFill>
    );
  };

export default SlotMachineCarousel;

/*
 * ═══════════════════════════════════════════════════════════════════════
 * USAGE in Root.tsx
 * ═══════════════════════════════════════════════════════════════════════
 *
 * import { Composition, AbsoluteFill } from 'remotion';
 * import SlotMachineCarousel, { SlotMachineCarouselSchema } from './assets/kinetic-typography/SlotMachineCarousel';
 *
 * const DemoWrapper: React.FC<any> = (props) => (
 *  <AbsoluteFill style={{ backgroundColor: 'black' }}>
 *   <SlotMachineCarousel {...props} />
 *  </AbsoluteFill>
 * );
 *
 * export const RemotionRoot: React.FC = () => {
 *   return (
 *     <>
 *       <Composition
 *         id="SlotMachineCarouselDemo"
 *         component={DemoWrapper}
 *         schema={SlotMachineCarouselSchema}
 *         durationInFrames={170}
 *         fps={60}
 *         width={1920}
 *         height={1080}
 *         defaultProps={{
 *           staticPrefix: "Software that is ",
 *           rotatingWords: ["FAST", "SECURE", "SCALABLE"],
 *           holdDuration: 48,
 *           spinMass: 0.7,
 *           spinDamping: 14,
 *           spinStiffness: 180,
 *           motionBlur: true,
 *           motionBlurMax: 8,
 *           fontFamily: "monaco",
 *           fontSize: 65,
 *           fontWeight: 700,
 *           letterSpacing: -0.75,
 *           prefixColor: "#e2e8f0",
 *           wordColor: "#16a2ffff",
 *           backgroundColor: "transparent",
 *           highlightPill: false,
 *           pillColor: "#ffffff",
 *           pillPaddingX: 20,
 *           pillPaddingY: 6,
 *           pillRadius: 12,
 *           textAlign: "center",
 *           statementStartX: 120,
 *           statementStartY: 0,
 *           statementEndX: -20,
 *           statementEndY: 0,
 *           statementFadeInDuration: 15,
 *           statementHoldDuration: 20,
 *           statementSlideDuration: 20,
 *           wordsRevealDelay: 0,
 *           wordsRevealDuration: 15,
 *           wordContainerOffsetX: 40,
 *           wordContainerOffsetY: 15
 *         }}
 *       />
 *     </>
 *   );
 * };
 * 
 * ═══════════════════════════════════════════════════════════════════════
 * ANIMATION SEQUENCE CONFIGURATION GUIDE
 * ═══════════════════════════════════════════════════════════════════════
 * 
 * DEFAULT TIMELINE (at 30fps):
 * ────────────────────────────────────────────────────────────────────────
 * Frame 0-15:   Statement fades in (centered, no words visible)
 * Frame 15-35:  Statement holds centered (words still hidden)
 * Frame 35-55:  Statement slides LEFT 200px (words still hidden)
 * Frame 35-50:  Words fade in (starts immediately when slide starts)
 * Frame 50+:    Words start rotating
 * 
 * POSITIONING PROPS (all in pixels, relative to screen center):
 * ────────────────────────────────────────────────────────────────────────
 * statementStartX: 0            - Where statement begins horizontally (0 = centered)
 * statementStartY: 0            - Where statement begins vertically (0 = centered)
 * statementEndX: -200           - Where statement ends after slide (-200 = 200px left)
 * statementEndY: 0              - Where statement ends vertically
 * 
 * CONTAINER FINE-TUNING (if words appear in wrong place):
 * ────────────────────────────────────────────────────────────────────────
 * wordContainerOffsetX: 0       - Move word container left (-) or right (+)
 * wordContainerOffsetY: 0       - Move word container up (-) or down (+)
 */