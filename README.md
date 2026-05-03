# Zodiac Kinetic Typography Framework

An enterprise-grade, deterministic motion graphics framework designed exclusively for Remotion. 

The Zodiac Kinetic Typography Framework provides a suite of strictly typed, high-performance React components. Engineered for headless rendering pipelines and programmatic video generation, it bypasses standard CSS transitions in favor of strict, mathematical spring physics synchronized to the global Remotion rendering loop.

## 🏗 Architecture & Design Principles

*   **Frame Determinism:** All motion is calculated using `useCurrentFrame` and pure mathematical interpolation. This ensures zero frame dropping and perfect synchronization during headless cloud renders.
*   **Hardware Acceleration:** Components utilize `will-change` layer promotion and SVG optimizations to ensure rapid rendering performance.
*   **Type Safety:** Every component is backed by strict Zod schema validation, ensuring runtime safety when dynamically generating video payloads via APIs.
*   **Decoupled & Modular:** Components are entirely stateless and decoupled, acting as pure functions of the Remotion time domain.

---

## 📦 Core Component Library

### 1. `TrackingExpand`
A precise, ease-driven typographic expansion component. Calculates per-character offsets using mathematical easing curves to simulate broadcast-quality lift and cinematic drift.
*   **Capabilities:** Dynamic letter-spacing interpolation, staggered character initialization, hardware-accelerated edge masking.
*   **Physics Default:** `ease-out-expo`

### 2. `MaskedLineReveal`
A high-tension bounding-box reveal system. Employs aggressive spring physics to translate text components from behind an invisible clipping plane.
*   **Capabilities:** Granular sub-string splitting (word or character level), dynamic height computation.
*   **Physics Default:** Spring (`mass: 0.2`, `stiffness: 200`, `damping: 18`)

### 3. `SlotMachineCarousel`
A high-velocity string rotation component. Integrates hardware-accelerated motion blur that scales dynamically based on the velocity proxy of the active spring.
*   **Capabilities:** Multi-string array processing, configurable hold durations, dynamic layout computation.
*   **Physics Default:** High-stiffness Spring (`mass: 0.7`, `stiffness: 180`, `damping: 14`)

### 4. `ElasticPop`
A structural scaling component utilizing mathematical squash-and-stretch principles. 
*   **Capabilities:** Multi-layered SVG composition, velocity-driven chromatic aberration, complex exit-animation routing.
*   **Physics Default:** Low-damping Spring (`mass: 0.4`, `stiffness: 400`, `damping: 14`)

### 5. `AnimatedTextHighlight`
A sophisticated DOM-tracing overlay system. Measures exact `DOMRect` boundaries post-render to dynamically generate SVG paths over specified target sub-strings.
*   **Capabilities:** Regex-based sub-string targeting, dynamic SVG path generation, customizable temporal noise (`wiggle` intensity) applied via transformation matrices.

---

## 🛠 Integration Guide

The framework is distributed as a suite of standard React components compatible with any Remotion `<Composition>` or `<Sequence>`.

### Standard Implementation

```tsx
import { Composition, AbsoluteFill } from 'remotion';
import { TrackingExpand } from './assets/kinetic-typography';

export const EnterpriseRender: React.FC = () => {
  return (
    <AbsoluteFill style={{ backgroundColor: '#000000' }}>
      <TrackingExpand
        text="ZODIAC ENGINE"
        startLetterSpacing={0}
        endLetterSpacing={115}
        easeCurve="ease-out-expo"
        fadeDuration={30}
        fontSize={150}
        color="#ffffff"
        textTransform="uppercase"
        characterStagger={2}
      />
    </AbsoluteFill>
  );
};
```

### Programmatic Payload Verification

When integrating with a backend service or SaaS application, utilize the exported Zod schemas to guarantee payload integrity before triggering a headless render.

```tsx
import { ElasticPopSchema } from './assets/kinetic-typography';

// Safely validate incoming API payloads
export const renderVideo = async (payload: unknown) => {
  const validatedProps = ElasticPopSchema.parse(payload);
  
  // Proceed with safe, typed rendering pipeline
};
```

---
*Zodiac Engine Typography Framework — Precision motion graphics for programmatic environments.*
