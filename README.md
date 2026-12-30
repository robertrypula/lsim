# lsim (`lsim.pl`)

High-speed Diode-Transistor Logic (DTL) circuit simulator built with a **zero-dependency Vanilla JS core** (`TypedArray` event-driven engine) and a thin **Vue 3 UI shell**.

## Quick Start

```bash
npm install
npm run dev
```

## Highlights (v10.7)

- **Scalable Left Sidebar (`Sidebar.vue`)** — Sticky quick-filter search bar (`/` shortcut), collapsible accordion sections with persisted open/closed states, category filter chips (`All | Gates | Mux | Storage | Arith`) for Standard ICs, **My Modules** prioritized above Standard ICs for multi-variant CPU libraries, and crisp mini SVG schematic icons for every primitive and IC.
- **Context-Aware Collapsible Hints Overlay** — Moved `Quick Controls` out of the sidebar into a slim, collapsible floating overlay in the bottom-left corner of the canvas (mirroring the Zoom pill) that dynamically shows concise hints for the active tool or selection.

## Highlights (v10.3)

- **Ribbon Tabbed Header (`Build` | `Sim` | `View` | `File`)** — Organized controls into a compact two-row Ribbon with an always-pinned Quick Access bar (`Select`, `Wire`, `Run/Pause`, `Step Δ`, `Undo/Redo`, live status pills) and a collapsible context strip so smaller screens stay clean and uncluttered.
- **Collapsible Side Panels & Layout Persistence** — One-click toggle buttons for **Sidebar** and **Inspector** (both in the `View` ribbon and on the edges of the module tab bar), with panel widths, visibility, and active ribbon tab persisted across reloads.
- **Reset Simulation States** — Added `Reset States` in the `Sim` ribbon to cold-reset discrete latches, flip-flops, and RAM/emulated states without losing your schematic.

## Highlights (v10.2)

- **X/Y Component Flipping (`X` / `Y`)** — Mirror any primitive, diagonal diode, or submodule horizontally (`X`) or vertically (`Y`) in screen space (both during placement and on selected components) while keeping component footprints in place and all labels, pin names, and displays upright.
- **GitHub Link in Header** — Added a quick GitHub repository icon link (`https://github.com/robertrypula/lsim`) next to the `lsim.pl` brand header.

## Highlights (v10.0)

- **Diagonal Free-Endpoint Diodes** — Click-drag with the Diode tool (`1`) to place a diode at any angle between two grid intersections (press `R` mid-drag to flip polarity), ideal for dense diode-matrix ROMs. Single-click still places a standard horizontal diode, and dragging any selected diode's blue pin handles freely stretches or angles its legs. Marquee selection captures individual diode legs alongside bus wires for synchronized Arrow-key nudging.

## Highlights (v9)

- **Persistent Standard ICs Library (`src/library/`)** — 15 built-in ICs (`NOT`, `NAND2`, `XOR2`, `MUX1bit`, `MUX5bit`, `MUX8bit`, `DLatch`, `DFlipFlop`, `Register5bit`, `Register8bit`, `HalfAdder`, `FullAdder`, `Incrementer5bit`, `Incrementer8bit`, `Adder8bit`) that stay available even when starting a **New** blank circuit. Every Standard IC has **both** a fast JS emulator (`src/emulators/`) and a real ERC-clean discrete DTL schematic you can X-Ray down to individual diodes and transistors (or **Fork** into `My Modules`).
- **Cold-Boot Latch Symmetry Breaking** — Compile-time Gauss-Seidel seeding in `src/core/engine.js` settles bistable latches and master-slave flip-flops cleanly on power-on while keeping odd-inverter ring oscillators oscillating (zero runtime overhead in `stepDelta()`).
- **Aligned RAM & ROM Pinouts (`D` / `Q`)** — RAM data inputs (`D`) on the left and outputs (`Q`) on the right stay horizontally aligned row-for-row, avoiding `O`/`0` confusion and zero-padding indices (`D00`, `Q00`) whenever width exceeds 10 bits.
- **Clean Architecture & `kebab-case` Filenames** — All `.js` files follow `lorem-ipsum.js` naming, removed obsolete discrete pull-up metadata and legacy ROM/RAM emulators, and derived powered/floating nets directly from `PinRole` ERC masks.

## Deployment (Netlify)

`lsim` is a 100% static client-side app and includes `netlify.toml` (`npm run build` -> `dist`, Node 22). Connect the repository on Netlify and deploy directly with zero extra configuration.
