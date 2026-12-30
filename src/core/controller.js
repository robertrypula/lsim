import {
    PRIMITIVES,
    isPrimitive,
    nextId,
    createEmptyModule,
    createStarterProject,
} from './model.js';
import {
    getComponentWorldPins,
    hitTestComponent,
    pointToSegmentDist,
    splitWiresAtPoint,
    cleanWires,
    wouldCreateCycle,
} from './geometry.js';
import { compileProject } from './compiler.js';
import { renderCanvas } from './renderer.js';
import { EMULATORS } from '../emulators/index.js';

const STORAGE_KEY = 'dtl_sim_alpha_project_v3';

export class SimulatorController {
    constructor(onUiChange) {
        this.onUiChange = onUiChange;
        this.canvas = null;
        this.ctx = null;

        this.project = this._loadInitialProject();
        this.activeModuleId = this.project.rootModuleId;

        // Camera
        this.camera = {
            gridSize: 28,
            zoom: 1.15,
            offsetX: 90,
            offsetY: 80,
        };

        // Editor state
        this.tool = 'select'; // 'select' | 'wire' | 'place'
        this.placeModuleId = null;
        this.placeRotation = 0;
        this.selection = null;
        this.showInternals = false;
        this.statusMessage = '';

        // Simulation state
        this.running = true;
        this.deltasPerFrame = 32;
        this.clockHz = 2;
        this._clockAccum = 0;
        this._lastFrameTs = 0;
        this._statsTimer = 0;
        this._deltasSinceStat = 0;
        this.deltasPerSec = 0;

        // Persistent behavioral states keyed by instancePath
        this.behavioralStates = new Map();
        // Standalone submodule clickable PORT test states
        this.standalonePortStates = new Map();

        // Undo / Redo snapshots
        this.undoStack = [];
        this.redoStack = [];

        // Pointer interaction scratchpad
        this._pointer = {
            mode: null, // 'pan' | 'dragComp' | 'dragWireEnd' | 'wire'
            startScreenX: 0,
            startScreenY: 0,
            lastScreenX: 0,
            lastScreenY: 0,
            moved: false,
            dragComp: null,
            dragOffsetGx: 0,
            dragOffsetGy: 0,
            dragWire: null,
            dragWireEnd: null,
            beforeSnapshot: null,
        };
        this.wireDraft = null;
        this.ghost = null;
        this._spaceDown = false;
        this._rafId = null;

        this.compilation = null;
        this.recompile({ warmRestart: false });
    }

    // --- Lifecycle ---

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

    // --- Project & Persistence ---

    _loadInitialProject() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (parsed && parsed.modules && parsed.rootModuleId && parsed.modules[parsed.rootModuleId]) {
                    return parsed;
                }
            }
        } catch {
            // Fallback to starter project
        }
        return createStarterProject();
    }

    _saveProject() {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(this.project));
        } catch {
            // Ignore quota errors
        }
    }

    getActiveModule() {
        return this.project.modules[this.activeModuleId];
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

    recompile({ warmRestart = true } = {}) {
        const prevWireStateByPos = warmRestart ? this._captureWireStatesByPos() : null;
        this.compilation = compileProject(this.project, this.activeModuleId, {
            behavioralStates: this.behavioralStates,
            portTestStates: this.standalonePortStates,
            prevWireStateByPos,
        });
        this._saveProject();
        this._emitUi();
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
        this.selection = null;
        this.recompile();
    }

    redo() {
        if (this.redoStack.length === 0) return;
        this.undoStack.push(this._snapshot());
        this.project = JSON.parse(this.redoStack.pop());
        if (!this.project.modules[this.activeModuleId]) {
            this.activeModuleId = this.project.rootModuleId;
        }
        this.selection = null;
        this.recompile();
    }

    // --- Public UI Actions ---

    setTool(tool, moduleId = null) {
        this.statusMessage = '';
        if (tool === 'place' && moduleId && !isPrimitive(moduleId)) {
            if (wouldCreateCycle(this.project, this.activeModuleId, moduleId)) {
                this.statusMessage = 'Blocked: placing that module here would create a circular reference.';
                this._emitUi();
                return;
            }
        }
        this.tool = tool;
        this.placeModuleId = tool === 'place' ? moduleId : null;
        this.wireDraft = null;
        this.ghost = null;
        this._emitUi();
    }

    openModule(moduleId) {
        if (!this.project.modules[moduleId]) return;
        this.activeModuleId = moduleId;
        this.selection = null;
        this.wireDraft = null;
        this.ghost = null;
        this.statusMessage = '';
        this.standalonePortStates.clear();
        if (this.tool === 'place' && this.placeModuleId && !isPrimitive(this.placeModuleId)) {
            if (wouldCreateCycle(this.project, moduleId, this.placeModuleId)) {
                this.tool = 'select';
                this.placeModuleId = null;
            }
        }
        this.recompile({ warmRestart: false });
    }

    createModule(name, defaultScaleShift = 0, emulatorId = '', autoPorts = true) {
        this._pushUndo(this._snapshot());
        const mod = createEmptyModule(name.trim() || 'MODULE', { defaultScaleShift, emulatorId });
        if (autoPorts && emulatorId && EMULATORS[emulatorId]) {
            this._populateEmulatorPorts(mod, EMULATORS[emulatorId]);
        }
        this.project.modules[mod.id] = mod;
        this.activeModuleId = mod.id;
        this.selection = null;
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
        // Even grid spacing (step 2) keeps 1/2x power-of-2 scaling grid-aligned
        const width = 8;
        let inY = 2;
        for (const label of emu.inPorts) {
            if (!existingLabels.has(label)) {
                mod.components.push({
                    id: nextId('c'),
                    moduleId: 'PORT',
                    x: 0,
                    y: inY,
                    rotation: 0,
                    props: { portId: nextId('port'), label, dir: 'in' },
                });
            }
            inY += 2;
        }
        let outY = 2;
        for (const label of emu.outPorts) {
            if (!existingLabels.has(label)) {
                mod.components.push({
                    id: nextId('c'),
                    moduleId: 'PORT',
                    x: width,
                    y: outY,
                    rotation: 0,
                    props: { portId: nextId('port'), label, dir: 'out' },
                });
            }
            outY += 2;
        }
    }

    updateModuleMeta(moduleId, { name, defaultScaleShift, emulatorId }) {
        const mod = this.project.modules[moduleId];
        if (!mod) return;
        this._pushUndo(this._snapshot());
        if (name !== undefined && name.trim()) mod.name = name.trim();
        if (defaultScaleShift !== undefined) mod.defaultScaleShift = Number(defaultScaleShift);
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
        this.selection = null;
        this.recompile({ warmRestart: false });
    }

    updateSelectedComponent(patch) {
        if (!this.selection || this.selection.type !== 'component') return;
        const mod = this.getActiveModule();
        const comp = mod.components.find((c) => c.id === this.selection.id);
        if (!comp) return;

        this._pushUndo(this._snapshot());
        if (patch.rotation !== undefined) comp.rotation = patch.rotation & 3;
        if (patch.scaleShift !== undefined) comp.scaleShift = patch.scaleShift;
        if (patch.useEmulation !== undefined) comp.useEmulation = !!patch.useEmulation;
        if (patch.props) {
            comp.props = { ...(comp.props || {}), ...patch.props };
        }
        this.recompile();
    }

    rotateAction() {
        if (this.tool === 'place') {
            this.placeRotation = (this.placeRotation + 1) & 3;
            if (this.ghost) this.ghost.rotation = this.placeRotation;
            return;
        }
        if (this.selection?.type === 'component') {
            const mod = this.getActiveModule();
            const comp = mod.components.find((c) => c.id === this.selection.id);
            if (comp) {
                this._pushUndo(this._snapshot());
                comp.rotation = (comp.rotation + 1) & 3;
                this.recompile();
            }
        }
    }

    deleteSelection() {
        if (!this.selection) return;
        const mod = this.getActiveModule();
        this._pushUndo(this._snapshot());

        if (this.selection.type === 'component') {
            mod.components = mod.components.filter((c) => c.id !== this.selection.id);
        } else if (this.selection.type === 'wire') {
            mod.wires = mod.wires.filter((w) => w.id !== this.selection.id);
        }
        this.selection = null;
        this.recompile();
    }

    toggleRun() {
        this.running = !this.running;
        this._emitUi();
    }

    stepDelta() {
        this.running = false;
        this.compilation.engine.stepDelta();
        this._emitUi();
    }

    tickClocks() {
        const engine = this.compilation.engine;
        const rootMod = this.getActiveModule();
        for (const clk of this.compilation.clocks) {
            clk.closed = !clk.closed;
            engine.setExternalDriver(clk.extId, clk.closed);
            if (clk.instancePath === 'root') {
                const comp = rootMod.components.find((c) => c.id === clk.compId);
                if (comp) comp.props = { ...(comp.props || {}), closed: clk.closed };
            }
        }
        if (!this.running) {
            engine.propagate(256);
        }
        this._emitUi();
    }

    setDeltasPerFrame(val) {
        this.deltasPerFrame = Math.max(1, Number(val) || 1);
        this._emitUi();
    }

    setClockHz(val) {
        this.clockHz = Math.max(0, Number(val) || 0);
        this._emitUi();
    }

    toggleShowInternals() {
        this.showInternals = !this.showInternals;
        this._emitUi();
    }

    resetView() {
        this.camera.zoom = 1.15;
        this.camera.offsetX = 90;
        this.camera.offsetY = 80;
    }

    resetDemoProject() {
        this._pushUndo(this._snapshot());
        this.project = createStarterProject();
        this.activeModuleId = this.project.rootModuleId;
        this.behavioralStates.clear();
        this.standalonePortStates.clear();
        this.selection = null;
        this.statusMessage = '';
        this.resetView();
        this.recompile({ warmRestart: false });
    }

    exportProjectJson() {
        return JSON.stringify(this.project, null, 4);
    }

    importProjectJson(jsonText) {
        const parsed = JSON.parse(jsonText);
        if (!parsed || !parsed.modules || !parsed.rootModuleId) {
            throw new Error('Invalid project JSON format');
        }
        this._pushUndo(this._snapshot());
        this.project = parsed;
        this.activeModuleId = parsed.rootModuleId;
        this.behavioralStates.clear();
        this.standalonePortStates.clear();
        this.selection = null;
        this.statusMessage = '';
        this.recompile({ warmRestart: false });
    }

    // --- Coordinate helpers ---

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

    _screenToGridSnap(clientX, clientY) {
        const [gx, gy] = this._screenToGridFloat(clientX, clientY);
        return [Math.round(gx), Math.round(gy)];
    }

    // --- Pointer & Keyboard Events ---

    _bindEvents() {
        this._onPointerDown = (e) => this._handlePointerDown(e);
        this._onPointerMove = (e) => this._handlePointerMove(e);
        this._onPointerUp = (e) => this._handlePointerUp(e);
        this._onDblClick = (e) => this._handleDblClick(e);
        this._onWheel = (e) => this._handleWheel(e);
        this._onContextMenu = (e) => e.preventDefault();
        this._onKeyDown = (e) => this._handleKeyDown(e);
        this._onKeyUp = (e) => this._handleKeyUp(e);

        this.canvas.addEventListener('pointerdown', this._onPointerDown);
        window.addEventListener('pointermove', this._onPointerMove);
        window.addEventListener('pointerup', this._onPointerUp);
        this.canvas.addEventListener('dblclick', this._onDblClick);
        this.canvas.addEventListener('wheel', this._onWheel, { passive: false });
        this.canvas.addEventListener('contextmenu', this._onContextMenu);
        window.addEventListener('keydown', this._onKeyDown);
        window.addEventListener('keyup', this._onKeyUp);
    }

    _unbindEvents() {
        if (!this.canvas) return;
        this.canvas.removeEventListener('pointerdown', this._onPointerDown);
        window.removeEventListener('pointermove', this._onPointerMove);
        window.removeEventListener('pointerup', this._onPointerUp);
        this.canvas.removeEventListener('dblclick', this._onDblClick);
        this.canvas.removeEventListener('wheel', this._onWheel);
        this.canvas.removeEventListener('contextmenu', this._onContextMenu);
        window.removeEventListener('keydown', this._onKeyDown);
        window.removeEventListener('keyup', this._onKeyUp);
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
        const [gx, gy] = [Math.round(gfx), Math.round(gfy)];

        // --- Place mode ---
        if (this.tool === 'place' && this.placeModuleId) {
            this._pushUndo(this._snapshot());
            const comp = this._createInstance(this.placeModuleId, gx, gy, this.placeRotation);
            mod.components.push(comp);

            const pins = getComponentWorldPins(comp, this.project);
            for (const p of pins) {
                mod.wires = splitWiresAtPoint(mod.wires, p.wx, p.wy);
            }
            mod.wires = cleanWires(mod.wires);
            this.selection = { type: 'component', id: comp.id };
            this.recompile();
            return;
        }

        // --- Wire mode ---
        if (this.tool === 'wire') {
            this._pointer.mode = 'wire';
            this.wireDraft = { x1: gx, y1: gy, x2: gx, y2: gy };
            return;
        }

        // --- Select / Drag mode ---
        if (this.selection?.type === 'wire') {
            const selWire = mod.wires.find((w) => w.id === this.selection.id);
            if (selWire) {
                if (Math.hypot(gfx - selWire.x1, gfy - selWire.y1) < 0.45) {
                    this._pointer.mode = 'dragWireEnd';
                    this._pointer.dragWire = selWire;
                    this._pointer.dragWireEnd = 1;
                    this._pointer.beforeSnapshot = this._snapshot();
                    this._pointer.moved = false;
                    return;
                }
                if (Math.hypot(gfx - selWire.x2, gfy - selWire.y2) < 0.45) {
                    this._pointer.mode = 'dragWireEnd';
                    this._pointer.dragWire = selWire;
                    this._pointer.dragWireEnd = 2;
                    this._pointer.beforeSnapshot = this._snapshot();
                    this._pointer.moved = false;
                    return;
                }
            }
        }

        for (let i = mod.components.length - 1; i >= 0; i--) {
            const comp = mod.components[i];
            if (hitTestComponent(comp, gfx, gfy, this.project)) {
                this.selection = { type: 'component', id: comp.id };
                this._pointer.mode = 'dragComp';
                this._pointer.dragComp = comp;
                this._pointer.dragOffsetGx = gx - comp.x;
                this._pointer.dragOffsetGy = gy - comp.y;
                this._pointer.startScreenX = e.clientX;
                this._pointer.startScreenY = e.clientY;
                this._pointer.beforeSnapshot = this._snapshot();
                this._pointer.moved = false;
                this._emitUi();
                return;
            }
        }

        let bestWire = null;
        let bestDist = 0.35;
        for (const w of mod.wires) {
            const d = pointToSegmentDist(gfx, gfy, w.x1, w.y1, w.x2, w.y2);
            if (d < bestDist) {
                bestDist = d;
                bestWire = w;
            }
        }

        if (bestWire) {
            this.selection = { type: 'wire', id: bestWire.id };
        } else {
            this.selection = null;
        }
        this._emitUi();
    }

    _handlePointerMove(e) {
        if (!this.canvas) return;
        const [gx, gy] = this._screenToGridSnap(e.clientX, e.clientY);

        if (this.tool === 'place' && this.placeModuleId) {
            if (!this.ghost || this.ghost.moduleId !== this.placeModuleId) {
                this.ghost = this._createInstance(this.placeModuleId, gx, gy, this.placeRotation);
            } else {
                this.ghost.x = gx;
                this.ghost.y = gy;
                this.ghost.rotation = this.placeRotation;
            }
        }

        const mode = this._pointer.mode;
        if (!mode) return;

        if (mode === 'pan') {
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
            this.wireDraft.x2 = gx;
            this.wireDraft.y2 = gy;
            if (gx !== this.wireDraft.x1 && gy !== this.wireDraft.y1) {
                if (Math.abs(gx - this.wireDraft.x1) >= Math.abs(gy - this.wireDraft.y1)) {
                    this.wireDraft.midX = gx;
                    this.wireDraft.midY = this.wireDraft.y1;
                } else {
                    this.wireDraft.midX = this.wireDraft.x1;
                    this.wireDraft.midY = gy;
                }
            } else {
                this.wireDraft.midX = undefined;
                this.wireDraft.midY = undefined;
            }
            return;
        }

        // Breadboard-safe drag: move visual position without shorting live clocks mid-drag;
        // recompile happens cleanly on drop (pointerup).
        if (mode === 'dragComp' && this._pointer.dragComp) {
            const comp = this._pointer.dragComp;
            const nx = gx - this._pointer.dragOffsetGx;
            const ny = gy - this._pointer.dragOffsetGy;
            if (nx !== comp.x || ny !== comp.y) {
                comp.x = nx;
                comp.y = ny;
                this._pointer.moved = true;
            }
            return;
        }

        if (mode === 'dragWireEnd' && this._pointer.dragWire) {
            const w = this._pointer.dragWire;
            if (this._pointer.dragWireEnd === 1 && (w.x1 !== gx || w.y1 !== gy)) {
                w.x1 = gx;
                w.y1 = gy;
                this._pointer.moved = true;
            } else if (this._pointer.dragWireEnd === 2 && (w.x2 !== gx || w.y2 !== gy)) {
                w.x2 = gx;
                w.y2 = gy;
                this._pointer.moved = true;
            }
        }
    }

    _handlePointerUp(e) {
        const mode = this._pointer.mode;
        if (!mode) return;
        const mod = this.getActiveModule();

        if (mode === 'pan' && e.button === 2 && !this._pointer.moved && this.tool !== 'select') {
            this.setTool('select');
        }

        if (mode === 'wire' && this.wireDraft) {
            const d = this.wireDraft;
            this.wireDraft = null;
            if (d.x1 !== d.x2 || d.y1 !== d.y2) {
                this._pushUndo(this._snapshot());
                const segments =
                    d.midX !== undefined
                        ? [
                            { id: nextId('w'), x1: d.x1, y1: d.y1, x2: d.midX, y2: d.midY },
                            { id: nextId('w'), x1: d.midX, y1: d.midY, x2: d.x2, y2: d.y2 },
                        ]
                        : [{ id: nextId('w'), x1: d.x1, y1: d.y1, x2: d.x2, y2: d.y2 }];

                for (const seg of segments) {
                    mod.wires = splitWiresAtPoint(mod.wires, seg.x1, seg.y1);
                    mod.wires = splitWiresAtPoint(mod.wires, seg.x2, seg.y2);
                    mod.wires.push(seg);
                }
                for (const comp of mod.components) {
                    for (const p of getComponentWorldPins(comp, this.project)) {
                        mod.wires = splitWiresAtPoint(mod.wires, p.wx, p.wy);
                    }
                }
                mod.wires = cleanWires(mod.wires);
                this.recompile();
            }
        }

        if (mode === 'dragComp' && this._pointer.dragComp) {
            const comp = this._pointer.dragComp;
            if (this._pointer.moved) {
                this._pushUndo(this._pointer.beforeSnapshot);
                for (const p of getComponentWorldPins(comp, this.project)) {
                    mod.wires = splitWiresAtPoint(mod.wires, p.wx, p.wy);
                }
                mod.wires = cleanWires(mod.wires);
                this.recompile();
            } else {
                this._handleComponentClick(comp);
            }
        }

        if (mode === 'dragWireEnd' && this._pointer.dragWire && this._pointer.moved) {
            const w = this._pointer.dragWire;
            this._pushUndo(this._pointer.beforeSnapshot);
            mod.wires = splitWiresAtPoint(mod.wires, w.x1, w.y1);
            mod.wires = splitWiresAtPoint(mod.wires, w.x2, w.y2);
            mod.wires = cleanWires(mod.wires);
            this.recompile();
        }

        this._pointer.mode = null;
        this._pointer.dragComp = null;
        this._pointer.dragWire = null;
    }

    _handleComponentClick(comp) {
        const rootView = this.compilation.instanceViews.get('root');
        if (!rootView) return;

        if (comp.moduleId === 'INPUT_SWITCH') {
            const nextClosed = !comp.props?.closed;
            comp.props = { ...(comp.props || {}), closed: nextClosed };
            const extId = rootView.compToExtDriverId.get(comp.id);
            if (extId !== undefined) {
                this.compilation.engine.setExternalDriver(extId, nextClosed);
                if (!this.running) this.compilation.engine.propagate(256);
            }
            this._saveProject();
            this._emitUi();
            return;
        }

        if (comp.moduleId === 'PORT' && this.activeModuleId !== this.project.rootModuleId) {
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
            if (!isPrimitive(comp.moduleId) && hitTestComponent(comp, gfx, gfy, this.project)) {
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
        const nextZoom = Math.max(0.25, Math.min(4.0, this.camera.zoom * factor));
        const ratio = nextZoom / this.camera.zoom;

        this.camera.offsetX = sx - (sx - this.camera.offsetX) * ratio;
        this.camera.offsetY = sy - (sy - this.camera.offsetY) * ratio;
        this.camera.zoom = nextZoom;
    }

    _handleKeyDown(e) {
        const tag = document.activeElement?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

        if (e.code === 'Space') {
            this._spaceDown = true;
            e.preventDefault();
            return;
        }

        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
            e.preventDefault();
            if (e.shiftKey) this.redo();
            else this.undo();
            return;
        }
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
            e.preventDefault();
            this.redo();
            return;
        }

        const k = e.key.toLowerCase();
        if (k === 'v') this.setTool('select');
        else if (k === 'w') this.setTool('wire');
        else if (k === 'r') this.rotateAction();
        else if (k === 'escape') this.setTool('select');
        else if (k === 'delete' || k === 'backspace') this.deleteSelection();
        else if (k >= '1' && k <= '6') {
            const prim = Object.values(PRIMITIVES).find((p) => p.shortcut === k);
            if (prim) this.setTool('place', prim.id);
        }
    }

    _handleKeyUp(e) {
        if (e.code === 'Space') this._spaceDown = false;
    }

    _createInstance(moduleId, x, y, rotation) {
        if (isPrimitive(moduleId)) {
            const prim = PRIMITIVES[moduleId];
            return {
                id: nextId('c'),
                moduleId,
                x,
                y,
                rotation,
                props: prim.defaultProps ? prim.defaultProps() : {},
            };
        }
        const mod = this.project.modules[moduleId];
        const hasInternalLogic = mod?.components.some((c) => c.moduleId !== 'PORT');
        return {
            id: nextId('m'),
            moduleId,
            x,
            y,
            rotation,
            scaleShift: mod?.defaultScaleShift ?? 0,
            useEmulation: !!(mod?.emulatorId && !hasInternalLogic),
            props: { label: '' },
        };
    }

    // --- Main Loop ---

    _tick(ts) {
        const dt = Math.min(0.1, (ts - this._lastFrameTs) / 1000);
        this._lastFrameTs = ts;

        if (this.running && this.compilation) {
            if (this.clockHz > 0 && this.compilation.clocks.length > 0) {
                this._clockAccum += dt;
                const halfPeriod = 0.5 / this.clockHz;
                if (this._clockAccum >= halfPeriod) {
                    this._clockAccum %= halfPeriod;
                    this.tickClocks();
                }
            }

            const steps = this.compilation.engine.propagate(this.deltasPerFrame);
            this._deltasSinceStat += steps;
        }

        // Throttled stats update (~4 Hz)
        this._statsTimer += dt;
        if (this._statsTimer >= 0.25) {
            this.deltasPerSec = Math.round(this._deltasSinceStat / this._statsTimer);
            this._deltasSinceStat = 0;
            this._statsTimer = 0;
            this._emitUi();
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
                ghost: this.ghost,
                showInternals: this.showInternals,
                standalonePortStates: this.standalonePortStates,
            });
            this.ctx.restore();
        }

        this._rafId = requestAnimationFrame((nextTs) => this._tick(nextTs));
    }

    // --- UI Snapshot ---

    getUiSnapshot() {
        const activeMod = this.getActiveModule();
        let selectedComponent = null;
        let selectedModuleDef = null;

        if (this.selection?.type === 'component' && activeMod) {
            const c = activeMod.components.find((item) => item.id === this.selection.id);
            if (c) {
                selectedComponent = {
                    ...c,
                    props: { ...(c.props || {}) },
                    isPrimitive: isPrimitive(c.moduleId),
                };
                if (!selectedComponent.isPrimitive) {
                    selectedModuleDef = this.project.modules[c.moduleId] || null;
                }
            }
        }

        const modules = Object.values(this.project.modules).map((m) => ({
            id: m.id,
            name: m.name,
            isRoot: m.id === this.project.rootModuleId,
            defaultScaleShift: m.defaultScaleShift ?? 0,
            emulatorId: m.emulatorId || '',
            componentCount: m.components.length,
        }));

        const engine = this.compilation?.engine;

        return {
            modules,
            activeModuleId: this.activeModuleId,
            isSubmoduleView: this.activeModuleId !== this.project.rootModuleId,
            tool: this.tool,
            placeModuleId: this.placeModuleId,
            running: this.running,
            deltasPerFrame: this.deltasPerFrame,
            clockHz: this.clockHz,
            showInternals: this.showInternals,
            canUndo: this.undoStack.length > 0,
            canRedo: this.redoStack.length > 0,
            selection: this.selection,
            selectedComponent,
            selectedModuleDef,
            statusMessage: this.statusMessage,
            ercErrors: this.compilation?.ercErrors || [],
            stats: {
                ...(this.compilation?.stats || { wires: 0, primitives: 0, behavioral: 0 }),
                deltasPerSec: this.deltasPerSec,
                activeQueue: engine?.activeCount || 0,
                isOscillating: !!engine?.isOscillating,
                lastSettleDeltas: engine?.lastSettleDeltas || 0,
            },
        };
    }

    _emitUi() {
        if (this.onUiChange) this.onUiChange(this.getUiSnapshot());
    }
}
