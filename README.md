# DTL Logic Simulator (Alpha v5)

High-speed Diode-Transistor Logic (DTL) circuit simulator built with a **zero-dependency Vanilla JS core** (`TypedArray` event-driven engine) and a thin **Vue 3 UI shell**.

## Quick Start

```bash
npm install
npm run dev
```

## Key Features (v5)

- **Power-of-2 Fine Integer Grid (`16 px`)** — 1 grid unit = `16 px` at 100% zoom, standard DTL gates span `4` units (`64 px`), and parallel bus wires pack cleanly `1` unit (`16 px`) apart so a 5-bit bus fits inside a single inverter's height.
- **Parallel Bus Wire Tool (`1 / 4 / 5 / 8` lanes)** — Draw multi-bit parallel wire bundles with crossing-free nested L-corners in a single drag (`R` flips L-bend orientation). Emits ordinary 1-bit wires so core simulation and ERC remain simple and fast.
- **Copy / Paste / Duplicate (`Ctrl+C`, `Ctrl+V`, `Ctrl+D`)** — Multi-select components and wires, duplicate along the arrow step, or copy-paste across module tabs.
- **Dropdown Controls** — Replaced flaky browser number spinners with clean dropdowns for `Arrow` step (`1, 2, 4, 8`), `Lanes` (`1, 4, 5, 8`), `Speed` (`0.5 Δ/s` to `100k Δ/s`), and `CLK Hz`.
- **Live Coordinates in Inspector** — Always displays cursor `(X, Y)`, plus component position/module `W × H` size, single wire `(x1, y1) → (x2, y2)` & length, and multi-selection bounds.
