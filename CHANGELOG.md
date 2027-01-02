# Changelog

All notable changes to **lsim** (`lsim.pl`) are documented in this file.

## [0.10.64] - 2027-01-02

### Added & Changed
- **Unified Visual-Center Component Placement & Touch Aim Offset (`src/core/geometry.js`, `src/core/controller/pointer-helpers.js`, `src/core/controller/pointer.js`, `src/core/controller/selection.js`, `src/core/controller/index.js`):**
  - Added `getComponentLocalVisualCenter()` and `computeCenteredPlaceOrigin()` so every placed primitive, gate, bistable, standard IC, and custom module anchors consistently by its visual body center under the cursor (snapped cleanly to `gridSnap`, or `1` with `Alt`, keeping all pins aligned on grid) instead of mixing center, pin-tip, and top-left origins.
  - Rotating (`R`) or flipping (`X` / `Y`) a placement ghost now pivots smoothly in place around the cursor target.
  - On touchscreens (`pointerType === 'touch'`), placing non-diode components now enters an interactive touch-aim preview (`placeTouch`) offset up-and-left (`-28px, -52px`) from the fingertip for right-handed visibility, letting you slide to align pins without finger occlusion and commit on lift (or cancel cleanly on multi-touch pinch).
  - Preserved exact visual-center `Ctrl+D` duplicate-under-mouse alignment.
- **Global Non-Canvas UI Scaling with `Auto` (`src/ui/ui-scale.js`, `src/style.css`, `src/ui/*.vue`):**
  - Migrated UI chrome typography, spacing, controls, popovers, and vector `<svg>` icons from hardcoded `px` to root-relative `rem` units while keeping `1px` crisp hairlines, `@media` breakpoints, Netlify badge clearance, and the schematic `<canvas>` untouched.
  - Added `View -> Interface -> UI ... ▾` popover with `Auto` (viewport/DPR-aware: `100%` on mobile/HiDPI phones, `115%`-`135%` on standard/ultrawide low-DPI desktop monitors), manual presets (`90%`-`150%`), and fine `5%` stepping (`80%`-`160%`), saved per device in `localStorage`.
  - Scaled sidebar/inspector panel widths, memory drawer height, and clamped teleported popover coordinates proportionally with the active root UI scale.

---

## [0.10.63] - 2027-01-02

### Added & Changed
- **Clean Input/LED Default Labels, Smart Auto Sides & Body-Only Centering (`src/core/model.js`, `src/core/renderer/labels.js`, `src/core/renderer/draw-inputs.js`, `src/core/renderer/draw-outputs.js`, `src/ui/ViewPopovers.vue`, `src/ui/LabelSettingsFields.vue`):**
  - Newly placed `INPUT_SWITCH`, `BUTTON`, and `LED_PROBE` components now default to an empty label (`''`), matching `CLOCK` and eliminating instant label collisions when stacked next to logic gates.
  - Default global component label side is now `Auto`: inputs (`INPUT_SWITCH`, `BUTTON`, `CLOCK`) place labels on the outer side away from the pin (`Left`, auto-mirroring to `Right` on `Flip X`), `LED_PROBE` places labels on `Right` (auto-mirroring to `Left` on `Flip X`), and displays/ports default to `Top`.
  - Fixed top/bottom label centering on switches, buttons, clocks, and LEDs to center strictly over the component body box, excluding the pin lead.
- **Independent Box vs. X-Ray/Symbol Module Labels (`src/core/renderer/labels.js`, `src/core/renderer/draw-module.js`, `src/core/renderer/symbol-chrome.js`, `src/core/controller/*`, `src/ui/ViewPopovers.vue`, `src/ui/LabelSettingsFields.vue`):**
  - Split global and per-instance module label position and placement into separate **Box** (default: `Center / Inside`) and **X-Ray / Symbol** (default: `Top / Outside`) profiles so X-Rayed modules no longer cover internal circuitry and manual overrides in Box mode never force X-Ray labels inside.
  - Added a `[ Box | X-Ray / Symbol ]` switcher in both `View -> Labels -> Modules ▾` and the Inspector, with full backward-compatible migration for existing projects.
- **Configurable Hotkey Badges - Outside & Inside Modes + Global/Per-Component Visibility (`src/core/renderer/draw-inputs.js`, `src/core/controller/*`, `src/ui/RibbonTabsStrip.vue`, `src/ui/Toolbar.vue`, `src/ui/ViewPopovers.vue`, `src/ui/InspectorPrimitivePanel.vue`):**
  - Added a **`Hotkeys`** split toggle (`showHotkeys` + `▾` settings popover) in `View -> Labels` plus per-component `InheritField` overrides in the Inspector (shown whenever a hotkey is assigned).
  - Supports both **Outside** placement (default prominent keycap badge with `Auto / Top / Bottom / Left / Right` positioning and automatic label offset avoidance) and **Inside** placement (compact corner keycap tucked inside `Auto / Top-Left / Top-Right / Bottom-Left / Bottom-Right` of the switch/button body for zero neighbor collisions).

---

## [0.10.62] - 2027-01-02

### Fixed & Changed
- **Step Split Button Visual Grouping (`src/ui/StepSplitButton.vue`):**
  - Moved the active step mode glyph (`Δ`, half-clock rising edge, or full-clock square pulse) to the right half of the split button alongside the dropdown caret (`[|>] | [mode ▾]`), so the vertical divider cleanly separates the Step execution action from the Mode picker control that changes it (in both full and compact header layouts).
- **Exact Integer Icon Centering on Panel Toggles (`src/ui/Toolbar.vue`, `src/ui/App.vue`):**
  - Adjusted `.top-panel-toggle` width to `35px` (`33px` on compact mobile) and `.panel-toggle-btn` width to `31px` so subtracting the `1px` edge divider leaves an even inner box (`34px` / `32px` / `30px`) around the `14×14px` SVG, eliminating 1px half-pixel rounding shifts at 100% browser zoom.

---

## [0.10.61] - 2027-01-02

### Fixed & Changed
- **Eliminated `Lock` Button & Header Jump on Top Ribbon Toggle (`src/ui/Toolbar.vue`):**
  - Replaced toggling `border-bottom: 1px` / `none` on `.deck-top` and `.tab-bar-shell` (which shifted inner flex height between `33px` and `34px`) with layout-neutral `box-shadow: inset 0 -1px 0 ...`, keeping inner header height a constant even `34px` (`32px` on compact mobile) with zero vertical shift.
  - Changed the `Lock` padlock SVG from fractional `11.5px` to crisp integer `12×12px`.
- **Pinned Full-Height Top Panel Toggle Rectangle (`src/ui/Toolbar.vue`, `src/ui/App.vue`):**
  - Moved the top ribbon toggle button outside `.tab-row-wrap` into a dedicated `.tab-bar-shell` flex layout so it remains permanently pinned and visible at the top-right corner even when tabs and status pills scroll horizontally.
  - Separated the top toggle with a full top-to-bottom vertical divider line (`border-left: 1px solid rgba(51, 65, 85, 0.72)`), flush `34×34px` rectangular geometry (`32×32px` on compact mobile), and a subtle recessed cell background (`rgba(2, 6, 23, 0.24)`), harmonized with the Left Sidebar and Right Inspector `.panel-toggle-btn` cells in `App.vue`.

---

## [0.10.60] - 2027-01-02

### Changed
- **Sidebar Sub-Level Rail Separation (`src/ui/Sidebar.vue`, `src/ui/BuiltInPaletteSection.vue`):**
  - Removed bottom padding inside `.section-body` so each sub-section's left-edge accent rail terminates cleanly at the exact bottom edge of its last component item.
  - Added breathing gaps between consecutive sub-sections (`5px` flex gap between collapsed groups, `10px` total gap after expanded groups via `margin-bottom: 5px`, plus `6px`/`8px` top/bottom tray padding) and removed redundant `border-top` hairlines so adjacent rails never fuse into a continuous vertical color strip.

---

## [0.10.59] - 2027-01-02

### Changed
- **Cohesive Left Sidebar Tree Hierarchy (`src/ui/Sidebar.vue`, `src/ui/BuiltInPaletteSection.vue`):**
  - Removed the inline vertical swatch bar sitting between the accordion chevron and section title (`▸ | LABEL`), restoring clean `▸ LABEL` alignment across all sub-level groups.
  - Moved sub-level family color coding onto an indented `2px` left-edge tree guide rail aligned directly beneath each top-level chevron (calm muted tone when collapsed, crisper tone when open or hovered, zero LED glow).
  - Softened the top-level header gradient and replaced the heavy inset drop shadow + multi-layered nested background tints with a clean, uniform `#0d1526` nested tray across `Primitives`, `My Modules`, and `Built-in`.

---

## [0.10.58] - 2027-01-02

### Changed
- **Icon-Only Step Mode Glyphs (`src/ui/StepSplitButton.vue`):**
  - Replaced numeric step labels (`1 Δ`, `0.5`, `1`) with unambiguous icon-only glyphs across the Step split button and dropdown menu: stroked `Δ` (Delta Cycle), single rising step edge (Half Clock), and full square pulse (Full Clock).
- **Semantic Toast Notification Tones (`src/ui/CanvasNotifications.vue`):**
  - Distinguished informational status messages (cool sky/slate blue with info icon, auto-dismiss) from warnings (amber, sticky) and errors (red, sticky) so routine confirmations like starting a new project no longer appear as yellow warnings.
- **Unified Top Ribbon Panel Toggle Icon (`src/ui/Toolbar.vue`):**
  - Replaced the `▴`/`▾` text arrow button with a framed top-bar panel SVG matching the Left Sidebar and Right Inspector panel toggle icons and active accent styling.
- **Cleaner Diode Transition Effect (`src/core/renderer/draw-dtl.js`):**
  - Removed the cyan transition glow stroke over the diode cathode bar, keeping switching/conduction animations strictly on the diode triangle and anode-to-cathode channel.
- **Increased "Powered by Netlify" Clearance (`src/ui/EngineStatsDock.vue`, `src/ui/App.vue`):**
  - Increased `.stats-dock.netlify-pad` bottom padding from `54px` to `80px` and lifted `.zoom-float.netlify-lift` / `.selection-float.netlify-lift` to give balanced breathing room above the `197 × 64 px` Netlify badge.
- **Default `After Place` to `Select` on Desktop (`src/core/controller/index.js`):**
  - Set default `afterPlaceTool` to `'select'` across both desktop and mobile (explicit `Keep | Select | Hand` choice remains available in `Build -> After Place`).
- **All-Zeros Initial ROM Content (`src/core/model.js`):**
  - Removed the `00..0F` demo pre-fill loop from `PRIMITIVES.ROM.defaultProps()` so newly placed ROMs initialize to all zeros, matching RAM.
- **Duplicate Under Mouse (`src/core/controller/clipboard.js`, `src/core/controller/keyboard.js`, `src/ui/App.vue`, `src/ui/Inspector.vue`):**
  - Pressing `Ctrl+D` while the pointer is on the canvas now places duplicated component(s)/wires centered directly under the mouse cursor (snapped to `gridSnap`, or `1` with `Alt`), falling back to the adjacent step offset when the cursor hasn't moved off the original or when triggered from Inspector / floating-bar Duplicate buttons.

---

## [0.10.57] - 2027-01-01

### Changed
- **Deduplicated Built-in Sidebar Sections (`src/ui/BuiltInPaletteSection.vue`, `src/ui/Sidebar.vue`):**
  - Extracted `BuiltInPaletteSection.vue` to render `Logic Gates`, `Bistables`, and `Standard ICs` from one shared component (eliminating 3x duplicated row templates, filter chips, and View/Fork SVG markup, reducing `Sidebar.vue` from ~1,060 lines to ~690 lines).
- **Extracted Fast Emulator Picker Widget (`src/ui/EmulatorPicker.vue`, `src/ui/ModuleModal.vue`):**
  - Moved the searchable, category-filtered, clearable fast behavioral emulator picker and its styling into `EmulatorPicker.vue`, reducing `ModuleModal.vue` from ~827 lines to ~410 lines while preserving `Escape`-to-close-picker-first behavior.
- **Extracted Pure Canvas Hints Builder (`src/ui/canvas-hints.js`, `src/ui/App.vue`):**
  - Moved `buildCanvasHint()` out of `App.vue` into `src/ui/canvas-hints.js`, removing ~140 lines of pure UI copy logic and the unused `PRIMITIVES` import from `App.vue`.

---

## [0.10.56] - 2027-01-01

### Changed
- **Modularized `Toolbar.vue` Header Architecture (`src/ui/BrandLinks.vue`, `src/ui/LockedHeaderBar.vue`, `src/ui/RibbonTabsStrip.vue`, `src/ui/Toolbar.vue`):**
  - Extracted `BrandLinks.vue` to deduplicate the `lsim.pl` logo, version pill, and GitHub icon link across both the editor ribbon and locked header.
  - Extracted `LockedHeaderBar.vue` as a self-contained 3-zone sticky Lock / Embed header bar (`Sticky Left | Scrollable Middle | Sticky Right`).
  - Extracted `RibbonTabsStrip.vue` containing the `File`, `Build`, `Sim`, and `View` ribbon tab strips and popover anchor helpers (`getAnchorEl()`, `containsAnchorTarget()`), reducing `Toolbar.vue` from ~1,960 lines to ~610 lines with zero behavioral changes.

---

## [0.10.55] - 2027-01-01

### Fixed
- **Mobile Ribbon Strip Height Selector (`src/ui/Toolbar.vue`):**
  - Fixed the no-op `.ribbon-strip-wrap` selector inside `@media (max-width: 640px)` to target `.strip-wrap` so the mobile ribbon strip height applies as intended.
- **Eliminated `localStorage` Write Spam During Panel Resizing (`src/ui/App.vue`):**
  - Removed `sidebarWidth` and `inspectorWidth` from the synchronous layout `watch()` and persisted panel widths once on pointer release in `stopSideResize()`, eliminating per-pixel JSON serialization overhead while dragging panel edges.
- **Lock-Mode Guards on Project Reset & Import (`src/core/controller/persistence.js`):**
  - Guarded `newBlankProject()`, `resetDemoProject()`, and `importProjectJson()` when `projectLocked` is active, and normalized `projectLocked` when importing older JSON files that omit the flag.

### Changed
- **Shared Symbol Chrome Renderer (`src/core/renderer/symbol-chrome.js`, `src/core/renderer/draw-gates.js`, `src/core/renderer/draw-flipflops.js`):**
  - Extracted duplicated module-label, resized scale-tag, pin-overlap warning, and terminal pin-dot rendering into shared `drawSymbolChrome()` and `drawPinDots()` helpers so Logic Gates and Bistables stay visually synchronized.
- **Dead Code & Stale CSS Cleanup (`src/core/controller/simulation.js`, `src/core/controller/index.js`, `src/ui/InspectorModulePanel.vue`, `src/ui/Toolbar.vue`, `src/ui/Sidebar.vue`):**
  - Removed unused controller methods (`tickClocks()`, `toggleProjectLocked()`), unused CSS rules (`.tiny-hint`, `.delta-glyph`), and renamed leftover `.dot-*` swatch classes in `Sidebar.vue` to `.swatch-*`.

---

## [0.10.54] - 2027-01-01

### Changed
- **Unified `Bistables` Category Name (`src/ui/Sidebar.vue`, `src/ui/Toolbar.vue`, `src/ui/ModuleModal.vue`, `src/ui/EngineStatsDock.vue`, `src/ics/index.js`):**
  - Renamed `Latches & Flip-Flops` / `Flip-Flops` headers, View group, emulator group/filter chip, and Structure stats row to **`Bistables`** (preserving `All | Latches | Flip-Flops` filter chips in the Sidebar).
- **Matte Category Swatch Bars in Sidebar (`src/ui/Sidebar.vue`):**
  - Replaced glowing circular sub-section dots with flat matte `2.5px × 10px` vertical color swatch bars (zero glow) so category color coding never reads like an active toggle LED.
- **Target-First View Tab Ordered Bottom-Up (`src/ui/Toolbar.vue`, `src/core/controller/index.js`):**
  - Unified every display group in the View tab around the target first and ordered from most-used primitives upward: **`Gates`** (`Symbol | Box | X-Ray | BG`), **`Bistables`** (`Symbol | Box | X-Ray | BG`), **`Modules`** (`Box | X-Ray | BG | ▾`), and **`Inputs`** (`Symbol | X-Ray | BG`), backed by `setModuleDisplayMode()` and `setInputDisplayMode()`.
- **Single Clearable Fast Emulator Picker (`src/ui/ModuleModal.vue`):**
  - Replaced the redundant `Attach Fast Behavioral Emulator` checkbox + dropdown combo with a single clearable picker card (`None (pure discrete DTL)` when empty; `Name` + `ID` chip + dedicated one-click `×` Clear button when selected).

### Fixed
- **Lock Mode Clock Pill Text Wrapping (`src/ui/Toolbar.vue`):**
  - Added `white-space: nowrap; flex-shrink: 0;` to `.pill` so the Clock frequency badge in Lock mode (and status bar pills in general) never wraps onto two lines.

---

## [0.10.53] - 2027-01-01

### Changed
- **3-Zone Sticky Lock / Embed Header Bar (`src/ui/Toolbar.vue`):**
  - Restructured `.locked-bar` into three independent zones: sticky left (`lsim.pl` + GitHub icon, hiding only the non-interactive version pill on narrow phones `<= 640px`), scrollable middle (`Run/Pause`, `Step`, `Reset`, `X-Ray`, and live `Clock` pill) using `useScrollFade` with edge fade gradients and `‹` / `›` scroll arrows, and sticky right (`Unlock`, hidden in `?embed=1`).
  - Removed editor diagnostic & static pills (`OSCILLATING`, `ERC`, `TIMED`, playback speed) from Lock/Embed mode and eliminated the double vertical separator bug.
  - Preserved full mobile-to-desktop parity in Lock mode by keeping the `Clock` pill accessible in the scrollable middle zone on phones instead of hiding it.
- **Mobile Ribbon Group Labels Kept Visible (`src/ui/Toolbar.vue`):**
  - Stopped hiding `.rgroup-lbl` at `<= 768px` (compacted to `9.5px` instead) so `View` groups (`X-Ray`, `Flip-Flops`, `Gates`, `Labels`, `Activity`) and `Build` groups remain immediately distinguishable on phones without adding visual noise to buttons.
- **Consistent Compact `StepSplitButton` in Collapsed Ribbon (`src/ui/StepSplitButton.vue`, `src/ui/Toolbar.vue`):**
  - Added a `compact` mode (`22px` height, compact icon + `▾` caret opening the exact same `Delta / Half Clock / Full Clock` menu) to `StepSplitButton.vue` and replaced the bare `.collapsed-step-btn` in `deck-top`, ensuring step granularity selection never disappears when the ribbon is collapsed.

---

## [0.10.52] - 2027-01-01

### Added
- **Independent 3-Tier View Controls (`Modules`, `Flip-Flops`, `Gates`) (`src/core/controller/*`, `src/core/renderer/*`, `src/ui/Toolbar.vue`, `src/ui/InspectorModulePanel.vue`):**
  - Split `Symbols` in the View tab into dedicated **`Flip-Flops`** (`[ Symbol | Box | X-Ray | BG ]`) and **`Gates`** (`[ Symbol | Box | X-Ray | BG ]`) controls alongside **`X-Ray -> Modules`** and **`Inputs`**, enabling 3-stage abstraction peeling (System/RTL, Gate-Level inside Flip-Flops, and Full Discrete DTL).
  - Added persisted `showFlipFlopInternals`, `showFlipFlopBg`, and `showFlipFlopSymbols` controller settings (`setFlipFlopDisplayMode()`, `toggleShowFlipFlopBg()`), symmetric recursive X-Ray scoping in `draw-module.js`, matching Inspector inheritance in `InspectorModulePanel.vue`, and 3-tier Lock-mode X-Ray toggling/restoration.

---

## [0.10.51] - 2027-01-01

### Fixed
- **Proper Gear Icon for Module Settings (`src/ui/Sidebar.vue`):**
  - Replaced the sun-like circle-and-rays settings SVG on custom module rows with a connected toothed gear/cog silhouette.
- **Aligned Flip-Flops with Logic Gates for Symbols & X-Ray (`src/core/renderer/draw-module.js`, `src/core/renderer/draw-flipflops.js`, `src/ui/Toolbar.vue`, `src/ui/InspectorModulePanel.vue`):**
  - Unified built-in Latches & Flip-Flops with Logic Gates under the View tab's **`Symbols`** control (`[ Symbol | Box | X-Ray | BG ]`) so `Symbol`, `Box`, `X-Ray`, and `BG` work identically across both gates and flip-flops, and X-Raying a parent module (such as a Register) preserves clean Flip-Flop symbols inside until `Symbols -> X-Ray` (or a per-instance override) is enabled.
  - Fixed Inspector inheritance in `InspectorModulePanel.vue` so Flip-Flops inherit `X-Ray`, `X-Ray BG`, and `Symbol Style` from the global `Symbols` state instead of a hardcoded constant.
  - Aligned `drawFlipFlopSymbol()` label placement (`drawModuleLabel`), default-scale badge suppression (`metrics.shift !== mod.defaultScaleShift`), and flipped overbar positioning (`flipX`/`flipY`) with `drawDistinctiveGate()`.

---

## [0.10.50] - 2027-01-01

### Changed
- **Refined 2-Level Sidebar Nesting (`src/ui/Sidebar.vue`):**
  - Replaced the vertical left guide line on second-level accordions with a subtle recessed dark surface (`inset` top depth shadow) and clean padding indentation, letting sub-header hover bars run full width cleanly.
  - Added color-coded family micro-dots on second-level accordion headers (`DTL Logic`, `Inputs`, `Outputs`, `Memory`, `Schematic`, `Logic Gates`, `Latches & Flip-Flops`, `Standard ICs`) and a soft open-state header tint so level-1 vs. level-2 hierarchy reads naturally without extra borders.

---

## [0.10.49] - 2027-01-01

### Added
- **Built-in Latches & Flip-Flops Library (`src/ics/storage/*`, `src/ics/index.js`):**
  - Added 5 new real discrete-DTL NAND-based sequential elements alongside existing `DLatch` and `DFlipFlopMS` (formerly `DFlipFlop`, keeping ID `std_d_flip_flop`):
    - `SRLatch` (`std_sr_latch`): minimal 2-NAND active-low cross-coupled latch (`SN`, `RN` -> `Q`, `QN`; 2 NPNs, 4 diodes).
    - `DFlipFlopEdgeAsym` (`std_d_ff_edge_asym`): classic 7474 asymmetric 6-NAND positive-edge-triggered D flip-flop using the 3-input lock-out trick (6 NPNs, 13 diodes).
    - `DFlipFlopEdgeSym` (`std_d_ff_edge_sym`): symmetric 7-gate dual-latch positive-edge-triggered D flip-flop with mirrored `D`/`DN` paths (7 NPNs, 15 diodes).
    - `JKFlipFlop` (`std_jk_flip_flop`): positive-edge-triggered JK flip-flop with zero race-around (10 NPNs, 20 diodes).
    - `TFlipFlop` (`std_t_flip_flop`): positive-edge-triggered Toggle flip-flop (10 NPNs, 20 diodes).
  - Every latch and flip-flop ships with both full discrete DTL X-Ray internals and an optional fast behavioral emulator.
- **Standard Flip-Flop & Latch Schematic Symbols (`src/core/renderer/draw-flipflops.js`, `src/core/renderer/draw-module.js`, `src/ui/InspectorModulePanel.vue`):**
  - Added dedicated schematic symbol rendering for all 7 latches and flip-flops with edge-trigger `>` clock notches, active-low inversion bubbles (`QN`, `SN`, `RN`) with overbar labels, variant tags (`SR`, `D`, `D · MS`, `D · ASYM`, `D · SYM`, `JK`, `T`), and per-instance `Symbol | Box` style override in the Inspector.

### Changed
- **2-Level Sidebar Hierarchy (`src/ui/Sidebar.vue`, `src/ui/PaletteIcon.vue`, `src/core/controller/ui-snapshot.js`):**
  - Reorganized the left palette into three clear top-level sections: **Primitives** (`DTL Logic`, `Inputs`, `Outputs`, `Memory`, `Schematic`), **My Modules**, and **Built-in** (`Logic Gates`, `Latches & Flip-Flops` with `All | Latches | Flip-Flops` filter chips, and `Standard ICs` for rectangular multi-bit blocks).
- **Emulator Picker & Structure Stats (`src/ui/ModuleModal.vue`, `src/ics/index.js`, `src/core/compiler.js`, `src/ui/EngineStatsDock.vue`):**
  - Added a `Latches` category chip (`Latches & Flip-Flops`) to the custom emulator picker in `ModuleModal.vue`.
  - Added conditional `Flip-Flops` instance count to the `Circuit -> Structure` stats section.

---

## [0.10.48] - 2027-01-01

### Fixed
- **Lock Mode Step Menu & X-Ray (`src/ui/StepSplitButton.vue`, `src/core/controller/index.js`, `src/ui/Toolbar.vue`):**
  - Teleported `StepSplitButton`'s dropdown menu to `body` with viewport-clamped `position: fixed` coordinates so `.locked-bar`'s horizontal scrolling never clips the `Delta / Half Clock / Full Clock` popover.
  - Added `toggleLockedXRay()` so clicking `X-Ray` in Lock mode toggles both `Modules` and `Logic Gates` internals together (and restores your exact pre-lock X-Ray flags upon unlocking).
- **Cursor X/Y Updating Through Drawers & Backdrop (`src/core/controller/pointer.js`):**
  - Restricted idle cursor tracking (`!mode`) to events targeting `this.canvas` directly so touching or scrolling inside the Inspector, Sidebar, or mobile blurred backdrop no longer updates grid coordinates.

### Changed
- **Real-World Hardware BOM & Netlist `Circuit` Stats (`src/core/compiler.js`, `src/core/controller/ui-snapshot.js`, `src/ui/EngineStatsDock.vue`):**
  - Upgraded the `Circuit` accordion to display physical discrete hardware BOM counts (`NPNs`, `Diodes`, `Resistors`, `Inputs`, `Outputs`, plus conditional `ROMs` / `RAMs` with capacity and lavender-highlighted `Emulated ICs`) alongside structural counts (`Nets`, `Logic Gates`, `Modules`), with a compact `Q · D · R` summary when collapsed.
- **Custom Fast Emulator Picker Widget & Always-Confirm Module Delete (`src/ui/ModuleModal.vue`):**
  - Replaced the system `<select>` dropdown with an inline dark-themed searchable emulator picker widget featuring category chips (`All | Storage | Arith | Mux | Gates`), port-count metadata, and click-to-select rows.
  - Required inline confirmation before deleting any custom module - even when unused (`0` instances).
- **Status Bar Warning Placement, `Reset` Icon, & Removed `IEEE` Badge (`src/ui/Toolbar.vue`, `src/ui/Sidebar.vue`):**
  - Moved dynamic warning pills (`ERC`, `OSCILLATING`) to the left side of the status bar so appearing/disappearing warnings never shift persistent `TIMED`, `Clock`, `Lock`, or `▴` buttons.
  - Shortened `Reset States` to `Reset` with a counter-clockwise reset icon across both the Sim tab and the Locked bar.
  - Dropped the redundant `IEEE` badge from the Sidebar `Logic Gates` header and simplified gate symbol tooltips.

---

## [0.10.47] - 2027-01-01

### Added
- **One-Click Project Lock / Interactive Play Mode & Embed Support (`src/core/controller/*`, `src/ui/Toolbar.vue`, `src/ui/App.vue`, `src/ui/MemoryDrawer.vue`):**
  - Added a one-click **Lock** button in the top bar that locks the circuit against accidental edits, collapses the Sidebar and Inspector (restoring your exact pre-lock layout on **Unlock**), and switches the ribbon into a minimal single-row interactive bar (`Run/Pause`, `Step`, `Reset`, `X-Ray`, live status pills, and `Unlock`).
  - While locked, users can pan/zoom, toggle switches and push buttons (by click/tap or keyboard hotkeys), toggle X-Ray, double-click submodules or Standard ICs to inspect internals, and inspect live ROM/RAM contents in read-only mode without modifying wiring, memory, or modules.
  - Added URL query parameter support for iframe embedding: `?lock=1` starts locked with Unlock available, `?embed=1` starts locked in embed mode (hiding Unlock and auto-fitting the circuit), and `?fit=1` auto-fits on mount.

### Changed
- **Adaptive Multi-Octave Infinite Grid (`src/core/renderer/grid.js`):**
  - Replaced the hard zoom-out cutoff (`step < 2`) with a continuous power-of-2 octave grid whose line opacity smoothly interpolates by screen spacing across all zoom levels (5% to 6400%) using batched strokes, keeping the background grounded and readable at every zoom level.
- **Removed Redundant Panel Toggles (`src/ui/Toolbar.vue`, `src/ui/App.vue`):**
  - Removed the duplicate `Panels` (`Sidebar`, `Inspector`) group from the View tab since dedicated left/right panel toggles already sit beside the module tabs bar.

### Fixed
- **Modal & Drawer Drag-Out Close Bug (`src/ui/ModuleModal.vue`, `src/ui/App.vue`):**
  - Tracked `pointerdown` origin on modal and mobile-drawer backdrops so dragging text selection out of an input and releasing mouseup outside the modal no longer closes it.
- **Read-Only Wire Tool Guard (`src/core/controller/pointer.js`):**
  - Guarded wire drawing behind `!this.isReadOnlyView()` so wires cannot be drafted while inspecting read-only Standard ICs or locked projects.

---

## [0.10.46] - 2027-01-01

### Fixed
- **Mobile Modal Overflow & Escape Key (`src/ui/ModuleModal.vue`):**
  - Constrained `.modal` to `max-width: calc(100vw - 24px)` and `max-height: calc(100dvh - 24px)` with internal vertical scrolling so long module settings (emulator card + usage + delete warning) never clip on phone viewports.
  - Added a capture-phase `Escape` key listener while open so pressing `Escape` dismisses the modal without clearing the canvas selection behind it.
- **Mobile Floating Selection Bar & Numeric Keypads (`src/ui/App.vue`, `src/ui/SimPopovers.vue`, `src/ui/InspectorPrimitivePanel.vue`):**
  - Hid `<kbd>` shortcut badges inside `.selection-float` on touch / narrow screens and anchored `.selection-float` above the bottom Zoom HUD on `<= 640px` viewports so it never collides with top-right ERC/status notifications or the Zoom bar.
  - Added `inputmode="numeric"` to all 6 propagation-delay `<input type="number">` fields in `SimPopovers.vue` and `InspectorPrimitivePanel.vue`.

### Changed
- **Auto-Dismissing Informational Toasts (`src/ui/CanvasNotifications.vue`):**
  - Automatically dismisses routine informational status messages after 4 seconds (pausing on pointer hover) while keeping warning/error notices (`Import failed`, `Blocked`, `Cannot delete`) sticky until dismissed.
- **Collapsed Ribbon Quick Run & Step (`src/ui/Toolbar.vue`):**
  - Surfaced compact `Run/Pause` and `Step` buttons in the top deck bar whenever the ribbon is collapsed so simulation playback and stepping remain one click away in compact mode.

---

## [0.10.45] - 2027-01-01

### Changed
- **Fast Emulator Purple Callout (`src/ui/InspectorModulePanel.vue`, `src/ui/InspectorPrimitivePanel.vue`):**
  - Restored the lavender `#c4b5fd` label lost in the Pass 5 split, styled the native checkbox with `accent-color: #a78bfa` so mobile browsers match the theme instead of falling back to system colors, and wrapped the toggle in a distinct violet-tinted callout card.
- **Dedicated `Simulation` & `Circuit` Accordions (`src/ui/EngineStatsDock.vue`):**
  - Split `Engine Stats` into two independently collapsible accordions persisted in `localStorage` with **Simulation** on top and **Circuit** below.
  - Kept the `Sim Time` row permanently rendered (showing `-` in Fast mode) so switching `Fast <-> Timed` never shifts the docked panel vertically, and added a compact `W · D · Q` summary when `Circuit` is collapsed.
- **Right-Aligned Inheritance Chain & Inspector Group Dividers (`src/ui/InheritField.vue`, `src/ui/Inspector.vue`, `src/ui/InspectorModulePanel.vue`, `src/ui/InspectorPrimitivePanel.vue`):**
  - Moved the chain-link icon to the right side of `InheritField` (`label` left, chain button right) so every field label aligns flush-left cleanly with non-inheritable fields and existing `Reset` links.
  - Added subtle horizontal separators between logical Inspector sections (`Label`, component parameters, `Display / X-Ray`, `Timing / Activity`, `Fast Emulator`, and `Actions`).
- **Status Bar Cleanup & `Engine` Mode Icons (`src/ui/Toolbar.vue`):**
  - Removed the obsolete `WAVE` status pill from the top bar (keeping `PROPAGATING` in the `Simulation` stats accordion), connected `TIMED` + `Playback Speed` into a tight paired pill, and added vertical separators between clickable Sim status pills, warning pills (`OSCILLATING`, `ERC`), and the collapse toggle.
  - Renamed the Sim tab `Mode` group to `Engine`, adding a lightning bolt icon (cyan active) to **`Fast`** and a stopwatch icon (purple active) to **`Timed`** so the engine switch stands out clearly.
- **Grouped Optional Fast Emulator Picker (`src/ui/ModuleModal.vue`, `src/ics/index.js`):**
  - Replaced the flat 25-item emulator dropdown with an optional purple-tinted toggle card (`Attach Fast Behavioral Emulator`) that reveals a categorized `<optgroup>` selector ordered by utility and mirroring the Sidebar (`Storage`, `Arithmetic`, `Mux`, `Logic Gates (1-in)`, `Logic Gates (2-in)`, `Logic Gates (3-in)`).

### Fixed
- **Missing `isBoxResizablePrim` Computed in `Inspector.vue`:** Restored `isBoxResizablePrim` in `Inspector.vue` so the `meta-grid` `Size` readout works for resizable primitives after the Pass 5 split.

---

## [0.10.44] - 2027-01-01

### Added
- **Logic Gate Input-Count Filter (`src/ui/Sidebar.vue`, `src/core/controller/ui-snapshot.js`):**
  - Added persisted `All | 1-in | 2-in | 3-in` filter chips to the Sidebar `Logic Gates` section (matching the `Standard ICs` category chip bar), derived directly from each gate's emulator `inPorts.length` (`1-in`: Not, Buffer; `2-in`: Nand2..Xnor2; `3-in`: Nand3..Nor3) and searchable via quick filter.

### Changed
- **Grouped Engine Stats (`src/ui/EngineStatsDock.vue`):**
  - Split `Engine Stats` into two visually distinct groups separated by a subtle divider and micro-headers: **Circuit** (`Wires`, `Diodes`, `Inverters`, `ROMs`, `RAMs`, `Emulated ICs`) and **Simulation** (`State`, `Timing`, `Actual Clock`, `Last Settle`, `Sim Time`, `Speed`).
- **Unified Gate Display Control (`src/ui/Toolbar.vue`, `src/core/controller/index.js`, `src/ui/InspectorModulePanel.vue`):**
  - Replaced the separate `X-Ray -> Gates` toggle and distant `Display -> Gate Symbols` button with a single unified **`Gates`** segmented control right beside `X-Ray`: **`[ Symbol | Box | X-Ray | BG ]`** (`controller.setGateDisplayMode()`), making it immediately clear that a gate is a module with three mutually exclusive views (`Symbol`, `Box`, `X-Ray`) and that `BG` applies only during `X-Ray`.
  - Moved the module `Scale` badge toggle into `Labels` (`Modules ▾ | Components ▾ | Scale`), and ordered `InspectorModulePanel.vue` controls top-to-bottom (`X-Ray` -> `X-Ray BG` -> `Gate Style`) with a clear tooltip when `Gate Style` is disabled by active X-Ray.
- **Mobile Version Pill & GitHub Link (`src/ui/Toolbar.vue`):**
  - Kept the version pill (`v0.10.44`) and GitHub attribution icon visible on mobile and tablet viewports instead of hiding `.version-pill` at `<= 960px`, with slightly larger touch sizing and contrast for the GitHub icon on phones.

### Fixed
- **Missing Vue `inject` Import in `Sidebar.vue`:** Restored `inject` in `Sidebar.vue`'s Vue import list after the Pass 6 `provide`/`inject` refactor.

---

## [0.10.43] - 2027-01-01

### Changed
- **Tech-Debt Pass 6 - Vue `provide`/`inject`, `shallowRef`, Persistent `metricsCache`, & Renderer `frameCtx`/`scope` (`src/ui/*`, `src/core/*`, `src/ics/*`):**
  - Switched `ui`, `stats`, `cursor`, and `memorySnapshot` in `App.vue` from deep `ref()` to `shallowRef()` to skip deep reactive proxy wrapping on replaced controller snapshots.
  - Eliminated the multi-layer Vue emit relay chain via `provide('controller', controller)` in `App.vue` and `inject('controller')` across `Toolbar`, `ToolbarPopovers`, `SimPopovers`, `ViewPopovers`, `Inspector`, `InspectorPrimitivePanel`, `InspectorModulePanel`, `LabelSettingsFields`, `MemoryDrawer`, and `Sidebar` (cutting `Toolbar.vue` from 47 emits to 6 layout/file emits, `Inspector.vue` from 12 to 1, and `App.vue` from 109 `@` bindings to ~40).
  - Exposed `metricsCache` on `compileProject()` output and reused `compilation.metricsCache` across `renderCanvas()`, `pointer.js`, `pointer-helpers.js`, `selection.js`, `camera.js`, `clipboard.js`, and `ui-snapshot.js`.
  - Flattened the 35-field renderer `opts` bag into an immutable per-frame `frameCtx` + compact per-level `scope` across `renderer/index.js`, `draw-module.js`, `draw-primitive.js`, and `draw-dtl.js`.
  - Removed fragile `_simStateDirty`/`_cachedSimState` caching in `persistence.js` (always building fresh `simState` inside the debounced flush), removed hot-path `_syncClockPropsToModel()` inside `_tick()`, moved `_snapVal()` from `clipboard.js` onto `SimulatorController`, shared `stepDelayNs()` in `engine.js`, removed duplicate `stats` from `getUiSnapshot()`, unified wire splitting in `geometry.js`/`ics/builder.js` onto `splitWiresAtPoints()`, and pruned 9 unused exports. Zero functional changes.

---

## [0.10.42] - 2027-01-01

### Changed
- **Tech-Debt Pass 5 - Split Top Monoliths (`src/ui/*`, `src/core/controller/*`):**
  - Split `ToolbarPopovers.vue` (1,194 lines) into focused `SimPopovers.vue` (`clock`, `speed`, `timing`) and `ViewPopovers.vue` (`xrayModules`, `modLabels`, `compLabels`), leaving `ToolbarPopovers.vue` as a thin coordinator hosting shared unscoped popover styles.
  - Split `Inspector.vue` (1,431 lines) by extracting `InspectorPrimitivePanel.vue` (all primitive-specific editors, box/scale steppers, memory config, Input X-Ray, and DTL delays/activity) and `InspectorModulePanel.vue` (module scale, gate style, X-Ray, scale tag, and emulator toggle).
  - Extracted all Sidebar primitive, IEEE logic gate, custom module, and Standard IC SVG icons into `PaletteIcon.vue`, trimming `Sidebar.vue` by ~220 lines.
  - Split `src/core/controller/pointer.js` (1,070 lines) into `pointer.js` (event binding and pointer state machine) and `pointer-helpers.js` (magnetic snapping, coordinate resolution, hit-testing, marquee selection, pinch metrics, and click/wheel/dblclick handlers). Zero functional changes.

---

## [0.10.41] - 2027-01-01

### Changed
- **Tech-Debt Pass 4 - Renderer Hot-Path Cleanup (`src/core/renderer/*`, `src/core/model.js`, `src/core/engine.js`, `src/core/controller/index.js`):**
  - Deduplicated standard and free-endpoint diode rendering in `draw-dtl.js` into a shared `drawDiodeBodyAndFx()` helper, cutting ~110 lines of repeated fill, conduction-channel, cathode-bar, and switch-pulse code.
  - Added `_pruneTransistorTracker()` in `controller/index.js` on `recompile()` to evict stale `${instancePath}/${compId}` pulse-tracker entries while preserving active instances across warm restarts.
  - Cached static non-dynamic primitive layouts (`PORT`) and standard power-of-2 scaled `DIODE`/`INVERTER` layouts in `model.js` so `getPrimitiveLayout()` allocates zero objects on the common hot path.
  - Eliminated per-component wrapper-object allocations in `renderer/index.js`, `draw-primitive.js`, and `draw-module.js` (single reusable `primEnv` per schematic level, module-scoped `strokeWireBatch`, zero-allocation `getPointNetColor()`, color-batched junction dots, single-pass pin lookup in `draw-gates.js`, allocation-free emulator pin matching in `draw-module.js`, and frozen steady-state return singletons in `getSwitchPulse()` and `engine.getPrimitiveConductionLevel()`). Zero functional changes.

---

## [0.10.40] - 2027-01-01

### Changed
- **Tech-Debt Pass 3 - Split UI Snapshot & Render-on-Demand (`src/core/controller/*`, `src/core/renderer/*`, `src/ui/App.vue`, `src/ui/Toolbar.vue`, `src/ui/Inspector.vue`):**
  - Split high-frequency simulation telemetry (`getStatsSnapshot()` / `_emitStats()` / `onStatsChange`) from the full structural UI snapshot (`getUiSnapshot()` / `_emitUi()`), with shallow equality diffing so the 4 Hz stats timer no longer triggers `Toolbar` / `Sidebar` / `Inspector` Vue re-renders when paused or steady.
  - Cached structural UI metadata (`usageMap`, `modules`, `logicGates`, `standardIcs`, `standardModules`, `hotkeyOverrides`) per compilation in `ui-snapshot.js` so selection, tool, and view changes skip full-project module rescans.
  - Implemented true **Render-on-Demand** (`_renderDirty` dirty-flag rendering + per-frame `animState.active` feedback from `renderCanvas()`) so idle frames skip `renderCanvas()` entirely when paused/settled and the pointer/camera are stationary, while active switch-pulse ripples, Timed conduction transitions, and running X-Ray clock motors continue animating smoothly at 60 FPS until resting. Zero functional changes.

---

## [0.10.39] - 2027-01-01

### Changed
- **Tech-Debt Pass 2 - Debounced Persistence & Fast Cloning (`src/core/clone.js`, `src/core/controller/persistence.js`, `src/core/controller/index.js`, `src/core/controller/clipboard.js`, `src/core/controller/modules.js`, `src/core/controller/pointer.js`, `src/core/controller/simulation.js`, `src/core/controller/memory.js`, `src/core/controller/keyboard.js`, `src/core/compiler.js`):**
  - Added `deepClone()` (`src/core/clone.js`) backed by native `structuredClone` with a recursive plain-data/TypedArray fallback, replacing all `JSON.parse(JSON.stringify(...))` deep-clones across undo/redo snapshots, clipboard copy/paste, module forking, and simulation state persistence.
  - Debounced `_saveProject()` (`350 ms` coalesce window) with automatic synchronous flushes on `pagehide`, `beforeunload`, `visibilitychange` (`hidden`), `unmount()`, and destructive project actions (`newBlankProject`, `resetDemoProject`, `importProjectJson`).
  - Cached serialized `simState` across pure UI/settings saves via `_simStateDirty` tracking so toggling view options or adjusting sliders never re-scans `instanceViews` or behavioral states unnecessarily.
  - Compacted `simState.behavioralStates` serialization: omitted empty combinational `{}` states, omitted duplicate `ROM` buffers and ephemeral memory `heat` trails, serialized `RAM` words as compact arrays (omitting `memHi` when `dataBits <= 32`), rehydrated real `Uint32Array`/`Uint8Array` instances on load, and added defensive TypedArray validation in `compiler.js`. Zero functional changes.

---

## [0.10.38] - 2027-01-01

### Changed
- **Tech-Debt Pass 1 - Compiler & Geometry Caching (`src/core/geometry.js`, `src/core/compiler.js`, `src/core/controller/*`, `src/core/renderer/*`, `src/ics/builder.js`):**
  - Threaded an optional `metricsCache` through `getComponentWorldPins()`, `hitTestComponent()`, `analyzeWireHygiene()`, `mergeCollinearWires()`, and `computeJunctionDots()`, and deferred `_visiting` `Set` allocation in `getModuleMetrics()` until after the cache lookup so cache hits allocate zero temporary objects.
  - Added per-compile `metricsCache` and per-`moduleDef.id` `junctionDotsCache` in `compileProject()` so repeated submodule/gate instances reuse already-computed metrics and junction dots instead of recomputing them per instance.
  - Added single-pass batched orthogonal wire splitting (`splitWiresAtPoints()`) backed by binary search (`upperBound()`) and adopted it across component/diode/wire placement (`pointer.js`), moved-selection finalization (`selection.js`), and Standard IC construction (`ics/builder.js`), plus binary-searched cut loops in `mergeCollinearWires()`.
  - Shared local `metricsCache` maps across magnetic snap, hit-testing, marquee selection (`pointer.js`), UI snapshot pin calculation (`ui-snapshot.js`), and selected-diode handle rendering (`renderer/index.js`, `renderer/draw-module.js`). Zero functional changes.

---

## [0.10.37] - 2027-01-01

### Changed
- **Simplified Simulation Controls (`src/core/controller/*`, `src/ui/Toolbar.vue`, `src/ui/ToolbarPopovers.vue`, `src/ui/sim-format.js`, `src/ui/App.vue`):**
  - Removed redundant Fast-mode `Δ/s` propagation speed throttling (`simRate`): **`Fast`** mode now always settles gates instantaneously at full speed, hiding the `Playback Speed` control and status pill unless **`Timed (ns)`** mode is active.
  - Removed redundant **`Manual`** (`0 Hz`) clock mode: use **Pause + Step** (`0.5` or `1` clock) to step circuits cleanly, or place a Switch/Button for live manual pulsing.
  - Unified both the **Clock** and **Playback Speed** popovers around a simple **`Fixed | MAX`** toggle (with inactive controls grayed out when `MAX` is active) and removed the `Sync speed to clock` helper button while keeping the compact `Half-period` / `On-screen` readout and cutoff warning in Timed mode.
  - Reordered the `Sim` tab to lead with **`Mode`** (`[Fast | Timed | ▾]`), followed by `Clock`, `Playback` (Timed mode only), and `State` (`Reset States`).

---

## [0.10.36] - 2027-01-01

### Changed
- **Aligned Diode Transition Effect with NPN Inverter (`src/core/renderer/draw-dtl.js`):**
  - Replaced the expanding inner triangle on both standard and free-endpoint Diodes with the same physical conduction-channel pattern used on NPN Inverters: cyan outline during transitions, layered base-to-green fill, soft outer cyan halo + bright inner core swelling/pinching along the Anode -> Cathode axis (clipped cleanly inside the diode body), and a symmetric cyan junction charge bar growing along the vertical cathode bar.
- **Clearer Clock & Speed Popover Modes (`src/ui/ToolbarPopovers.vue`):**
  - Renamed Clock mode tabs to **`Manual | Auto | MAX`** and grayed out / disabled the numeric input, unit selector, slider, and presets whenever Clock is in `Manual` or `MAX` mode (and whenever Speed is in `MAX` mode).
  - Replaced the duplicate `MAX` preset chip in Fast Speed with `60 Δ/s` and added `inputmode="decimal"` for clean mobile numeric entry.

### Fixed
- **Unable to Focus Frequency / Speed Inputs on Mobile (`src/ui/Toolbar.vue`, `src/ui/ToolbarPopovers.vue`, `src/style.css`):**
  - Stopped mobile on-screen keyboard appearance from closing open popovers (`window.resize` now ignores height-only keyboard resizes and active popover input focus, closing only when viewport width changes).
  - Restored `user-select: text; -webkit-user-select: text;` on `input` and `textarea` elements so WebKit/mobile browsers allow tapping and editing fields inside popovers, and prevented reactive UI snapshots from overwriting an actively focused frequency/speed field.

---

## [0.10.35] - 2027-01-01

### Changed
- **Slate-Gray Turn-OFF Finish Pulse (`src/core/renderer/draw-dtl.js`):**
  - Updated the turn-OFF transition finish pulse ring and body flash on NPN Inverters and Diodes (both standard and free-endpoint) from cyan (`rgba(56, 189, 248, ...)`) to crisp slate-gray (`rgba(148, 163, 184, ...)`) so transition finishes match the green HIGH / gray LOW palette while keeping cyan exclusively for the active conduction channel.

---

## [0.10.34] - 2027-01-01

### Added
- **Global `After Place` Tool Setting (`src/core/controller/*`, `src/ui/Toolbar.vue`, `src/ui/App.vue`):**
  - Added a persisted global `afterPlaceTool` setting (`Keep | Select | Hand`) in the `Build` tab (defaulting to **`Select`** on mobile touch screens and **`Keep`** on desktop) so placing a component or diagonal diode can automatically switch back to `Select` or `Hand` instead of stamping duplicates on every tap.

### Changed
- **Redesigned NPN Transistor Conduction Channel Animation (`src/core/renderer/draw-dtl.js`):**
  - Replaced the scissor-like expanding triangle inside NPN Inverters with a glowing blue conduction channel pinned directly along the real Collector -> Base bar -> Emitter path, swelling in width with a symmetric base-junction charge bar as turn-ON delay elapses and pinching shut during turn-OFF, settling seamlessly into the steady ON conduction glow.

### Fixed
- **Mobile Blurred-Canvas & Popover Touch-Through (`src/ui/App.vue`, `src/core/controller/pointer.js`, `src/ui/Toolbar.vue`, `src/ui/StepSplitButton.vue`):**
  - Blocked pointer events on `.sim-canvas` (`pointer-events: none`) and aborted active touch/drag gestures (`controller.cancelPointerInteraction()`) whenever a mobile overlay drawer or modal blurs/covers the canvas.
  - Added `touch-action: none` and pointer-event swallowing on `.drawer-backdrop` (closing cleanly on `pointerup`) and capture-phase canvas click interception when dismissing toolbar popovers (`Clock`, `Speed`, `Timing`, `X-Ray`, `Labels`, `Step`) so closing an overlay never places or drags elements underneath.

---

## [0.10.33] - 2027-01-01

### Added
- **Free-Range Clock & Speed Popovers (`src/ui/sim-format.js`, `src/ui/ToolbarPopovers.vue`, `src/ui/Toolbar.vue`):**
  - Replaced the fixed Clock and Propagation Speed `<select>` dropdowns in the `Sim` tab with compact popovers featuring free numeric input + unit selector (`Hz | kHz | MHz` for Clock; `Δ/s | kΔ/s | MΔ/s` for Fast Speed; `ns/s | us/s | ms/s | s/s` for Timed Speed), `Manual` / `MAX` mode toggles, a smooth logarithmic slider, and quick preset chips (including super-slow `0.1 Hz`, `32.768 kHz` watch crystal, and `1 s/s` real-time).
  - Added live Timed-mode telemetry inside both popovers showing simulated half-period, resulting on-screen visual clock rate, an amber warning whenever the simulated half-period is shorter than the configured NPN delay, and a 1-click **`Sync speed to clock (1 edge/s)`** helper button.
- **Expanded Frequency & Speed Bounds (`src/core/controller/simulation.js`, `src/core/controller/persistence.js`):**
  - Opened Clock frequency range down to `0.001 Hz` (up to `1 MHz` in Fast mode and `1 GHz` in Timed mode), Fast delta speed down to `0.05 Δ/s`, and Timed playback speed from `0.1 ns/s` up to `10 s/s` (`1e10 ns/s`, covering `1 s/s` true 1:1 real-time).

---

## [0.10.32] - 2027-01-01

### Changed
- **Grayed-Out Timed Delay Controls in Fast Mode (`src/ui/ToolbarPopovers.vue`, `src/ui/Toolbar.vue`, `src/ui/Inspector.vue`, `src/ui/InheritField.vue`):**
  - Disabled and dimmed global NPN/Diode delay steppers, numeric inputs, presets, and `Reset` inside the `Propagation Delays (ns)` popover when in **`Fast (Δ)`** mode while keeping the `Enable Timed` banner button active for 1-click activation.
  - Disabled and dimmed per-component `Delay HIGH -> LOW (ns)` and `Delay LOW -> HIGH (ns)` `InheritField` controls (chain toggle, steppers, and inputs) in the Inspector when in Fast mode while keeping the `Enable Timed` shortcut active underneath.
  - Scoped the `Timing` popover caret's custom-delay accent indicator to Timed mode only and slightly dimmed disabled `InheritField` labels for clearer visual feedback.

---

## [0.10.31] - 2027-01-01

### Added
- **Falstad-Style Simulated Clock in Timed Mode (`src/core/controller/simulation.js`, `src/core/controller/index.js`, `src/core/controller/persistence.js`, `src/ui/Toolbar.vue`, `src/ui/App.vue`):**
  - Tied the Clock generator to simulated `simTime` in **`Timed (ns)`** mode via a dedicated **`timedClockHz`** setting (default **`1 MHz`** / `500 ns` half-period, presets from `Manual` and `100 kHz` through `25 MHz` and `MAX (Settle)`), so changing `Speed (ns/s)` slows down both the clock and gate propagation in exact lockstep.
  - Raised default Timed playback speed to **`250 ns/s`** (and added a `500 ns/s` preset) so a `1 MHz` clock flips smoothly every 2 seconds while asymmetric DTL rise/fall delays animate clearly; intentionally setting `5-25 MHz` reproduces real discrete DTL frequency cutoffs even at `MAX` playback speed.
  - Phase-locked the X-Ray Clock motor cam angle to `simTime` in Timed mode so the cam physically strikes the plunger on the exact nanosecond of each clock edge.

### Fixed
- **Stale Heap TypedArray Reference in `SimEngine.advanceTime()` (`src/core/engine.js`):** Replaced cached local `hTime`/`hNode`/`hGen` references with live `this._heapTime`/`this._heapNode`/`this._heapGen` reads inside the event loop so heap reallocation (`_growHeap()`) mid-frame can never stall or drop scheduled transitions.
- **Buffer-to-Buffer Signal Drop under Clock in Timed Mode (`src/core/engine.js`, `src/core/controller/simulation.js`):** Resolved the wall-clock vs. simulated-time mismatch that previously overclocked discrete DTL gates to an effective 20 MHz and cancelled `Buffer` transitions via inertial glitch rejection, and added `advanceWhenIdle` support to `advanceTime()` while keeping `lastSettleTimeNs` exact.
- **Sub-10 Hz Actual Clock Display (`src/core/controller/simulation.js`, `src/ui/EngineStatsDock.vue`):** Preserved 1-decimal precision for slow-motion `Actual Clock` readouts below `10 Hz` instead of rounding to `0 Hz`.

---

## [0.10.30] - 2026-12-31

### Added
- **Complete Built-In Logic Gates Library (`src/ics/gates/*`, `src/ics/index.js`):**
  - Implemented all 12 compact DTL logic gates with calm PascalCase names, shortest-possible internal routing, and exact symmetric pin placement (`A`, `B`, `C` on left; centered `Q` on right): **`Not`**, **`Buffer`**, **`Nand2`**, **`And2`**, **`Or2`**, **`Nor2`**, **`Xor2`**, **`Xnor2`**, **`Nand3`**, **`And3`**, **`Or3`**, and **`Nor3`**.
  - Updated dependent Standard ICs (`MUX1bit`, `DLatch`, `DFlipFlop`, `HalfAdder`, `FullAdder`) and the Starter Demo (`src/core/model.js`) to build on the new compact logic gates.
- **IEEE Std 91/91a-1991 Distinctive Gate Shapes (`src/core/renderer/draw-gates.js`, `src/core/renderer/draw-module.js`):**
  - Added vector rendering of distinctive IEEE logic gate symbols (`NOT`, `BUFFER`, `AND`, `NAND`, `OR`, `NOR`, `XOR`, `XNOR`) with input leads aligned precisely to flat or concave back curves, inversion bubbles, and centered output leads (rotation- and flip-safe).
  - Added global **`Gate Symbols`** toggle in `View -> Display` (default ON) and per-gate **`Gate Style`** (`Symbol | Box`) chain-link override in `Inspector.vue`.
- **Independent Logic Gate X-Ray & Split Sidebar Accordions (`src/ui/Sidebar.vue`, `src/ui/Toolbar.vue`, `src/ui/Inspector.vue`, `src/core/controller/*`):**
  - Split built-in blocks into two separate Sidebar accordions: **`Logic Gates`** (with mini IEEE distinctive-shape SVG icons, usage counts, View, and Fork) and **`Standard ICs`** (`All | Mux | Storage | Arith`).
  - Added independent **`Gates | BG`** X-Ray controls (`showGateInternals`, `showGateBg`) alongside `Modules | BG | ▾` and `Inputs | BG` so X-Raying a Standard IC can display distinctive gate symbols inside until Gate X-Ray is enabled to reveal discrete diodes and NPNs.

---

## [0.10.29] - 2026-12-31

### Added
- **Live Animated Delay Visualization on NPN Inverters & Diodes (`src/core/engine.js`, `src/core/compiler.js`, `src/core/renderer/draw-dtl.js`):**
  - Tracked per-node schedule intervals (`nodeSchedStart` / `nodeSchedEnd`) in Timed mode and mapped every primitive `DIODE` and `INVERTER` (including inside X-Rayed submodules) via `compToPrimNodeId` in `compiler.js`.
  - Rendered an animated blue conduction triangle inside NPN Inverters (C-B-E wedge) and Diodes (inner triangle) whose width expands (`0 -> 100%`) as turn-ON (`HIGH -> LOW`) delay elapses and shrinks (`100% -> 0%`) as turn-OFF (`LOW -> HIGH`) delay elapses, firing the switch pulse ring right when the output transitions.
- **Smooth `ns/s` Time-Stepping in Timed Mode (`src/core/engine.js`, `src/core/controller/*`, `src/ui/Toolbar.vue`, `src/ui/App.vue`, `src/ui/EngineStatsDock.vue`):**
  - Added `SimEngine.advanceTime(deltaNs)` so Timed mode can advance simulated nanoseconds smoothly every 60 FPS frame between scheduled events, making asymmetric rise/fall delays and inertial glitch cancellations directly visible on canvas.
  - Added `timedSpeed` presets (`10 ns/s` through `1 ms/s` plus `MAX (Instant)`, defaulting to `100 ns/s`) in the `Sim -> Propagation -> Speed` dropdown and top status pill when Timed mode is active, persisted in `lsim_project_v10`.

---

## [0.10.28] - 2026-12-31

### Added
- **Dual-Mode Engine with Asymmetric Propagation Delays (`src/core/engine.js`, `src/core/compiler.js`):**
  - Added two simulation timing modes: **`Fast (Δ)`** (original zero-overhead unit-delta engine for maximum CPU throughput) and **`Timed (ns)`** (event-driven TypedArray binary min-heap with inertial glitch rejection and `0-10000 ns` integer delays).
  - Separate asymmetric **`HIGH -> LOW`** (`t_HL`) and **`LOW -> HIGH`** (`t_LH`) propagation delays for **NPN Inverters** (defaults `20 ns` / `80 ns`) and **Diodes** (defaults `5 ns` / `15 ns`).
  - Tracks exact simulated elapsed time (`simTimeNs`) and critical-path burst settling time (`lastSettleTimeNs`) in Timed mode.
- **Global Timing Controls & Presets (`src/ui/Toolbar.vue`, `src/ui/ToolbarPopovers.vue`, `src/core/controller/*`):**
  - Added `Sim -> Timing` **`[Fast | Timed | ▾]`** control with a teleported **`Propagation Delays (ns)`** popover for global NPN and Diode `HIGH -> LOW` / `LOW -> HIGH` settings plus quick presets (`DTL Typical`, `Symmetric`, `Slow Rise`).
  - Added a clickable **`TIMED`** indicator pill in the top status bar whenever Timed mode is active, and persisted all timing settings in project JSON (`lsim_project_v10`).
- **Per-Component Delay Overrides (`src/ui/Inspector.vue`, `src/core/controller/selection.js`):**
  - Added chain-link **`Delay HIGH -> LOW (ns)`** and **`Delay LOW -> HIGH (ns)`** `InheritField` overrides (with auto-unlink, editable numeric inputs, and steppers) for both `DIODE` and `INVERTER` components, plus a 1-click `Enable Timed` shortcut when inspecting delays in Fast mode.
- **Timing Telemetry (`src/ui/EngineStatsDock.vue`, `src/core/controller/ui-snapshot.js`):**
  - Added `Timing` mode indicator, `Sim Time` readout (`ns` / `us` / `ms` / `s`), and `Last Settle` duration (`N Δ (X ns)`) in Engine Stats when Timed mode is active.

---

## [0.10.27] - 2026-12-31

### Fixed
- **Medium-Width Tool Button Overlap (`src/ui/Toolbar.vue`):** Hid `.tool-btn kbd` alongside `.tool-label` at `<= 960px` so `V`, `H`, and `W` shortcut badges no longer overflow inside compact `28px` icon-only tool buttons.
- **Mobile Toolbar Icon Spacing (`src/ui/Toolbar.vue`):** Grouped `deck-bottom` into two tight `.deck-group` clusters (`Select / Hand / Wire` on the left and `Run / Step` on the right) and hid `.mini-sep` at `<= 640px` so buttons stay tightly grouped instead of spreading across the screen with wide gaps.
- **Mobile Drawer Collapse & Visible Module Tabs (`src/ui/App.vue`, `src/ui/Sidebar.vue`, `src/ui/Inspector.vue`):**
  - Anchored mobile slide-over Sidebar/Inspector drawers and their backdrop below the `32px` module tab bar (`top: 32px`, `.tabs-shell` at `z-index: 28`) so module tabs and both panel toggle buttons remain visible and clickable at all times.
  - Added a direct `×` close button in the mobile Sidebar and Inspector headers and `max-width: 100%` drawer safety clamping.

---

## [0.10.26] - 2026-12-31

### Added
- **Hand (`H`) Tool (`src/core/controller/pointer.js`, `src/core/controller/keyboard.js`, `src/ui/Toolbar.vue`, `src/ui/App.vue`, `src/ui/Inspector.vue`):**
  - Added a dedicated **Hand** tool (`H`) in the pinned toolbar for safe 1-finger / left-drag canvas panning while still allowing live taps on `INPUT_SWITCH`, `BUTTON`, and standalone `PORT` inputs, plus double-tap/double-click to open `ROM`/`RAM` or submodules without risking accidental drags.
  - Automatically defaults to **Hand** mode on narrow touch devices (`<= 768px`, coarse pointer) so mobile circuits can be panned and tested immediately.
- **Full Mobile Touch & Photo-Gallery Multitouch (`src/core/controller/pointer.js`, `src/core/controller/index.js`, `src/style.css`, `src/ui/App.vue`):**
  - Added `touch-action: none` on `.sim-canvas`, `overscroll-behavior: none`, `100dvh` full-viewport height, and `pointercancel` cleanup so mobile browsers no longer swallow canvas touch gestures.
  - Implemented true 2-finger **pinch-to-zoom** (anchored cleanly to the midpoint between both fingers) combined with simultaneous **2-finger pan** across every tool, aborting any accidental 1-finger draft when a second finger touches down.
  - Added touch **double-tap** detection (to open `ROM`/`RAM` drawers and enter submodules) and widened touch hit tolerance (`1.7x`) for comfortable fingertip interaction.
- **Responsive Narrow & Mobile UI (`src/style.css`, `src/ui/Toolbar.vue`, `src/ui/StepSplitButton.vue`, `src/ui/App.vue`, `src/ui/CanvasNotifications.vue`):**
  - Automatically hides `<kbd>` shortcut badges on narrow viewports (`<= 768px`) and touch-only devices, collapses pinned tool labels (`Select`, `Hand`, `Wire`, `Run`) to crisp icons, hides Ribbon group labels (`.rgroup-lbl`), and stacks the Ribbon header cleanly on phone widths (`<= 640px`).
  - Converted Sidebar and Inspector into slide-over overlay drawers on `<= 768px` (starting closed on mobile, mutually exclusive, with tap-outside backdrop and auto-close after picking a component to place) and hid the desktop keyboard hints pill on narrow/touch screens.

### Fixed
- **Clean Wires No-Op Feedback (`src/core/controller/selection.js`):** Detects when `mergeCollinearWires()` makes no changes, skips pushing an empty undo snapshot, and displays **`Wires are already clean.`** instead of `Cleaned wires (N -> N segments).`.

---

## [0.10.25] - 2026-12-31

### Added
- **Unified Chain-Link Inheritance UI (`src/ui/InheritField.vue`, `src/ui/LabelSettingsFields.vue`, `src/ui/Inspector.vue`):**
  - Replaced mixed inheritance patterns (whitish `.inherited` buttons and separate `Inherit` buttons) with a single Shopware-style chain-link wrapper (`InheritField.vue`) across all 9 overridable Inspector fields: `Label Display`, `Label Side`, `Label Position`, `Label Placement`, `Label Size`, `X-Ray`, `X-Ray BG`, `Scale Tag`, and `Activity`.
  - **Auto-unlink UX:** Linked fields display the live global setting directly (softened slightly while linked) with an intact chain icon; clicking any option or stepper immediately unlinks and applies a local override (turning the icon into a cyan broken chain), and clicking the chain toggles inheritance on/off manually.
  - Replaced `TriToggle.vue` with `InheritField.vue` so `Show | Hide`, `Inside | Outside`, and `Minimal | Conduction | Pulse` render as clean, uncluttered button rows.

### Fixed
- **Disappearing In-Use Delete Confirmation (`src/ui/ModuleModal.vue`):** Changed `watch(() => [props.open, props.moduleData?.id, props.mode], ...)` to an array of separate getters `[() => props.open, () => props.moduleData?.id, () => props.mode]` so periodic 250ms stats refreshes no longer create a new array reference that resets `confirmDeleteInUse` and unsaved form edits.
- **ASCII Punctuation Cleanup (`src/*`):** Replaced em-dashes across UI strings, ERC diagnostics, tooltips, and code comments with plain ASCII `-`.

---

## [0.10.24] - 2026-12-31

### Fixed
- **Module Delete Confirmation Flashing Away (`src/ui/ModuleModal.vue`):** Changed the modal reset watcher from `props.moduleData` (new object reference on every 250ms stats tick) to `props.moduleData?.id`, fixing both the disappearing in-use delete confirmation box and form input resets while editing module settings.
- **Settings Gear Icon (`src/ui/Sidebar.vue`):** Restored the crisp `⚙` settings glyph on `My Modules` rows (replacing the sun-like circle+rays SVG) while keeping SVG icons for Edit, View, and Fork.
- **`HIGH` / `LOW` Readability (`src/ui/CanvasNotifications.vue`, `src/ui/Inspector.vue`):** Removed `text-transform: uppercase` from the ERC overlay title so **`clamped to LOW`** displays in mixed case with a highlighted `LOW` signal token, and aligned `Active-LOW` casing in Push Button polarity options.

---

## [0.10.23] - 2026-12-31

### Added
- **Floating Top-Right Canvas Alerts & ERC Overlay (`src/ui/CanvasNotifications.vue`, `src/ui/App.vue`, `src/core/controller/index.js`):**
  - Moved yellow status notifications (previously scrolled at the bottom of the Sidebar) and red ERC error lists (previously scrolled at the bottom of the Inspector) into a persistent floating overlay in the top-right corner of the canvas.
  - Status notifications include a one-click dismiss button (`×`), and the ERC Errors panel can be collapsed/expanded so alerts stay visible even when side panels are scrolled or hidden.
- **Module Usage Counts & Delete Protection (`src/core/controller/ui-snapshot.js`, `src/core/controller/modules.js`, `src/ui/Sidebar.vue`, `src/ui/ModuleModal.vue`, `src/ui/Inspector.vue`):**
  - Tracked exact per-module placement counts (`usageCount` and referencing `usedBy` list) across all user schematics for both `My Modules` and `Standard ICs`, displayed as a compact `×N` badge in the Sidebar (with full breakdown tooltip), in `Inspector.vue`, and in `ModuleModal.vue`.
  - Added an inline confirmation guard before deleting any custom module that is currently placed in the circuit, showing every referencing module and instance count before removal (still undoable via `Ctrl+Z`).

### Changed
- **Consistent `HIGH` / `LOW` Signal Terminology (`src/ui/CanvasNotifications.vue`, `src/ui/Toolbar.vue`, `src/ui/Inspector.vue`):**
  - Updated ERC headers/tooltips from `clamped to 0` to **`Clamped to LOW`** and aligned Push Button polarity labels to **`Pulse HIGH (rests LOW)`** / **`Pulse LOW (rests HIGH / Active-Low)`**.
- **SVG Action Icons in Sidebar (`src/ui/Sidebar.vue`):**
  - Replaced text/unicode `Edit`, `⚙`, `View`, and `Fork` buttons on module rows with crisp vector SVG icons (pencil, gear, eye, and GitHub-style git-fork).

### Fixed
- **7-Segment Display Sidebar Icon (`src/ui/Sidebar.vue`):** Fixed the `SEVEN_SEG` icon geometry (previously rendered a lowercase `a` shape) to a proper separated-bar 7-segment digit (`3`) inside a display bezel.

---

## [0.10.22] - 2026-12-31

### Changed
- **Strict Single-Driver Signal Nets / Diode-Only Wired-AND (`src/core/compiler.js`):**
  - Added per-net `signalDriverCounts` and `inputSourceCounts` ERC checks so multiple `INVERTER`, `ROM`/`RAM` `Q`, emulated outputs, or input sources (`INPUT_SWITCH`, `BUTTON`, `CLOCK`) can no longer be shorted directly onto one wire—combining multiple outputs onto a shared wire now strictly requires **Diodes** feeding a single Inverter stage.
  - Emits distinct ERC messages for shorted input sources (`Multiple input sources (N) share one wire — combine via Diodes.`) vs. shorted signal outputs (`Multiple signal outputs (N) shorted on one wire — combine via Diodes.`), clamping offending nets to `0` while keeping standalone pass-through `PORT` jumpers ERC-clean.
- **Terminology (`src/core/compiler.js`):** Renamed `BJT current hogging` to **`NPN current hogging`** in the multi-base ERC diagnostic.
- **Starter Project Cleanup (`src/core/model.js`):** Updated `createBlankProject()` and `createStarterProject()` to `version: 10` and replaced leftover `size: 'md'` on starter LEDs with native `radius: 1.5`.

---

## [0.10.21] - 2026-12-31

### Fixed
- **Missing `formatWord` Import (`src/core/renderer/draw-outputs.js`):** Added `import { formatWord } from '../memory-format.js'` so `BUS_DISPLAY` renders without throwing a `ReferenceError` after the renderer modularization pass.

---

## [0.10.20] - 2026-12-31

### Changed (Architecture Refactor — Pass B, Behavior-Identical)
- **Modularized Canvas Renderer (`src/core/renderer/*`):**
  - Split the 2,825-line `src/core/renderer.js` into 12 zero-cycle domain modules mirroring the Sidebar primitive taxonomy:
    - `index.js` (`renderCanvas`, `drawSchematicContent`, `drawComponent`, frustum culling & wire batching)
    - `shared.js` (palette constants, net color/info lookup, tri-state resolution, switching pulses, child frustum math)
    - `grid.js` (adaptive power-of-2 grid & active snap dots)
    - `labels.js` (flip-safe upright/visual text, external component labels, 9-anchor inside/outside module labels, pin labels)
    - `draw-dtl.js` (pull-up/GND symbols, free diagonal diode, diode, inverter with screen-space LOD)
    - `draw-inputs.js` (switch, push button, clock wave icon & animated motor-cam X-Ray)
    - `draw-outputs.js` (LED probe, 7-segment display, bus display)
    - `draw-memory.js` (ROM & RAM blocks with live address indicator)
    - `draw-schematic.js` (standalone/nested module ports & text notes)
    - `draw-primitive.js` (shared primitive transform, selection outline, dispatch & terminal pin dots)
    - `draw-module.js` (module box, nested X-Ray, corner scale badge, emulator status & pin labels)
    - `draw-drafts.js` (wire hygiene overlays, bus wire draft & free-diode drag preview)
- **Extracted Focused Vue UI Sub-Components (`src/ui/*`):**
  - From `Toolbar.vue`: extracted **`StepSplitButton.vue`** and **`ToolbarPopovers.vue`** (`Module X-Ray`, `Module Labels`, `Component Labels` teleported popovers).
  - From `Inspector.vue`: extracted **`EngineStatsDock.vue`**, **`LabelSettingsFields.vue`**, and reusable **`TriToggle.vue`** (`Inherit | Show | Hide` / `Inherit | Inside | Outside`).

---

## [0.10.19] - 2026-12-31

### Changed (Architecture Refactor — Pass A, Behavior-Identical)
- **Modularized `SimulatorController` (`src/core/controller/*`):**
  - Split the 3,034-line `src/core/controller.js` into 10 focused domain modules composed cleanly onto `SimulatorController.prototype`:
    - `index.js` (core state, lifecycle, undo/redo, recompile, tool/view settings)
    - `persistence.js` (`localStorage` v10 bundle, settings/simState serialization, JSON import/export)
    - `clipboard.js` (copy/paste/duplicate, cross-tab `localStorage` clipboard, custom module bundling)
    - `selection.js` (selection helpers, move/rotate/flip/nudge/delete, geometry finalization, wire hygiene)
    - `modules.js` (open/create/fork/edit/delete modules, emulator port generation, instance creation)
    - `memory.js` (live ROM/RAM drawer snapshots, access-heat trail decay, word edit, hex import/clear)
    - `simulation.js` (interleaved `_tick()` loop, Run/Pause, Delta/Clock stepping, clock phase & stats)
    - `camera.js` (zoom, reset/fit view, hotkey-override camera focus)
    - `pointer.js` (canvas pointer/wheel handlers, magnetic pin snap, marquee box selection, drag/wire/diode drafts)
    - `keyboard.js` (keyboard shortcuts, momentary push-button hold/release, user switch hotkeys)
    - `ui-snapshot.js` (`getUiSnapshot()`, selection bounds, hotkey-conflict scan)
- **Unified Standard ICs & Emulators (`src/ics/*`):**
  - Merged the 1:1 `src/library/*` and `src/emulators/*` directories into a single shallow category layout under `src/ics/{gates,mux,storage,arithmetic}/*` where each IC file exports both its discrete DTL schematic (`create(lib)`) and behavioral `emulator`.
  - Consolidated `STANDARD_MODULES`, `STANDARD_MODULE_LIST`, `isStandardModule`, `EMULATORS`, and `listEmulators` into `src/ics/index.js`.

---

## [0.10.18] - 2026-12-31

### Added
- **Configurable X-Ray Max Depth & Auto LOD (`src/core/renderer.js`, `src/core/controller.js`, `src/ui/Toolbar.vue`, `src/ui/App.vue`):**
  - Removed the hardcoded 8-level X-Ray cap. X-Ray depth now defaults to **`All`** (unlimited, guarded internally against cycles and capped safely at 64 levels) so deeply nested `1x` modules never turn opaque unexpectedly.
  - Upgraded `View → X-Ray → [Modules | BG]` to **`[Modules | BG | ▾]`** with a teleported **`Module X-Ray`** popover offering **`Max Depth`** (`All`, presets `1–16`, and custom `1–64` stepper) plus an **`Auto LOD`** toggle (`On` by default), persisted in project settings.
- **Hierarchical Frustum Culling, Screen-Space LOD & Wire Batching (`src/core/geometry.js`, `src/core/renderer.js`):**
  - Added exact per-level **frustum culling** across arbitrary nesting depths, rotations (`0°–270°`), flips, and power-of-2 scales—transforming and clipping the active viewport rectangle into each child module's local coordinates to skip all off-screen modules, components, wires, and junction dots.
  - Added **screen-space LOD** (purely driven by rendered pixel size, never nesting depth): tiny zoomed-out modules skip sub-pixel X-Ray internals, sub-pixel pin/junction dots are culled, and tiny diodes/inverters switch to clean simplified silhouettes.
  - Batched non-selected wires by state color (`LOW` / `HIGH` / `ERROR`) per module and added per-frame `getModuleMetrics` memoization to cut canvas draw calls and geometry recomputation dramatically on large CPUs.

---

## [0.10.17] - 2026-12-31

### Added
- **Sticky & Collapsible Engine Stats Dock (`src/ui/Inspector.vue`):**
  - Pinned **`Engine Stats`** to a docked footer at the bottom of the right Inspector so it never scrolls out of view when editing components with long property lists.
  - Added a collapsible toggle header (persisted in `lsim_inspector_state_v1`) that displays a compact live state & speed summary (`STABLE` / `PROPAGATING` / `OSCILLATING` + `Δ/s`) when collapsed.
- **Automatic Netlify Deployment Detection (`vite.config.js`, `src/ui/deploy-env.js`, `src/ui/Inspector.vue`, `src/ui/App.vue`):**
  - Injected build-time `__IS_NETLIFY__` (`process.env.NETLIFY === 'true'`) with a runtime `*.netlify.app` / `*.netlify.live` fallback.
  - Bottom clearance for the Netlify badge is now applied **only** on Netlify deployments (both in the Inspector footer and on the floating zoom bar when the Inspector is hidden), removing wasted bottom padding during local development.

### Fixed
- **Dedicated Hover States for Active Buttons (`src/style.css`, `Toolbar.vue`, `Sidebar.vue`, `Inspector.vue`, `App.vue`):**
  - Fixed CSS specificity clash where `.btn:hover:not(:disabled)` overrode `.btn.active`, `.btn.warn`, `.btn.inherited`, `.palette-item.active`, and `.step-menu-item.selected`, causing active blue buttons (such as `X-Ray` `Modules | BG`) to flash neutral gray on hover.
  - Added dedicated brighter hover states across all active, warning, running, primary, danger, inherited, palette, and tab controls.

---

## [0.10.16] - 2026-12-31

### Added
- **Animated Motor + Cam Clock X-Ray (`src/core/renderer.js`, `src/core/controller.js`, `src/ui/Inspector.vue`, `src/ui/Toolbar.vue`):**
  - `CLOCK` now participates in **`View → X-Ray → [Inputs | BG]`** and per-component **`X-Ray Override` / `X-Ray BG Override`**.
  - When X-Rayed, `CLOCK` reveals a spinning motor with an eccentric cam pressing a DTL push-button switch to `GND` against a `+` pull-up resistor—phase-locked to the real clock half-cycle at `0.5–15 Hz`, spinning continuously with a motion arc at high speeds (`≥ 60 Hz` / `MAX`), and snapping cleanly on manual/step edges (with both horizontal and tall box layouts).

### Fixed
- **Standalone Submodule `PORT` Auto-Detection & Styling (`src/core/compiler.js`, `src/core/controller.js`, `src/core/renderer.js`):**
  - `compiler.js` now detects which standalone `PORT` nets are already driven internally (`ERC_SIGNAL_DRIVER`) and only attaches interactive pull-down test drivers to **input** ports. Clicking an output port diamond no longer shorts the output net to `0`.
  - Removed the misleading yellow/amber warning stroke on grounded standalone ports; ports now consistently display green (`1`) / slate (`0`) with a subtle inner indicator on clickable input ports.

---

## [0.10.15] - 2026-12-31

### Breaking (Storage Schema v10)
- Bumped `localStorage` project key to `lsim_project_v10` (clear old browser session / re-export JSON if migrating from earlier builds).
- Stored `TEXT` note size natively as `textSize` (grid units, default `2`) instead of `fontSize` in pixels, and removed legacy `LED_PROBE` `size` and `arrowStep` fallbacks.

### Added
- **Separate Module Labels & Component Labels (`src/core/controller.js`, `src/core/renderer.js`, `src/ui/Toolbar.vue`, `src/ui/Inspector.vue`):**
  - Split global label controls into **`Labels → [Modules | ▾]`** and **`Labels → [Components | ▾]`** split buttons with teleported popovers (never clipped by the Ribbon scroll strip).
  - **Module Labels:** Custom `Label` now **replaces** the module name on canvas (no brackets). Added global + per-module **Position** (`Auto` + 9-point anchor grid: center, 4 edges, 4 corners), **Placement** (`Inside` | `Outside`), and **Font Size** (`0.5`–`16` grid units). Corner Scale badge automatically shifts to bottom-left when a label sits inside bottom-right.
  - **Component Labels:** Added global + per-component **Visibility**, **Side** (`Top | Bottom | Left | Right`), and **Font Size** (`0.5`–`16` grid units) across `INPUT_SWITCH`, `BUTTON`, `CLOCK`, `LED_PROBE`, `SEVEN_SEG`, `BUS_DISPLAY`, `PORT`, `ROM`, and `RAM`.
- **X-Ray Split-Pairs & Clearer Ribbon Section Hierarchy (`src/ui/Toolbar.vue`):**
  - Grouped `View → X-Ray` into two seamless split-button pairs (**`[Modules | BG]`** and **`[Inputs | BG]`**) separated by a clean gap instead of an inline divider.
  - Strengthened top-level Ribbon section dividers (`.sep`) so primary sections (`X-Ray`, `Labels`, `Display`, `Activity`, `Panels`) stand out clearly from sub-controls.

---

## [0.10.14] - 2026-12-31

### Added
- **Per-Component Display Overrides & Label Placement (`src/core/renderer.js`, `src/core/controller.js`, `src/ui/Inspector.vue`):**
  - Added **`Label Side`** (`Top | Bottom | Left | Right`) on `INPUT_SWITCH`, `BUTTON`, `CLOCK`, `LED_PROBE`, `SEVEN_SEG`, `BUS_DISPLAY`, and `PORT` so stacked vertical columns never overlap labels.
  - Extended **`Inherit | Show | Hide`** overrides across every global visual setting: **`X-Ray`** & **`X-Ray BG`** (modules, switches, push buttons), **`Label`** (all labeled primitives & modules), **`Scale Tag`** (modules), and **`Activity`** (`Inherit | Minimal | Conduction | Pulse` on diodes & inverters).
- **Separate Module & Input X-Ray Background Controls (`src/ui/Toolbar.vue`, `src/core/controller.js`, `src/core/renderer.js`):**
  - Moved X-Ray background toggles into the **`View → X-Ray`** group as two matched pairs: **`Modules` + `Modules BG`** and **`Inputs` + `Inputs BG`**, automatically disabling each BG toggle when its corresponding X-Ray mode is off.
- **Corner Scale Badge (`src/core/renderer.js`, `src/ui/Toolbar.vue`):**
  - Moved non-`1x` module scale tags (`0.5x`, `0.25x`, `2x`, …) out of module title text into a subtle bottom-right corner badge controlled by **`View → Display → Scale`** and per-module **`Scale Tag`** overrides.
- **Full Project Settings & Simulation State Persistence (`src/core/controller.js`, `src/ui/App.vue`):**
  - Project `.lsim.json` exports and `localStorage` autosaves now include **`settings`** (clock frequency, propagation speed, run/pause, step mode, all View & Build settings, active module, camera) and **`simState`** (emulated flip-flop/register states and settled wire/latch states) with full backwards compatibility for older JSON files.

### Changed
- **Square-Wave Clock Icon on Canvas (`src/core/renderer.js`, `src/core/model.js`):** Replaced literal `CLK0` / `CLK1` text inside `CLOCK` blocks with a centered vector square-wave icon and made new clocks label-free by default (optional label supported via Inspector).
- **Compact Default Input Size (`src/core/model.js`):** Reduced default box size for `INPUT_SWITCH`, `BUTTON`, and `CLOCK` from `6 × 4` to **`5 × 3`**.
- **Metric Propagation Speed Units (`src/ui/Toolbar.vue`, `src/ui/Inspector.vue`):** Changed top-right speed pill from `Δ 100k/s` to **`100k Δ/s`** and aligned Engine Stats (`Speed: 100,000 Δ/s`, `Last Settle: 4 Δ`, `Actual Clock: 2 Hz`).

---

## [0.10.13] - 2026-12-31

### Added
- **Unrestricted Power-of-2 Module Scaling (`src/core/geometry.js`, `src/core/renderer.js`, `src/ui/Inspector.vue`, `src/ui/ModuleModal.vue`, `src/ui/Sidebar.vue`):**
  - Extended module `scaleShift` to support both **enlargement** and **miniaturization** (`0.0625x` up to `64x`, `shift -6..+4`) with exact IEEE-754 power-of-2 pin math and live X-Ray magnification.
  - Replaced the fixed 4-button module scale grid and 4-option modal dropdown with a compact power-of-2 **`Scale`** stepper (`−` | `1x` | `+`) + quick `1x` reset.
  - Sidebar module badges now display both miniaturized (`0.5x`, `0.25x`) and enlarged (`2x`, `4x`, `8x`) default placement scales.

### Changed
- **Unified Primitive Scaling & Higher Freedom Ceilings (`src/core/model.js`, `src/core/renderer.js`, `src/ui/Inspector.vue`, `src/core/controller.js`):**
  - Kept both **`Scale`** (now a `0.25x–64x` power-of-2 stepper matching modules) and independent **`Box Size (W × H)`** on **Diode** and **Inverter**, while diagonal free-endpoint diodes use **`Symbol Scale`** (`0.25x–64x`) to size the diode triangle freely along any span.
  - Raised sizing caps across all primitives (`Box Size W × H` up to `512`, `Pin Lead` up to `64`, `Pin Pitch` up to `32`, `LED Radius` up to `64`, `Text Size` up to `64` grid units) and lowered `fitView()` minimum zoom to `0.05` so large enlarged layouts fit cleanly.
  - Removed all remaining `px` and `u` unit suffixes from `Inspector.vue` (`Pin Lead`, `Pin Pitch`, `LED Radius`, `Len`, and `Text Size` now consistently use pure grid units).

---

## [0.10.12] - 2026-12-31

### Added
- **Clickable Propagation Speed (`Δ`) Pill in Header (`src/ui/Toolbar.vue`):** Added a compact `Δ` speed indicator right next to the square-wave clock pill in Row 1 (highlighted in cyan during slow-motion wave speeds `≤ 60 Δ/s`). Clicking either pill opens the `Sim` tab and pulses its corresponding dropdown (`Speed` or `Freq`).

### Changed
- **Cleaner `File` & `View` Ribbon Groups (`src/ui/Toolbar.vue`):**
  - Shortened `File → Project → New Circuit` to **`New`**.
  - Split `View` toggles into **`X-Ray`** (`Modules`, `Inputs`) and **`Display`** (`Module BG`, `Labels`) alongside **`Activity`** and **`Panels`**.
- **Edge-to-Edge Accordion Panes in Sidebar (`src/ui/Sidebar.vue`):** Replaced floating gaps with flush full-width collapsible panes (`border-bottom` hairlines and padded `.section-body`) so sections stay cleanly separated when open and stack neatly like IDE sidebars when collapsed.

---

## [0.10.11] - 2026-12-31

### Added
- **Unified Grid Snap (`src/core/controller.js`, `src/core/renderer.js`, `src/ui/Toolbar.vue`):**
  - Replaced `Arrow Step` with unified **`Grid → Snap`** (`1`, `2`, `4`, `8`, units-only with no `px` labels) governing component placement, mouse dragging, wire routing, `Ctrl+D` duplication, and Arrow-key nudging.
  - Non-destructive delta snapping preserves off-grid existing components; holding **`Alt`** temporarily overrides snap to `1` unit for fine routing.
  - Added **magnetic pin & wire-endpoint snapping** with a live cyan target ring when wiring, placing free-endpoint diodes, or dragging a wire/diode corner.
  - Added subtle canvas snap-grid intersection dots reflecting the active `Grid Snap` interval.
- **Restored Parallel Bus Pitch (`src/core/geometry.js`, `src/core/controller.js`, `src/core/renderer.js`, `src/ui/Toolbar.vue`):**
  - Added **`Pitch`** (`1`, `2`, `4`) alongside **`Width`** in `Build → Wire` so parallel buses route cleanly with non-crossing L-turns at any spacing.
- **`Ctrl+A` Select All & Cross-Tab Copy/Paste (`src/core/controller.js`):**
  - Added `Ctrl+A` to select all components and wires in the active schematic.
  - Persisted clipboard payloads (including referenced custom module definitions) to `localStorage` (`lsim_clipboard_v1`) for seamless copy/paste across both **module tabs** and **separate browser tabs**, automatically centering pastes in the viewport when the cursor is outside the canvas.

### Changed
- **Square-Wave Clock Icon (`src/ui/Toolbar.vue`, `src/ui/Inspector.vue`):** Replaced `CLK` abbreviations in the Step split-button, Step dropdown, and Row 1 clock status pill with a square-wave SVG icon matching the Clock Source palette icon, and renamed `Actual CLK` to `Actual Clock` in Engine Stats.
- **Cleaner Sidebar Categories (`src/core/model.js`, `src/ui/Sidebar.vue`):** Split `Controls & Displays` into **`Inputs`** and **`Outputs`**, and renamed `Module & Notes` to **`Schematic`**.

---

## [0.10.10] - 2026-12-31

### Fixed
- **Step Split-Button Polish (`src/ui/Toolbar.vue`):**
  - Switched the Step button label from monospace `JetBrains Mono` back to the standard UI font (`Inter`) with tabular numbers so it matches `Select`, `Wire`, and `Run`.
  - Locked `.step-main` (`82px`) and `.run-btn` (`74px`) to fixed widths so switching between `1 Δ`, `0.5 CLK`, `1 CLK`, or `Run`/`Pause` never shifts the pinned deck or Ribbon tabs.
  - Replaced `border-left: none` on `.step-caret` with an overlapping `-1px` shared border (`z-index: 2` on active/hover) so the cyan border renders cleanly on all four sides when the Step dropdown is open.
- **Hint Widget & Keycap Vertical Alignment (`index.html`, `src/style.css`, `src/ui/App.vue`):**
  - Loaded `Inter` (weights 400–700) in `index.html` to match `style.css`'s primary font stack consistently across platforms.
  - Balanced `<kbd>` internal vertical padding (`padding: 1px 4px 0`) and adjusted `.hint-text` optical offset (`top: -1px`) so hint labels sit dead-center beside `<kbd>` keycaps and the status badge.
- **Inspector Copy Cleanup (`src/ui/Inspector.vue`):** Shortened the hotkey override notice to `"Overrides built-in shortcut."`.

---

## [0.10.9] - 2026-12-31

### Added
- **Unified Step Split-Button (`src/ui/Toolbar.vue`, `src/core/controller.js`):**
  - Combined `Step Δ` and `Tick CLK` into a single Digital Works–style split button in the pinned left deck with selectable step granularity: **Delta Cycle (`1 Δ`)**, **Half Clock (`0.5 CLK`)**, and **Full Clock (`1 CLK`)** (persisted in `lsim_ui_layout_v1`).
  - Added a quiet clickable **`CLK`** readout pill in Row 1 (shown whenever the active circuit contains a `CLOCK`) that jumps to `Sim` and briefly highlights the clock `Freq` selector on click.
- **Overridden Shortcut Indicators & Click-to-Locate (`src/ui/hotkey-helpers.js`, `src/style.css`, `Toolbar.vue`, `Sidebar.vue`, `Inspector.vue`, `App.vue`):**
  - Tool `<kbd>` badges overridden by a root-module `INPUT_SWITCH` or `BUTTON` hotkey now display an amber strikethrough state matching the `Clean Wires` warning style.
  - Hovering an overridden `<kbd>` shows which switch/button claimed that key; clicking the `<kbd>` directly selects and centers the camera on that element (cycling if multiple share the key).

### Changed
- **Decimal Scale & Clock Notation Everywhere:** Replaced fractional labels (`1/2x`, `1/4x`, `1/8x`) with decimal metric-friendly labels (**`0.5x`**, **`0.25x`**, **`0.125x`**) across `Inspector.vue`, `ModuleModal.vue`, `Sidebar.vue`, and canvas module headers (`renderer.js`), plus **`0.5 CLK`** / **`1 CLK`** in the Step menu.
- **Root-Only Switch & Button Hotkeys (`src/core/controller.js`, `src/ui/Inspector.vue`):** Switch and button keyboard hotkeys now trigger only in the root (`main`) module so reusable submodules cannot hijack global editor shortcuts; the Inspector notes this when editing a switch inside a submodule.

---

## [0.10.8] - 2026-12-31

### Added
- `.gitattributes` enforcing Unix `LF` line endings across all text files.
- **Fullscreen toggle** button (`⛶`) inside the bottom-right floating Zoom/Fit pill (`src/ui/App.vue`).
- **Clickable horizontal scroll nudge buttons (`‹` / `›`)** on overflowing horizontal strips (Ribbon tabs, Ribbon strip, Module tabs, Memory Drawer bar) backed by `scrollBy()` in `src/ui/use-scroll-fade.js`.
- Expanded parallel bus width options from 1-bit up to 32-bit (`1, 2, 3, 4, 5, 6, 7, 8, 10, 12, 16, 24, 32`).

### Changed
- **Ribbon & Pinned Deck Refinements (`src/ui/Toolbar.vue`):**
  - Moved **`Tick CLK`** into the always-pinned left deck beside **`Step Δ`** so all immediate execution/stepping controls stay together across every tab (`Sim` tab now holds clock frequency, propagation speed, and `Reset States`).
  - Separated **`Arrow Step`** into its own **`Move`** group in the **`Build`** tab so it is clearly distinct from parallel **`Wire`** bus width.
  - Simplified **`File → JSON`** button labels to **`Export`** and **`Import`**.
  - Separated switching animation mode into its own **`Activity`** group in the **`View`** tab (replacing the inline `FX` label).
- **Consistent Scroll Edge Gradients (`src/style.css`):** Removed non-clickable pseudo-element arrows so all vertical and horizontal scroll areas share one clean edge-fade style, with real clickable buttons on horizontal strips.
- **Stronger Diode Switch Pulse (`src/core/renderer.js`):** Expanded both standard and diagonal diode switch pulses symmetrically around the diode centroid to match the visual prominence of the transistor pulse ring.
- **Bottom Hints Polish (`src/ui/App.vue`):** Replaced abbreviations (`dup`, `Dbl-click`) with full words (`duplicate`, `Double-click`) and optically aligned text labels with `<kbd>` keycaps.
- **Inspector Bottom Clearance (`src/ui/Inspector.vue`):** Added `64px` bottom padding to the Inspector scroll pane so **Engine Stats** clears floating bottom-right badges (such as Netlify's overlay).

---

## [0.10.7] - 2026-12-31

### Added
- **Sidebar Quick Search (`/`)** — Sticky filter input at the top of the left Sidebar that filters primitives, custom modules, and Standard ICs live by name or category (auto-expanding matching sections, `Esc` clears and returns focus to canvas).
- **Collapsible Sidebar Sections & Category Chips** — Every Sidebar section (`DTL Logic`, `Controls & Displays`, `Memory`, `Module & Notes`, `My Modules`, `Standard ICs`) collapses/expands independently with count badges and persisted state (`lsim_sidebar_state_v1`), plus quick category filter pills (`All | Gates | Mux | Storage | Arith`) inside `Standard ICs`.
- **Mini SVG Schematic Icons in Sidebar** — Replaced text-only primitive and IC badges with crisp 16×16 vector symbols (diode, NPN transistor, switch, push button, clock wave, LED, 7-segment, hex bus, ROM, RAM, port diamond, text, and IC chip icons).
- **Collapsible Context-Aware Hints Overlay (`src/ui/App.vue`)** — Replaced the static bottom `Quick Controls` sidebar box with a slim floating overlay in the bottom-left corner of the canvas (collapsible to a compact `?` pill, persisted in `lsim_ui_layout_v1`) that adapts dynamically to the active tool (`Select`, `Wire`, `Diode`, `Place`, selection state, or submodule/read-only view).

### Changed
- Placed **My Modules** above **Standard ICs** in the left Sidebar so project-specific module variants stay immediately accessible without scrolling past built-in ICs.

---

## [0.10.6] - 2026-12-30

### Changed
- **2-Column Aligned Ribbon Header (`src/ui/Toolbar.vue`):**
  - Separated the header into a fixed-width **Pinned Control Deck** on the left (Brand + version + GitHub + `Undo`/`Redo` on Row 1; `Select`, `Wire`, `Run/Pause`, `Step Δ` on Row 2) and a flush-aligned **Tabbed Ribbon** on the right.
  - Aligned the **`File` | `Build` | `Sim` | `View`** tabs directly above and seamlessly connected to their content strip so tab scope is immediately clear, with zero horizontal tab jitter during simulation.
- **Tool Icons for `Select` and `Wire` (`src/ui/Toolbar.vue`):**
  - Added crisp inline SVG icons: a dashed selection rectangle for **Select** and a diagonal wire segment with endpoint dots for **Wire**.
- **Consistent Keycap (`<kbd>`) Styling Everywhere (`src/style.css`, `Sidebar.vue`, `Inspector.vue`, `Toolbar.vue`, `App.vue`):**
  - Unified all keyboard shortcut badges globally in `src/style.css`, upgrading left Sidebar primitive shortcuts (`1`–`0`, `P`, `T`) and Inspector `Rotate` / `Flip X` / `Flip Y` buttons to matching keycap boxes.

---

## [0.10.5] - 2026-12-30

### Changed
- **Refined Ribbon Layout (`src/ui/Toolbar.vue`, `src/ui/App.vue`):**
  - Reordered Ribbon tabs to standard **`File` | `Build` | `Sim` | `View`** (with `Build` active by default).
  - Moved primary tools (**`Select`**, **`Wire`**, compact **`Undo` / `Redo`** icons, **`Run / Pause`**, **`Step Δ`**) into an always-pinned left dock on Row 2 so they sit immediately in the primary top-left focus zone on every tab.
  - Removed duplicated selection actions (`Rotate`, `Flip X/Y`, `Copy/Paste/Duplicate/Delete`) from the `Build` ribbon—keeping selection transforms cleanly in the **Inspector**, plus an automatic floating selection pill on the canvas only when the Inspector is collapsed.
  - Moved **Zoom (`− 100% + Fit`)** to a compact floating pill in the bottom-right corner of the canvas for one-click access from every tab.
- **Stronger Scroll-Overflow Indicators (`src/style.css`, `src/ui/use-scroll-fade.js`):**
  - Replaced faint `mask-image` fades with high-contrast dark edge overlay gradients (`::before` / `::after`) and subtle `‹` / `›` overflow chevrons on horizontal strips across the Ribbon, Module Tabs, Sidebar, Inspector, and Memory Drawer.
  - Made `useScrollFade()` reactively watch its target element ref so conditionally mounted drawers and collapsible strips always track overflow accurately.

### Fixed
- Fixed vertical optical alignment of `<kbd>` shortcut badges inside Ribbon buttons (`line-height: 1`, flex centering).

---

## [0.10.4] - 2026-12-30

### Added
- `netlify.toml` for zero-config static deployment on Netlify (`npm run build` -> `dist`, `NODE_VERSION = "22"`).
- Minimal SVG favicon (`public/favicon.svg`) and `<link rel="icon">` / meta description in `index.html`.

---

## [0.10.3] - 2026-12-30

### Added
- **Ribbon Tabbed UI (`src/ui/Toolbar.vue`)**:
  - Top bar (`34 px`) featuring `lsim.pl`, version badge, GitHub link, four context tabs (`Build`, `Sim`, `View`, `File`), always-pinned Quick Access controls (`Select`, `Wire`, `Run/Pause`, `Step Δ`, `Undo`, `Redo`), live status pills (`OSCILLATING`, `WAVE`, `ERC`), and a ribbon collapse/expand toggle.
  - Context ribbon strip (`38 px`) cleanly grouping `Build` (bus lanes, arrow step, rotate, flip X/Y, copy/paste/duplicate/delete, clean wires), `Sim` (clock tick, clock Hz, propagation speed, reset states), `View` (X-Ray, Box BG, SW X-Ray, Labels, FX, Zoom + Fit, panel toggles), and `File` (New, Demo, Export, Import).
- **Collapsible Side Panels (`src/ui/App.vue`)**: toggle **Sidebar** and **Inspector** independently from the `View` ribbon or via edge icon buttons on the module tabs bar, automatically resizing the canvas and persisting panel sizes/visibility in `localStorage`.
- `resetSimulationStates()` in `src/core/controller.js` (`Reset States` in `Sim` tab) to cold-reset latches, flip-flops, and runtime memory states without modifying the circuit.

---

## [0.10.2] - 2026-12-30

### Added
- **X/Y Component Flipping** (`flipX`, `flipY`) for all primitives, diagonal diodes, and submodules via **`X`** (Flip X / Horizontal) and **`Y`** (Flip Y / Vertical) hotkeys and Inspector buttons (works both on placement ghosts and selected components).
- In-place screen-space mirroring (`flipComponentInPlace`) so non-centered boxes (`ROM`, `RAM`, `SEVEN_SEG`, `BUS_DISPLAY`, switches, and submodules) mirror cleanly inside their exact existing footprint without shifting across the canvas.
- Upright text and 7-segment rendering (`drawUprightText`) so labels, pin names, bus values, and digits remain readable and properly aligned inside flipped components.
- GitHub repository icon link (`https://github.com/robertrypula/lsim`) in the toolbar header next to the `lsim.pl` version badge.

---

## [0.10.1] - 2026-12-30

### Added
- Included `.gitignore` and `CHANGELOG.md` in the repository root.

### Fixed
- Fixed diode placement bug in `src/core/controller.js` where the `placeDiode` commit block was mistakenly placed inside `_handlePointerMove()` instead of `_handlePointerUp()`, causing newly placed diodes to disappear on click or fail on drag.
- Kept the diode placement ghost visible on pointer-down until the cursor drags to a second grid cell.

---

## [0.10.0] - 2026-12-30

### Added
- Diagonal / free-endpoint `DIODE` placement via click-drag with the Diode tool (`1`), including live diagonal preview and pressing `R` mid-drag to reverse polarity (single-click still places a standard horizontal diode).
- Draggable blue pin handles on selected `DIODE`s to freely stretch or angle either leg on the integer grid.
- Marquee box-selection support for individual diode endpoints (`compEnds`), enabling synchronized Arrow-key nudging and dragging alongside wire endpoints.
- `Swap Polarity` button and live `Len` / `Angle` readouts in the Inspector for free-endpoint diodes.

### Changed
- Pressing `R` on a selected free-endpoint diode rotates it 90° clockwise around its midpoint while preserving its exact integer span and length.
- Updated world pin resolution, module bounds, segment hit-testing, junction splitting, copy/paste/duplicate, and X-Ray rendering to support free-endpoint diodes natively with zero changes to `engine.js` or `compiler.js`.

---

## [0.9.4] - 2026-12-30

### Added
- Independent `Box Size (W × H)` steppers on `INVERTER` and `DIODE` alongside quick `1/4x | 1/2x | 1x | 2x` scale presets (`W` steps by `2` so pins remain on integer grid coordinates).
- Adaptive compact layout on flattened/wide `INVERTER`s (`H < W * 0.85`): base and collector pull-up resistors automatically lay horizontally along the upper lanes and the emitter GND rotates 90° to the right.

### Changed
- Updated `SW X-Ray` on `INPUT_SWITCH` and `BUTTON` to switch to a vertical pull-up only when strictly taller than square (`boxH > boxW`).
- Scaled horizontal and vertical pull-up resistors proportionally to box dimensions so resistor symbols stay well-proportioned across all switch sizes and aspect ratios.
- Preserved `DIODE` triangle proportions inside custom `W × H` boxes, extending only the leads when widened.

---

## [0.9.3] - 2026-12-30

### Added
- `Adder5bit` built-in Standard IC (`src/library/adder-5bit.js` + `src/emulators/adder-5bit.js`).
- Switchable `Display Color` palette (Green, Red, Amber, Cyan, Blue, White) for `LED_PROBE`, `SEVEN_SEG`, and `BUS_DISPLAY`.
- Adaptive horizontal pull-up resistor layout inside wide `SW X-Ray` switches and push buttons for clearer moving-contact clearance.

### Changed
- Increased `Switch Pulse` (`FX`) duration (`320 ms`) and stroke/fill contrast on diodes and transistors.
- Removed dashed separator lines inside `RAM` in favor of a single empty pin slot between `CLK/WE`, `A`, and `D` groups.

### Fixed
- Eliminated sub-grid X-Ray pin drift in `HalfAdder`, `FullAdder`, and `DFlipFlop` by aligning internal child offsets and output ports to multiples of 4/8.

---

## [0.9.2] - 2026-12-30

### Fixed
- Fixed `ReferenceError: showModuleBg is not defined` in `drawPrimitive()` when toggling `SW X-Ray`.

---

## [0.9.1] - 2026-12-30

### Added
- Full sizing controls across primitives:
  - `Box Size (W × H)` and `Pin Lead` (`0u`–`8u`) steppers on `INPUT_SWITCH`, `BUTTON`, and `CLOCK`.
  - Continuous `LED Radius` (`0.5u`–`6u`) stepper on `LED_PROBE`.
  - `Symbol Size` (`1/4x`, `1/2x`, `1x`, `2x`) selector on `DIODE` and `INVERTER`.
- `SW X-Ray` toolbar toggle to render internal pull-up resistor and switch-to-GND schematics inside switches and push buttons.
- `Box BG` toolbar toggle to make X-Rayed submodule backgrounds transparent.

### Changed
- Expanded canvas zoom range from `25%–500%` to `5%–6400%` and recursive X-Ray depth limit to `8`.
- Snapped border-flush module ports cleanly to `0` / `width` / `height` and aligned multi-bit Standard IC port spacing (`8u`) for zero pin collisions from `1x` down to `1/8x`.

### Fixed
- Fixed `FX` prop forwarding in `renderer.js` (`drawSchematicContent` → `drawComponent` → `drawPrimitive` / `drawModuleInstance`) so `Switch Pulse` animates live.

---

## [0.9.0] - 2026-12-30

### Added
- Persistent **Standard ICs** library (`src/library/`) that remains available after clicking **New**, with **View** (read-only live test) and **Fork** (copy into **My Modules**):
  - Gates: `NOT`, `NAND2`, `XOR2`
  - Multiplexers: `MUX1bit`, `MUX5bit`, `MUX8bit`
  - Storage: `DLatch`, `DFlipFlop` (master-slave), `Register5bit`, `Register8bit`
  - Arithmetic: `HalfAdder`, `FullAdder`, `Incrementer5bit`, `Incrementer8bit`, `Adder8bit`
- Fast JS emulators (`src/emulators/`) paired with every Standard IC, toggleable per instance to switch between fast emulation and gate-level discrete DTL X-Ray.
- Compile-time Gauss-Seidel seeding in `src/core/engine.js` to break power-on lockstep symmetry in bistable latches while keeping odd-inverter ring oscillators oscillating.

### Changed
- Renamed `RAM` / `ROM` data pins from `DI` / `DO` to `D` (input) and `Q` (output), aligned `RAM` `D` and `Q` pins row-for-row, and zero-padded pin indices (`D00`, `Q00`, `B00`) when bus width exceeds 10 bits.
- Standardized all JavaScript filenames to `kebab-case` (`engine.js`, `memory-format.js`, `use-scroll-fade.js`, `nand2.js`, etc.) and dropped the `DTL_` emulator ID prefix.
- Derived powered vs. floating nets directly from compile-time `PinRole` ERC masks so `SimEngine` only uses `clampWireLow()`.

### Removed
- Removed obsolete `isPullUp` / `markPullUp()` / `_wireHasPullUp` pull-up flags, unused `visualOnly` / pin `.bit` metadata, and legacy `rom256x5.js` / `regFile32x5.js` emulators.

---

## [0.8.3] - 2026-12-30

### Changed
- Removed outer LED-style halo on conducting transistors in favor of a subtle interior green fill and minimal thin blue conduction cue.
- Aligned conducting `DIODE` visuals and compact perimeter transition pulses with `INVERTER`, renaming the toolbar control from `BJT` to `FX`.

---

## [0.8.2] - 2026-12-30

### Added
- `lsim.pl` clickable header link (`https://lsim.pl`) styled with `Space Grotesk` and a live version badge (`src/version.js`).
- Configurable `BJT` switching visual modes (`Minimal`, `Conduction`, `Switch Pulse`) tracked purely in the UI layer with zero simulation overhead.

### Changed
- Moved `W`, `H`, and `Pin Pitch` labels outside rounded stepper borders in the Inspector.

### Fixed
- Eliminated layout jumping when editing cells in the Memory Drawer using an absolute-positioned auto-selecting input overlay.

---

## [0.8.1] - 2026-12-30

### Changed
- Moved switch and push-button hotkey keycap badges to the left (back) side so vertically stacked inputs do not overlap.
- Extended global `Labels` toggle to hide/show labels on switches, push buttons, LEDs, and bus displays in addition to modules.
- Split **Engine Stats** into one metric per row (`Wires`, `Diodes`, `Inverters`, `ROMs`, `RAMs`, `Emulated ICs`) and formatted propagation speed with SI notation (`Δ/s`).

### Fixed
- Fixed 1-unit vertical misalignment on starter demo `NAND2` (`U1`) caused by `originY` flooring to an odd coordinate at `1x` scale.

---

## [0.8.0] - 2026-12-30

### Added
- Live toolbar Zoom controls (`−`, clickable `100%` reset, `+`, and `Fit` to viewport).
- Separate **New** (blank circuit, undoable) and **Demo** (restore starter circuit) actions.
- Integer `Pin Spacing` stepper (`1u`–`8u`) replacing named spacing presets on `SEVEN_SEG`, `BUS_DISPLAY`, `ROM`, and `RAM`.

### Changed
- Simplified sidebar names to plain `ROM` and `RAM`, locked outputs strictly to the Right, and separated `RAM` left-side pins into `CLK/WE`, `A`, and `D` groups.

### Fixed
- Fixed `INVERTER` interior base lead visibility so all internal transistor lines render crisp white regardless of signal state.

---

## [0.7.0] - 2026-12-30

### Added
- Up to **64-bit** data width on `ROM` and `RAM` backed by dual flat `Uint32Array`s (`memLo` + `memHi`) with zero `BigInt` overhead in `emulate()`.
- **Memory Drawer** upgrades: configurable column count (`1, 2, 4, 8, 16`), independent `Addr` and `Data` display formats (`HEX / DEC / BIN`), visited-address decay trail (`Trail` / `Clear Trail`), and a draggable top resize edge.
- Draggable resize handles for **Sidebar** and **Inspector**, slim scrollbars, and dynamic edge-fade scroll masks (`useScrollFade`).
- Configurable `Pin Side`, `Pin Spacing`, and `Box Size (W × H)` controls on `SEVEN_SEG`, `BUS_DISPLAY`, `ROM`, and `RAM`, with locked `0.56` aspect ratio on `SEVEN_SEG`.
- Matrix-ready `Flush (0u)` lead and size options on `LED_PROBE`, plus configurable lead lengths on switches, buttons, and clocks.

### Changed
- Renamed hex importer to plain **Paste Hex** and tightened `BUS_DISPLAY` auto-sizing around its digits.

### Fixed
- Fixed `INVERTER` emitter-to-GND wire color to render in LOW signal color instead of white.
- Fixed escaped regex/newline literals in `memoryFormat.js`.

---

## [0.6.0] - 2026-12-30

### Added
- Rebranded project to **lsim** (`lsim.pl`, `.lsim.json` exports).
- Ultra-dense **`8 px`** power-of-2 base grid with screen-space hit-testing tolerances.
- Time-budgeted interleaved high-speed clock loop (`Manual` up to `100 kHz` and `MAX` uncapped) with live `Actual CLK` stat.
- Configurable live **`ROM`** and **`RAM`** primitives (rising-edge or level-triggered write) with a docked non-modal bottom **Memory Drawer**.
- New primitives: **`SEVEN_SEG`** (7-pin raw display), **`BUS_DISPLAY`** (`HEX/DEC/BIN` probe), **`BUTTON`** (momentary push button with polarity & hold hotkey), and **`TEXT`** canvas notes.
- Global **`Labels`** toggle and per-instance `Inherit / Show / Hide` overrides for both **X-Ray** and **Title Label**.
- Collinear wire hygiene overlays (amber overlap halos and redundant inline split rings) plus one-click **`Clean Wires`** merging.

---

## [0.5.0] - 2026-12-30

### Added
- Power-of-2 **`16 px`** fine integer grid for tighter parallel bus routing.
- **Parallel Bus Wire Tool** (`1 / 4 / 5 / 8` lanes) with crossing-free nested L-bends (`R` flips corner orientation), emitting standard 1-bit wires.
- **Copy / Paste / Duplicate** (`Ctrl+C`, `Ctrl+V`, `Ctrl+D`) for multi-selections and cross-tab pasting.
- Live cursor `(X, Y)`, component pin coordinates, wire start/end/length, and multi-selection span bounds in the Inspector.

### Changed
- Replaced toolbar numeric spinner inputs with `<select>` dropdowns for `Step`, `Lanes`, `Speed`, and `CLK`.

---

## [0.4.0] - 2026-12-30

### Added
- Marquee box selection, `Shift+Click` multi-selection, and direct wire-endpoint selection for stretching parallel buses together.
- Arrow-key movement of selected components, wires, and wire endpoints with configurable step size.
- Single-key keyboard hotkeys for `INPUT_SWITCH` with on-canvas keycap badges.
- Fractional simulation **`Speed`** presets (`0.5 Δ/s` slow-motion wave stepping up to `100k Δ/s` Turbo) and `WAVE` vs. `OSCILLATING` badges.

### Changed
- Removed `PORT` direction dropdown (ports act as pure directionless electrical terminals).
- Replaced misleading yellow conducting diode fill with a neutral slate body.

### Fixed
- Fixed floating-cathode diode + inverter pull-up bug at compile time (open diode cathode no longer sinks inverter base current).
- Fixed bounding-box padding on empty / corner-port modules so pins never sit on box corners.

---

## [0.2.0] – [0.3.0] - 2026-12-30

### Added
- Dual-pull-up `INVERTER` primitive with integrated European IEC pull-up resistors + `(+)` on base and collector and GND on emitter, eliminating standalone pull-up components.
- Compile-time **Two-Net-Class ERC** enforcing Signal vs. Diode-Base net separation (illegal nets render red and clamp electrically to `0` without blocking modals).
- Auto-discovered behavioral emulator system (`src/emulators/`) with persistent per-instance state and auto-generated module ports.
- Warm-restart wire state seeding across live schematic edits, critical-path settle counter (`Last Settle`), oscillation detection, major grid alignment lines, and clickable standalone `PORT` test drivers in submodule views.

---

## [0.1.0] - 2026-12-30

### Added
- Initial alpha release (`dtl-sim-alpha`): zero-dependency Vanilla JS flat `TypedArray` event-driven DTL simulation core (`DtlEngine`) with double-buffered delta-cycle queues, CSR fanout graph, and $O(1)$ wired-AND `lowCount` resolution.
- Two-pass Global Disjoint-Set (DSU) compiler flattening nested submodules into a single flat netlist.
- Vue 3 UI shell (`Toolbar`, `Sidebar`, `Inspector`, `ModuleModal`) with HTML5 Canvas renderer, `28 px` grid snapping, auto T-junction wire splitting, power-of-2 module scaling (`1x`–`1/8x`), recursive X-Ray internals preview, undo/redo, JSON export/import, `localStorage` persistence, and starter `NAND2` demo.
