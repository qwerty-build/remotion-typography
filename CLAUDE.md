# Zodiac Kinetic Typography Framework - AI Integration Guide

This file provides context and instructions for AI coding assistants (like Claude) operating within this repository or utilizing the Zodiac Kinetic Typography Framework.

## 🎯 System Objectives

You are operating within an enterprise-grade Remotion motion graphics project. Your primary objective when working with the Kinetic Typography Framework is to implement broadcast-quality, deterministic text animations. 

**DO NOT** write custom CSS keyframes for animations. **ALWAYS** use the provided typography components, as they are specifically engineered for frame-per-frame deterministic rendering using Remotion's native hooks (`useCurrentFrame`, `useVideoConfig`) and mathematical spring physics.

## 📦 Component Library Context

The framework is exported from `index.ts` and includes 5 core components. All components are fully decoupled from any proprietary engine.

### Available Components:
1. `TrackingExpand` - Cinematic, easing-based letter spacing expansion.
2. `MaskedLineReveal` - Spring-driven bounding-box reveal for text lines.
3. `SlotMachineCarousel` - High-velocity string rotation with motion blur.
4. `ElasticPop` - High-impact, squash-and-stretch scaling effect.
5. `AnimatedTextHighlight` - DOM-tracing SVG highlights (`marker-underline`, etc.).

## 🏗 Coding Standards & Rules

When asked to build or update a Remotion `<Composition>` or `<Sequence>` using these assets, adhere strictly to the following rules:

### 1. Zod Schema Validation
Every component has a corresponding Zod schema exported alongside it (e.g., `ElasticPop` exports `ElasticPopSchema`). 
*   **Rule:** If you are generating programmatic JSON payloads or integrating an API, you MUST pass the payload through the component's Zod schema using `.parse()` or `.safeParse()` before rendering.
*   **Default Props:** Rely on the Zod `.default()` values. Do not hardcode redundant props if they match the defaults.

### 2. Remotion Environment Constraints
*   **Rule:** Never use standard React hooks like `useEffect` or `setInterval` for animation timing. 
*   **Rule:** Animation state must be a pure function of `useCurrentFrame()`.

### 3. Styling & Layout
*   **Rule:** Use inline React styles for layout positioning.
*   **Rule:** Components accept absolute positioning props (e.g., `yOffset`, `statementStartX`). Use these internal parameters for layout manipulation rather than wrapping them in CSS transforming `div`s whenever possible.

## 🛠 Usage Pattern Example

If a user asks you to "create a dramatic title sequence", use this pattern:

```tsx
import { Composition, AbsoluteFill, Sequence } from 'remotion';
import { TrackingExpand, TrackingExpandSchema } from './assets/kinetic-typography';

export const TitleSequence: React.FC = () => {
  return (
    <AbsoluteFill style={{ backgroundColor: '#000000' }}>
      <Sequence from={0} durationInFrames={150}>
        <TrackingExpand 
          text="ENTERPRISE MOTION"
          startLetterSpacing={0}
          endLetterSpacing={60}
          easeCurve="ease-out-expo"
        />
      </Sequence>
    </AbsoluteFill>
  );
};
```

## 📐 Schema Parameter Guide (Quick Reference)
*   **Physics/Springs:** Always tweak parameters like `mass`, `damping`, and `stiffness` rather than durations when modifying bounce effects (e.g., in `ElasticPop` or `SlotMachineCarousel`).
*   **Colors:** Color inputs are validated by `@remotion/zod-types` `zColor()`. Use standard hex codes (e.g., `#ffffff`).
*   **Fonts:** Always provide an array of fallbacks for `fontFamily` (e.g., `'monaco', 'Courier New', monospace`).
