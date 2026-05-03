import { z } from 'zod';
import { zColor } from '@remotion/zod-types';
import { interpolate, AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';
import React, { useRef, useLayoutEffect, useState } from 'react';

// ─────────────────────────────────────────────
// ZOD SCHEMA
// ─────────────────────────────────────────────
export const AnimatedTextHighlightSchema = z.object({
  text: z.string().default('No boring templates.'),
  targetWord: z.string().default('boring'),
  highlightStyle: z
    .enum(['marker-underline', 'marker-background', 'hand-drawn-circle'])
    .default('marker-underline'),
  color: zColor().default('#ef4444'),
  strokeWidth: z.number().default(6),
  drawDuration: z.number().default(16),
  triggerFrame: z.number().default(15),
  wiggle: z.boolean().default(true),
  wiggleIntensity: z.number().default(1),

  // Typography
  fontFamily: z.string().default('monaco'),
  fontSize: z.number().default(75),
  fontWeight: z.union([z.string(), z.number()]).default(400),
  letterSpacing: z.number().default(0),
  textColor: zColor().default('#f8fafc'),
  lineHeight: z.number().default(1.2),
  textAlign: z.enum(['left', 'center', 'right']).default('center'),

  // Highlight opacity
  highlightOpacity: z.number().default(0.82),

  // Marker-background fill opacity (separate from stroke)
  fillOpacity: z.number().default(0.22),
});

// ─────────────────────────────────────────────
// TYPE
// ─────────────────────────────────────────────
export type AnimatedTextHighlightProps = z.infer<
  typeof AnimatedTextHighlightSchema
>;

// ─────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────

/**
 * Hand-drawn circle path around a bounding box.
 *
 * Traces an imperfect ellipse using a cubic bezier that overshoots slightly
 * on each quadrant, then adds a small hook at the close point.
 * The result looks like a teacher circling a word in marker.
 */
function buildCirclePath(
  x: number,
  y: number,
  w: number,
  h: number
): string {
  const cx = x + w / 2;
  const cy = y + h / 2;
  const rx = w / 2 + strokePad(w);
  const ry = h / 2 + strokePad(h) * 0.7;

  // Slight organic skew — the circle isn't perfectly centered
  const skewX = w * 0.04;
  const skewY = h * 0.03;

  // Four control-point beziers that trace an imperfect ellipse
  // kappa ≈ 0.5522847 for a near-circular bezier; we inflate slightly
  const k = 0.58;

  const top = { x: cx + skewX, y: cy - ry - skewY };
  const right = { x: cx + rx + skewX, y: cy + skewY };
  const bottom = { x: cx - skewX, y: cy + ry + skewY * 0.5 };
  const left = { x: cx - rx, y: cy - skewY * 0.5 };

  // Hook overshoot at the close: the pen overshoots past start by a bit
  const hookX = top.x - rx * 0.18;
  const hookY = top.y - ry * 0.06;

  return [
    `M ${top.x} ${top.y}`,
    // top → right
    `C ${top.x + rx * k} ${top.y}, ${right.x} ${cy - ry * k + skewY}, ${right.x} ${right.y}`,
    // right → bottom
    `C ${right.x} ${cy + ry * k + skewY}, ${bottom.x + rx * k} ${bottom.y}, ${bottom.x} ${bottom.y}`,
    // bottom → left
    `C ${bottom.x - rx * k} ${bottom.y}, ${left.x} ${cy + ry * k - skewY * 0.5}, ${left.x} ${left.y}`,
    // left → top (close)
    `C ${left.x} ${cy - ry * k - skewY * 0.5}, ${top.x - rx * k} ${top.y}, ${top.x} ${top.y}`,
    // tiny hook overshoot past start
    `C ${top.x + rx * 0.08} ${top.y - ry * 0.04}, ${hookX + rx * 0.22} ${hookY + ry * 0.04}, ${hookX} ${hookY}`,
  ].join(' ');
}

function strokePad(dim: number) {
  return dim * 0.14 + 8;
}

/**
 * Marker underline path.
 * Two slightly wavy lines stacked — one lighter, one heavier — like a real
 * highlighter where the stroke thickens midway and the edges aren't perfectly straight.
 */
function buildUnderlinePath(
  x: number,
  y: number,
  w: number,
  _h: number
): string {
  const yBase = y + 10;
  const mid = x + w / 2;

  // Slightly wavy cubic bezier — control points waver above/below baseline
  const line1 = `M ${x - 4} ${yBase + 2} C ${mid - w * 0.2} ${yBase - 3}, ${mid + w * 0.15} ${yBase + 4}, ${x + w + 4} ${yBase}`;
  const line2 = `M ${x - 2} ${yBase + 7} C ${mid - w * 0.1} ${yBase + 3}, ${mid + w * 0.2} ${yBase + 9}, ${x + w + 2} ${yBase + 5}`;

  return `${line1} ${line2}`;
}

/**
 * Marker background path.
 * A filled, slightly rotated parallelogram that mimics a thick highlighter
 * swiping left-to-right with uneven top/bottom pressure.
 */
function buildBackgroundPath(
  x: number,
  y: number,
  w: number,
  h: number
): string {
  const pad = 8;
  const tilt = h * 0.06; // slight parallelogram skew

  const tl = { x: x - pad, y: y - pad + tilt };
  const tr = { x: x + w + pad, y: y - pad };
  const br = { x: x + w + pad + tilt, y: y + h + pad * 0.5 };
  const bl = { x: x - pad + tilt * 0.5, y: y + h + pad * 0.5 + tilt * 0.5 };

  // Bezier sides so the edges look like a brush stroke
  const wMid = (tl.x + tr.x) / 2;
  const hMid = (tl.y + bl.y) / 2;

  return [
    `M ${tl.x} ${tl.y}`,
    `C ${wMid - pad * 0.3} ${tl.y - 2}, ${wMid + pad * 0.3} ${tr.y + 2}, ${tr.x} ${tr.y}`,
    `C ${tr.x + 2} ${hMid - pad * 0.5}, ${br.x + 2} ${hMid + pad * 0.5}, ${br.x} ${br.y}`,
    `C ${wMid + pad * 0.3} ${br.y + 2}, ${wMid - pad * 0.3} ${bl.y - 2}, ${bl.x} ${bl.y}`,
    `Z`,
  ].join(' ');
}

// ─────────────────────────────────────────────
// SUB-COMPONENT: SVG highlight overlay
// ─────────────────────────────────────────────
interface HighlightOverlayProps {
  targetRect: DOMRect | null;
  containerRect: DOMRect | null;
  highlightStyle: 'marker-underline' | 'marker-background' | 'hand-drawn-circle';
  color: string;
  strokeWidth: number;
  drawProgress: number; // 0 → 1
  highlightOpacity: number;
  fillOpacity: number;
  wiggle: boolean;
  wiggleIntensity: number;
  relativeFrame: number;
  fps: number;
}

const HighlightOverlay: React.FC<HighlightOverlayProps> = ({
  targetRect,
  containerRect,
  highlightStyle,
  color,
  strokeWidth,
  drawProgress,
  highlightOpacity,
  fillOpacity,
  wiggle,
  wiggleIntensity,
  relativeFrame,
  fps,
}) => {
  if (!targetRect || !containerRect) return null;

  // Position relative to the container div
  const x = targetRect.left - containerRect.left;
  const y = targetRect.top - containerRect.top;
  const w = targetRect.width;
  const h = targetRect.height;

  // Build path
  let pathD = '';
  const isBackground = highlightStyle === 'marker-background';
  const isCircle = highlightStyle === 'hand-drawn-circle';

  if (highlightStyle === 'marker-underline') {
    pathD = buildUnderlinePath(x, y + h, w, h);
  } else if (isBackground) {
    pathD = buildBackgroundPath(x, y, w, h);
  } else {
    pathD = buildCirclePath(x, y, w, h);
  }

  // Measure approximate path length for strokeDashoffset animation.
  // For the background we animate opacity instead of dash drawing.
  // Rough perimeter estimates:
  const approxLen = isBackground
    ? 0
    : isCircle
      ? Math.PI * (Math.max(w, h) + strokePad(w) * 2) * 1.05
      : (w + 4) * 2.2; // two wavy lines ≈ 2.2× width each

  const dashOffset = isBackground
    ? 0
    : interpolate(drawProgress, [0, 1], [approxLen, 0], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    });

  // Wiggle: tiny looping rotation + scale that simulates a shaky hand
  const wiggleT = (relativeFrame / fps) * 3.5;
  const wiggleRot = wiggle
    ? Math.sin(wiggleT * 1.3) * 0.9 * wiggleIntensity
    : 0;
  const wiggleScaleX = wiggle
    ? 1 + Math.sin(wiggleT * 1.7 + 1.1) * 0.008 * wiggleIntensity
    : 1;
  const wiggleScaleY = wiggle
    ? 1 + Math.cos(wiggleT * 2.1 + 0.5) * 0.006 * wiggleIntensity
    : 1;

  const cx = x + w / 2;
  const cy = y + h / 2;

  // Background fill opacity scales with drawProgress
  const bgOpacity = isBackground
    ? interpolate(drawProgress, [0, 0.5, 1], [0, fillOpacity * 0.7, fillOpacity], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    })
    : fillOpacity;

  const svgPad = 60; // SVG overdraws its bounding box for circle hooks
  const svgX = x - svgPad;
  const svgY = y - svgPad;
  const svgW = w + svgPad * 2;
  const svgH = h + svgPad * 2;

  // Translate path coords into the SVG's local space
  const localX = svgPad;
  const localY = svgPad;

  let localPathD = '';
  if (highlightStyle === 'marker-underline') {
    localPathD = buildUnderlinePath(localX, localY + h, w, h);
  } else if (isBackground) {
    localPathD = buildBackgroundPath(localX, localY, w, h);
  } else {
    localPathD = buildCirclePath(localX, localY, w, h);
  }

  const pivotX = svgW / 2;
  const pivotY = svgH / 2;

  return (
    <svg
      style={{
        position: 'absolute',
        left: svgX,
        top: svgY,
        width: svgW,
        height: svgH,
        overflow: 'visible',
        opacity: highlightOpacity,
        pointerEvents: 'none',
        transform: `rotate(${wiggleRot.toFixed(3)}deg) scale(${wiggleScaleX.toFixed(4)}, ${wiggleScaleY.toFixed(4)})`,
        transformOrigin: `${pivotX}px ${pivotY}px`,
      }}
    >
      {isBackground ? (
        // Filled background — no stroke dash animation, just opacity
        <path
          d={localPathD}
          fill={color}
          fillOpacity={bgOpacity}
          stroke={color}
          strokeWidth={strokeWidth * 0.5}
          strokeOpacity={bgOpacity * 0.6}
          strokeLinejoin="round"
        />
      ) : (
        // Stroked path with dash-draw animation
        <path
          d={localPathD}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray={approxLen}
          strokeDashoffset={dashOffset}
        />
      )}
    </svg>
  );
};

// ─────────────────────────────────────────────
// MAIN COMPONENT
// ─────────────────────────────────────────────
export const AnimatedTextHighlight: React.FC<
  AnimatedTextHighlightProps & {
    children?: React.ReactNode;
  }
> = ({
  text = 'No boring templates.',
  targetWord = 'boring',
  highlightStyle = 'marker-underline',
  color = '#ef4444',
  strokeWidth = 6,
  drawDuration = 16,
  triggerFrame = 15,
  wiggle = true,
  wiggleIntensity = 1,
  fontFamily = 'monaco',
  fontSize = 75,
  fontWeight = 400,
  letterSpacing = 0,
  textColor = '#f8fafc',
  lineHeight = 1.2,
  textAlign = 'center',
  highlightOpacity = 0.82,
  fillOpacity = 0.22,
}) => {
    const relativeFrame = useCurrentFrame();
    const { fps, durationInFrames } = useVideoConfig();
    // Measure word bounding box via DOM refs
    const containerRef = useRef<HTMLDivElement>(null);
    const wordRef = useRef<HTMLSpanElement>(null);
    const [rects, setRects] = useState<{
      target: DOMRect | null;
      container: DOMRect | null;
    }>({ target: null, container: null });

    // ──────────────────────────────────────────────────────────────────────────
    // ✅ FIX: Use requestAnimationFrame to measure after paint
    // ──────────────────────────────────────────────────────────────────────────
    useLayoutEffect(() => {
      if (!containerRef.current || !wordRef.current) return;

      const measure = () => {
        const targetRect = wordRef.current?.getBoundingClientRect();
        const containerRect = containerRef.current?.getBoundingClientRect();

        // Only update if we got valid, non-zero dimensions
        if (
          targetRect &&
          containerRect &&
          targetRect.width > 0 &&
          targetRect.height > 0
        ) {
          setRects({
            target: targetRect,
            container: containerRect,
          });
        } else {
          // Retry on next frame if dimensions aren't ready yet
          // This handles slow renders or async layout
          requestAnimationFrame(measure);
        }
      };

      // Delay measurement until after the browser paints
      requestAnimationFrame(measure);
    }, [text, targetWord, fontSize, fontFamily, fontWeight, letterSpacing, lineHeight]);

    // ── Draw progress ──────────────────────────
    const localFrame = Math.max(0, relativeFrame - triggerFrame);
    const drawProgress = interpolate(
      localFrame,
      [0, drawDuration],
      [0, 1],
      { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
    );

    // ── Entrance opacity ───────────────────────
    const enterFrames = Math.min(fps * 0.4, durationInFrames * 0.08);
    const entranceOpacity = interpolate(
      relativeFrame,
      [0, enterFrames],
      [0, 1],
      { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
    );

    // ── Split text around the target word ─────
    // Case-insensitive match; replace only the FIRST occurrence
    const targetRegex = new RegExp(`(${targetWord.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'i');
    const parts = text.split(targetRegex);

    const sharedStyle: React.CSSProperties = {
      fontFamily,
      fontSize,
      fontWeight: fontWeight as React.CSSProperties['fontWeight'],
      letterSpacing,
      lineHeight,
      color: textColor,
      whiteSpace: 'pre-wrap',
      wordBreak: 'break-word',
    };

    return (
      <AbsoluteFill
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          pointerEvents: 'none',
          opacity: entranceOpacity,
        }}
      >
        {/* Container — position:relative so SVG overlay can use absolute coords */}
        <div
          ref={containerRef}
          style={{
            position: 'relative',
            textAlign,
            maxWidth: 1600,
            width: '100%',
            paddingLeft: 80,
            paddingRight: 80,
          }}
        >
          {/* Rendered text with target word wrapped in a measurable span */}
          <span style={sharedStyle}>
            {parts.map((part, i) => {
              const isTarget = targetRegex.test(part);
              if (isTarget) {
                return (
                  <span
                    key={i}
                    ref={wordRef}
                    style={{ position: 'relative', display: 'inline' }}
                  >
                    {part}
                  </span>
                );
              }
              return <span key={i}>{part}</span>;
            })}
          </span>

          {/* SVG highlight overlay — absolutely positioned over the container */}
          <HighlightOverlay
            targetRect={rects.target}
            containerRect={rects.container}
            highlightStyle={highlightStyle}
            color={color}
            strokeWidth={strokeWidth}
            drawProgress={drawProgress}
            highlightOpacity={highlightOpacity}
            fillOpacity={fillOpacity}
            wiggle={wiggle}
            wiggleIntensity={wiggleIntensity}
            relativeFrame={relativeFrame}
            fps={fps}
          />
        </div>
      </AbsoluteFill>
    );
  };

export default AnimatedTextHighlight;

/*
 * USAGE in Root.tsx:
 *
 * import { Composition, AbsoluteFill } from 'remotion';
 * import AnimatedTextHighlight, { AnimatedTextHighlightSchema } from './assets/kinetic-typography/AnimatedTextHighlight';
 *
 * const DemoWrapper: React.FC<any> = (props) => (
 *  <AbsoluteFill style={{ backgroundColor: 'black' }}>
 *   <AnimatedTextHighlight {...props} />
 *  </AbsoluteFill>
 * );
 *
 * export const RemotionRoot: React.FC = () => {
 *   return (
 *     <>
 *       <Composition
 *         id="AnimatedTextHighlightDemo"
 *         component={DemoWrapper}
 *         schema={AnimatedTextHighlightSchema}
 *         durationInFrames={70}
 *         fps={60}
 *         width={1920}
 *         height={1080}
 *         defaultProps={{
 *           text: "No boring templates.",
 *           targetWord: "boring",
 *           highlightStyle: "marker-underline",
 *           color: "#ef4444",
 *           strokeWidth: 6,
 *           drawDuration: 16,
 *           triggerFrame: 15,
 *           wiggle: true,
 *           wiggleIntensity: 1,
 *           fontFamily: "monaco",
 *           fontSize: 75,
 *           fontWeight: 400,
 *           letterSpacing: 0,
 *           textColor: "#f8fafc",
 *           lineHeight: 1.2,
 *           textAlign: "center",
 *           highlightOpacity: 0.82,
 *           fillOpacity: 0.22
 *         }}
 *       />
 *     </>
 *   );
 * };
 *
 * STYLE PRESETS:
 *   Teacher's circle   → highlightStyle:'hand-drawn-circle'  strokeWidth:6   color:'#ef4444'
 *   Yellow highlighter → highlightStyle:'marker-background'  fillOpacity:0.3 color:'#fbbf24'
 *   Blue underline     → highlightStyle:'marker-underline'   strokeWidth:4   color:'#60a5fa'
 *
 * DRAW DURATION GUIDE (at 30fps):
 *   12 frames = snappy quick stroke
 *   18 frames = natural pen speed
 *   28 frames = slow, deliberate emphasis
 *
 * WIGGLE INTENSITY:
 *   0 = perfectly still SVG
 *   1 = subtle organic tremor (default)
 *   2.5 = visible shakiness (childlike marker effect)
 */