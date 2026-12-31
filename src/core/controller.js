import {
    PRIMITIVES,
    isPrimitive,
    getPrimitiveLayout,
    nextId,
    createEmptyModule,
    createBlankProject,
    createStarterProject,
} from './model.js';
import {
    resolveModuleDef,
    getModuleMetrics,
    getComponentWorldPins,
    getComponentWorldBounds,
    isFreeEndpointComp,
    rotateFreeEndpoints,
    promoteToFreeEndpointDiode,
    applyScreenFlipFlags,
    flipComponentInPlace,
    buildBusWireSegments,
    mergeCollinearWires,
    rectsIntersect,
    hitTestComponent,
    pointToSegmentDist,
    splitWiresAtPoint,
    cleanWires,
    wouldCreateCycle,
    clampModuleScaleShift,
} from './geometry.js';
import { compileProject } from './compiler.js';
import { renderCanvas } from './renderer.js';
import { clampDataBits, formatWord, loHiToBigInt, bigIntToLoHi, parseHexDump } from './memory-format.js';
import { STANDARD_MODULES, STANDARD_MODULE_LIST, isStandardModule } from '../library/index.js';
import { EMULATORS } from '../emulators/index.js';

const STORAGE_KEY = 'lsim_project_v10';
const CLIPBOARD_STORAGE_KEY = 'lsim_clipboard_v1';
const FRAME_SIM_BUDGET_MS = 10; // Caps simulation CPU time per frame so 60 FPS UI never freezes

function createEmptySelection() {
    return {
        components: new Set(),
        compEnds: new Set(),
        wires: new Set(),
        wireEnds: new Set(),
    };
}

export class SimulatorController {
    constructor(onUiChange, onCursorChange = null, onMemoryTick = null, onZoomChange = null) {
        this.onUiChange = onUiChange;
        this.onCursorChange = onCursorChange;
        this.onMemoryTick = onMemoryTick;
        this.onZoomChange = onZoomChange;
        this.canvas = null;
        this.ctx = null;

        const loaded = this._loadInitialProjectBundle();
        this.project = loaded.project;
        this.activeModuleId = this.project.rootModuleId;

        // Ultra-dense power-of-2 grid: 8px = 1 unit at 100% zoom (64px = 8 units = 1 gate)
        this.camera = {
            gridSize: 8,
            zoom: 1.0,
            offsetX: 96,
            offsetY: 80,
        };

        this.tool = 'select';
        this.placeModuleId = null;
        this.placeRotation = 0;
        this.placeFlipX = false;
        this.placeFlipY = false;
        this.selection = createEmptySelection();
        this.gridSnap = 2;
        this.busLanes = 1;
        this.busPitch = 1;
        this.snapPreview = null;
        this.wireFlipCorner = false;
        this.showInternals = false;
        this.xrayMaxDepth = 0; // 0 = All (unlimited, guarded safely at 64)
        this.xrayAutoLod = true;
        this.showModuleLabels = true;
        this.moduleLabelPos = 'auto';
        this.moduleLabelPlacement = 'inside';
        this.moduleLabelSize = 1.5;
        this.showCompLabels = true;
        this.compLabelSide = 'top';
        this.compLabelSize = 1.5;
        this.showModuleBg = true;
        this.showSwitchInternals = false;
        this.showInputBg = true;
        this.showScaleTags = true;
        this.transistorFx = 'pulse'; // 'off' | 'conduction' | 'pulse'
        this.transistorTracker = new Map();
        this.statusMessage = '';

        // Docked bottom Memory Drawer target (compId in activeModuleId)
        this.openMemoryCompId = null;
        this._memTickTimer = 0;

        // Momentary pressed BUTTON ids (pointer or keyboard)
        this.pressedButtons = new Set();
        this._pointerPressedButtonId = null;

        this.clipboard = null;
        this._pasteBump = 0;
        this.cursorGrid = { x: 0, y: 0, inside: false };

        // High-speed simulation & interleaved clock state
        this.running = true;
        this.stepMode = 'delta';
        this.simRate = 100000; // Default fast; supports 0.5 Δ/s slow-motion up to MAX
        this._deltaAccum = 0;
        this.clockHz = 2;      // 0 = Manual, >0 = target Hz, -1 = MAX (uncapped!)
        this._clockAccum = 0;
        this._clockVisualAngle = 0;
        this._lastFrameTs = 0;
        this._statsTimer = 0;
        this._deltasSinceStat = 0;
        this._halfEdgesSinceStat = 0;
        this.deltasPerSec = 0;
        this.clockActualHz = 0;

        this.behavioralStates = new Map();
        this.standalonePortStates = new Map();

        if (loaded.settings) {
            this._applyProjectSettings(loaded.settings);
        }
        const restoredWireStates = loaded.simState
            ? this._restoreSimState(loaded.simState)
            : null;

        this.undoStack = [];
        this.redoStack = [];

        this._pointer = {
            mode: null,
            startScreenX: 0,
            startScreenY: 0,
            lastScreenX: 0,
            lastScreenY: 0,
            lastSnapGx: 0,
            lastSnapGy: 0,
            moved: false,
            clickedComp: null,
            beforeSnapshot: null,
            marqueeAdditive: false,
            marqueeBaseSelection: null,
        };
        this.wireDraft = null;
        this.diodeDraft = null;
        this.marquee = null;
        this.ghost = null;
        this._spaceDown = false;
        this._rafId = null;

        this.compilation = null;
        this.recompile({ warmRestart: false, prevWireStateOverride: restoredWireStates });
    }

    mount(canvas) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this._resizeObserver = new ResizeObserver(() => this._resizeCanvas());
        this._resizeObserver.observe(canvas.parentElement);
        this._resizeCanvas();

        this._bindEvents();
        this._lastFrameTs = performance.now();
        this._rafId = requestAnimationFrame((ts) => this._tick(ts));
        this._emitUi();
    }

    unmount() {
        if (this._rafId) cancelAnimationFrame(this._rafId);
        if (this._resizeObserver) this._resizeObserver.disconnect();
        this._unbindEvents();
    }

    _resizeCanvas() {
        if (!this.canvas || !this.canvas.parentElement) return;
        const rect = this.canvas.parentElement.getBoundingClientRect();
        const dpr = window.devicePixelRatio || 1;
        this.canvas.width = Math.max(1, Math.floor(rect.width * dpr));
        this.canvas.height = Math.max(1, Math.floor(rect.height * dpr));
        this.canvas.style.width = `${rect.width}px`;
        this.canvas.style.height = `${rect.height}px`;
    }

    _extractProjectBundle(parsed) {
        if (!parsed || !parsed.modules || !parsed.rootModuleId || !parsed.modules[parsed.rootModuleId]) {
            return null;
        }
        const { settings = null, simState = null, ...projectOnly } = parsed;
        return { project: projectOnly, settings, simState };
    }

    _loadInitialProjectBundle() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (raw) {
                const bundle = this._extractProjectBundle(JSON.parse(raw));
                if (bundle) return bundle;
            }
        } catch {
            // Fallback to starter project
        }
        return { project: createStarterProject(), settings: null, simState: null };
    }

    _buildProjectSettings() {
        return {
            running: !!this.running,
            stepMode: this.stepMode,
            clockHz: this.clockHz,
            simRate: this.simRate,
            gridSnap: this.gridSnap,
            busLanes: this.busLanes,
            busPitch: this.busPitch,
            showInternals: !!this.showInternals,
            xrayMaxDepth: this.xrayMaxDepth,
            xrayAutoLod: !!this.xrayAutoLod,
            showModuleBg: !!this.showModuleBg,
            showSwitchInternals: !!this.showSwitchInternals,
            showInputBg: !!this.showInputBg,
            showModuleLabels: !!this.showModuleLabels,
            moduleLabelPos: this.moduleLabelPos,
            moduleLabelPlacement: this.moduleLabelPlacement,
            moduleLabelSize: this.moduleLabelSize,
            showCompLabels: !!this.showCompLabels,
            compLabelSide: this.compLabelSide,
            compLabelSize: this.compLabelSize,
            showScaleTags: !!this.showScaleTags,
            transistorFx: this.transistorFx,
            activeModuleId: this.activeModuleId,
            camera: {
                zoom: Number(this.camera.zoom.toFixed(4)),
                offsetX: Math.round(this.camera.offsetX),
                offsetY: Math.round(this.camera.offsetY),
            },
        };
    }

    _applyProjectSettings(s) {
        if (!s || typeof s !== 'object') return;
        if (typeof s.running === 'boolean') this.running = s.running;
        if (['delta', 'half-clock', 'full-clock'].includes(s.stepMode)) this.stepMode = s.stepMode;
        if (Number.isFinite(Number(s.clockHz))) {
            this.clockHz = Number(s.clockHz);
            this._clockAccum = 0;
        }
        if (Number.isFinite(Number(s.simRate)) && Number(s.simRate) > 0) {
            this.simRate = Math.max(0.25, Math.min(10000000, Number(s.simRate)));
            this._deltaAccum = 0;
        }
        if (Number.isFinite(Number(s.gridSnap)) && Number(s.gridSnap) >= 1) {
            this.gridSnap = Math.max(1, Math.min(16, Math.round(Number(s.gridSnap))));
        }
        if (Number.isFinite(Number(s.busLanes)) && Number(s.busLanes) >= 1) {
            this.busLanes = Math.max(1, Math.min(32, Math.round(Number(s.busLanes))));
        }
        if ([1, 2, 4].includes(Math.round(Number(s.busPitch)))) {
            this.busPitch = Math.round(Number(s.busPitch));
        }
        if (typeof s.showInternals === 'boolean') this.showInternals = s.showInternals;
        if (Number.isFinite(Number(s.xrayMaxDepth))) {
            this.xrayMaxDepth = Math.max(0, Math.min(64, Math.round(Number(s.xrayMaxDepth))));
        }
        if (typeof s.xrayAutoLod === 'boolean') this.xrayAutoLod = s.xrayAutoLod;
        if (typeof s.showModuleBg === 'boolean') this.showModuleBg = s.showModuleBg;
        if (typeof s.showSwitchInternals === 'boolean') this.showSwitchInternals = s.showSwitchInternals;
        if (typeof s.showInputBg === 'boolean') this.showInputBg = s.showInputBg;
        if (typeof s.showModuleLabels === 'boolean') this.showModuleLabels = s.showModuleLabels;
        const validModPos = ['auto', 'center', 'top', 'bottom', 'left', 'right', 'top-left', 'top-right', 'bottom-left', 'bottom-right'];
        if (validModPos.includes(s.moduleLabelPos)) this.moduleLabelPos = s.moduleLabelPos;
        if (['inside', 'outside'].includes(s.moduleLabelPlacement)) this.moduleLabelPlacement = s.moduleLabelPlacement;
        if (Number.isFinite(Number(s.moduleLabelSize)) && Number(s.moduleLabelSize) > 0) {
            this.moduleLabelSize = Math.max(0.5, Math.min(16, Number(s.moduleLabelSize)));
        }
        if (typeof s.showCompLabels === 'boolean') this.showCompLabels = s.showCompLabels;
        if (['top', 'bottom', 'left', 'right'].includes(s.compLabelSide)) this.compLabelSide = s.compLabelSide;
        if (Number.isFinite(Number(s.compLabelSize)) && Number(s.compLabelSize) > 0) {
            this.compLabelSize = Math.max(0.5, Math.min(16, Number(s.compLabelSize)));
        }
        if (typeof s.showScaleTags === 'boolean') this.showScaleTags = s.showScaleTags;
        if (['off', 'conduction', 'pulse'].includes(s.transistorFx)) this.transistorFx = s.transistorFx;
        if (s.activeModuleId && resolveModuleDef(this.project, s.activeModuleId, STANDARD_MODULES)) {
            this.activeModuleId = s.activeModuleId;
        } else {
            this.activeModuleId = this.project.rootModuleId;
        }
        if (s.camera && typeof s.camera === 'object') {
            if (Number.isFinite(Number(s.camera.zoom))) {
                this.camera.zoom = Math.max(0.05, Math.min(64.0, Number(s.camera.zoom)));
            }
            if (Number.isFinite(Number(s.camera.offsetX))) this.camera.offsetX = Number(s.camera.offsetX);
            if (Number.isFinite(Number(s.camera.offsetY))) this.camera.offsetY = Number(s.camera.offsetY);
        }
    }

    _buildSimState() {
        this._syncClockPropsToModel();
        const behavioralStates = {};
        for (const [key, val] of this.behavioralStates.entries()) {
            if (val && typeof val === 'object') {
                behavioralStates[key] = JSON.parse(JSON.stringify(val));
            }
        }
        const wireMap = this._captureWireStatesByPos();
        const wireStatesByPos = wireMap ? Object.fromEntries(wireMap.entries()) : {};
        return {
            behavioralStates,
            wireStatesByPos,
        };
    }

    _restoreSimState(simState) {
        this.behavioralStates.clear();
        if (!simState || typeof simState !== 'object') return null;
        if (simState.behavioralStates && typeof simState.behavioralStates === 'object') {
            for (const [key, val] of Object.entries(simState.behavioralStates)) {
                if (val && typeof val === 'object') {
                    this.behavioralStates.set(key, JSON.parse(JSON.stringify(val)));
                }
            }
        }
        if (simState.wireStatesByPos && typeof simState.wireStatesByPos === 'object') {
            const map = new Map();
            for (const [k, v] of Object.entries(simState.wireStatesByPos)) {
                if (v === 0 || v === 1) map.set(k, v);
            }
            return map.size > 0 ? map : null;
        }
        return null;
    }

    _buildFullProjectPayload() {
        return {
            ...this.project,
            settings: this._buildProjectSettings(),
            simState: this._buildSimState(),
        };
    }

    _saveProject() {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(this._buildFullProjectPayload()));
        } catch {
            // Ignore quota errors
        }
    }

    getActiveModule() {
        return resolveModuleDef(this.project, this.activeModuleId, STANDARD_MODULES);
    }

    isReadOnlyView() {
        return isStandardModule(this.activeModuleId);
    }

    // --- Screen-space hit tolerance helper (keeps 8px grid effortless to click at any zoom) ---

    _gridTol(pxRadius) {
        return Math.max(0.55, pxRadius / (this.camera.gridSize * this.camera.zoom));
    }

    // --- Selection Helpers ---

    clearSelection() {
        this.selection = createEmptySelection();
    }

    selectAll() {
        const mod = this.getActiveModule();
        if (!mod) return;
        const next = createEmptySelection();
        for (const c of mod.components) next.components.add(c.id);
        for (const w of mod.wires) next.wires.add(w.id);
        this.selection = next;
        this._emitUi();
    }

    _selectionCount() {
        return (
            this.selection.components.size +
            this.selection.compEnds.size +
            this.selection.wires.size +
            this.selection.wireEnds.size
        );
    }

    _cloneSelection(sel) {
        return {
            components: new Set(sel.components),
            compEnds: new Set(sel.compEnds),
            wires: new Set(sel.wires),
            wireEnds: new Set(sel.wireEnds),
        };
    }

    _moveSelectionBy(dx, dy) {
        if (dx === 0 && dy === 0) return false;
        const mod = this.getActiveModule();
        if (!mod || this._selectionCount() === 0) return false;

        for (const comp of mod.components) {
            if (this.selection.components.has(comp.id)) {
                comp.x += dx;
                comp.y += dy;
                if (isFreeEndpointComp(comp)) {
                    comp.x2 += dx;
                    comp.y2 += dy;
                }
            } else if (comp.moduleId === 'DIODE') {
                const end0 = this.selection.compEnds.has(`${comp.id}:0`);
                const end1 = this.selection.compEnds.has(`${comp.id}:1`);
                if (end0 && end1) {
                    comp.x += dx;
                    comp.y += dy;
                    if (isFreeEndpointComp(comp)) {
                        comp.x2 += dx;
                        comp.y2 += dy;
                    }
                } else if (end0) {
                    promoteToFreeEndpointDiode(comp, this.project, STANDARD_MODULES);
                    if (comp.x + dx !== comp.x2 || comp.y + dy !== comp.y2) {
                        comp.x += dx;
                        comp.y += dy;
                    }
                } else if (end1) {
                    promoteToFreeEndpointDiode(comp, this.project, STANDARD_MODULES);
                    if (comp.x2 + dx !== comp.x || comp.y2 + dy !== comp.y) {
                        comp.x2 += dx;
                        comp.y2 += dy;
                    }
                }
            }
        }

        for (const w of mod.wires) {
            if (this.selection.wires.has(w.id)) {
                w.x1 += dx;
                w.y1 += dy;
                w.x2 += dx;
                w.y2 += dy;
            } else {
                if (this.selection.wireEnds.has(`${w.id}:1`)) {
                    w.x1 += dx;
                    w.y1 += dy;
                }
                if (this.selection.wireEnds.has(`${w.id}:2`)) {
                    w.x2 += dx;
                    w.y2 += dy;
                }
            }
        }
        return true;
    }

    _finalizeMovedGeometry() {
        const mod = this.getActiveModule();
        if (!mod) return;

        const pointsToSplit = [];
        for (const comp of mod.components) {
            const hasEnd0 = this.selection.compEnds.has(`${comp.id}:0`);
            const hasEnd1 = this.selection.compEnds.has(`${comp.id}:1`);
            if (this.selection.components.has(comp.id) || hasEnd0 || hasEnd1) {
                for (const p of getComponentWorldPins(comp, this.project, STANDARD_MODULES)) {
                    pointsToSplit.push([p.wx, p.wy]);
                }
            }
        }
        for (const w of mod.wires) {
            if (this.selection.wires.has(w.id)) {
                pointsToSplit.push([w.x1, w.y1], [w.x2, w.y2]);
            } else {
                if (this.selection.wireEnds.has(`${w.id}:1`)) pointsToSplit.push([w.x1, w.y1]);
                if (this.selection.wireEnds.has(`${w.id}:2`)) pointsToSplit.push([w.x2, w.y2]);
            }
        }

        for (const [px, py] of pointsToSplit) {
            mod.wires = splitWiresAtPoint(mod.wires, px, py);
        }
        mod.wires = cleanWires(mod.wires);

        const validWireIds = new Set(mod.wires.map((w) => w.id));
        for (const wid of Array.from(this.selection.wires)) {
            if (!validWireIds.has(wid)) this.selection.wires.delete(wid);
        }
        for (const key of Array.from(this.selection.wireEnds)) {
            const wid = key.slice(0, key.lastIndexOf(':'));
            if (!validWireIds.has(wid)) this.selection.wireEnds.delete(key);
        }
        const validCompIds = new Set(mod.components.map((c) => c.id));
        for (const key of Array.from(this.selection.compEnds)) {
            const cid = key.slice(0, key.lastIndexOf(':'));
            if (!validCompIds.has(cid)) this.selection.compEnds.delete(key);
        }
    }

    // --- Wire Hygiene Cleanup ---

    cleanActiveWires() {
        if (this.isReadOnlyView()) return;
        const mod = this.getActiveModule();
        if (!mod) return;
        const before = mod.wires.length;
        this._pushUndo(this._snapshot());
        mod.wires = mergeCollinearWires(mod.wires, mod.components, this.project, STANDARD_MODULES);
        this.clearSelection();
        this.statusMessage = `Cleaned wires (${before} → ${mod.wires.length} segments).`;
        this.recompile();
    }

    // --- Live ROM / RAM Memory Drawer API ---

    openMemoryDrawer(compId) {
        this.openMemoryCompId = compId;
        this._emitUi();
        this._emitMemorySnapshot();
    }

    closeMemoryDrawer() {
        this.openMemoryCompId = null;
        this._emitUi();
    }

    getMemorySnapshot() {
        if (!this.openMemoryCompId) return null;
        const mod = this.getActiveModule();
        const comp = mod?.components.find((c) => c.id === this.openMemoryCompId);
        if (!comp || (comp.moduleId !== 'ROM' && comp.moduleId !== 'RAM')) return null;

        const rootView = this.compilation?.instanceViews.get('root');
        const state = rootView?.compToBehavioralState?.get(comp.id);
        const addrBits = Number(comp.props?.addrBits) || (comp.moduleId === 'ROM' ? 8 : 5);
        const dataBits = clampDataBits(comp.props?.dataBits ?? 5);
        const size = 1 << addrBits;

        const words = new Array(size);
        const heat = new Array(size);

        if (state?.memLo) {
            for (let i = 0; i < size; i++) {
                words[i] = loHiToBigInt(state.memLo[i], state.memHi[i]);
                heat[i] = state.heat ? state.heat[i] : 0;
            }
        } else {
            const raw = comp.props?.data || [];
            for (let i = 0; i < size; i++) {
                words[i] = raw[i] ?? 0n;
                heat[i] = 0;
            }
        }

        return {
            compId: comp.id,
            kind: comp.moduleId,
            label: comp.props?.label || comp.moduleId,
            addrBits,
            dataBits,
            trigger: comp.props?.trigger || 'rising',
            activeAddr: state ? state.lastAddr : 0,
            words,
            heat,
        };
    }

    _decayOpenMemoryHeat() {
        if (!this.openMemoryCompId || !this.running) return;
        const rootView = this.compilation?.instanceViews.get('root');
        const state = rootView?.compToBehavioralState?.get(this.openMemoryCompId);
        if (!state?.heat) return;
        const heat = state.heat;
        for (let i = 0; i < heat.length; i++) {
            const h = heat[i];
            if (h > 0) {
                const next = Math.floor(h * 0.86);
                heat[i] = next < 6 ? 0 : next;
            }
        }
        if (state.lastAddr >= 0 && state.lastAddr < heat.length) {
            heat[state.lastAddr] = 255;
        }
    }

    clearMemoryTrail(compId) {
        const rootView = this.compilation?.instanceViews.get('root');
        const state = rootView?.compToBehavioralState?.get(compId);
        if (state?.heat) {
            state.heat.fill(0);
            if (state.lastAddr >= 0 && state.lastAddr < state.heat.length) {
                state.heat[state.lastAddr] = 255;
            }
            this._emitMemorySnapshot();
        }
    }

    _emitMemorySnapshot() {
        if (this.onMemoryTick) {
            this.onMemoryTick(this.getMemorySnapshot());
        }
    }

    editMemoryWord(compId, addr, value) {
        const mod = this.getActiveModule();
        const comp = mod?.components.find((c) => c.id === compId);
        if (!comp || (comp.moduleId !== 'ROM' && comp.moduleId !== 'RAM')) return;

        const addrBits = Number(comp.props?.addrBits) || (comp.moduleId === 'ROM' ? 8 : 5);
        const dataBits = clampDataBits(comp.props?.dataBits ?? 5);
        const size = 1 << addrBits;
        if (addr < 0 || addr >= size) return;

        const hexVal = formatWord(value, dataBits, 'hex');
        const { lo, hi } = bigIntToLoHi(value, dataBits);

        if (!Array.isArray(comp.props.data) || comp.props.data.length < size) {
            const zeroHex = formatWord(0n, dataBits, 'hex');
            const nextData = new Array(size).fill(zeroHex);
            const old = comp.props.data || [];
            for (let i = 0; i < Math.min(size, old.length); i++) {
                nextData[i] = formatWord(old[i], dataBits, 'hex');
            }
            comp.props.data = nextData;
        }
        comp.props.data[addr] = hexVal;

        const rootView = this.compilation?.instanceViews.get('root');
        const state = rootView?.compToBehavioralState?.get(comp.id);
        const bIdx = rootView?.compToBehavioralIdx?.get(comp.id);
        if (state?.memLo) {
            state.memLo[addr] = lo;
            state.memHi[addr] = hi;
        }
        if (bIdx !== undefined) {
            this.compilation.engine.triggerBehavioralNode(bIdx);
            if (!this.running) this.compilation.engine.propagate(256);
        }

        this._saveProject();
        this._emitMemorySnapshot();
    }

    importMemoryHex(compId, hexText) {
        const mod = this.getActiveModule();
        const comp = mod?.components.find((c) => c.id === compId);
        if (!comp || (comp.moduleId !== 'ROM' && comp.moduleId !== 'RAM')) return 0;

        const addrBits = Number(comp.props?.addrBits) || (comp.moduleId === 'ROM' ? 8 : 5);
        const dataBits = clampDataBits(comp.props?.dataBits ?? 5);
        const size = 1 << addrBits;

        this._pushUndo(this._snapshot());
        const { data, writtenCount } = parseHexDump(hexText, size, dataBits);
        comp.props.data = data;

        const rootView = this.compilation?.instanceViews.get('root');
        const state = rootView?.compToBehavioralState?.get(comp.id);
        const bIdx = rootView?.compToBehavioralIdx?.get(comp.id);
        if (state?.memLo) {
            for (let i = 0; i < size; i++) {
                const { lo, hi } = bigIntToLoHi(data[i], dataBits);
                state.memLo[i] = lo;
                state.memHi[i] = hi;
            }
        }
        if (bIdx !== undefined) {
            this.compilation.engine.triggerBehavioralNode(bIdx);
            if (!this.running) this.compilation.engine.propagate(256);
        }

        this._saveProject();
        this.statusMessage = `Loaded ${writtenCount} word(s) into ${comp.props?.label || comp.moduleId}.`;
        this._emitUi();
        this._emitMemorySnapshot();
        return writtenCount;
    }

    clearMemory(compId) {
        const mod = this.getActiveModule();
        const comp = mod?.components.find((c) => c.id === compId);
        if (!comp || (comp.moduleId !== 'ROM' && comp.moduleId !== 'RAM')) return;

        const addrBits = Number(comp.props?.addrBits) || (comp.moduleId === 'ROM' ? 8 : 5);
        const dataBits = clampDataBits(comp.props?.dataBits ?? 5);
        const size = 1 << addrBits;
        this._pushUndo(this._snapshot());
        comp.props.data = new Array(size).fill(formatWord(0n, dataBits, 'hex'));

        const rootView = this.compilation?.instanceViews.get('root');
        const state = rootView?.compToBehavioralState?.get(comp.id);
        const bIdx = rootView?.compToBehavioralIdx?.get(comp.id);
        if (state?.memLo) {
            state.memLo.fill(0);
            state.memHi.fill(0);
        }
        if (bIdx !== undefined) {
            this.compilation.engine.triggerBehavioralNode(bIdx);
            if (!this.running) this.compilation.engine.propagate(256);
        }

        this._saveProject();
        this._emitMemorySnapshot();
    }

    // --- Copy / Paste / Duplicate ---

    _snapVal(val, snap = this.gridSnap) {
        const s = Math.max(1, snap | 0);
        return Math.round(val / s) * s;
    }

    _collectReferencedCustomModules(comps, collected = {}) {
        for (const c of comps) {
            const mid = c.moduleId;
            if (isPrimitive(mid) || isStandardModule(mid)) continue;
            if (collected[mid]) continue;
            const def = this.project.modules[mid];
            if (!def || mid === this.project.rootModuleId) continue;
            collected[mid] = JSON.parse(JSON.stringify(def));
            this._collectReferencedCustomModules(def.components || [], collected);
        }
        return collected;
    }

    _readSharedClipboard() {
        try {
            const raw = localStorage.getItem(CLIPBOARD_STORAGE_KEY);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (parsed && Array.isArray(parsed.components) && Array.isArray(parsed.wires)) {
                    if (!this.clipboard || parsed.copiedAt !== this.clipboard.copiedAt) {
                        this.clipboard = parsed;
                        this._pasteBump = 0;
                    }
                    return parsed;
                }
            }
        } catch {
            // Ignore storage access errors
        }
        return this.clipboard;
    }

    copySelection({ persistShared = true } = {}) {
        const mod = this.getActiveModule();
        if (!mod) return false;
        const comps = mod.components.filter((c) => this.selection.components.has(c.id));
        const wires = mod.wires.filter((w) => this.selection.wires.has(w.id));
        if (comps.length === 0 && wires.length === 0) return false;

        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        for (const c of comps) {
            const b = getComponentWorldBounds(c, this.project, STANDARD_MODULES);
            minX = Math.min(minX, b.minX, c.x);
            minY = Math.min(minY, b.minY, c.y);
            maxX = Math.max(maxX, b.maxX, c.x);
            maxY = Math.max(maxY, b.maxY, c.y);
            if (isFreeEndpointComp(c)) {
                minX = Math.min(minX, c.x2);
                minY = Math.min(minY, c.y2);
                maxX = Math.max(maxX, c.x2);
                maxY = Math.max(maxY, c.y2);
            }
        }
        for (const w of wires) {
            minX = Math.min(minX, w.x1, w.x2);
            minY = Math.min(minY, w.y1, w.y2);
            maxX = Math.max(maxX, w.x1, w.x2);
            maxY = Math.max(maxY, w.y1, w.y2);
        }

        const payload = {
            version: 1,
            copiedAt: Date.now() + Math.random(),
            sourceModuleId: this.activeModuleId,
            originX: Math.round(minX),
            originY: Math.round(minY),
            centerX: Math.round((minX + maxX) / 2),
            centerY: Math.round((minY + maxY) / 2),
            components: JSON.parse(JSON.stringify(comps)),
            wires: JSON.parse(JSON.stringify(wires)),
            moduleDefs: this._collectReferencedCustomModules(comps),
        };

        this.clipboard = payload;
        this._pasteBump = 0;
        if (persistShared) {
            try {
                localStorage.setItem(CLIPBOARD_STORAGE_KEY, JSON.stringify(payload));
            } catch {
                // Ignore storage quota errors
            }
            this.statusMessage = `Copied ${comps.length} component(s) and ${wires.length} wire(s).`;
            this._emitUi();
        }
        return true;
    }

    pasteClipboard({ dxOverride = null, dyOverride = null, useInternalClipboard = false } = {}) {
        if (this.isReadOnlyView()) return false;
        const clip = useInternalClipboard ? this.clipboard : this._readSharedClipboard();
        if (!clip) return false;
        const mod = this.getActiveModule();
        if (!mod) return false;

        // Import any referenced custom module definitions missing in this project (cross-browser-tab paste)
        if (clip.moduleDefs && typeof clip.moduleDefs === 'object') {
            for (const [mid, def] of Object.entries(clip.moduleDefs)) {
                if (!this.project.modules[mid] && !isStandardModule(mid) && mid !== this.project.rootModuleId) {
                    this.project.modules[mid] = JSON.parse(JSON.stringify(def));
                }
            }
        }

        const allowedComps = clip.components.filter((c) => {
            if (isPrimitive(c.moduleId)) return true;
            if (!resolveModuleDef(this.project, c.moduleId, STANDARD_MODULES)) return false;
            return !wouldCreateCycle(this.project, this.activeModuleId, c.moduleId, STANDARD_MODULES);
        });
        const wires = clip.wires || [];
        if (allowedComps.length === 0 && wires.length === 0) return false;

        const bumpStep = Math.max(2, this.gridSnap);
        let dx;
        let dy;
        if (dxOverride !== null && dyOverride !== null) {
            dx = dxOverride;
            dy = dyOverride;
        } else if (this.cursorGrid.inside) {
            const targetX = this._snapVal(this.cursorGrid.x, this.gridSnap);
            const targetY = this._snapVal(this.cursorGrid.y, this.gridSnap);
            dx = targetX - clip.originX + this._pasteBump * bumpStep;
            dy = targetY - clip.originY + this._pasteBump * bumpStep;
            this._pasteBump++;
        } else if (this.canvas) {
            const rect = this.canvas.getBoundingClientRect();
            const scale = this.camera.gridSize * this.camera.zoom;
            const viewCenterX = (rect.width / 2 - this.camera.offsetX) / scale;
            const viewCenterY = (rect.height / 2 - this.camera.offsetY) / scale;
            const srcCenterX = clip.centerX ?? clip.originX;
            const srcCenterY = clip.centerY ?? clip.originY;
            dx = this._snapVal(viewCenterX - srcCenterX, this.gridSnap) + this._pasteBump * bumpStep;
            dy = this._snapVal(viewCenterY - srcCenterY, this.gridSnap) + this._pasteBump * bumpStep;
            this._pasteBump++;
        } else {
            this._pasteBump++;
            dx = this._pasteBump * bumpStep;
            dy = this._pasteBump * bumpStep;
        }

        this._pushUndo(this._snapshot());
        const nextSel = createEmptySelection();

        for (const rawComp of allowedComps) {
            const clone = JSON.parse(JSON.stringify(rawComp));
            clone.id = nextId(isPrimitive(clone.moduleId) ? 'c' : 'm');
            clone.x += dx;
            clone.y += dy;
            if (isFreeEndpointComp(clone)) {
                clone.x2 += dx;
                clone.y2 += dy;
            }
            if (clone.moduleId === 'PORT' && clone.props) {
                clone.props.portId = nextId('port');
            }
            mod.components.push(clone);
            nextSel.components.add(clone.id);
        }

        for (const rawWire of wires) {
            const clone = {
                id: nextId('w'),
                x1: rawWire.x1 + dx,
                y1: rawWire.y1 + dy,
                x2: rawWire.x2 + dx,
                y2: rawWire.y2 + dy,
            };
            mod.wires.push(clone);
            nextSel.wires.add(clone.id);
        }

        this.selection = nextSel;
        this._finalizeMovedGeometry();
        this.statusMessage = '';
        this.recompile();
        return true;
    }

    duplicateSelection() {
        if (this.isReadOnlyView()) return false;
        const mod = this.getActiveModule();
        if (!mod) return false;
        const comps = mod.components.filter((c) => this.selection.components.has(c.id));
        const wires = mod.wires.filter((w) => this.selection.wires.has(w.id));
        if (comps.length === 0 && wires.length === 0) return false;

        const prevClipboard = this.clipboard;
        this.copySelection({ persistShared: false });
        const verticalOnly = comps.length === 0 && wires.length > 0 && wires.every((w) => w.x1 === w.x2);
        const dx = verticalOnly ? this.gridSnap : 0;
        const dy = verticalOnly ? 0 : this.gridSnap;
        const ok = this.pasteClipboard({ dxOverride: dx, dyOverride: dy, useInternalClipboard: true });
        this.clipboard = prevClipboard;
        return ok;
    }

    // --- Compilation (with warm-restart latch preservation) ---

    _captureWireStatesByPos() {
        if (!this.compilation?.engine?.wireState) return null;
        const map = new Map();
        const wireState = this.compilation.engine.wireState;
        for (const [path, view] of this.compilation.instanceViews) {
            for (const [ptKey, wid] of view.pointToEngineId) {
                if (wid >= 0 && wid < wireState.length) {
                    map.set(`${path}|${ptKey}`, wireState[wid]);
                }
            }
        }
        return map;
    }

    recompile({ warmRestart = true, prevWireStateOverride = null } = {}) {
        this._releaseAllButtons();
        const prevWireStateByPos = prevWireStateOverride || (warmRestart ? this._captureWireStatesByPos() : null);
        this.compilation = compileProject(this.project, this.activeModuleId, {
            behavioralStates: this.behavioralStates,
            portTestStates: this.standalonePortStates,
            prevWireStateByPos,
        });

        if (this.standalonePortStates.size > 0 && this.compilation?.standaloneInputPorts) {
            for (const pid of this.standalonePortStates.keys()) {
                if (!this.compilation.standaloneInputPorts.has(pid)) {
                    this.standalonePortStates.delete(pid);
                }
            }
        }

        // Close memory drawer if its component was deleted
        if (this.openMemoryCompId) {
            const exists = this.getActiveModule()?.components.some((c) => c.id === this.openMemoryCompId);
            if (!exists) this.openMemoryCompId = null;
        }

        this._saveProject();
        this._emitUi();
        this._emitMemorySnapshot();
    }

    // --- Undo / Redo ---

    _snapshot() {
        return JSON.stringify(this.project);
    }

    _pushUndo(snap) {
        this.undoStack.push(snap);
        if (this.undoStack.length > 60) this.undoStack.shift();
        this.redoStack.length = 0;
    }

    undo() {
        if (this.undoStack.length === 0) return;
        this.redoStack.push(this._snapshot());
        this.project = JSON.parse(this.undoStack.pop());
        if (!this.project.modules[this.activeModuleId]) {
            this.activeModuleId = this.project.rootModuleId;
        }
        this.clearSelection();
        this.recompile();
    }

    redo() {
        if (this.redoStack.length === 0) return;
        this.undoStack.push(this._snapshot());
        this.project = JSON.parse(this.redoStack.pop());
        if (!this.project.modules[this.activeModuleId]) {
            this.activeModuleId = this.project.rootModuleId;
        }
        this.clearSelection();
        this.recompile();
    }

    // --- Public UI Actions ---

    setTool(tool, moduleId = null) {
        this.statusMessage = '';
        if (tool === 'place' && moduleId && !isPrimitive(moduleId)) {
            if (wouldCreateCycle(this.project, this.activeModuleId, moduleId, STANDARD_MODULES)) {
                this.statusMessage = 'Blocked: placing that module here would create a circular reference.';
                this._emitUi();
                return;
            }
        }
        this.tool = tool;
        this.placeModuleId = tool === 'place' ? moduleId : null;
        this.wireDraft = null;
        this.diodeDraft = null;
        this.marquee = null;
        this.ghost = null;
        this._emitUi();
    }

    setBusLanes(val) {
        const n = Math.max(1, Math.min(32, Math.round(Number(val) || 1)));
        this.busLanes = n;
        if (this.tool !== 'wire') {
            this.tool = 'wire';
            this.placeModuleId = null;
            this.ghost = null;
        }
        this._saveProject();
        this._emitUi();
    }

    setBusPitch(val) {
        const n = Math.round(Number(val) || 1);
        this.busPitch = [1, 2, 4].includes(n) ? n : 1;
        this._saveProject();
        this._emitUi();
    }

    openModule(moduleId) {
        if (!resolveModuleDef(this.project, moduleId, STANDARD_MODULES)) return;
        this.activeModuleId = moduleId;
        this.clearSelection();
        this.openMemoryCompId = null;
        this.wireDraft = null;
        this.diodeDraft = null;
        this.marquee = null;
        this.ghost = null;
        this.snapPreview = null;
        this._pasteBump = 0;
        this.statusMessage = '';
        this.standalonePortStates.clear();
        this.transistorTracker.clear();
        if (this.tool === 'place' && this.placeModuleId && !isPrimitive(this.placeModuleId)) {
            if (wouldCreateCycle(this.project, moduleId, this.placeModuleId, STANDARD_MODULES)) {
                this.tool = 'select';
                this.placeModuleId = null;
            }
        }
        this.recompile({ warmRestart: false });
    }

    forkStandardModule(stdModuleId) {
        const src = STANDARD_MODULES[stdModuleId];
        if (!src) return null;
        this._pushUndo(this._snapshot());
        const cloned = JSON.parse(JSON.stringify(src));
        cloned.id = nextId('mod');
        cloned.isStandard = false;
        cloned.name = `${src.name}_Custom`;
        this.project.modules[cloned.id] = cloned;
        this.activeModuleId = cloned.id;
        this.clearSelection();
        this.statusMessage = `Forked ${src.name} into My Modules as ${cloned.name}.`;
        this.recompile({ warmRestart: false });
        return cloned.id;
    }

    createModule(name, defaultScaleShift = 0, emulatorId = '', autoPorts = true) {
        this._pushUndo(this._snapshot());
        const mod = createEmptyModule(name.trim() || 'MODULE', { defaultScaleShift: clampModuleScaleShift(defaultScaleShift), emulatorId });
        if (autoPorts && emulatorId && EMULATORS[emulatorId]) {
            this._populateEmulatorPorts(mod, EMULATORS[emulatorId]);
        }
        this.project.modules[mod.id] = mod;
        this.activeModuleId = mod.id;
        this.clearSelection();
        this.openMemoryCompId = null;
        this.recompile({ warmRestart: false });
        return mod.id;
    }

    generateEmulatorPorts(moduleId) {
        const mod = this.project.modules[moduleId];
        if (!mod || !mod.emulatorId || !EMULATORS[mod.emulatorId]) return;
        this._pushUndo(this._snapshot());
        this._populateEmulatorPorts(mod, EMULATORS[mod.emulatorId]);
        this.recompile();
    }

    _populateEmulatorPorts(mod, emu) {
        const existingLabels = new Set(
            mod.components
                .filter((c) => c.moduleId === 'PORT')
                .map((c) => c.props?.label)
        );
        // 4-unit spacing at 1x packs to 2-unit at 1/2x and 1-unit (8px) bus pitch at 1/4x
        const width = 24;
        let inY = 4;
        for (const label of emu.inPorts) {
            if (!existingLabels.has(label)) {
                mod.components.push({
                    id: nextId('c'),
                    moduleId: 'PORT',
                    x: 0,
                    y: inY,
                    rotation: 0,
                    props: { portId: nextId('port'), label },
                });
            }
            inY += 4;
        }
        let outY = 4;
        for (const label of emu.outPorts) {
            if (!existingLabels.has(label)) {
                mod.components.push({
                    id: nextId('c'),
                    moduleId: 'PORT',
                    x: width,
                    y: outY,
                    rotation: 0,
                    props: { portId: nextId('port'), label },
                });
            }
            outY += 4;
        }
    }

    updateModuleMeta(moduleId, { name, defaultScaleShift, emulatorId }) {
        const mod = this.project.modules[moduleId];
        if (!mod) return;
        this._pushUndo(this._snapshot());
        if (name !== undefined && name.trim()) mod.name = name.trim();
        if (defaultScaleShift !== undefined) mod.defaultScaleShift = clampModuleScaleShift(defaultScaleShift);
        if (emulatorId !== undefined) mod.emulatorId = emulatorId;
        this.recompile();
    }

    deleteModule(moduleId) {
        if (moduleId === this.project.rootModuleId) return;
        this._pushUndo(this._snapshot());
        delete this.project.modules[moduleId];
        for (const mod of Object.values(this.project.modules)) {
            mod.components = mod.components.filter((c) => c.moduleId !== moduleId);
        }
        if (this.activeModuleId === moduleId) {
            this.activeModuleId = this.project.rootModuleId;
        }
        this.clearSelection();
        this.recompile({ warmRestart: false });
    }

    updateSelectedComponent(patch) {
        if (this.isReadOnlyView()) return;
        if (this.selection.components.size !== 1) return;
        const [compId] = this.selection.components;
        const mod = this.getActiveModule();
        const comp = mod.components.find((c) => c.id === compId);
        if (!comp) return;

        this._pushUndo(this._snapshot());
        if (patch.rotation !== undefined) comp.rotation = patch.rotation & 3;
        if (patch.flipX !== undefined) comp.flipX = !!patch.flipX;
        if (patch.flipY !== undefined) comp.flipY = !!patch.flipY;
        if (patch.scaleShift !== undefined) comp.scaleShift = clampModuleScaleShift(patch.scaleShift);
        if (patch.useEmulation !== undefined) comp.useEmulation = !!patch.useEmulation;
        if (patch.xrayMode !== undefined) comp.xrayMode = patch.xrayMode;
        if (patch.bgMode !== undefined) comp.bgMode = patch.bgMode;
        if (patch.labelMode !== undefined) comp.labelMode = patch.labelMode;
        if (patch.labelPos !== undefined) comp.labelPos = patch.labelPos;
        if (patch.labelPlacement !== undefined) comp.labelPlacement = patch.labelPlacement;
        if (patch.labelSide !== undefined) comp.labelSide = patch.labelSide;
        if (patch.labelSize !== undefined) {
            if (patch.labelSize === null || patch.labelSize === 'inherit') {
                comp.labelSize = null;
            } else {
                const n = Number(patch.labelSize);
                if (Number.isFinite(n) && n > 0) comp.labelSize = Math.max(0.5, Math.min(16, n));
            }
        }
        if (patch.scaleTagMode !== undefined) comp.scaleTagMode = patch.scaleTagMode;
        if (patch.fxMode !== undefined) comp.fxMode = patch.fxMode;
        if (patch.props) {
            const nextProps = { ...(comp.props || {}), ...patch.props };
            if (typeof nextProps.hotkey === 'string') {
                nextProps.hotkey = nextProps.hotkey.trim().slice(-1).toLowerCase();
            }
            // Resize persisted ROM/RAM array cleanly if addrBits or dataBits changed (1..64 bits)
            if (comp.moduleId === 'ROM' || comp.moduleId === 'RAM') {
                const aBits = Math.max(1, Math.min(10, Number(nextProps.addrBits) || 8));
                const dBits = clampDataBits(nextProps.dataBits ?? 5);
                nextProps.addrBits = aBits;
                nextProps.dataBits = dBits;
                const size = 1 << aBits;
                const zeroHex = formatWord(0n, dBits, 'hex');
                const oldData = Array.isArray(nextProps.data) ? nextProps.data : [];
                const resized = new Array(size).fill(zeroHex);
                for (let i = 0; i < Math.min(size, oldData.length); i++) {
                    resized[i] = formatWord(oldData[i], dBits, 'hex');
                }
                nextProps.data = resized;
            }
            comp.props = nextProps;
        }
        this.recompile();
    }

    rotateAction() {
        if (this.isReadOnlyView()) return;
        if (this._pointer.mode === 'placeDiode' && this.diodeDraft) {
            this.diodeDraft.reversed = !this.diodeDraft.reversed;
            return;
        }
        if (this.tool === 'wire' && !this.isReadOnlyView()) {
            this.wireFlipCorner = !this.wireFlipCorner;
            if (this.wireDraft) this.wireDraft.flipCorner = this.wireFlipCorner;
            return;
        }
        if (this.tool === 'place') {
            this.placeRotation = (this.placeRotation + 1) & 3;
            if (this.ghost) this.ghost.rotation = this.placeRotation;
            return;
        }
        if (this.selection.components.size > 0) {
            const mod = this.getActiveModule();
            this._pushUndo(this._snapshot());
            for (const comp of mod.components) {
                if (!this.selection.components.has(comp.id)) continue;
                if (isFreeEndpointComp(comp)) {
                    const rot = rotateFreeEndpoints(comp.x, comp.y, comp.x2, comp.y2);
                    comp.x = rot.x;
                    comp.y = rot.y;
                    comp.x2 = rot.x2;
                    comp.y2 = rot.y2;
                } else {
                    comp.rotation = (comp.rotation + 1) & 3;
                }
            }
            this._finalizeMovedGeometry();
            this.recompile();
        }
    }

    flipAction(axis) {
        if (this.isReadOnlyView()) return;
        if (axis !== 'x' && axis !== 'y') return;

        if (this._pointer.mode === 'placeDiode' && this.diodeDraft) {
            this.diodeDraft.reversed = !this.diodeDraft.reversed;
            return;
        }
        if (this.tool === 'place') {
            const next = applyScreenFlipFlags(this.placeRotation, this.placeFlipX, this.placeFlipY, axis);
            this.placeFlipX = next.flipX;
            this.placeFlipY = next.flipY;
            if (this.ghost) {
                this.ghost.flipX = this.placeFlipX;
                this.ghost.flipY = this.placeFlipY;
            }
            return;
        }
        if (this.selection.components.size > 0) {
            const mod = this.getActiveModule();
            this._pushUndo(this._snapshot());
            for (const comp of mod.components) {
                if (!this.selection.components.has(comp.id)) continue;
                flipComponentInPlace(comp, axis, this.project, STANDARD_MODULES);
            }
            this._finalizeMovedGeometry();
            this.recompile();
        }
    }

    reverseSelectedDiode() {
        if (this.isReadOnlyView()) return;
        if (this.selection.components.size === 0) return;
        const mod = this.getActiveModule();
        let changed = false;
        const snap = this._snapshot();
        for (const comp of mod.components) {
            if (!this.selection.components.has(comp.id) || comp.moduleId !== 'DIODE') continue;
            if (isFreeEndpointComp(comp)) {
                const tx = comp.x;
                const ty = comp.y;
                comp.x = comp.x2;
                comp.y = comp.y2;
                comp.x2 = tx;
                comp.y2 = ty;
            } else {
                comp.rotation = (comp.rotation + 2) & 3;
            }
            changed = true;
        }
        if (changed) {
            this._pushUndo(snap);
            this.recompile();
        }
    }

    deleteSelection() {
        if (this.isReadOnlyView()) return;
        if (this._selectionCount() === 0) return;
        const mod = this.getActiveModule();
        this._pushUndo(this._snapshot());

        const compIdsToRemove = new Set(this.selection.components);
        for (const key of this.selection.compEnds) {
            compIdsToRemove.add(key.slice(0, key.lastIndexOf(':')));
        }
        if (compIdsToRemove.size > 0) {
            mod.components = mod.components.filter((c) => !compIdsToRemove.has(c.id));
        }

        const wireIdsToRemove = new Set(this.selection.wires);
        for (const key of this.selection.wireEnds) {
            wireIdsToRemove.add(key.slice(0, key.lastIndexOf(':')));
        }
        if (wireIdsToRemove.size > 0) {
            mod.wires = mod.wires.filter((w) => !wireIdsToRemove.has(w.id));
        }

        this.clearSelection();
        this.recompile();
    }

    nudgeSelection(dx, dy) {
        if (this.isReadOnlyView()) return;
        if (this._selectionCount() === 0) return;
        this._pushUndo(this._snapshot());
        this._moveSelectionBy(dx, dy);
        this._finalizeMovedGeometry();
        this.recompile();
    }

    toggleRun() {
        this.running = !this.running;
        this._saveProject();
        this._emitUi();
    }

    setStepMode(mode) {
        if (!['delta', 'half-clock', 'full-clock'].includes(mode)) return;
        this.stepMode = mode;
        this._saveProject();
        this._emitUi();
    }

    stepDelta() {
        this.running = false;
        this.compilation.engine.propagate(1);
        this._saveProject();
        this._emitUi();
        this._emitMemorySnapshot();
    }

    _toggleClocksFast() {
        const engine = this.compilation.engine;
        const clocks = this.compilation.clocks;
        for (let i = 0; i < clocks.length; i++) {
            const clk = clocks[i];
            clk.closed = !clk.closed;
            engine.setExternalDriver(clk.extId, clk.closed);
        }
        this._halfEdgesSinceStat++;
    }

    _syncClockPropsToModel() {
        const rootMod = this.getActiveModule();
        if (!rootMod || !this.compilation?.clocks?.length) return;
        for (const clk of this.compilation.clocks) {
            if (clk.instancePath === 'root') {
                const comp = rootMod.components.find((c) => c.id === clk.compId);
                if (comp) comp.props = { ...(comp.props || {}), closed: clk.closed };
            }
        }
    }

    stepHalfClock() {
        if (!this.compilation?.clocks?.length) return;
        const slowManualWave = this.clockHz === 0 && this.running && this.simRate <= 60;
        if (!slowManualWave) {
            this.running = false;
        }
        this._toggleClocksFast();
        this._syncClockPropsToModel();
        if (!slowManualWave) {
            this.compilation.engine.propagate(256);
        }
        this._saveProject();
        this._emitUi();
        this._emitMemorySnapshot();
    }

    stepFullClock() {
        if (!this.compilation?.clocks?.length) return;
        this.running = false;
        this._toggleClocksFast();
        this.compilation.engine.propagate(256);
        this._toggleClocksFast();
        this.compilation.engine.propagate(256);
        this._syncClockPropsToModel();
        this._saveProject();
        this._emitUi();
        this._emitMemorySnapshot();
    }

    tickClocks() {
        this.stepHalfClock();
    }

    focusHotkeyOverride(key) {
        if (this.activeModuleId !== this.project.rootModuleId) return;
        const k = String(key || '').toLowerCase();
        if (k.length !== 1) return;
        const mod = this.getActiveModule();
        if (!mod) return;
        const matches = mod.components.filter(
            (c) =>
                (c.moduleId === 'INPUT_SWITCH' || c.moduleId === 'BUTTON') &&
                c.props?.hotkey &&
                c.props.hotkey.toLowerCase() === k
        );
        if (matches.length === 0) return;

        let idx = 0;
        if (this.selection.components.size === 1) {
            const [curId] = this.selection.components;
            const foundIdx = matches.findIndex((c) => c.id === curId);
            if (foundIdx >= 0) idx = (foundIdx + 1) % matches.length;
        }
        const target = matches[idx];

        this.tool = 'select';
        this.placeModuleId = null;
        this.ghost = null;
        this.wireDraft = null;
        this.clearSelection();
        this.selection.components.add(target.id);

        if (this.canvas) {
            const b = getComponentWorldBounds(target, this.project, STANDARD_MODULES);
            const rect = this.canvas.getBoundingClientRect();
            const nextZoom = Math.max(0.8, this.camera.zoom);
            this.camera.zoom = nextZoom;
            const cx = ((b.minX + b.maxX) / 2) * this.camera.gridSize * nextZoom;
            const cy = ((b.minY + b.maxY) / 2) * this.camera.gridSize * nextZoom;
            this.camera.offsetX = rect.width / 2 - cx;
            this.camera.offsetY = rect.height / 2 - cy;
            this._emitZoom();
        }
        this._emitUi();
    }

    setSimRate(val) {
        const n = Number(val);
        if (!Number.isFinite(n) || n <= 0) return;
        this.simRate = Math.max(0.25, Math.min(10000000, n));
        this._deltaAccum = 0;
        this._saveProject();
        this._emitUi();
    }

    setGridSnap(val) {
        const n = Math.round(Number(val));
        if (!Number.isFinite(n) || n < 1) return;
        this.gridSnap = Math.max(1, Math.min(16, n));
        this._saveProject();
        this._emitUi();
    }


    setClockHz(val) {
        const n = Number(val);
        if (!Number.isFinite(n)) return;
        this.clockHz = n; // -1 = MAX, 0 = Manual, >0 = target Hz
        this._clockAccum = 0;
        this._saveProject();
        this._emitUi();
    }

    toggleShowInternals() {
        this.showInternals = !this.showInternals;
        this._saveProject();
        this._emitUi();
    }

    setXrayMaxDepth(val) {
        const n = Math.round(Number(val));
        if (!Number.isFinite(n)) return;
        this.xrayMaxDepth = Math.max(0, Math.min(64, n));
        this._saveProject();
        this._emitUi();
    }

    toggleXrayAutoLod() {
        this.xrayAutoLod = !this.xrayAutoLod;
        this._saveProject();
        this._emitUi();
    }

    toggleShowModuleLabels() {
        this.showModuleLabels = !this.showModuleLabels;
        this._saveProject();
        this._emitUi();
    }

    setModuleLabelPos(pos) {
        const valid = ['auto', 'center', 'top', 'bottom', 'left', 'right', 'top-left', 'top-right', 'bottom-left', 'bottom-right'];
        if (!valid.includes(pos)) return;
        this.moduleLabelPos = pos;
        this._saveProject();
        this._emitUi();
    }

    setModuleLabelPlacement(placement) {
        if (!['inside', 'outside'].includes(placement)) return;
        this.moduleLabelPlacement = placement;
        this._saveProject();
        this._emitUi();
    }

    setModuleLabelSize(val) {
        const n = Number(val);
        if (!Number.isFinite(n) || n <= 0) return;
        this.moduleLabelSize = Math.max(0.5, Math.min(16, Math.round(n * 4) / 4));
        this._saveProject();
        this._emitUi();
    }

    toggleShowCompLabels() {
        this.showCompLabels = !this.showCompLabels;
        this._saveProject();
        this._emitUi();
    }

    setCompLabelSide(side) {
        if (!['top', 'bottom', 'left', 'right'].includes(side)) return;
        this.compLabelSide = side;
        this._saveProject();
        this._emitUi();
    }

    setCompLabelSize(val) {
        const n = Number(val);
        if (!Number.isFinite(n) || n <= 0) return;
        this.compLabelSize = Math.max(0.5, Math.min(16, Math.round(n * 4) / 4));
        this._saveProject();
        this._emitUi();
    }

    toggleShowModuleBg() {
        this.showModuleBg = !this.showModuleBg;
        this._saveProject();
        this._emitUi();
    }

    toggleShowSwitchInternals() {
        this.showSwitchInternals = !this.showSwitchInternals;
        this._saveProject();
        this._emitUi();
    }

    toggleShowInputBg() {
        this.showInputBg = !this.showInputBg;
        this._saveProject();
        this._emitUi();
    }

    toggleShowScaleTags() {
        this.showScaleTags = !this.showScaleTags;
        this._saveProject();
        this._emitUi();
    }

    setTransistorFx(mode) {
        if (['off', 'conduction', 'pulse'].includes(mode)) {
            this.transistorFx = mode;
            this.transistorTracker.clear();
            this._saveProject();
            this._emitUi();
        }
    }

    _emitZoom() {
        if (this.onZoomChange) {
            this.onZoomChange(Math.round(this.camera.zoom * 100));
        }
    }

    setZoom(nextZoom, anchorScreenX = null, anchorScreenY = null) {
        const clamped = Math.max(0.05, Math.min(64.0, nextZoom));
        if (this.canvas) {
            const rect = this.canvas.getBoundingClientRect();
            const sx = anchorScreenX ?? rect.width / 2;
            const sy = anchorScreenY ?? rect.height / 2;
            const ratio = clamped / this.camera.zoom;
            this.camera.offsetX = sx - (sx - this.camera.offsetX) * ratio;
            this.camera.offsetY = sy - (sy - this.camera.offsetY) * ratio;
        }
        this.camera.zoom = clamped;
        this._emitZoom();
    }

    zoomIn() {
        this.setZoom(this.camera.zoom * 1.2);
    }

    zoomOut() {
        this.setZoom(this.camera.zoom / 1.2);
    }

    resetView() {
        this.camera.zoom = 1.0;
        this.camera.offsetX = 96;
        this.camera.offsetY = 80;
        this._emitZoom();
    }

    fitView() {
        const mod = this.getActiveModule();
        if (!this.canvas || !mod || (mod.components.length === 0 && mod.wires.length === 0)) {
            this.resetView();
            return;
        }
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;

        for (const w of mod.wires) {
            minX = Math.min(minX, w.x1, w.x2);
            minY = Math.min(minY, w.y1, w.y2);
            maxX = Math.max(maxX, w.x1, w.x2);
            maxY = Math.max(maxY, w.y1, w.y2);
        }
        for (const c of mod.components) {
            const b = getComponentWorldBounds(c, this.project, STANDARD_MODULES);
            minX = Math.min(minX, b.minX);
            minY = Math.min(minY, b.minY);
            maxX = Math.max(maxX, b.maxX);
            maxY = Math.max(maxY, b.maxY);
        }
        if (!Number.isFinite(minX)) {
            this.resetView();
            return;
        }

        const rect = this.canvas.getBoundingClientRect();
        const padPx = 56;
        const worldW = Math.max(8, (maxX - minX) * this.camera.gridSize);
        const worldH = Math.max(8, (maxY - minY) * this.camera.gridSize);
        const availW = Math.max(100, rect.width - padPx * 2);
        const availH = Math.max(100, rect.height - padPx * 2);
        const nextZoom = Math.max(0.05, Math.min(4.0, Math.min(availW / worldW, availH / worldH)));

        this.camera.zoom = nextZoom;
        const cx = ((minX + maxX) / 2) * this.camera.gridSize * nextZoom;
        const cy = ((minY + maxY) / 2) * this.camera.gridSize * nextZoom;
        this.camera.offsetX = rect.width / 2 - cx;
        this.camera.offsetY = rect.height / 2 - cy;
        this._emitZoom();
    }

    newBlankProject() {
        this._pushUndo(this._snapshot());
        this.project = createBlankProject();
        this.activeModuleId = this.project.rootModuleId;
        this.behavioralStates.clear();
        this.standalonePortStates.clear();
        this.transistorTracker.clear();
        this.openMemoryCompId = null;
        this.clearSelection();
        this.statusMessage = 'Started a new blank circuit (Ctrl+Z to undo).';
        this.resetView();
        this.recompile({ warmRestart: false });
    }

    resetSimulationStates() {
        this.behavioralStates.clear();
        this.standalonePortStates.clear();
        this.transistorTracker.clear();
        this._clockAccum = 0;
        this._deltaAccum = 0;
        this.statusMessage = 'Simulation states reset.';
        this.recompile({ warmRestart: false });
    }

    resetDemoProject() {
        this._pushUndo(this._snapshot());
        this.project = createStarterProject();
        this.activeModuleId = this.project.rootModuleId;
        this.behavioralStates.clear();
        this.standalonePortStates.clear();
        this.transistorTracker.clear();
        this.openMemoryCompId = null;
        this.clearSelection();
        this.statusMessage = '';
        this.resetView();
        this.recompile({ warmRestart: false });
    }

    exportProjectJson() {
        return JSON.stringify(this._buildFullProjectPayload(), null, 4);
    }

    importProjectJson(jsonText) {
        const parsed = JSON.parse(jsonText);
        const bundle = this._extractProjectBundle(parsed);
        if (!bundle) {
            throw new Error('Invalid project JSON format');
        }
        this._pushUndo(this._snapshot());
        this.project = bundle.project;
        this.activeModuleId = this.project.rootModuleId;
        this.behavioralStates.clear();
        this.standalonePortStates.clear();
        this.transistorTracker.clear();
        this.openMemoryCompId = null;
        this.clearSelection();
        this.statusMessage = '';

        if (bundle.settings) {
            this._applyProjectSettings(bundle.settings);
            this._emitZoom();
        }
        const restoredWireStates = bundle.simState
            ? this._restoreSimState(bundle.simState)
            : null;

        this.recompile({ warmRestart: false, prevWireStateOverride: restoredWireStates });
    }

    // --- Momentary Button Helpers ---

    _setButtonPressed(comp, pressed) {
        const rootView = this.compilation?.instanceViews.get('root');
        if (!rootView) return;
        const extId = rootView.compToExtDriverId.get(comp.id);
        if (extId === undefined) return;

        if (pressed) this.pressedButtons.add(comp.id);
        else this.pressedButtons.delete(comp.id);

        const activeHigh = comp.props?.activeHigh !== false;
        // activeHigh: pressed -> open (1, closed=false); resting -> closed to GND (0, closed=true)
        const closed = activeHigh ? !pressed : pressed;
        this.compilation.engine.setExternalDriver(extId, closed);
        if (!this.running) this.compilation.engine.propagate(256);
    }

    _releaseAllButtons() {
        if (this.pressedButtons.size === 0) return;
        const mod = this.getActiveModule();
        if (mod) {
            for (const compId of Array.from(this.pressedButtons)) {
                const comp = mod.components.find((c) => c.id === compId);
                if (comp && comp.moduleId === 'BUTTON') {
                    this._setButtonPressed(comp, false);
                }
            }
        }
        this.pressedButtons.clear();
        this._pointerPressedButtonId = null;
    }

    _screenToGridFloat(clientX, clientY) {
        const rect = this.canvas.getBoundingClientRect();
        const sx = clientX - rect.left;
        const sy = clientY - rect.top;
        const scale = this.camera.gridSize * this.camera.zoom;
        return [
            (sx - this.camera.offsetX) / scale,
            (sy - this.camera.offsetY) / scale,
        ];
    }

    _findMagneticSnapPoint(gfx, gfy, excludeSelection = false) {
        const mod = this.getActiveModule();
        if (!mod) return null;
        const tol = Math.max(0.65, this._gridTol(10));
        let best = null;
        let bestDist = tol;

        for (const comp of mod.components) {
            if (excludeSelection && this.selection.components.has(comp.id)) continue;
            const pins = getComponentWorldPins(comp, this.project, STANDARD_MODULES);
            for (let pi = 0; pi < pins.length; pi++) {
                if (excludeSelection && this.selection.compEnds.has(`${comp.id}:${pi}`)) continue;
                const p = pins[pi];
                const d = Math.hypot(gfx - p.wx, gfy - p.wy);
                if (d < bestDist) {
                    bestDist = d;
                    best = { x: p.wx, y: p.wy, kind: 'pin' };
                }
            }
        }

        for (const w of mod.wires) {
            if (excludeSelection && this.selection.wires.has(w.id)) continue;
            if (!excludeSelection || !this.selection.wireEnds.has(`${w.id}:1`)) {
                const d1 = Math.hypot(gfx - w.x1, gfy - w.y1);
                if (d1 < bestDist) {
                    bestDist = d1;
                    best = { x: w.x1, y: w.y1, kind: 'wire' };
                }
            }
            if (!excludeSelection || !this.selection.wireEnds.has(`${w.id}:2`)) {
                const d2 = Math.hypot(gfx - w.x2, gfy - w.y2);
                if (d2 < bestDist) {
                    bestDist = d2;
                    best = { x: w.x2, y: w.y2, kind: 'wire' };
                }
            }
        }

        return best;
    }

    _resolvePointerGrid(gfx, gfy, { allowMagnetic = false, altFine = false, excludeSelection = false } = {}) {
        if (allowMagnetic && !altFine) {
            const mag = this._findMagneticSnapPoint(gfx, gfy, excludeSelection);
            if (mag) return { x: mag.x, y: mag.y, magnetic: mag };
        }
        const snap = altFine ? 1 : this.gridSnap;
        return {
            x: this._snapVal(gfx, snap),
            y: this._snapVal(gfy, snap),
            magnetic: null,
        };
    }

    _getSingleEndpointOrigin() {
        const mod = this.getActiveModule();
        if (!mod) return null;
        if (this.selection.components.size > 0 || this.selection.wires.size > 0) return null;
        if (this.selection.wireEnds.size === 0 && this.selection.compEnds.size === 0) return null;

        let x = null;
        let y = null;
        for (const key of this.selection.wireEnds) {
            const [wid, which] = key.split(':');
            const w = mod.wires.find((item) => item.id === wid);
            if (!w) continue;
            const px = which === '1' ? w.x1 : w.x2;
            const py = which === '1' ? w.y1 : w.y2;
            if (x === null) {
                x = px;
                y = py;
            } else if (x !== px || y !== py) {
                return null;
            }
        }
        for (const key of this.selection.compEnds) {
            const [cid, idxStr] = key.split(':');
            const c = mod.components.find((item) => item.id === cid);
            if (!c) continue;
            const pins = getComponentWorldPins(c, this.project, STANDARD_MODULES);
            const p = pins[Number(idxStr)];
            if (!p) continue;
            if (x === null) {
                x = p.wx;
                y = p.wy;
            } else if (x !== p.wx || y !== p.wy) {
                return null;
            }
        }
        return x !== null ? { x, y } : null;
    }

    _bindEvents() {
        this._onPointerDown = (e) => this._handlePointerDown(e);
        this._onPointerMove = (e) => this._handlePointerMove(e);
        this._onPointerUp = (e) => this._handlePointerUp(e);
        this._onPointerLeave = () => {
            this.cursorGrid.inside = false;
            this.snapPreview = null;
            if (this.onCursorChange) this.onCursorChange({ ...this.cursorGrid });
        };
        this._onDblClick = (e) => this._handleDblClick(e);
        this._onWheel = (e) => this._handleWheel(e);
        this._onContextMenu = (e) => e.preventDefault();
        this._onKeyDown = (e) => this._handleKeyDown(e);
        this._onKeyUp = (e) => this._handleKeyUp(e);
        this._onBlur = () => {
            this._spaceDown = false;
            this._releaseAllButtons();
        };

        this.canvas.addEventListener('pointerdown', this._onPointerDown);
        this.canvas.addEventListener('pointerleave', this._onPointerLeave);
        window.addEventListener('pointermove', this._onPointerMove);
        window.addEventListener('pointerup', this._onPointerUp);
        this.canvas.addEventListener('dblclick', this._onDblClick);
        this.canvas.addEventListener('wheel', this._onWheel, { passive: false });
        this.canvas.addEventListener('contextmenu', this._onContextMenu);
        window.addEventListener('keydown', this._onKeyDown);
        window.addEventListener('keyup', this._onKeyUp);
        window.addEventListener('blur', this._onBlur);
    }

    _unbindEvents() {
        if (!this.canvas) return;
        this.canvas.removeEventListener('pointerdown', this._onPointerDown);
        this.canvas.removeEventListener('pointerleave', this._onPointerLeave);
        window.removeEventListener('pointermove', this._onPointerMove);
        window.removeEventListener('pointerup', this._onPointerUp);
        this.canvas.removeEventListener('dblclick', this._onDblClick);
        this.canvas.removeEventListener('wheel', this._onWheel);
        this.canvas.removeEventListener('contextmenu', this._onContextMenu);
        window.removeEventListener('keydown', this._onKeyDown);
        window.removeEventListener('keyup', this._onKeyUp);
        window.removeEventListener('blur', this._onBlur);
    }

    _handlePointerDown(e) {
        if (e.button === 1 || e.button === 2 || (e.button === 0 && this._spaceDown)) {
            this._pointer.mode = 'pan';
            this._pointer.startScreenX = e.clientX;
            this._pointer.startScreenY = e.clientY;
            this._pointer.lastScreenX = e.clientX;
            this._pointer.lastScreenY = e.clientY;
            this._pointer.moved = false;
            return;
        }

        if (e.button !== 0) return;

        const mod = this.getActiveModule();
        const [gfx, gfy] = this._screenToGridFloat(e.clientX, e.clientY);
        const additive = e.shiftKey;

        if (this.tool === 'place' && this.placeModuleId && !this.isReadOnlyView()) {
            if (this.placeModuleId === 'DIODE') {
                const pt = this._resolvePointerGrid(gfx, gfy, { allowMagnetic: true, altFine: e.altKey });
                this._pointer.mode = 'placeDiode';
                this.diodeDraft = { x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y, reversed: false };
                this.snapPreview = pt.magnetic;
                return;
            }
            const pt = this._resolvePointerGrid(gfx, gfy, { allowMagnetic: false, altFine: e.altKey });
            this._pushUndo(this._snapshot());
            const comp = this._createInstance(this.placeModuleId, pt.x, pt.y, this.placeRotation);
            mod.components.push(comp);

            const pins = getComponentWorldPins(comp, this.project, STANDARD_MODULES);
            for (const p of pins) {
                mod.wires = splitWiresAtPoint(mod.wires, p.wx, p.wy);
            }
            mod.wires = cleanWires(mod.wires);
            this.clearSelection();
            this.selection.components.add(comp.id);
            this.recompile();
            return;
        }

        if (this.tool === 'wire') {
            const pt = this._resolvePointerGrid(gfx, gfy, { allowMagnetic: true, altFine: e.altKey });
            this._pointer.mode = 'wire';
            this.wireDraft = {
                x1: pt.x,
                y1: pt.y,
                x2: pt.x,
                y2: pt.y,
                lanes: this.busLanes,
                pitch: this.busPitch,
                flipCorner: this.wireFlipCorner,
            };
            this.snapPreview = pt.magnetic;
            return;
        }

        const endTolSelected = this._gridTol(8);
        const endTol = this._gridTol(6.5);
        const wireTol = this._gridTol(5.5);

        // 1. Hit-test any already-selected wire or diode endpoint handle first
        const hitSelectedEnds = [];
        for (const w of mod.wires) {
            if ((this.selection.wires.has(w.id) || this.selection.wireEnds.has(`${w.id}:1`)) &&
                Math.hypot(gfx - w.x1, gfy - w.y1) < endTolSelected) {
                hitSelectedEnds.push(`${w.id}:1`);
            }
            if ((this.selection.wires.has(w.id) || this.selection.wireEnds.has(`${w.id}:2`)) &&
                Math.hypot(gfx - w.x2, gfy - w.y2) < endTolSelected) {
                hitSelectedEnds.push(`${w.id}:2`);
            }
        }
        const hitSelectedCompEnds = [];
        for (const comp of mod.components) {
            if (comp.moduleId !== 'DIODE') continue;
            const isSelComp = this.selection.components.has(comp.id);
            const has0 = this.selection.compEnds.has(`${comp.id}:0`);
            const has1 = this.selection.compEnds.has(`${comp.id}:1`);
            if (!isSelComp && !has0 && !has1) continue;
            const pins = getComponentWorldPins(comp, this.project, STANDARD_MODULES);
            if (pins.length < 2) continue;
            if ((isSelComp || has0) && Math.hypot(gfx - pins[0].wx, gfy - pins[0].wy) < endTolSelected) {
                hitSelectedCompEnds.push(`${comp.id}:0`);
            }
            if ((isSelComp || has1) && Math.hypot(gfx - pins[1].wx, gfy - pins[1].wy) < endTolSelected) {
                hitSelectedCompEnds.push(`${comp.id}:1`);
            }
        }
        if ((hitSelectedEnds.length > 0 || hitSelectedCompEnds.length > 0) && !additive) {
            const singleWire =
                this.selection.components.size === 0 &&
                this.selection.compEnds.size === 0 &&
                this.selection.wires.size === 1 &&
                this.selection.wireEnds.size === 0;
            const singleDiode =
                this.selection.components.size === 1 &&
                this.selection.compEnds.size === 0 &&
                this.selection.wires.size === 0 &&
                this.selection.wireEnds.size === 0 &&
                hitSelectedCompEnds.length > 0;
            if (singleWire || singleDiode) {
                this.clearSelection();
                for (const key of hitSelectedEnds) this.selection.wireEnds.add(key);
                for (const key of hitSelectedCompEnds) this.selection.compEnds.add(key);
            }
            this._beginDragSelection(gfx, gfy, null);
            this._emitUi();
            return;
        }

        // 2. Hit-test components (topmost first)
        for (let i = mod.components.length - 1; i >= 0; i--) {
            const comp = mod.components[i];
            if (hitTestComponent(comp, gfx, gfy, this.project, STANDARD_MODULES)) {
                if (additive) {
                    if (this.selection.components.has(comp.id)) {
                        this.selection.components.delete(comp.id);
                    } else {
                        this.selection.components.add(comp.id);
                    }
                    this._emitUi();
                    return;
                }
                if (!this.selection.components.has(comp.id)) {
                    this.clearSelection();
                    this.selection.components.add(comp.id);
                }
                if (comp.moduleId === 'BUTTON') {
                    this._setButtonPressed(comp, true);
                    this._pointerPressedButtonId = comp.id;
                }
                this._beginDragSelection(gfx, gfy, comp);
                this._emitUi();
                return;
            }
        }

        // 3. Hit-test wire endpoints (direct node / corner selection)
        const hitEnds = [];
        for (const w of mod.wires) {
            if (Math.hypot(gfx - w.x1, gfy - w.y1) < endTol) hitEnds.push(`${w.id}:1`);
            if (Math.hypot(gfx - w.x2, gfy - w.y2) < endTol) hitEnds.push(`${w.id}:2`);
        }
        if (hitEnds.length > 0) {
            if (additive) {
                const allPresent = hitEnds.every((k) => this.selection.wireEnds.has(k));
                for (const k of hitEnds) {
                    if (allPresent) this.selection.wireEnds.delete(k);
                    else this.selection.wireEnds.add(k);
                }
                this._emitUi();
                return;
            }
            if (!hitEnds.every((k) => this.selection.wireEnds.has(k))) {
                this.clearSelection();
                for (const k of hitEnds) this.selection.wireEnds.add(k);
            }
            this._beginDragSelection(gfx, gfy, null);
            this._emitUi();
            return;
        }

        // 4. Hit-test wire bodies
        let bestWire = null;
        let bestDist = wireTol;
        for (const w of mod.wires) {
            const d = pointToSegmentDist(gfx, gfy, w.x1, w.y1, w.x2, w.y2);
            if (d < bestDist) {
                bestDist = d;
                bestWire = w;
            }
        }
        if (bestWire) {
            if (additive) {
                if (this.selection.wires.has(bestWire.id)) this.selection.wires.delete(bestWire.id);
                else this.selection.wires.add(bestWire.id);
                this._emitUi();
                return;
            }
            if (!this.selection.wires.has(bestWire.id)) {
                this.clearSelection();
                this.selection.wires.add(bestWire.id);
            }
            this._beginDragSelection(gfx, gfy, null);
            this._emitUi();
            return;
        }

        // 5. Empty canvas -> start marquee box selection
        if (!additive) {
            this.clearSelection();
        }
        this._pointer.mode = 'marquee';
        this._pointer.marqueeAdditive = additive;
        this._pointer.marqueeBaseSelection = this._cloneSelection(this.selection);
        this.marquee = { x1: gfx, y1: gfy, x2: gfx, y2: gfy };
        this._emitUi();
    }

    _beginDragSelection(gfx, gfy, clickedComp) {
        const singleEnd = this._getSingleEndpointOrigin();
        this._pointer.mode = 'dragSelection';
        this._pointer.dragStartGfx = gfx;
        this._pointer.dragStartGfy = gfy;
        this._pointer.lastAppliedDx = 0;
        this._pointer.lastAppliedDy = 0;
        this._pointer.singleEndOrigin = singleEnd;
        this._pointer.clickedComp = clickedComp;
        this._pointer.beforeSnapshot = this._snapshot();
        this._pointer.moved = false;
    }

    _handlePointerMove(e) {
        if (!this.canvas) return;
        const rect = this.canvas.getBoundingClientRect();
        const insideCanvas =
            e.clientX >= rect.left && e.clientX <= rect.right &&
            e.clientY >= rect.top && e.clientY <= rect.bottom;

        const [gfx, gfy] = this._screenToGridFloat(e.clientX, e.clientY);
        const mode = this._pointer.mode;

        let displayX = Math.round(gfx);
        let displayY = Math.round(gfy);
        let nextSnapPreview = null;

        if (!mode && insideCanvas) {
            if (this.tool === 'wire') {
                const pt = this._resolvePointerGrid(gfx, gfy, { allowMagnetic: true, altFine: e.altKey });
                displayX = pt.x;
                displayY = pt.y;
                nextSnapPreview = pt.magnetic;
            } else if (this.tool === 'place' && this.placeModuleId) {
                const allowMag = this.placeModuleId === 'DIODE';
                const pt = this._resolvePointerGrid(gfx, gfy, { allowMagnetic: allowMag, altFine: e.altKey });
                displayX = pt.x;
                displayY = pt.y;
                nextSnapPreview = pt.magnetic;
                if (!this.ghost || this.ghost.moduleId !== this.placeModuleId) {
                    this.ghost = this._createInstance(this.placeModuleId, pt.x, pt.y, this.placeRotation);
                } else {
                    this.ghost.x = pt.x;
                    this.ghost.y = pt.y;
                    this.ghost.rotation = this.placeRotation;
                    this.ghost.flipX = this.placeFlipX;
                    this.ghost.flipY = this.placeFlipY;
                }
            }
        } else if (this.tool === 'place' && this.placeModuleId && mode !== 'placeDiode') {
            const pt = this._resolvePointerGrid(gfx, gfy, { allowMagnetic: false, altFine: e.altKey });
            if (!this.ghost || this.ghost.moduleId !== this.placeModuleId) {
                this.ghost = this._createInstance(this.placeModuleId, pt.x, pt.y, this.placeRotation);
            } else {
                this.ghost.x = pt.x;
                this.ghost.y = pt.y;
                this.ghost.rotation = this.placeRotation;
                this.ghost.flipX = this.placeFlipX;
                this.ghost.flipY = this.placeFlipY;
            }
        }

        if (insideCanvas !== this.cursorGrid.inside || displayX !== this.cursorGrid.x || displayY !== this.cursorGrid.y) {
            this.cursorGrid = { x: displayX, y: displayY, inside: insideCanvas };
            this._pasteBump = 0;
            if (this.onCursorChange) this.onCursorChange({ ...this.cursorGrid });
        }

        if (!mode) {
            this.snapPreview = nextSnapPreview;
            return;
        }

        if (mode === 'pan') {
            this.snapPreview = null;
            const dx = e.clientX - this._pointer.lastScreenX;
            const dy = e.clientY - this._pointer.lastScreenY;
            this.camera.offsetX += dx;
            this.camera.offsetY += dy;
            this._pointer.lastScreenX = e.clientX;
            this._pointer.lastScreenY = e.clientY;
            if (Math.hypot(e.clientX - this._pointer.startScreenX, e.clientY - this._pointer.startScreenY) > 3) {
                this._pointer.moved = true;
            }
            return;
        }

        if (mode === 'wire' && this.wireDraft) {
            const pt = this._resolvePointerGrid(gfx, gfy, { allowMagnetic: true, altFine: e.altKey });
            this.wireDraft.x2 = pt.x;
            this.wireDraft.y2 = pt.y;
            this.wireDraft.lanes = this.busLanes;
            this.wireDraft.pitch = this.busPitch;
            this.wireDraft.flipCorner = this.wireFlipCorner;
            this.snapPreview = pt.magnetic;
            return;
        }

        if (mode === 'placeDiode' && this.diodeDraft) {
            const pt = this._resolvePointerGrid(gfx, gfy, { allowMagnetic: true, altFine: e.altKey });
            this.diodeDraft.x2 = pt.x;
            this.diodeDraft.y2 = pt.y;
            this.snapPreview = pt.magnetic;
            return;
        }

        if (mode === 'dragSelection' && !this.isReadOnlyView()) {
            const snap = e.altKey ? 1 : this.gridSnap;
            let targetDx;
            let targetDy;
            let mag = null;

            if (this._pointer.singleEndOrigin && !e.altKey) {
                mag = this._findMagneticSnapPoint(gfx, gfy, true);
            }

            if (mag && this._pointer.singleEndOrigin) {
                targetDx = mag.x - this._pointer.singleEndOrigin.x;
                targetDy = mag.y - this._pointer.singleEndOrigin.y;
            } else {
                targetDx = this._snapVal(gfx - this._pointer.dragStartGfx, snap);
                targetDy = this._snapVal(gfy - this._pointer.dragStartGfy, snap);
            }

            this.snapPreview = mag;
            const stepDx = targetDx - this._pointer.lastAppliedDx;
            const stepDy = targetDy - this._pointer.lastAppliedDy;
            if (stepDx !== 0 || stepDy !== 0) {
                if (this._pointerPressedButtonId) {
                    const mod = this.getActiveModule();
                    const btn = mod?.components.find((c) => c.id === this._pointerPressedButtonId);
                    if (btn) this._setButtonPressed(btn, false);
                    this._pointerPressedButtonId = null;
                }
                this._moveSelectionBy(stepDx, stepDy);
                this._pointer.lastAppliedDx = targetDx;
                this._pointer.lastAppliedDy = targetDy;
                this._pointer.moved = true;
            }
            return;
        }

        if (mode === 'marquee' && this.marquee) {
            this.marquee.x2 = gfx;
            this.marquee.y2 = gfy;
            this._updateMarqueeSelection();
        }
    }

    _updateMarqueeSelection() {
        const mod = this.getActiveModule();
        if (!mod || !this.marquee) return;

        const box = {
            minX: Math.min(this.marquee.x1, this.marquee.x2),
            minY: Math.min(this.marquee.y1, this.marquee.y2),
            maxX: Math.max(this.marquee.x1, this.marquee.x2),
            maxY: Math.max(this.marquee.y1, this.marquee.y2),
        };
        const inside = (x, y) => x >= box.minX && x <= box.maxX && y >= box.minY && y <= box.maxY;

        const next = this._pointer.marqueeAdditive
            ? this._cloneSelection(this._pointer.marqueeBaseSelection)
            : createEmptySelection();

        for (const comp of mod.components) {
            if (comp.moduleId === 'DIODE') {
                const pins = getComponentWorldPins(comp, this.project, STANDARD_MODULES);
                if (pins.length >= 2) {
                    const in0 = inside(pins[0].wx, pins[0].wy);
                    const in1 = inside(pins[1].wx, pins[1].wy);
                    if (in0 && in1) {
                        next.components.add(comp.id);
                        next.compEnds.delete(`${comp.id}:0`);
                        next.compEnds.delete(`${comp.id}:1`);
                        continue;
                    }
                    if (in0) {
                        if (!next.components.has(comp.id)) next.compEnds.add(`${comp.id}:0`);
                        continue;
                    }
                    if (in1) {
                        if (!next.components.has(comp.id)) next.compEnds.add(`${comp.id}:1`);
                        continue;
                    }
                    if (isFreeEndpointComp(comp)) {
                        // Also allow selecting whole free diode when dragging box across its center body
                        const mx = (comp.x + comp.x2) / 2;
                        const my = (comp.y + comp.y2) / 2;
                        if (inside(mx, my)) {
                            next.components.add(comp.id);
                        }
                        continue;
                    }
                }
            }
            const cb = getComponentWorldBounds(comp, this.project, STANDARD_MODULES);
            if (rectsIntersect(box, cb)) {
                next.components.add(comp.id);
            }
        }

        for (const w of mod.wires) {
            const in1 = inside(w.x1, w.y1);
            const in2 = inside(w.x2, w.y2);
            if (in1 && in2) {
                next.wires.add(w.id);
                next.wireEnds.delete(`${w.id}:1`);
                next.wireEnds.delete(`${w.id}:2`);
            } else if (in1) {
                if (!next.wires.has(w.id)) next.wireEnds.add(`${w.id}:1`);
            } else if (in2) {
                if (!next.wires.has(w.id)) next.wireEnds.add(`${w.id}:2`);
            }
        }

        this.selection = next;
    }

    _handlePointerUp(e) {
        const mod = this.getActiveModule();

        if (this._pointerPressedButtonId) {
            const btn = mod?.components.find((c) => c.id === this._pointerPressedButtonId);
            if (btn) this._setButtonPressed(btn, false);
            this._pointerPressedButtonId = null;
        }

        const mode = this._pointer.mode;
        if (!mode) return;

        if (mode === 'pan' && e.button === 2 && !this._pointer.moved && this.tool !== 'select') {
            this.setTool('select');
        }

        if (mode === 'placeDiode' && this.diodeDraft) {
            const d = this.diodeDraft;
            this.diodeDraft = null;
            this._pushUndo(this._snapshot());
            let comp;
            if (d.x1 !== d.x2 || d.y1 !== d.y2) {
                const inX = d.reversed ? d.x2 : d.x1;
                const inY = d.reversed ? d.y2 : d.y1;
                const outX = d.reversed ? d.x1 : d.x2;
                const outY = d.reversed ? d.y1 : d.y2;
                comp = {
                    id: nextId('c'),
                    moduleId: 'DIODE',
                    x: inX,
                    y: inY,
                    x2: outX,
                    y2: outY,
                    rotation: 0,
                    props: { scale: 1, customWidth: 0, customHeight: 0 },
                };
            } else {
                comp = this._createInstance('DIODE', d.x1, d.y1, this.placeRotation);
            }
            mod.components.push(comp);
            const pins = getComponentWorldPins(comp, this.project, STANDARD_MODULES);
            for (const p of pins) {
                mod.wires = splitWiresAtPoint(mod.wires, p.wx, p.wy);
            }
            mod.wires = cleanWires(mod.wires);
            this.clearSelection();
            this.selection.components.add(comp.id);
            this.recompile();
        }

        if (mode === 'wire' && this.wireDraft) {
            const d = this.wireDraft;
            this.wireDraft = null;
            const rawSegments = buildBusWireSegments(
                d.x1,
                d.y1,
                d.x2,
                d.y2,
                d.lanes || 1,
                !!d.flipCorner,
                d.pitch || 1
            );
            if (rawSegments.length > 0) {
                this._pushUndo(this._snapshot());
                for (const s of rawSegments) {
                    mod.wires = splitWiresAtPoint(mod.wires, s.x1, s.y1);
                    mod.wires = splitWiresAtPoint(mod.wires, s.x2, s.y2);
                    mod.wires.push({ id: nextId('w'), x1: s.x1, y1: s.y1, x2: s.x2, y2: s.y2 });
                }
                for (const comp of mod.components) {
                    for (const p of getComponentWorldPins(comp, this.project, STANDARD_MODULES)) {
                        mod.wires = splitWiresAtPoint(mod.wires, p.wx, p.wy);
                    }
                }
                mod.wires = cleanWires(mod.wires);
                this.recompile();
            }
        }

        if (mode === 'dragSelection') {
            if (this._pointer.moved) {
                this._pushUndo(this._pointer.beforeSnapshot);
                this._finalizeMovedGeometry();
                this.recompile();
            } else if (this._pointer.clickedComp) {
                this._handleComponentClick(this._pointer.clickedComp);
            }
        }

        if (mode === 'marquee') {
            this.marquee = null;
            this._emitUi();
        }

        this._pointer.mode = null;
        this.snapPreview = null;
        this._pointer.clickedComp = null;
    }

    _toggleSwitchComponent(comp) {
        const rootView = this.compilation?.instanceViews.get('root');
        if (!rootView) return;
        const nextClosed = !comp.props?.closed;
        comp.props = { ...(comp.props || {}), closed: nextClosed };
        const extId = rootView.compToExtDriverId.get(comp.id);
        if (extId !== undefined) {
            this.compilation.engine.setExternalDriver(extId, nextClosed);
            if (!this.running) this.compilation.engine.propagate(256);
        }
        this._saveProject();
    }

    _handleComponentClick(comp) {
        const rootView = this.compilation.instanceViews.get('root');
        if (!rootView) return;

        if (comp.moduleId === 'INPUT_SWITCH') {
            this._toggleSwitchComponent(comp);
            this._emitUi();
            return;
        }

        if (comp.moduleId === 'PORT' && this.activeModuleId !== this.project.rootModuleId) {
            if (!this.compilation?.standaloneInputPorts?.has(comp.id)) return;
            const nextClosed = !this.standalonePortStates.get(comp.id);
            this.standalonePortStates.set(comp.id, nextClosed);
            const extId = rootView.compToExtDriverId.get(comp.id);
            if (extId !== undefined) {
                this.compilation.engine.setExternalDriver(extId, nextClosed);
                if (!this.running) this.compilation.engine.propagate(256);
            }
            this._emitUi();
        }
    }

    _handleDblClick(e) {
        const mod = this.getActiveModule();
        const [gfx, gfy] = this._screenToGridFloat(e.clientX, e.clientY);
        for (let i = mod.components.length - 1; i >= 0; i--) {
            const comp = mod.components[i];
            if (!hitTestComponent(comp, gfx, gfy, this.project, STANDARD_MODULES)) continue;
            if (comp.moduleId === 'ROM' || comp.moduleId === 'RAM') {
                this.openMemoryDrawer(comp.id);
                return;
            }
            if (!isPrimitive(comp.moduleId)) {
                this.openModule(comp.moduleId);
                return;
            }
        }
    }

    _handleWheel(e) {
        e.preventDefault();
        const rect = this.canvas.getBoundingClientRect();
        const sx = e.clientX - rect.left;
        const sy = e.clientY - rect.top;
        const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
        this.setZoom(this.camera.zoom * factor, sx, sy);
    }

    _handleKeyDown(e) {
        const tag = document.activeElement?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

        if (e.code === 'Space') {
            this._spaceDown = true;
            e.preventDefault();
            return;
        }

        const k = e.key.toLowerCase();

        if (e.ctrlKey || e.metaKey) {
            if (k === 'z') {
                e.preventDefault();
                if (e.shiftKey) this.redo();
                else this.undo();
                return;
            }
            if (k === 'y') {
                e.preventDefault();
                this.redo();
                return;
            }
            if (k === 'a') {
                e.preventDefault();
                this.selectAll();
                return;
            }
            if (k === 'c') {
                e.preventDefault();
                this.copySelection();
                return;
            }
            if (k === 'v') {
                e.preventDefault();
                this.pasteClipboard();
                return;
            }
            if (k === 'd') {
                e.preventDefault();
                this.duplicateSelection();
                return;
            }
            return;
        }

        if (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
            if (this._selectionCount() > 0) {
                e.preventDefault();
                const step = e.altKey ? 1 : this.gridSnap;
                if (e.key === 'ArrowUp') this.nudgeSelection(0, -step);
                else if (e.key === 'ArrowDown') this.nudgeSelection(0, step);
                else if (e.key === 'ArrowLeft') this.nudgeSelection(-step, 0);
                else if (e.key === 'ArrowRight') this.nudgeSelection(step, 0);
            }
            return;
        }

        // User-bound INPUT_SWITCH & BUTTON hotkeys (active only in root module)
        if (!e.altKey && k.length === 1 && this.activeModuleId === this.project.rootModuleId) {
            const mod = this.getActiveModule();
            const boundSwitches = mod.components.filter(
                (c) => c.moduleId === 'INPUT_SWITCH' && c.props?.hotkey && c.props.hotkey.toLowerCase() === k
            );
            const boundButtons = mod.components.filter(
                (c) => c.moduleId === 'BUTTON' && c.props?.hotkey && c.props.hotkey.toLowerCase() === k
            );
            if (boundSwitches.length > 0 || boundButtons.length > 0) {
                e.preventDefault();
                if (!e.repeat) {
                    for (const sw of boundSwitches) this._toggleSwitchComponent(sw);
                    for (const btn of boundButtons) this._setButtonPressed(btn, true);
                    this._emitUi();
                }
                return;
            }
        }

        if (k === 'v') this.setTool('select');
        else if (k === 'w') this.setTool('wire');
        else if (k === 'r') this.rotateAction();
        else if (k === 'x') this.flipAction('x');
        else if (k === 'y') this.flipAction('y');
        else if (k === 'escape') {
            this.setTool('select');
            this.clearSelection();
            this._emitUi();
        } else if (k === 'delete' || k === 'backspace') {
            this.deleteSelection();
        } else {
            const prim = Object.values(PRIMITIVES).find((p) => p.shortcut === k);
            if (prim) this.setTool('place', prim.id);
        }
    }

    _handleKeyUp(e) {
        if (e.code === 'Space') {
            this._spaceDown = false;
            return;
        }
        const k = e.key.toLowerCase();
        if (k.length === 1 && this.activeModuleId === this.project.rootModuleId) {
            const mod = this.getActiveModule();
            if (!mod) return;
            for (const btn of mod.components) {
                if (btn.moduleId === 'BUTTON' && btn.props?.hotkey && btn.props.hotkey.toLowerCase() === k) {
                    this._setButtonPressed(btn, false);
                }
            }
        }
    }

    _createInstance(moduleId, x, y, rotation, flipX = this.placeFlipX, flipY = this.placeFlipY) {
        if (isPrimitive(moduleId)) {
            const prim = PRIMITIVES[moduleId];
            return {
                id: nextId('c'),
                moduleId,
                x,
                y,
                rotation,
                flipX: !!flipX,
                flipY: !!flipY,
                props: prim.defaultProps ? prim.defaultProps() : {},
            };
        }
        const mod = resolveModuleDef(this.project, moduleId, STANDARD_MODULES);
        const hasInternalLogic = mod?.components.some((c) => c.moduleId !== 'PORT');
        const defaultEmu = mod?.isStandard
            ? !!mod.defaultEmulated
            : !!(mod?.emulatorId && !hasInternalLogic);
        return {
            id: nextId('m'),
            moduleId,
            x,
            y,
            rotation,
            flipX: !!flipX,
            flipY: !!flipY,
            scaleShift: mod?.defaultScaleShift ?? 0,
            useEmulation: defaultEmu,
            xrayMode: 'inherit',
            labelMode: 'inherit',
            props: { label: '' },
        };
    }

    // --- High-Speed Interleaved Simulation Loop ---

    _tick(ts) {
        const dt = Math.min(0.1, (ts - this._lastFrameTs) / 1000);
        this._lastFrameTs = ts;

        if (this.running && this.compilation) {
            const engine = this.compilation.engine;
            const hasClocks = this.compilation.clocks.length > 0;
            const frameStart = performance.now();

            if (hasClocks && this.clockHz !== 0 && this.simRate > 60) {
                // High-speed interleaved clock + propagation mode (supports up to 100kHz+ & MAX!)
                let targetHalfEdges;
                if (this.clockHz < 0) {
                    // MAX (Uncapped) — run as many full settle cycles as fit in FRAME_SIM_BUDGET_MS
                    targetHalfEdges = 1000000;
                } else {
                    this._clockAccum += dt * this.clockHz * 2;
                    targetHalfEdges = Math.floor(this._clockAccum);
                    this._clockAccum -= targetHalfEdges;
                }

                // Settle any pending pre-edge events first
                if (engine.activeCount > 0) {
                    this._deltasSinceStat += engine.propagate(256);
                }

                let ranHalfEdges = 0;
                let clocksToggled = false;
                while (ranHalfEdges < targetHalfEdges) {
                    this._toggleClocksFast();
                    clocksToggled = true;
                    ranHalfEdges++;
                    const steps = engine.propagate(256);
                    this._deltasSinceStat += steps;

                    // Check wall-clock budget periodically to keep 60 FPS UI responsive
                    if ((ranHalfEdges & 31) === 0 && performance.now() - frameStart >= FRAME_SIM_BUDGET_MS) {
                        // Drop backlog if CPU can't keep up with requested clockHz
                        this._clockAccum = 0;
                        break;
                    }
                }
                if (clocksToggled) {
                    this._syncClockPropsToModel();
                }
            } else {
                // Slow-motion wave mode OR manual clock mode
                if (hasClocks && this.clockHz > 0) {
                    this._clockAccum += dt * this.clockHz * 2;
                    if (this._clockAccum >= 1) {
                        this._clockAccum %= 1;
                        this._toggleClocksFast();
                        this._syncClockPropsToModel();
                    }
                }

                if (engine.activeCount > 0) {
                    this._deltaAccum += dt * this.simRate;
                    if (this._deltaAccum >= 1) {
                        const want = Math.floor(this._deltaAccum);
                        this._deltaAccum -= want;
                        let remaining = want;
                        while (remaining > 0 && engine.activeCount > 0) {
                            const chunk = Math.min(remaining, 1024);
                            const steps = engine.propagate(chunk);
                            this._deltasSinceStat += steps;
                            remaining -= chunk;
                            if (performance.now() - frameStart >= FRAME_SIM_BUDGET_MS) {
                                this._deltaAccum = 0;
                                break;
                            }
                        }
                    }
                } else {
                    this._deltaAccum = Math.min(1, this._deltaAccum + dt * this.simRate);
                    engine.isOscillating = false;
                }
            }
        }

        // Throttled live Memory Drawer refresh (~12.5 Hz) + visited-address decay trail
        if (this.openMemoryCompId) {
            this._memTickTimer += dt;
            if (this._memTickTimer >= 0.08) {
                this._memTickTimer = 0;
                this._decayOpenMemoryHeat();
                this._emitMemorySnapshot();
            }
        }

        // Throttled stats refresh (~4 Hz)
        this._statsTimer += dt;
        if (this._statsTimer >= 0.25) {
            this.deltasPerSec = Math.round(this._deltasSinceStat / this._statsTimer);
            this.clockActualHz = Math.round((this._halfEdgesSinceStat / 2) / this._statsTimer);
            this._deltasSinceStat = 0;
            this._halfEdgesSinceStat = 0;
            this._statsTimer = 0;
            this._emitUi();
        }

        const clockHighSpeed = this.running && (this.clockHz < 0 || this.clockHz > 15);
        if (clockHighSpeed) {
            this._clockVisualAngle = (this._clockVisualAngle + dt * Math.PI * 10) % (Math.PI * 2);
        }

        if (this.ctx && this.canvas) {
            const dpr = window.devicePixelRatio || 1;
            this.ctx.save();
            this.ctx.scale(dpr, dpr);
            renderCanvas(this.ctx, this.canvas.width / dpr, this.canvas.height / dpr, {
                project: this.project,
                activeModuleId: this.activeModuleId,
                compilation: this.compilation,
                camera: this.camera,
                selection: this.selection,
                tool: this.tool,
                wireDraft: this.wireDraft,
                diodeDraft: this.diodeDraft,
                marquee: this.marquee,
                ghost: this.ghost,
                showInternals: this.showInternals,
                xrayMaxDepth: this.xrayMaxDepth,
                xrayAutoLod: this.xrayAutoLod,
                showModuleLabels: this.showModuleLabels,
                moduleLabelPos: this.moduleLabelPos,
                moduleLabelPlacement: this.moduleLabelPlacement,
                moduleLabelSize: this.moduleLabelSize,
                showCompLabels: this.showCompLabels,
                compLabelSide: this.compLabelSide,
                compLabelSize: this.compLabelSize,
                showModuleBg: this.showModuleBg,
                showSwitchInternals: this.showSwitchInternals,
                showInputBg: this.showInputBg,
                showScaleTags: this.showScaleTags,
                transistorFx: this.transistorFx,
                transistorTracker: this.transistorTracker,
                nowMs: ts,
                pressedButtons: this.pressedButtons,
                standalonePortStates: this.standalonePortStates,
                clockAnim: {
                    running: this.running,
                    clockHz: this.clockHz,
                    accum: this._clockAccum,
                    highSpeed: clockHighSpeed,
                    spinAngle: this._clockVisualAngle,
                },
                gridSnap: this.gridSnap,
                snapPreview: this.snapPreview,
            });
            this.ctx.restore();
        }

        this._rafId = requestAnimationFrame((nextTs) => this._tick(nextTs));
    }

    _computeSelectionBounds(activeMod) {
        if (!activeMod || this._selectionCount() === 0) return null;
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        const inc = (x, y) => {
            if (x < minX) minX = x;
            if (y < minY) minY = y;
            if (x > maxX) maxX = x;
            if (y > maxY) maxY = y;
        };

        for (const c of activeMod.components) {
            if (this.selection.components.has(c.id)) {
                inc(c.x, c.y);
                if (isFreeEndpointComp(c)) inc(c.x2, c.y2);
            } else if (c.moduleId === 'DIODE') {
                const has0 = this.selection.compEnds.has(`${c.id}:0`);
                const has1 = this.selection.compEnds.has(`${c.id}:1`);
                if (has0 || has1) {
                    const pins = getComponentWorldPins(c, this.project, STANDARD_MODULES);
                    if (has0 && pins[0]) inc(pins[0].wx, pins[0].wy);
                    if (has1 && pins[1]) inc(pins[1].wx, pins[1].wy);
                }
            }
        }
        for (const w of activeMod.wires) {
            if (this.selection.wires.has(w.id)) {
                inc(w.x1, w.y1);
                inc(w.x2, w.y2);
            } else {
                if (this.selection.wireEnds.has(`${w.id}:1`)) inc(w.x1, w.y1);
                if (this.selection.wireEnds.has(`${w.id}:2`)) inc(w.x2, w.y2);
            }
        }
        if (!Number.isFinite(minX)) return null;
        return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY };
    }

    getUiSnapshot() {
        const activeMod = this.getActiveModule();
        let selectedComponent = null;
        let selectedModuleDef = null;
        let selectedModuleSize = null;
        let selectedWire = null;

        if (
            this.selection.components.size === 1 &&
            this.selection.compEnds.size === 0 &&
            this.selection.wires.size === 0 &&
            this.selection.wireEnds.size === 0 &&
            activeMod
        ) {
            const [compId] = this.selection.components;
            const c = activeMod.components.find((item) => item.id === compId);
            if (c) {
                const primLayout = isPrimitive(c.moduleId) ? getPrimitiveLayout(c) : null;
                const freeDiode = isFreeEndpointComp(c);
                const freeLen = freeDiode ? Math.hypot(c.x2 - c.x, c.y2 - c.y) : null;
                const freeAngleDeg = freeDiode
                    ? Math.round((Math.atan2(c.y2 - c.y, c.x2 - c.x) * 180) / Math.PI)
                    : null;
                selectedComponent = {
                    ...c,
                    props: { ...(c.props || {}) },
                    isPrimitive: isPrimitive(c.moduleId),
                    isFreeEndpoint: freeDiode,
                    diodeSpan: freeDiode
                        ? {
                            length: Number(freeLen.toFixed(2)),
                            angleDeg: freeAngleDeg,
                        }
                        : null,
                    layoutSize: primLayout
                        ? {
                            width: primLayout.width,
                            height: primLayout.height,
                            minW: primLayout.minW ?? primLayout.width,
                            minH: primLayout.minH ?? primLayout.height,
                            pinPitch: primLayout.pinPitch ?? null,
                            lead: primLayout.lead ?? null,
                            radiusUnits: primLayout.radiusUnits ?? null,
                            scale: primLayout.scale ?? null,
                            isCustomBox: !!primLayout.isCustomBox,
                        }
                        : null,
                    worldPins: getComponentWorldPins(c, this.project, STANDARD_MODULES).map((p) => ({
                        name: p.name,
                        x: p.wx,
                        y: p.wy,
                    })),
                };
                if (!selectedComponent.isPrimitive) {
                    selectedModuleDef = resolveModuleDef(this.project, c.moduleId, STANDARD_MODULES);
                    if (selectedModuleDef) {
                        const m = getModuleMetrics(selectedModuleDef, this.project, c.scaleShift, STANDARD_MODULES);
                        selectedModuleSize = { width: m.width, height: m.height, div: m.div, scale: m.scale, shift: m.shift };
                    }
                }
            }
        } else if (
            this.selection.components.size === 0 &&
            this.selection.compEnds.size === 0 &&
            this.selection.wires.size === 1 &&
            this.selection.wireEnds.size === 0 &&
            activeMod
        ) {
            const [wireId] = this.selection.wires;
            const w = activeMod.wires.find((item) => item.id === wireId);
            if (w) {
                selectedWire = {
                    ...w,
                    length: Math.abs(w.x2 - w.x1) + Math.abs(w.y2 - w.y1),
                };
            }
        }

        const modules = Object.values(this.project.modules).map((m) => ({
            id: m.id,
            name: m.name,
            isRoot: m.id === this.project.rootModuleId,
            isStandard: false,
            defaultScaleShift: m.defaultScaleShift ?? 0,
            emulatorId: m.emulatorId || '',
            componentCount: m.components.length,
        }));

        const standardModules = STANDARD_MODULE_LIST.map((m) => ({
            id: m.id,
            name: m.name,
            category: m.category,
            isStandard: true,
            defaultScaleShift: m.defaultScaleShift ?? 0,
            emulatorId: m.emulatorId || '',
        }));

        const activeStandardModule = isStandardModule(this.activeModuleId)
            ? STANDARD_MODULES[this.activeModuleId]
            : null;

        const engine = this.compilation?.engine;
        const hygiene = this.compilation?.wireHygiene || { overlaps: [], redundantSplits: [] };
        const hotkeyOverrides = {};
        if (this.activeModuleId === this.project.rootModuleId && activeMod) {
            for (const c of activeMod.components) {
                if ((c.moduleId === 'INPUT_SWITCH' || c.moduleId === 'BUTTON') && c.props?.hotkey) {
                    const hk = String(c.props.hotkey).toLowerCase();
                    if (hk.length === 1) {
                        if (!hotkeyOverrides[hk]) hotkeyOverrides[hk] = [];
                        hotkeyOverrides[hk].push({
                            id: c.id,
                            label: c.props?.label || '',
                            moduleId: c.moduleId,
                        });
                    }
                }
            }
        }

        return {
            modules,
            standardModules,
            activeStandardModule,
            isReadOnlyView: this.isReadOnlyView(),
            activeModuleId: this.activeModuleId,
            isSubmoduleView: this.activeModuleId !== this.project.rootModuleId,
            tool: this.tool,
            placeModuleId: this.placeModuleId,
            busLanes: this.busLanes,
            busPitch: this.busPitch,
            running: this.running,
            stepMode: this.stepMode,
            simRate: this.simRate,
            gridSnap: this.gridSnap,
            clockHz: this.clockHz,
            clockCount: this.compilation?.clocks?.length || 0,
            hotkeyOverrides,
            showInternals: this.showInternals,
            xrayMaxDepth: this.xrayMaxDepth,
            xrayAutoLod: this.xrayAutoLod,
            showModuleLabels: this.showModuleLabels,
            moduleLabelPos: this.moduleLabelPos,
            moduleLabelPlacement: this.moduleLabelPlacement,
            moduleLabelSize: this.moduleLabelSize,
            showCompLabels: this.showCompLabels,
            compLabelSide: this.compLabelSide,
            compLabelSize: this.compLabelSize,
            showModuleBg: this.showModuleBg,
            showSwitchInternals: this.showSwitchInternals,
            showInputBg: this.showInputBg,
            showScaleTags: this.showScaleTags,
            transistorFx: this.transistorFx,
            openMemoryCompId: this.openMemoryCompId,
            canUndo: this.undoStack.length > 0,
            canRedo: this.redoStack.length > 0,
            hasClipboard: !!this.clipboard,
            wireIssuesCount: hygiene.overlaps.length + hygiene.redundantSplits.length,
            wireOverlapsCount: hygiene.overlaps.length,
            wireSplitsCount: hygiene.redundantSplits.length,
            selectionSummary: {
                total: this._selectionCount(),
                components: this.selection.components.size,
                compEnds: this.selection.compEnds.size,
                wires: this.selection.wires.size,
                wireEnds: this.selection.wireEnds.size,
                bounds: this._computeSelectionBounds(activeMod),
            },
            selectedComponent,
            selectedModuleDef,
            selectedModuleSize,
            selectedWire,
            statusMessage: this.statusMessage,
            ercErrors: this.compilation?.ercErrors || [],
            stats: {
                ...(this.compilation?.stats || { wires: 0, diodes: 0, inverters: 0, roms: 0, rams: 0, emulated: 0 }),
                deltasPerSec: this.deltasPerSec,
                clockActualHz: this.clockActualHz,
                activeQueue: engine?.activeCount || 0,
                isOscillating: !!engine?.isOscillating,
                isPropagating: (engine?.activeCount || 0) > 0 && !engine?.isOscillating,
                lastSettleDeltas: engine?.lastSettleDeltas || 0,
            },
        };
    }

    _emitUi() {
        if (this.onUiChange) this.onUiChange(this.getUiSnapshot());
    }
}
