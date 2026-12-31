# Chand Shod? v3.0 Design System (Direction A: Editorial Fintech & Tactile Stage)

## Design Read
Reading this as: live multi-source Iranian and global financial rates platform, arbitrage tracker, and developer API console for everyday market trackers and bot engineers, in an Editorial Fintech and Tactile Stage language (Direction A), dial ENERGY 2 / RHYTHM 3 / MOTION 2.

## Visual Decisions (R-31 One-Line Reasons)
- **Palette (Obsidian Ink & Warm Paper):** Warm obsidian (`#0A0A0C` canvas, `#121317` surface, `#181A20` elevated) in Dark Mode and warm alabaster (`#F8F7F4` canvas, `#FFFFFF` surface, `#F1EFEA` muted) in Light Mode eliminate sterile grey defaults while maintaining verified WCAG AA contrast across dense numerical tables.
- **One Deliberate Accent (Bullion Saffron Gold):** Saffron gold (`#EAB308` dark / `#9A5B04` light) references Tehran's physical gold and FX market and anchors only key focal actions, active range indicators, and the primary historical price line.
- **Semantic Market Deltas:** Emerald (`#34D399` dark / `#047857` light) for gains and crimson (`#F87171` dark / `#B91C1C` light) for declines, always paired with directional glyphs (`+`/`-` and triangle arrows) so state is never communicated by color alone.
- **Typography:** Self-hosted `Outfit` (English headings and body), `Vazirmatn` (Persian RTL typography), and `JetBrains Mono` (`tabular-nums`) keep prices aligned horizontally during live ticks with zero third-party font network latency.
- **Layout Silhouette & Rhythm (`RHYTHM 3`):** Replaces the legacy 6-card KPI row with an asymmetric 7:5 split market stage (dominant TradingView chart and consensus price on the primary side, tactile converter and individual source spread sliders on the secondary side), followed by a grouped watchlist and dedicated views for Arbitrage, Coin Bubble Calculator, and 25-Source Health.
- **Component Craft & Dose Caps (`R-10`, `R-13`, `R-19`):**
  - `liquidglass.onemorethink.dev` refractive glass anchors the floating bottom `GlassTabBar` dock (with a zero-dependency CSS/layout sliding active-pill transition). **Intentional `R-10` override (owner-approved):** transient frosted dropdown popovers (`Select` and `AnchoredMenu`, at most one open at a time) also use translucent `var(--bg-surface)` with `backdrop-filter: blur(20px) saturate(145%)` while `HeaderBar` retains its existing `backdrop-blur-sm` and all cards, modals, and tables stay solid. Both the dock and popovers degrade cleanly to solid opaque `var(--bg-surface)` under `prefers-reduced-motion: reduce`.
  - `bencho.dev` tactile interactions power the drag/press timeframe scrubber, magnetic currency swap, and optional Web Audio micro-ticks (muted by default).
  - `magicui.design` / `reactbits.dev` spring number interpolation animates live SSE price ticks in `tabular-nums`, snapping instantly under reduced motion.
  - `21st.dev` / `cmdk` powers the keyboard-first `Cmd+K` command palette and accessible dialogs/tables.
- **Responsive Breakpoints (`R-03`):** Three deliberate layout states across mobile (`< 640px`), tablet (`640px` to `1080px`), and desktop (`> 1080px`) with minimum `44x44px` interactive targets, zero horizontal overflow, and full English LTR / Persian RTL mirroring.
