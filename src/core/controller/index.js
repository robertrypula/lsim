import { isPrimitive } from '../model.js';
import { resolveModuleDef, wouldCreateCycle } from '../geometry.js';
import { compileProject } from '../compiler.js';
import { deepClone } from '../clone.js';
import { DEFAULT_TIMING, clampDelayNs } from '../engine.js';
import { STANDARD_MODULES, isStandardModule } from '../../ics/index.js';
import { persistenceMethods } from './persistence.js';
import { clipboardMethods } from './clipboard.js';
import { createEmptySelection, selectionMethods } from './selection.js';
import { moduleMethods } from './modules.js';
import { memoryMethods } from './memory.js';
import { simulationMethods } from './simulation.js';
import { cameraMethods } from './camera.js';
import { pointerMethods } from './pointer.js';
import { keyboardMethods } from './keyboard.js';
import { uiSnapshotMethods } from './ui-snapshot.js';

export class SimulatorController {
    constructor(onUiChange, onCursorChange = null, onMemoryTick = null, onZoomChange = null, onStatsChange = null) {
        this.onUiChange = onUiChange;
        this.onCursorChange = onCursorChange;
        this.onMemoryTick = onMemoryTick;
        this.onZoomChange = onZoomChange;
        this.onStatsChange = onStatsChange;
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

        const isMobileTouch =
            typeof window !== 'undefined' &&
            window.innerWidth <= 768 &&
            (window.matchMedia?.('(pointer: coarse)').matches || 'ontouchstart' in window);
        this.tool = isMobileTouch ? 'hand' : 'select';
        this.afterPlaceTool = 'select'; // 'keep' | 'select' | 'hand'
        this.placeModuleId = null;
        this.placeRotation = 0;
        this.placeFlipX = false;
        this.placeFlipY = false;
        this.selection = createEmptySelection();
        this.gridSnap = 2;
        this.busLanes = 1;
        this.busPitch = 1;
        this.snapPreview = null;
        this._ghostTarget = null;
        this.wireFlipCorner = false;
        this.showInternals = false;
        this.xrayMaxDepth = 0; // 0 = All (unlimited, guarded safely at 64)
        this.xrayAutoLod = true;
        this.showModuleLabels = true;
        this.moduleLabelPosBox = 'center';
        this.moduleLabelPlacementBox = 'inside';
        this.moduleLabelPosXray = 'top';
        this.moduleLabelPlacementXray = 'outside';
        this.moduleLabelSize = 1.5;
        this.showCompLabels = true;
        this.compLabelSide = 'auto';
        this.compLabelSize = 1.5;
        this.showHotkeys = true;
        this.hotkeyPlacement = 'outside';
        this.hotkeySide = 'auto';
        this.showModuleBg = true;
        this.showFlipFlopInternals = false;
        this.showFlipFlopBg = true;
        this.showFlipFlopSymbols = true;
        this.showGateInternals = false;
        this.showGateBg = true;
        this.showGateSymbols = true;
        this.showSwitchInternals = false;
        this.showInputBg = true;
        this.showScaleTags = true;
        this.transistorFx = 'pulse'; // 'off' | 'conduction' | 'pulse'
        this.projectLocked = false;
        this.embedMode = false;
        this._autoFitOnMount = false;
        this._preLockXRay = null;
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
        this.simTimingMode = DEFAULT_TIMING.mode;
        this.timedSpeed = 250; // ns/s in Timed mode (-1 = MAX instant)
        this.timedClockHz = 1000000; // Simulated clock Hz in Timed mode (1 MHz = 500 ns half-period)
        this.npnDelayHL = DEFAULT_TIMING.npnDelayHL;
        this.npnDelayLH = DEFAULT_TIMING.npnDelayLH;
        this.diodeDelayHL = DEFAULT_TIMING.diodeDelayHL;
        this.diodeDelayLH = DEFAULT_TIMING.diodeDelayLH;
        this.clockHz = 2;      // >0 = target Hz, -1 = MAX (uncapped)
        this._clockAccum = 0;
        this._nextClockEdgeNs = null;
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
        this._applyUrlModeParams();
        if (this.projectLocked) {
            this.tool = 'hand';
            this.placeModuleId = null;
        }
        const restoredWireStates = loaded.simState
            ? this._restoreSimState(loaded.simState)
            : null;

        this.undoStack = [];
        this.redoStack = [];
        this._saveTimer = null;
        this._savePending = false;
        this._simRanSinceFlush = false;
        this._renderDirty = true;
        this._cachedStructuralUi = null;
        this._lastEmittedStats = null;

        this._pointer = {
            mode: null,
            activePointerId: null,
            pointerType: 'mouse',
            panIsHand: false,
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
        this._activePointers = new Map();
        this._pinch = { prevDist: 0, prevMidX: 0, prevMidY: 0 };
        this._lastTap = { time: 0, x: 0, y: 0 };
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
        if (this._autoFitOnMount) {
            this._autoFitOnMount = false;
            this.fitView();
        }

        this._bindEvents();
        this._onLifecycleFlush = () => {
            if (this._savePending || this._simRanSinceFlush) {
                this._flushSaveProject({ force: true });
            }
        };
        this._onVisibilityChange = () => {
            if (document.visibilityState === 'hidden') {
                this._onLifecycleFlush();
            }
        };
        window.addEventListener('pagehide', this._onLifecycleFlush);
        window.addEventListener('beforeunload', this._onLifecycleFlush);
        document.addEventListener('visibilitychange', this._onVisibilityChange);

        this._markRenderDirty();
        this._lastFrameTs = performance.now();
        this._rafId = requestAnimationFrame((ts) => this._tick(ts));
        this._emitUi();
    }

    _markRenderDirty() {
        this._renderDirty = true;
    }

    unmount() {
        if (this._rafId) cancelAnimationFrame(this._rafId);
        if (this._resizeObserver) this._resizeObserver.disconnect();
        if (this._onLifecycleFlush) {
            window.removeEventListener('pagehide', this._onLifecycleFlush);
            window.removeEventListener('beforeunload', this._onLifecycleFlush);
            this._onLifecycleFlush = null;
        }
        if (this._onVisibilityChange) {
            document.removeEventListener('visibilitychange', this._onVisibilityChange);
            this._onVisibilityChange = null;
        }
        this._flushSaveProject({ force: this._savePending });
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
        this._markRenderDirty();
    }

    getActiveModule() {
        return resolveModuleDef(this.project, this.activeModuleId, STANDARD_MODULES);
    }

    isReadOnlyView() {
        return this.projectLocked || isStandardModule(this.activeModuleId);
    }

    _applyUrlModeParams() {
        if (typeof window === 'undefined' || !window.location?.search) return;
        try {
            const params = new URLSearchParams(window.location.search);
            const isTruthy = (val) => val === '' || val === '1' || val === 'true';
            if (params.has('embed') && isTruthy(params.get('embed'))) {
                this.embedMode = true;
                this.projectLocked = true;
                this._autoFitOnMount = true;
            } else if (
                (params.has('lock') && isTruthy(params.get('lock'))) ||
                (params.has('locked') && isTruthy(params.get('locked')))
            ) {
                this.projectLocked = true;
            }
            if (params.has('fit') && isTruthy(params.get('fit'))) {
                this._autoFitOnMount = true;
            }
        } catch {
            // Ignore malformed query string
        }
    }

    setProjectLocked(locked) {
        const next = !!locked;
        if (!next && this.embedMode) return;
        if (this.projectLocked === next) return;
        this.projectLocked = next;
        this.cancelPointerInteraction();
        this.clearSelection();
        this.statusMessage = '';
        if (next) {
            this._preLockXRay = {
                showInternals: this.showInternals,
                showFlipFlopInternals: this.showFlipFlopInternals,
                showGateInternals: this.showGateInternals,
            };
            this.tool = 'hand';
            this.placeModuleId = null;
            this.ghost = null;
        } else {
            if (this._preLockXRay) {
                this.showInternals = this._preLockXRay.showInternals;
                this.showFlipFlopInternals = this._preLockXRay.showFlipFlopInternals;
                this.showGateInternals = this._preLockXRay.showGateInternals;
                this._preLockXRay = null;
            }
            if (this.tool === 'hand') {
                this.tool = 'select';
            }
        }
        this._saveProject();
        this._emitUi();
    }

    toggleLockedXRay() {
        const next = !(this.showInternals || this.showFlipFlopInternals || this.showGateInternals);
        this.showInternals = next;
        this.showFlipFlopInternals = next;
        this.showGateInternals = next;
        this._saveProject();
        this._emitUi();
    }

    _gridTol(pxRadius) {
        return Math.max(0.55, pxRadius / (this.camera.gridSize * this.camera.zoom));
    }

    _snapVal(val, snap = this.gridSnap) {
        const s = Math.max(1, snap | 0);
        return Math.round(val / s) * s;
    }

    _getMetricsCache() {
        return this.compilation?.metricsCache || new Map();
    }

    clearStatusMessage() {
        if (!this.statusMessage) return;
        this.statusMessage = '';
        this._emitUi();
    }

    _pruneTransistorTracker() {
        if (!this.transistorTracker || this.transistorTracker.size === 0) return;
        const views = this.compilation?.instanceViews;
        if (!views) {
            this.transistorTracker.clear();
            return;
        }
        for (const key of this.transistorTracker.keys()) {
            const sep = key.lastIndexOf('/');
            if (sep <= 0) {
                this.transistorTracker.delete(key);
                continue;
            }
            const instPath = key.slice(0, sep);
            const compId = key.slice(sep + 1);
            const view = views.get(instPath);
            if (!view || !view.compToPrimNodeId?.has(compId)) {
                this.transistorTracker.delete(key);
            }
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

    recompile({ warmRestart = true, prevWireStateOverride = null } = {}) {
        this._releaseAllButtons();
        this._nextClockEdgeNs = null;
        const prevWireStateByPos = prevWireStateOverride || (warmRestart ? this._captureWireStatesByPos() : null);
        this.compilation = compileProject(this.project, this.activeModuleId, {
            behavioralStates: this.behavioralStates,
            portTestStates: this.standalonePortStates,
            prevWireStateByPos,
            timing: {
                mode: this.simTimingMode,
                npnDelayHL: this.npnDelayHL,
                npnDelayLH: this.npnDelayLH,
                diodeDelayHL: this.diodeDelayHL,
                diodeDelayLH: this.diodeDelayLH,
            },
        });

        if (this.standalonePortStates.size > 0 && this.compilation?.standaloneInputPorts) {
            for (const pid of this.standalonePortStates.keys()) {
                if (!this.compilation.standaloneInputPorts.has(pid)) {
                    this.standalonePortStates.delete(pid);
                }
            }
        }

        this._pruneTransistorTracker();

        // Close memory drawer if its component was deleted
        if (this.openMemoryCompId) {
            const exists = this.getActiveModule()?.components.some((c) => c.id === this.openMemoryCompId);
            if (!exists) this.openMemoryCompId = null;
        }

        this._cachedStructuralUi = null;
        this._markRenderDirty();
        this._saveProject();
        this._emitUi();
        this._emitMemorySnapshot();
    }

    _snapshot() {
        return deepClone(this.project);
    }

    _restoreSnapshot(snap) {
        this.project = snap;
    }

    _pushUndo(snap) {
        this.undoStack.push(snap);
        if (this.undoStack.length > 60) this.undoStack.shift();
        this.redoStack.length = 0;
    }

    undo() {
        if (this.projectLocked || this.undoStack.length === 0) return;
        this.redoStack.push(this._snapshot());
        this._restoreSnapshot(this.undoStack.pop());
        if (!this.project.modules[this.activeModuleId]) {
            this.activeModuleId = this.project.rootModuleId;
        }
        this.clearSelection();
        this.recompile();
    }

    redo() {
        if (this.projectLocked || this.redoStack.length === 0) return;
        this.undoStack.push(this._snapshot());
        this._restoreSnapshot(this.redoStack.pop());
        if (!this.project.modules[this.activeModuleId]) {
            this.activeModuleId = this.project.rootModuleId;
        }
        this.clearSelection();
        this.recompile();
    }

    setTool(tool, moduleId = null) {
        if (this.projectLocked && tool !== 'hand') return;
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
        this._ghostTarget = null;
        this._emitUi();
    }

    setAfterPlaceTool(mode) {
        if (!['keep', 'select', 'hand'].includes(mode)) return;
        if (this.afterPlaceTool === mode) return;
        this.afterPlaceTool = mode;
        this._saveProject();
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

    setGridSnap(val) {
        const n = Math.round(Number(val));
        if (!Number.isFinite(n) || n < 1) return;
        this.gridSnap = Math.max(1, Math.min(16, n));
        this._saveProject();
        this._emitUi();
    }

    setModuleDisplayMode(mode) {
        if (mode === 'box') {
            this.showInternals = false;
        } else if (mode === 'xray') {
            this.showInternals = true;
        } else {
            return;
        }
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

    setModuleLabelPosBox(pos) {
        const valid = ['center', 'top', 'bottom', 'left', 'right', 'top-left', 'top-right', 'bottom-left', 'bottom-right'];
        if (!valid.includes(pos)) return;
        this.moduleLabelPosBox = pos;
        this._saveProject();
        this._emitUi();
    }

    setModuleLabelPlacementBox(placement) {
        if (!['inside', 'outside'].includes(placement)) return;
        this.moduleLabelPlacementBox = placement;
        this._saveProject();
        this._emitUi();
    }

    setModuleLabelPosXray(pos) {
        const valid = ['center', 'top', 'bottom', 'left', 'right', 'top-left', 'top-right', 'bottom-left', 'bottom-right'];
        if (!valid.includes(pos)) return;
        this.moduleLabelPosXray = pos;
        this._saveProject();
        this._emitUi();
    }

    setModuleLabelPlacementXray(placement) {
        if (!['inside', 'outside'].includes(placement)) return;
        this.moduleLabelPlacementXray = placement;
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
        if (!['auto', 'top', 'bottom', 'left', 'right'].includes(side)) return;
        this.compLabelSide = side;
        this._saveProject();
        this._emitUi();
    }

    toggleShowHotkeys() {
        this.showHotkeys = !this.showHotkeys;
        this._saveProject();
        this._emitUi();
    }

    setHotkeyPlacement(placement) {
        if (!['outside', 'inside'].includes(placement)) return;
        this.hotkeyPlacement = placement;
        this._saveProject();
        this._emitUi();
    }

    setHotkeySide(side) {
        const valid = ['auto', 'top', 'bottom', 'left', 'right', 'top-left', 'top-right', 'bottom-left', 'bottom-right'];
        if (!valid.includes(side)) return;
        this.hotkeySide = side;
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

    setFlipFlopDisplayMode(mode) {
        if (mode === 'symbol') {
            this.showFlipFlopInternals = false;
            this.showFlipFlopSymbols = true;
        } else if (mode === 'box') {
            this.showFlipFlopInternals = false;
            this.showFlipFlopSymbols = false;
        } else if (mode === 'xray') {
            this.showFlipFlopInternals = true;
        } else {
            return;
        }
        this._saveProject();
        this._emitUi();
    }

    toggleShowFlipFlopBg() {
        this.showFlipFlopBg = !this.showFlipFlopBg;
        this._saveProject();
        this._emitUi();
    }

    setGateDisplayMode(mode) {
        if (mode === 'symbol') {
            this.showGateInternals = false;
            this.showGateSymbols = true;
        } else if (mode === 'box') {
            this.showGateInternals = false;
            this.showGateSymbols = false;
        } else if (mode === 'xray') {
            this.showGateInternals = true;
        } else {
            return;
        }
        this._saveProject();
        this._emitUi();
    }

    toggleShowGateBg() {
        this.showGateBg = !this.showGateBg;
        this._saveProject();
        this._emitUi();
    }

    setInputDisplayMode(mode) {
        if (mode === 'symbol') {
            this.showSwitchInternals = false;
        } else if (mode === 'xray') {
            this.showSwitchInternals = true;
        } else {
            return;
        }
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

    setSimTimingMode(mode) {
        if (mode !== 'delta' && mode !== 'timed') return;
        if (this.simTimingMode === mode) return;
        this.simTimingMode = mode;
        this._nextClockEdgeNs = null;
        this.recompile({ warmRestart: true });
    }

    setGlobalDelay(key, val) {
        const validKeys = ['npnDelayHL', 'npnDelayLH', 'diodeDelayHL', 'diodeDelayLH'];
        if (!validKeys.includes(key)) return;
        const clamped = clampDelayNs(val, DEFAULT_TIMING[key]);
        if (this[key] === clamped) return;
        this[key] = clamped;
        this.recompile({ warmRestart: true });
    }

    applyTimingPreset(preset) {
        if (!preset || typeof preset !== 'object') return;
        if (preset.npnDelayHL !== undefined) this.npnDelayHL = clampDelayNs(preset.npnDelayHL, DEFAULT_TIMING.npnDelayHL);
        if (preset.npnDelayLH !== undefined) this.npnDelayLH = clampDelayNs(preset.npnDelayLH, DEFAULT_TIMING.npnDelayLH);
        if (preset.diodeDelayHL !== undefined) this.diodeDelayHL = clampDelayNs(preset.diodeDelayHL, DEFAULT_TIMING.diodeDelayHL);
        if (preset.diodeDelayLH !== undefined) this.diodeDelayLH = clampDelayNs(preset.diodeDelayLH, DEFAULT_TIMING.diodeDelayLH);
        this.recompile({ warmRestart: true });
    }
}

Object.assign(
    SimulatorController.prototype,
    persistenceMethods,
    clipboardMethods,
    selectionMethods,
    moduleMethods,
    memoryMethods,
    simulationMethods,
    cameraMethods,
    pointerMethods,
    keyboardMethods,
    uiSnapshotMethods
);
