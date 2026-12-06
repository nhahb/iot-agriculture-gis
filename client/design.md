# Design: AgriMonitor

The locked system. Every Hallmark run reads this first and pages share it. Change it on purpose; the file is the rule.

## System
- Genre: modern-minimal
- Shape of the first page: app screen
- Theme: Furrow (deal 2/3, seed `iot-smart-agriculture-field-5460·a2bc6924·2026-11-20·r0`)
- Axes: light/grotesk-sans/warm · posture: committed · modes: light+dark

## Tokens
`src/tokens.css` is the source of truth. The roles (Light mode; Dark mode re-derived in `[data-mode="dark"]` with identical anchor hues):
```css
:root {
  --color-paper: oklch(96% 0.011 85);  --color-paper-2: oklch(99.3% 0.005 85);  --color-paper-3: oklch(92% 0.016 85);
  --color-ink: oklch(18% 0.006 60);  --color-ink-2: oklch(28% 0.008 60);  --color-ink-muted: oklch(44% 0.012 60);
  --color-rule: oklch(86% 0.014 85);  --color-rule-strong: oklch(72% 0.016 80);
  --color-signal: oklch(70% 0.19 40);  --color-signal-ink: oklch(18% 0.006 60);  --color-focus: oklch(58% 0.19 40);
  --color-green: oklch(44% 0.11 150);  --color-water: oklch(45% 0.09 232);  --color-warn: oklch(49% 0.13 68);  --color-error: oklch(48% 0.19 27);
  --font-display: "Red Hat Display", "Red Hat Text", ui-sans-serif, system-ui, sans-serif;
  --font-body: "Red Hat Text", ui-sans-serif, system-ui, sans-serif;
  --font-outlier: "Red Hat Mono", ui-monospace, monospace;
  --radius-card: 10px;  --radius-entry: 14px;  --radius-pill: 6px;  --rule-hair: 1px;
}
```
Note on shadcn/ui compatibility: Hallmark's accent and muted roles are exposed as `--color-signal` and `--color-ink-muted` in Tailwind `@theme static` to prevent collision with shadcn's surface tokens `--accent` and `--muted`.

## Controls
- Primary: `.furrow-key-primary` (tangerine fill, near-black ink, 6px moulded radius, 36–44px height)
- Secondary: `.furrow-key` (sheet fill, 1px strong rule border, same radius and height)
- Figures & measurements: `.num` (`Red Hat Mono`, `tabular-nums`) strictly for readings, coordinates, areas, counts, and timestamps; labels always sentence case in `Red Hat Text`.

## Motion
- Character: brisk, state-only (`--dur-micro` 120ms, `--dur-short` 220ms); explicit properties only (`transition-colors`, `transition-transform`, `transition-opacity`); instant `:focus-visible`; all animations disabled under `prefers-reduced-motion: reduce`.

## Exports
`src/tokens.css` (Tailwind v4 `@theme static` + `:root` + `[data-mode="dark"]` + shadcn/ui bindings) and `src/base.css`.
