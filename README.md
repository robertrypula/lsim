# DTL Logic Simulator (Alpha v3)

High-speed Diode-Transistor Logic (DTL) circuit simulator built with a **zero-dependency Vanilla JS core** (`TypedArray` event-driven engine) and a thin **Vue 3 UI shell**.

## Quick Start

```bash
npm install
npm run dev
```

## Architecture

- **`src/core/dtlEngine.js`** — Flat `TypedArray` WeakHigh/HardLow engine. Diodes and inverters evaluate via a single branchless XOR hot loop (`pullsLow = wireState[inWire] ^ nodeType[nid]`), with `lowCount` per wire for $O(1)$ wired-AND resolution, warm-restart state seeding, critical-path settle timing (`Last settle: N Δ`), and oscillation detection.
- **`src/core/compiler.js`** — Two-pass Global Disjoint-Set (DSU) flattener with **Option B Two-Net-Class ERC**. Enforces clean separation between Signal nets and Diode-Base nets (no illegal `Inverter -> Inverter` clamping, no `Diode -> LED/Module/Diode`, no Base nets crossing module `PORT`s, no parallel transistor bases). Illegal nets render bright red and clamp electrically to `0` without interrupting the live breadboard simulation.
- **`src/emulators/`** — Auto-discovered behavioral emulators (`import.meta.glob`). Drop any new `.js` file exporting a default emulator object into `src/emulators/` and it automatically appears in the UI.
- **`src/core/geometry.js`** — Power-of-2 module scaling (`1x`, `1/2x`, `1/4x`, `1/8x`), pin rotation, Falstad T-junction auto-splitting, and hit-testing.
- **`src/core/renderer.js`** — Minimal HTML5 Canvas renderer with European IEC resistors, compact `(+)` pull-ups on both base and collector of every inverter, GND on emitter, major 2/4-cell alignment grids, Falstad junction dots, and recursive X-Ray submodule internals.
- **`src/core/controller.js`** — Breadboard-safe live editing (recompiles on drop with warm-restart latch preservation), undo/redo, and `localStorage` persistence.
- **`src/ui/`** — Vue 3 components (`App.vue`, `Toolbar.vue`, `Sidebar.vue`, `Inspector.vue`, `ModuleModal.vue`).

## Controls

| Action | Input |
|---|---|
| Select / Toggle Switch / Drag | `V` or Left-click |
| Draw Wires (auto T-split) | `W` then click-drag |
| Place Component | Palette or keys `1`–`6` |
| Rotate Selection / Ghost | `R` |
| Delete Selection | `Delete` / `Backspace` |
| Cancel Tool | `Esc` |
| Pan Canvas | Middle-drag, Right-drag, or `Space + Left-drag` |
| Zoom Canvas | Mouse wheel |
| Edit Submodule | Double-click any module box or click its tab |
| Undo / Redo | `Ctrl+Z` / `Ctrl+Y` |
