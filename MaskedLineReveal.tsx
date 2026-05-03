import { z } from 'zod';
import { zColor } from '@remotion/zod-types';
import { spring, interpolate, AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';
import React from 'react';

// ─────────────────────────────────────────────
// ZOD SCHEMA
// ─────────────────────────────────────────────
export const MaskedLineRevealSchema = z.object({
  text: z.string().default('BUILD THINGS THAT MATTER'),
  splitMode: z.enum(['word', 'character']).default('word'),
  staggerFrames: z.number().default(5),
  yOffset: z.number().default(72),

  // Spring config
  springMass: z.number().default(0.2),
  springDamping: z.number().default(18),
  springStiffness: z.number().default(200),
  springOvershootClamping: z.boolean().default(false),

  // Typography
  fontFamily: z.string().default('monaco'),
  fontSize: z.number().default(72),
  fontWeight: z.union([z.string(), z.number()]).default(600),
  letterSpacing: z.number().default(0),
  lineHeight: z.number().default(1.1),
  color: zColor().default('#ffffff'),
  textAlign: z.enum(['left', 'center', 'right']).default('center'),

  // Layout
  x: z.number().default(-240),
  y: z.number().default(320),
  width: z.number().default(1920),
  maxWidth: z.number().default(1600),

  // Mask padding — extra vertical room in the clip so descenders aren't cut
  maskPaddingBottom: z.number().default(16),
  maskPaddingTop: z.number().default(8),

  // Optional baseline fade for extra polish
  fadeIn: z.boolean().default(true),
});

// ─────────────────────────────────────────────
// TYPE
// ─────────────────────────────────────────────
export type MaskedLineRevealProps = z.infer<typeof MaskedLineRevealSchema>;

// ─────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────

/**
 * Split text into tokens.
 * - 'word'      → splits on whitespace, preserving spaces as separate tokens
 *                 so natural word-spacing is maintained in the rendered output.
 * - 'character' → every character is its own token; spaces become non-breaking
 *                 spans with zero-width so they participate in stagger but
 *                 don't receive a visible mask clip.
 */
function tokenize(
  text: string,
  mode: 'word' | 'character'
): Array<{ token: string; isSpace: boolean; index: number }> {
  if (mode === 'word') {
    const raw = text.split(/(\s+)/);
    let animIndex = 0;
    return raw.map((token) => {
      const isSpace = /^\s+$/.test(token);
      const item = { token, isSpace, index: isSpace ? -1 : animIndex };
      if (!isSpace) animIndex++;
      return item;
    });
  }

  // character mode
  return Array.from(text).map((char, i) => ({
    token: char,
    isSpace: char === ' ',
    index: i,
  }));
}

// ─────────────────────────────────────────────
// SUB-COMPONENT: single animated token
// ─────────────────────────────────────────────
interface TokenProps {
  token: string;
  isSpace: boolean;
  animIndex: number;          // stagger index (–1 for spaces)
  frame: number;
  fps: number;
  staggerFrames: number;
  yOffset: number;
  springMass: number;
  springDamping: number;
  springStiffness: number;
  springOvershootClamping: boolean;
  fadeIn: boolean;
  fontSize: number;
  maskPaddingTop: number;
  maskPaddingBottom: number;
  color: string;
  fontFamily: string;
  fontWeight: string | number;
  letterSpacing: number;
  lineHeight: number;
}

const AnimatedToken: React.FC<TokenProps> = ({
  token,
  isSpace,
  animIndex,
  frame,
  fps,
  staggerFrames,
  yOffset,
  springMass,
  springDamping,
  springStiffness,
  springOvershootClamping,
  fadeIn,
  fontSize,
  maskPaddingTop,
  maskPaddingBottom,
  color,
  fontFamily,
  fontWeight,
  letterSpacing,
  lineHeight,
}) => {
  // Spaces are rendered as plain whitespace — no mask, no animation
  if (isSpace) {
    return (
      <span
        style={{
          display: 'inline-block',
          width: fontSize * 0.28,
          flexShrink: 0,
        }}
      />
    );
  }

  const delay = animIndex * staggerFrames;
  const localFrame = Math.max(0, frame - delay);

  const progress = spring({
    frame: localFrame,
    fps,
    config: {
      mass: springMass,
      damping: springDamping,
      stiffness: springStiffness,
      overshootClamping: springOvershootClamping,
    },
  });

  const translateY = interpolate(progress, [0, 1], [yOffset, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const opacity = fadeIn
    ? interpolate(progress, [0, 0.4], [0, 1], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    })
    : 1;

  // Clip height = one line of text + padding on both sides
  const clipHeight = fontSize * lineHeight + maskPaddingTop + maskPaddingBottom;

  return (
    // Outer mask — overflow:hidden is the invisible slit
    <span
      style={{
        display: 'inline-block',
        overflow: 'hidden',
        // Height must be explicit so the hidden overflow actually clips
        height: clipHeight,
        // Align the visible baseline correctly within the taller clip box
        verticalAlign: 'bottom',
        // Pull the top padding up so the baseline sits correctly
        paddingTop: maskPaddingTop,
        paddingBottom: maskPaddingBottom,
        // Prevent line-breaking splitting the mask mid-token
        whiteSpace: 'nowrap',
      }}
    >
      {/* Inner span — this is what translates */}
      <span
        style={{
          display: 'inline-block',
          transform: `translateY(${translateY.toFixed(3)}px)`,
          opacity,
          color,
          fontFamily,
          fontSize,
          fontWeight,
          letterSpacing,
          lineHeight,
          // Prevent sub-pixel jitter from affecting adjacent tokens
          willChange: 'transform',
        }}
      >
        {token}
      </span>
    </span>
  );
};

// ─────────────────────────────────────────────
// MAIN COMPONENT
// ─────────────────────────────────────────────
export const MaskedLineReveal: React.FC<
  MaskedLineRevealProps & {
    children?: React.ReactNode;
  }
> = ({
  text = 'BUILD THINGS THAT MATTER',
  splitMode = 'word',
  staggerFrames = 5,
  yOffset = 72,
  springMass = 0.2,
  springDamping = 18,
  springStiffness = 200,
  springOvershootClamping = false,
  fontFamily = 'monaco',
  fontSize = 72,
  fontWeight = 600,
  letterSpacing = 0,
  lineHeight = 1.1,
  color = '#ffffff',
  textAlign = 'center',
  x = -240,
  y = 320,
  width = 1920,
  maxWidth = 1600,
  maskPaddingBottom = 16,
  maskPaddingTop = 8,
  fadeIn = true,
}) => {
    const frame = useCurrentFrame();
    const { fps } = useVideoConfig();

    const tokens = tokenize(text, splitMode);

    // Map stagger index: spaces are skipped so only actual tokens advance the counter
    // (tokenize() already handles this — spaces get index –1)
    let staggerCursor = 0;
    const resolvedTokens = tokens.map((t) => {
      if (t.isSpace) return { ...t, animIndex: -1 };
      const animIndex = staggerCursor++;
      return { ...t, animIndex };
    });

    const containerStyle: React.CSSProperties = {
      position: 'absolute',
      left: x,
      top: y,
      width,
      display: 'flex',
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'flex-end',
      justifyContent:
        textAlign === 'center'
          ? 'center'
          : textAlign === 'right'
            ? 'flex-end'
            : 'flex-start',
      maxWidth,
      // Center horizontally when x is 0 and width is full canvas
      ...(x === 0 && width === 1920 ? { left: 0, right: 0 } : {}),
      columnGap: 0,
      rowGap: 0,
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
        <div style={containerStyle}>
          {resolvedTokens.map((t, i) => (
            <AnimatedToken
              key={i}
              token={t.token}
              isSpace={t.isSpace}
              animIndex={t.animIndex}
              frame={frame}
              fps={fps}
              staggerFrames={staggerFrames}
              yOffset={yOffset}
              springMass={springMass}
              springDamping={springDamping}
              springStiffness={springStiffness}
              springOvershootClamping={springOvershootClamping}
              fadeIn={fadeIn}
              fontSize={fontSize}
              maskPaddingTop={maskPaddingTop}
              maskPaddingBottom={maskPaddingBottom}
              color={color}
              fontFamily={fontFamily}
              fontWeight={fontWeight}
              letterSpacing={letterSpacing}
              lineHeight={lineHeight}
            />
          ))}
        </div>
      </AbsoluteFill>
    );
  };

export default MaskedLineReveal;

/*
 * USAGE in Root.tsx:
 * 
 * import { Composition } from 'remotion';
 * import MaskedLineReveal, { MaskedLineRevealSchema } from './assets/kinetic-typography/MaskedLineReveal';
 * 
 * const DemoWrapper: React.FC<any> = (props) => (
 *  <AbsoluteFill style={{ backgroundColor: 'black' }}>
 *   <MaskedLineReveal {...props} />
 *  </AbsoluteFill>
 * );
 *
 * export const RemotionRoot: React.FC = () => {
 *   return (
 *     <>
 *       <Composition
 *         id="MaskedLineRevealDemo"
 *         component={MaskedLineReveal}
 *         schema={MaskedLineRevealSchema}
 *         durationInFrames={120}
 *         fps={60}
 *         width={1920}
 *         height={1080}
 *         defaultProps={{
 *           text: "BUILD THINGS THAT MATTER",
 *           splitMode: "word",
 *           staggerFrames: 5,
 *           yOffset: 72,
 *           springMass: 0.2,
 *           springDamping: 18,
 *           springStiffness: 200,
 *           springOvershootClamping: false,
 *           fontSize: 92,
 *           fontFamily: "monaco",
 *           fontWeight: 600,
 *           letterSpacing: 0,
 *           lineHeight: 1.1,
 *           color: "#ffffff",
 *           textAlign: "center",
 *           fadeIn: true,
 *           x: 90,
 *           y: 420,
 *           width: 1920,
 *           maxWidth: 1600,
 *           maskPaddingBottom: 16,
 *           maskPaddingTop: 8
 *         }}
 *       />
 *     </>
 *   );
 * };
 *
 * SPRING PRESETS:
 *   Ultra-smooth, no bounce  → damping:28  stiffness:120  mass:1
 *   Premium elastic          → damping:18  stiffness:200  mass:0.8
 *   Snappy & precise         → damping:30  stiffness:300  mass:1
 *   Dramatic overshoots      → damping:12  stiffness:180  mass:1   overshootClamping:false
 *
 * STAGGER PRESETS:
 *   Word mode, fast          → staggerFrames: 4
 *   Word mode, editorial     → staggerFrames: 8
 *   Character mode, tight    → staggerFrames: 2
 *   Character mode, cascade  → staggerFrames: 3
 */