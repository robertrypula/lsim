# lsim (`lsim.pl`)

High-speed Diode-Transistor Logic (DTL) circuit simulator built with a **zero-dependency Vanilla JS core** (`TypedArray` event-driven engine) and a thin **Vue 3 UI shell**.

## Quick Start

```bash
npm install
npm run dev
```

## Highlights (v8)

- **Clean Inverter Symbol** — Everything inside the transistor circle (base stub, base bar, collector & emitter legs) renders in crisp white regardless of signal state, while the external emitter-to-GND wire uses LOW signal color.
- **Separated ROM & RAM Pinouts** — Outputs (`D` / `DO`) always sit cleanly on the Right. `RAM` keeps `CLK / WE`, `A` (Address), and `DI` (Data In) on the Left separated by clear gaps and subtle internal dividers. Sidebar labels simplified to `ROM` and `RAM`.
- **Flexible Pin Spacing Stepper (`1u`–`8u`)** — Replaced named pin-spacing presets with an integer stepper (`1u` = `8px` up to `8u` = `64px`) alongside `Box Size (W × H)`.
- **Zoom Readout & Controls** — Live zoom percentage readout (`−  100%  +`) plus `Fit` to frame the active schematic cleanly.
- **New Circuit vs. Demo** — Start a blank circuit anytime with `New` (undoable via `Ctrl+Z`) or restore the starter circuit with `Demo`.
