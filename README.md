# DTL Logic Simulator (Alpha v4)

High-speed Diode-Transistor Logic (DTL) circuit simulator built with a **zero-dependency Vanilla JS core** (`TypedArray` event-driven engine) and a thin **Vue 3 UI shell**.

## Quick Start

```bash
npm install
npm run dev
```

## Key Features (v4)

- **Floating Diode Physics Fix** — Diodes with an open/floating cathode are skipped at compile time (zero runtime cost in `stepDelta()`), so standalone `INVERTER` and `DIODE + INVERTER` circuits pull the NPN base HIGH and output LOW as in real DTL.
- **Pure Directionless Ports & Padded Empty Modules** — `PORT`s are clean electrical terminals with no direction dropdown, and empty / corner-port modules automatically pad top/bottom so pins never sit on box corners.
- **Multi-Selection, Selectable Bus Wire Endpoints & Arrow Nudging** — Drag a marquee box (or `Shift+Click`) to select components, whole wires, or individual wire endpoints (stretch an entire 5-bit bus at once!). Move everything together by dragging or using Arrow keys with configurable `Arrow` step.
- **Switch Keyboard Hotkeys** — Assign any single key to an `INPUT_SWITCH` in the Inspector to toggle it directly from your keyboard (with a keycap badge drawn on the canvas).
- **Slow-Motion Wave Propagation** — Speed selector ranges from `0.5 Δ/s` (Ultra Slow) up to `100k Δ/s` (Turbo) so you can watch ring-oscillator waves step gate-by-gate.
- **Neutral Diode Symbol** — Removed the misleading yellow conducting fill; red is reserved strictly for ERC errors.
