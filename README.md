# DTL Logic Simulator (Alpha)

High-speed Diode-Transistor Logic (DTL) circuit simulator built with a **zero-dependency Vanilla JS core** (`TypedArray` event-driven engine) and a thin **Vue 3 UI shell**.

## Quick Start

```bash
npm install
npm run dev
```

## Architecture

- **`src/core/dtlEngine.js`** — Flat `TypedArray` WeakHigh/HardLow engine. Diodes and grounded-emitter inverters compile into a single branchless XOR hot loop (`pullsLow = wireState[inWire] ^ nodeType[nid]`), with `lowCount` per wire for $O(1)$ wired-AND resolution. Supports multi-pin behavioral emulation nodes and zero-overhead external drivers (switches/clocks).
- **`src/core/compiler.js`** — Two-pass Global Disjoint-Set (DSU) flattener. Submodules vanish completely at runtime (one flat circuit), pass-through wires and cross-boundary wired-AND work natively, and `instanceViews` are keyed by hierarchical `instancePath` (`"root/nand_1"`) for live X-Ray inspection and isolated behavioral state.
- **`src/core/geometry.js`** — Power-of-2 module scaling (`1x`, `1/2x`, `1/4x`, `1/8x`), pin rotation, Falstad T-junction auto-splitting, and hit-testing.
- **`src/core/emulators.js`** — Registry of fast JS behavioral emulators (`DTL_NAND2`, `ROM_256x5`, `REG_FILE_32x5`). Add your own 5-bit CPU blocks here.
- **`src/core/renderer.js`** — HTML5 Canvas renderer with major 2/4-cell alignment grids, Falstad junction dots, live resistor current-sink dots, and recursive X-Ray submodule internals.
- **`src/core/controller.js`** — Pointer/keyboard interaction, undo/redo history, simulation loop, and `localStorage` persistence.
- **`src/ui/`** — Vue 3 components (`App.vue`, `Toolbar.vue`, `Sidebar.vue`, `Inspector.vue`, `ModuleModal.vue`).

## Controls

| Action | Input |
|---|---|
| Select / Toggle Switch / Drag | `V` or Left-click |
| Draw Wires (auto T-split) | `W` then click-drag |
| Place Component | Click item in left palette (or keys `1`–`7`) |
| Rotate Selection / Ghost | `R` |
| Delete Selection | `Delete` / `Backspace` |
| Cancel Tool | `Esc` |
| Pan Canvas | Middle-drag, Right-drag, or `Space + Left-drag` |
| Zoom Canvas | Mouse wheel |
| Edit Submodule | Double-click any module box or click its tab |
| Undo / Redo | `Ctrl+Z` / `Ctrl+Y` |
