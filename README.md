# lsim (`lsim.pl`)

High-speed Diode-Transistor Logic (DTL) circuit simulator built with a **zero-dependency Vanilla JS core** (`TypedArray` event-driven engine) and a thin **Vue 3 UI shell**.

## Quick Start

```bash
npm install
npm run dev
```

## Highlights (v6)

- **Ultra-Dense `8 px` Power-of-2 Grid** — Standard DTL gates stay `64 px` (`8` grid units) wide while parallel bus lanes pack `1` unit (`8 px`) apart, with screen-space hit testing at any zoom level.
- **High-Speed Interleaved Clock (`Manual` → `100 kHz` / `MAX`)** — Time-budgeted inner loop interleaves clock edges with delta propagation inside each frame, hitting tens to hundreds of kHz while keeping 60 FPS UI and reporting actual achieved `CLK Hz`.
- **Configurable Live `ROM` & `RAM`** — Configure address width (`1..10` bits), data width (`1..16` bits), pin pitch (`1` or `2` units), and RAM write mode (`Rising Edge` or `Level Triggered`). Double-click any `ROM`/`RAM` to open the docked bottom **Memory Drawer** with live active-word highlighting, zero-padded `HEX / DEC / BIN` views, inline editing, and **Falstad Hex** import (supporting `4*0a` repeat syntax).
- **New Components** — `SEVEN_SEG` (7-pin raw display), `BUS_DISPLAY` (`4/5/8`-bit zero-padded `HEX/DEC/BIN` probe), `BUTTON` (momentary push button with hotkey & polarity), and `TEXT` canvas notes.
- **Per-Instance X-Ray & Module Label Overrides** — Global toolbar toggles plus per-instance `Inherit / Show / Hide` overrides so custom LED-matrix submodules stay clean and unobstructed.
- **Wire Hygiene & Merge Tool** — Highlights overlapping collinear wires in amber and redundant collinear splits with hollow rings, with one-click **Clean Wires** merging.
