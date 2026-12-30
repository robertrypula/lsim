# lsim (`lsim.pl`)

High-speed Diode-Transistor Logic (DTL) circuit simulator built with a **zero-dependency Vanilla JS core** (`TypedArray` event-driven engine) and a thin **Vue 3 UI shell**.

## Quick Start

```bash
npm install
npm run dev
```

## Highlights (v9)

- **Persistent Standard ICs Library (`src/library/`)** — 15 built-in ICs (`NOT`, `NAND2`, `XOR2`, `MUX1bit`, `MUX5bit`, `MUX8bit`, `DLatch`, `DFlipFlop`, `Register5bit`, `Register8bit`, `HalfAdder`, `FullAdder`, `Incrementer5bit`, `Incrementer8bit`, `Adder8bit`) that stay available even when starting a **New** blank circuit. Every Standard IC has **both** a fast JS emulator (`src/emulators/`) and a real ERC-clean discrete DTL schematic you can X-Ray down to individual diodes and transistors (or **Fork** into `My Modules`).
- **Cold-Boot Latch Symmetry Breaking** — Compile-time Gauss-Seidel seeding in `src/core/engine.js` settles bistable latches and master-slave flip-flops cleanly on power-on while keeping odd-inverter ring oscillators oscillating (zero runtime overhead in `stepDelta()`).
- **Aligned RAM & ROM Pinouts (`D` / `Q`)** — RAM data inputs (`D`) on the left and outputs (`Q`) on the right stay horizontally aligned row-for-row, avoiding `O`/`0` confusion and zero-padding indices (`D00`, `Q00`) whenever width exceeds 10 bits.
- **Clean Architecture & `kebab-case` Filenames** — All `.js` files follow `lorem-ipsum.js` naming, removed obsolete discrete pull-up metadata and legacy ROM/RAM emulators, and derived powered/floating nets directly from `PinRole` ERC masks.
