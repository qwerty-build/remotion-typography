import { z } from 'zod';
import { zColor } from '@remotion/zod-types';
import { spring, interpolate, AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';
import React from 'react';

// ─────────────────────────────────────────────
// ZOD SCHEMA
// ─────────────────────────────────────────────
export const ElasticPopSchema = z.object({
  text: z.string().default('THE MOST'),

  // Scale
  startScale: z.number().default(0),
  endScale: z.number().default(1),

  // Entry spring — elastic, low damping
  popMass: z.number().default(0.4),
  popDamping: z.number().default(14),
  popStiffness: z.number().default(400),

  // Rotation overshoot (degrees)
  rotationOvershoot: z.number().default(-15),

  // Hold & exit
  holdDuration: z.number().default(30),
  exitAnimation: z.enum(['scale-down', 'fade-out', 'scale-fade', 'none']).default('scale-fade'),

  // Exit spring (snappier than entry — quick clean departure)
  exitMass: z.number().default(0.8),
  exitDamping: z.number().default(18),
  exitStiffness: z.number().default(320),

  // Typography
  fontFamily: z.string().default('"Impact", "Arial Black", sans-serif'),
  fontSize: z.number().default(200),
  fontWeight: z.union([z.string(), z.number()]).default(900),
  letterSpacing: z.number().default(4),
  color: zColor().default('#ffffff'),
  textTransform: z.enum(['uppercase', 'lowercase', 'capitalize', 'none']).default('uppercase'),

  // Drop shadow for depth
  shadowColor: zColor().default('#000000'),
  shadowBlur: z.number().default(0),
  shadowOffsetX: z.number().default(6),
  shadowOffsetY: z.number().default(6),

  // Chromatic aberration offset (px) — coloured shadow layers offset L/R
  chromaticAberration: z.number().default(4),

  // Background color behind text (set transparent via rgba)
  backgroundColor: zColor().default('transparent'),

  // Vertical position offset from center (px, positive = down)
  yOffset: z.number().default(0),
});

// ─────────────────────────────────────────────
// TYPE
// ─────────────────────────────────────────────
export type ElasticPopProps = z.infer<typeof ElasticPopSchema>;

// ─────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────

/**
 * Squash & stretch:
 * When a spring overshoots past 1, the object should be taller and narrower
 * (stretch); when it bounces back below 1, it should be wider and shorter
 * (squash). This gives the pop a physical, cartoony quality.
 *
 * scaleY > 1  → scaleX should be < 1 (stretched)
 * scaleY < 1  → scaleX should be > 1 (squashed)
 */
function squashStretch(scaleY: number): { scaleX: number; scaleY: number } {
  if (scaleY <= 0) return { scaleX: 1, scaleY: 0 };
  // Volume conservation: scaleX × scaleY² ≈ constant
  // We use a softer exponent (0.35 instead of 0.5) for taste
  const scaleX = Math.pow(1 / Math.max(scaleY, 0.01), 0.35);
  return { scaleX, scaleY };
}

/**
 * Estimate the "settling frame" — how many frames until the spring
 * is within 0.5% of its resting value. Used to determine when to
 * start the hold timer.
 */
function estimateSettleFrame(
  fps: number,
  mass: number,
  damping: number,
  stiffness: number
): number {
  // Run a mock spring forward until it stabilises
  for (let f = 0; f < fps * 5; f++) {
    const v = spring({
      frame: f,
      fps,
      config: { mass, damping, stiffness, overshootClamping: false },
    });
    if (f > 3 && Math.abs(v - 1) < 0.005) return f;
  }
  return fps; // fallback: 1 second
}

// ─────────────────────────────────────────────
// MAIN COMPONENT
// ─────────────────────────────────────────────
export const ElasticPop: React.FC<
  ElasticPopProps & {
    children?: React.ReactNode;
  }
> = ({
  text = 'THE MOST',
  startScale = 0,
  endScale = 1,
  popMass = 0.4,
  popDamping = 14,
  popStiffness = 400,
  rotationOvershoot = -15,
  holdDuration = 30,
  exitAnimation = 'scale-fade',
  exitMass = 0.8,
  exitDamping = 18,
  exitStiffness = 320,
  fontFamily = '"Impact", "Arial Black", sans-serif',
  fontSize = 200,
  fontWeight = 900,
  letterSpacing = 4,
  color = '#ffffff',
  textTransform = 'uppercase',
  shadowColor = '#000000',
  shadowBlur = 0,
  shadowOffsetX = 6,
  shadowOffsetY = 6,
  chromaticAberration = 4,
  backgroundColor = 'transparent',
  yOffset = 0,
}) => {
    const relativeFrame = useCurrentFrame();
    const { fps, durationInFrames } = useVideoConfig();

    // ── Entry spring ────────────────────────────────────────────────────
    const entrySpring = spring({
      frame: relativeFrame,
      fps,
      config: {
        mass: popMass,
        damping: popDamping,
        stiffness: popStiffness,
        overshootClamping: false,
      },
    });

    // Map spring 0→1 to startScale→endScale
    const rawScaleY = interpolate(entrySpring, [0, 1], [startScale, endScale], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    });

    // Rotation: overshoots from `rotationOvershoot` degrees back to 0
    const rotation = interpolate(entrySpring, [0, 1], [rotationOvershoot, 0], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    });

    // Squash & stretch from the spring value (not the mapped scale)
    // We use the raw spring output which can exceed 1 during overshoot
    const { scaleX: rawSquashX, scaleY: rawSquashY } = squashStretch(
      interpolate(entrySpring, [0, 1], [startScale, endScale + (endScale - startScale) * (entrySpring - 1)], {
        extrapolateLeft: 'clamp',
        extrapolateRight: 'extend',   // allow > endScale for squash math
      })
    );

    // Blend squash into scale — capped so it never looks broken
    const finalScaleX = Math.min(Math.max(rawSquashX, 0.5), 1.8);
    const finalScaleY = rawScaleY;

    // ── Exit animation ───────────────────────────────────────────────────
    // Exit starts after the spring has settled + holdDuration frames
    const settleFrame = estimateSettleFrame(fps, popMass, popDamping, popStiffness);
    const exitStartFrame = settleFrame + holdDuration;
    const exitLocalFrame = Math.max(0, relativeFrame - exitStartFrame);

    const exitSpring = spring({
      frame: exitLocalFrame,
      fps,
      config: {
        mass: exitMass,
        damping: exitDamping,
        stiffness: exitStiffness,
        overshootClamping: true, // exit should NOT bounce back
      },
    });

    // exitProgress: 0 = still on screen, 1 = fully gone
    // Only triggers once exitLocalFrame > 0
    const isExiting = relativeFrame >= exitStartFrame;
    const exitProgress = isExiting ? exitSpring : 0;

    let exitScaleMod = 1;
    let exitOpacity = 1;

    if (exitAnimation === 'scale-down') {
      exitScaleMod = interpolate(exitProgress, [0, 1], [1, 0], {
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
      });
    } else if (exitAnimation === 'fade-out') {
      exitOpacity = interpolate(exitProgress, [0, 1], [1, 0], {
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
      });
    } else if (exitAnimation === 'scale-fade') {
      exitScaleMod = interpolate(exitProgress, [0, 1], [1, 0.6], {
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
      });
      exitOpacity = interpolate(exitProgress, [0, 0.6, 1], [1, 0.4, 0], {
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
      });
    }

    // ── Compose final transform ─────────────────────────────────────────
    const composedScaleX = finalScaleX * exitScaleMod;
    const composedScaleY = finalScaleY * exitScaleMod;

    // ── Chromatic aberration layers ─────────────────────────────────────
    // Two ghost copies of the text offset left (cyan) and right (red/magenta)
    // Their opacity scales with velocity proxy: peak during overshoot frames
    const velocityProxy = interpolate(
      entrySpring,
      [0, 0.7, 1.0, 1.1],
      [0, 0.6, 1, 0],
      { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
    );
    const caOpacity = interpolate(velocityProxy, [0, 1], [0, 0.55], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    });
    const caOffset = chromaticAberration * velocityProxy;

    // ── Text shadow string ──────────────────────────────────────────────
    const textShadow = `${shadowOffsetX}px ${shadowOffsetY}px ${shadowBlur}px ${shadowColor}`;

    const baseTextStyle: React.CSSProperties = {
      fontFamily,
      fontSize,
      fontWeight: fontWeight as React.CSSProperties['fontWeight'],
      letterSpacing,
      color,
      textTransform: textTransform as React.CSSProperties['textTransform'],
      whiteSpace: 'nowrap',
      lineHeight: 1,
      userSelect: 'none',
      position: 'absolute',
      left: '50%',
      top: '50%',
      transform: 'translate(-50%, -50%)',
    };

    return (
      <AbsoluteFill
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: backgroundColor === 'transparent' ? undefined : backgroundColor,
          pointerEvents: 'none',
        }}
      >
        <div
          style={{
            position: 'relative',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            // Apply all transforms here so chromatic aberration copies share the same origin
            transform: `translateY(${yOffset}px) scaleX(${composedScaleX.toFixed(4)}) scaleY(${composedScaleY.toFixed(4)}) rotateZ(${rotation.toFixed(3)}deg)`,
            transformOrigin: 'center center',
            opacity: exitOpacity,
            willChange: 'transform, opacity',
          }}
        >
          {/* Chromatic aberration — cyan layer (left) */}
          {chromaticAberration > 0 && (
            <span
              style={{
                ...baseTextStyle,
                color: 'cyan',
                opacity: caOpacity,
                transform: `translate(calc(-50% - ${caOffset.toFixed(2)}px), -50%)`,
                mixBlendMode: 'screen',
                pointerEvents: 'none',
              }}
            >
              {text}
            </span>
          )}

          {/* Chromatic aberration — red layer (right) */}
          {chromaticAberration > 0 && (
            <span
              style={{
                ...baseTextStyle,
                color: '#ff2060',
                opacity: caOpacity,
                transform: `translate(calc(-50% + ${caOffset.toFixed(2)}px), -50%)`,
                mixBlendMode: 'screen',
                pointerEvents: 'none',
              }}
            >
              {text}
            </span>
          )}

          {/* Main text */}
          <span
            style={{
              ...baseTextStyle,
              textShadow,
              zIndex: 1,
            }}
          >
            {text}
          </span>
        </div>
      </AbsoluteFill>
    );
  };

export default ElasticPop;

/*
 * USAGE in Root.tsx:
 *
 * import { Composition , AbsoluteFill} from 'remotion';
 * import ElasticPop, { ElasticPopSchema } from './assets/kinetic-typography/ElasticPop';
 *
 * const DemoWrapper: React.FC<any> = (props) => (
 *  <AbsoluteFill style={{ backgroundColor: 'black' }}>
 *   <ElasticPop {...props} />
 *  </AbsoluteFill>
 * );
 *
 * export const RemotionRoot: React.FC = () => {
 *   return (
 *     <>
 *       <Composition
 *         id="ElasticPopDemo"
 *         component={DemoWrapper}
 *         schema={ElasticPopSchema}
 *         durationInFrames={60}
 *         fps={60}
 *         width={1920}
 *         height={1080}
 *         defaultProps={{
 *           text: "BOOM",
 *           startScale: 0,
 *           endScale: 1,
 *           popMass: 0.4,
 *           popDamping: 14,
 *           popStiffness: 400,
 *           rotationOvershoot: -15,
 *           holdDuration: 30,
 *           exitAnimation: "scale-fade",
 *           exitMass: 0.8,
 *           exitDamping: 18,
 *           exitStiffness: 320,
 *           fontFamily: '"Impact", "Arial Black", sans-serif',
 *           fontSize: 200,
 *           fontWeight: 900,
 *           letterSpacing: 4,
 *           color: "#ffffff",
 *           textTransform: "uppercase",
 *           shadowColor: "#000000",
 *           shadowBlur: 0,
 *           shadowOffsetX: 6,
 *           shadowOffsetY: 6,
 *           chromaticAberration: 4,
 *           backgroundColor: "transparent",
 *           yOffset: 0
 *         }}
 *       />
 *     </>
 *   );
 * };
 *
 * SPRING PRESETS:
 *   Dramatic snap    → mass:0.5  damping:6   stiffness:320  (max overshoot)
 *   Punchy pop       → mass:0.6  damping:8   stiffness:260  (default feel)
 *   Bouncy balloon   → mass:1    damping:9   stiffness:180  (slower, bouncier)
 *   Hard mechanical  → mass:0.4  damping:14  stiffness:400  (fast, minimal bounce)
 *
 * EXIT PRESETS:
 *   scale-down  → shrinks back to zero via spring (reversal)
 *   fade-out    → dissolves cleanly (good before a cut)
 *   scale-fade  → shrinks + fades simultaneously (default, most polished)
 *   none        → stays on screen for the full durationInFrames
 *
 * CHROMATIC ABERRATION:
 *   0   = off
 *   2   = subtle digital glitch hint
 *   4   = visible impact flash (default)
 *   8   = heavy retro VHS distortion
 */