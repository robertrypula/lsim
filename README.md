# lsim (`lsim.pl`)

High-speed Diode-Transistor Logic (DTL) circuit simulator built with a **zero-dependency Vanilla JS core** (`TypedArray` event-driven engine) and a thin **Vue 3 UI shell**.

## Quick Start

```bash
npm install
npm run dev
```

## Highlights (v7)

- **Up to 64-Bit ROM & RAM Data Width** — Flat dual `Uint32Array` storage (`memLo` + `memHi`) delivers full 1–64 bit microcode words with zero `BigInt` overhead in the simulation loop and exact zero-padded `HEX / DEC / BIN` UI formatting.
- **Enhanced Live Memory Drawer** — Configurable column count (`1, 2, 4, 8, 16` — use `1` for line-by-line microcode), independent Address & Data display formats (`HEX / DEC / BIN`), **visited-address decay trail** (highlights executed lines and hot loops even at 100 kHz), clean **Paste Hex** importer, and a **draggable top resize edge**.
- **Resizable Panels & Edge-Fade Scrolling** — Drag edges to resize the Memory Drawer, Sidebar, and Inspector. Sleek minimal scrollbars paired with dynamic edge-fade masks show overflow without ugly OS scrollbar clutter.
- **Flexible Component Geometry** — `SEVEN_SEG`, `BUS_DISPLAY`, `ROM`, and `RAM` support `Compact / Standard / Wide` (`1 / 2 / 4` unit) pin spacing, configurable `Width` & `Height`, and configurable pin sides (`Left / Right / Top / Bottom`) while keeping text and 7-segment aspect ratios crisp and upright.
- **Compact Matrix-Ready LED & Tight Bus Display** — `LED_PROBE` supports `0` (`Flush / Matrix` centered right on the grid node) plus `1 / 2 / 4` unit lead lengths and `S / M / L` sizes; `BUS_DISPLAY` auto-sizes tightly around its digits; `INPUT_SWITCH`, `BUTTON`, and `CLOCK` also support configurable lead lengths.
- **Inverter GND Wire Color Fix** — The emitter-to-GND connection on `INVERTER` now renders in LOW signal color instead of white.
