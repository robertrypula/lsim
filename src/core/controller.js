import {
    PRIMITIVES,
    isPrimitive,
    nextId,
    createEmptyModule,
    createStarterProject,
} from './model.js';
import {
    getComponentWorldPins,
    getComponentWorldBounds,
    rectsIntersect,
    hitTestComponent,
    pointToSegmentDist,
    splitWiresAtPoint,
    cleanWires,
    wouldCreateCycle,
} from './geometry.js';
import { compileProject } from './compiler.js';
import { renderCanvas } from './renderer.js';
import { EMULATORS } from '../emulators/index.js';

const STORAGE_KEY = 'dtl_sim_alpha_project_v4';

function createEmptySelection() {
    return {
        components: new Set(),
        wires: new Set(),
        wireEnds: new Set(),
    };
}

export class SimulatorController {
    constructor(onUiChange) {
        this.onUiChange = onUiChange;
        this.canvas = null;
        this.ctx = null;

        this.project = this._loadInitialProject();
        this.activeModuleId = this.project.rootModuleId;

        this.camera = {
            gridSize: 28,
            zoom: 1.15,
            offsetX: 90,
            offsetY: 80,
        };

        this.tool = 'select';
        this.placeModuleId = null;
        this.placeRotation = 0;
        this.selection = createEmptySelection();
        this.arrowStep = 1;
        this.showInternals = false;
        this.statusMessage = '';

        this.running = true;
        this.simRate = 1000;
        this._deltaAccum = 0;
        this.clockHz = 2;
        this._clockAccum = 0;
        this._lastFrameTs = 0;
        this._statsTimer = 0;
        this._deltasSinceStat = 0;
        this.deltasPerSec = 0;

        this.behavioralStates = new Map();
        this.standalonePortStates = new Map();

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
        this.marquee = null;
        this.ghost = null;
        this._spaceDown = false;
        this._rafId = null;

        this.compilation = null;
        this.recompile({ warmRestart: false });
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

    clearSelection() {
        this.selection = createEmptySelection();
    }

    _selectionCount() {
        return (
            this.selection.components.size +
            this.selection.wires.size +
            this.selection.wireEnds.size
        );
    }

    _cloneSelection(sel) {
        return {
            components: new Set(sel.components),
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
            if (this.selection.components.has(comp.id)) {
                for (const p of getComponentWorldPins(comp, this.project)) {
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
    }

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
        this.marquee = null;
        this.ghost = null;
        this._emitUi();
    }

    openModule(moduleId) {
        if (!this.project.modules[moduleId]) return;
        this.activeModuleId = moduleId;
        this.clearSelection();
        this.wireDraft = null;
        this.marquee = null;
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
        this.clearSelection();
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
                    props: { portId: nextId('port'), label },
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
                    props: { portId: nextId('port'), label },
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
        this.clearSelection();
        this.recompile({ warmRestart: false });
    }

    updateSelectedComponent(patch) {
        if (this.selection.components.size !== 1) return;
        const [compId] = this.selection.components;
        const mod = this.getActiveModule();
        const comp = mod.components.find((c) => c.id === compId);
        if (!comp) return;

        this._pushUndo(this._snapshot());
        if (patch.rotation !== undefined) comp.rotation = patch.rotation & 3;
        if (patch.scaleShift !== undefined) comp.scaleShift = patch.scaleShift;
        if (patch.useEmulation !== undefined) comp.useEmulation = !!patch.useEmulation;
        if (patch.props) {
            const nextProps = { ...(comp.props || {}), ...patch.props };
            if (typeof nextProps.hotkey === 'string') {
                nextProps.hotkey = nextProps.hotkey.trim().slice(-1).toLowerCase();
            }
            comp.props = nextProps;
        }
        this.recompile();
    }

    rotateAction() {
        if (this.tool === 'place') {
            this.placeRotation = (this.placeRotation + 1) & 3;
            if (this.ghost) this.ghost.rotation = this.placeRotation;
            return;
        }
        if (this.selection.components.size > 0) {
            const mod = this.getActiveModule();
            this._pushUndo(this._snapshot());
            for (const comp of mod.components) {
                if (this.selection.components.has(comp.id)) {
                    comp.rotation = (comp.rotation + 1) & 3;
                }
            }
            this.recompile();
        }
    }

    deleteSelection() {
        if (this._selectionCount() === 0) return;
        const mod = this.getActiveModule();
        this._pushUndo(this._snapshot());

        if (this.selection.components.size > 0) {
            mod.components = mod.components.filter((c) => !this.selection.components.has(c.id));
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
        if (this._selectionCount() === 0) return;
        this._pushUndo(this._snapshot());
        this._moveSelectionBy(dx, dy);
        this._finalizeMovedGeometry();
        this.recompile();
    }

    toggleRun() {
        this.running = !this.running;
        this._emitUi();
    }

    stepDelta() {
        this.running = false;
        this.compilation.engine.propagate(1);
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

    setSimRate(val) {
        const n = Number(val);
        if (!Number.isFinite(n) || n <= 0) return;
        this.simRate = Math.max(0.25, Math.min(200000, n));
        this._deltaAccum = 0;
        this._emitUi();
    }

    setArrowStep(val) {
        const n = Math.round(Number(val));
        if (!Number.isFinite(n) || n < 1) return;
        this.arrowStep = Math.max(1, Math.min(32, n));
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
        this.clearSelection();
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
        this.clearSelection();
        this.statusMessage = '';
        this.recompile({ warmRestart: false });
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
        const additive = e.shiftKey;

        if (this.tool === 'place' && this.placeModuleId) {
            this._pushUndo(this._snapshot());
            const comp = this._createInstance(this.placeModuleId, gx, gy, this.placeRotation);
            mod.components.push(comp);

            const pins = getComponentWorldPins(comp, this.project);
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
            this._pointer.mode = 'wire';
            this.wireDraft = { x1: gx, y1: gy, x2: gx, y2: gy };
            return;
        }

        // 1. Hit-test any already-selected wire endpoint handle first
        const hitSelectedEnds = [];
        for (const w of mod.wires) {
            if ((this.selection.wires.has(w.id) || this.selection.wireEnds.has(`${w.id}:1`)) &&
                Math.hypot(gfx - w.x1, gfy - w.y1) < 0.42) {
                hitSelectedEnds.push(`${w.id}:1`);
            }
            if ((this.selection.wires.has(w.id) || this.selection.wireEnds.has(`${w.id}:2`)) &&
                Math.hypot(gfx - w.x2, gfy - w.y2) < 0.42) {
                hitSelectedEnds.push(`${w.id}:2`);
            }
        }
        if (hitSelectedEnds.length > 0 && !additive) {
            if (this.selection.components.size === 0 && this.selection.wires.size === 1 && this.selection.wireEnds.size === 0) {
                this.clearSelection();
                for (const key of hitSelectedEnds) this.selection.wireEnds.add(key);
            }
            this._beginDragSelection(gx, gy, null);
            return;
        }

        // 2. Hit-test components (topmost first)
        for (let i = mod.components.length - 1; i >= 0; i--) {
            const comp = mod.components[i];
            if (hitTestComponent(comp, gfx, gfy, this.project)) {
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
                this._beginDragSelection(gx, gy, comp);
                this._emitUi();
                return;
            }
        }

        // 3. Hit-test wire endpoints (direct node / corner selection)
        const hitEnds = [];
        for (const w of mod.wires) {
            if (Math.hypot(gfx - w.x1, gfy - w.y1) < 0.34) hitEnds.push(`${w.id}:1`);
            if (Math.hypot(gfx - w.x2, gfy - w.y2) < 0.34) hitEnds.push(`${w.id}:2`);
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
            this._beginDragSelection(gx, gy, null);
            this._emitUi();
            return;
        }

        // 4. Hit-test wire bodies
        let bestWire = null;
        let bestDist = 0.32;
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
            this._beginDragSelection(gx, gy, null);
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

    _beginDragSelection(gx, gy, clickedComp) {
        this._pointer.mode = 'dragSelection';
        this._pointer.lastSnapGx = gx;
        this._pointer.lastSnapGy = gy;
        this._pointer.clickedComp = clickedComp;
        this._pointer.beforeSnapshot = this._snapshot();
        this._pointer.moved = false;
    }

    _handlePointerMove(e) {
        if (!this.canvas) return;
        const [gfx, gfy] = this._screenToGridFloat(e.clientX, e.clientY);
        const [gx, gy] = [Math.round(gfx), Math.round(gfy)];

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

        if (mode === 'dragSelection') {
            const dx = gx - this._pointer.lastSnapGx;
            const dy = gy - this._pointer.lastSnapGy;
            if (dx !== 0 || dy !== 0) {
                this._moveSelectionBy(dx, dy);
                this._pointer.lastSnapGx = gx;
                this._pointer.lastSnapGy = gy;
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
            const cb = getComponentWorldBounds(comp, this.project);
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

        if (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
            if (this._selectionCount() > 0) {
                e.preventDefault();
                const step = this.arrowStep;
                if (e.key === 'ArrowUp') this.nudgeSelection(0, -step);
                else if (e.key === 'ArrowDown') this.nudgeSelection(0, step);
                else if (e.key === 'ArrowLeft') this.nudgeSelection(-step, 0);
                else if (e.key === 'ArrowRight') this.nudgeSelection(step, 0);
            }
            return;
        }

        const k = e.key.toLowerCase();

        // Check user-bound INPUT_SWITCH hotkeys first (ignore key repeat)
        if (!e.ctrlKey && !e.metaKey && !e.altKey && k.length === 1) {
            const mod = this.getActiveModule();
            const boundSwitches = mod.components.filter(
                (c) => c.moduleId === 'INPUT_SWITCH' && c.props?.hotkey && c.props.hotkey.toLowerCase() === k
            );
            if (boundSwitches.length > 0) {
                e.preventDefault();
                if (!e.repeat) {
                    for (const sw of boundSwitches) {
                        this._toggleSwitchComponent(sw);
                    }
                    this._emitUi();
                }
                return;
            }
        }

        if (k === 'v') this.setTool('select');
        else if (k === 'w') this.setTool('wire');
        else if (k === 'r') this.rotateAction();
        else if (k === 'escape') {
            this.setTool('select');
            this.clearSelection();
            this._emitUi();
        } else if (k === 'delete' || k === 'backspace') {
            this.deleteSelection();
        } else if (k >= '1' && k <= '6') {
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

            const engine = this.compilation.engine;
            if (engine.activeCount > 0) {
                this._deltaAccum += dt * this.simRate;
                if (this._deltaAccum >= 1) {
                    const budget = Math.min(Math.floor(this._deltaAccum), 5000);
                    this._deltaAccum -= Math.floor(this._deltaAccum);
                    const steps = engine.propagate(budget);
                    this._deltasSinceStat += steps;
                }
            } else {
                this._deltaAccum = Math.min(1, this._deltaAccum + dt * this.simRate);
                engine.isOscillating = false;
            }
        }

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
                marquee: this.marquee,
                ghost: this.ghost,
                showInternals: this.showInternals,
                standalonePortStates: this.standalonePortStates,
            });
            this.ctx.restore();
        }

        this._rafId = requestAnimationFrame((nextTs) => this._tick(nextTs));
    }

    getUiSnapshot() {
        const activeMod = this.getActiveModule();
        let selectedComponent = null;
        let selectedModuleDef = null;

        if (
            this.selection.components.size === 1 &&
            this.selection.wires.size === 0 &&
            this.selection.wireEnds.size === 0 &&
            activeMod
        ) {
            const [compId] = this.selection.components;
            const c = activeMod.components.find((item) => item.id === compId);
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
            simRate: this.simRate,
            arrowStep: this.arrowStep,
            clockHz: this.clockHz,
            showInternals: this.showInternals,
            canUndo: this.undoStack.length > 0,
            canRedo: this.redoStack.length > 0,
            selectionSummary: {
                total: this._selectionCount(),
                components: this.selection.components.size,
                wires: this.selection.wires.size,
                wireEnds: this.selection.wireEnds.size,
            },
            selectedComponent,
            selectedModuleDef,
            statusMessage: this.statusMessage,
            ercErrors: this.compilation?.ercErrors || [],
            stats: {
                ...(this.compilation?.stats || { wires: 0, primitives: 0, behavioral: 0 }),
                deltasPerSec: this.deltasPerSec,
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
