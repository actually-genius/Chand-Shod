# Chand Shod? v2.0 Design System

## Design Read
Reading this as: real-time market rates and API control console for developers and Iranian financial bot operators, in a crisp financial-terminal language, dial ENERGY 2 / RHYTHM 2 / MOTION 1.

## Visual Decisions (R-31 One-Line Reasons)
- **Palette (Financial Terminal default):** Deep neutral slate (`#0b0f17` canvas, `#111827` surface in dark; `#f4f6f9` canvas, `#ffffff` surface in light) keeps dense numerical tables legible for long sessions, with one deliberate amber-gold accent (`#f59e0b` dark / `#b45309` light) referencing Tehran's gold and FX market.
- **Semantic Market Colors:** Emerald (`#34d399` dark / `#047857` light) for positive movement and rose (`#f87171` dark / `#b91c1c` light) for negative movement, always paired with `+`/`-` signs and directional arrows so state is never color-only.
- **Typography:** Locally bundled `JetBrains Mono` with `font-variant-numeric: tabular-nums` prevents horizontal jitter as prices update, while bundled `Outfit` (EN) and `Vazirmatn` (FA) render bilingual labels with zero third-party font latency.
- **Layout & Rhythm:** A compact benchmark ticker bar and quick converter sit above five focused operational tabs so operators can scan live spreads, toggle API symbols, test responses, inspect SSE logs, and manage persistent API keys without nested box clutter.
- **Motion (`MOTION 1`):** Transitions are restricted to hover, focus, and active fetch indicators; all non-essential motion pauses under `prefers-reduced-motion: reduce`.
- **Responsive Breakpoints (`R-03`):** Three deliberate layout states across mobile (`< 640px`), tablet (`640px` to `1080px`), and desktop (`> 1080px`) with minimum `44x44px` interactive touch targets and zero horizontal overflow.

## Owner Override Record (R-37)
Per explicit user direction during project planning, a header toggle switch (`Terminal` / `Classic`) preserves access to the legacy purple synthwave visual theme (`public/classic.css`, Dark and Light modes) while enforcing WCAG AA contrast, visible focus indicators, working controls, dynamic item counts, and reduced-motion compliance across both modes.
