import { createBlankProject, createStarterProject } from '../model.js';
import { resolveModuleDef } from '../geometry.js';
import { STANDARD_MODULES } from '../../ics/index.js';
import { DEFAULT_TIMING, clampDelayNs } from '../engine.js';
import { deepClone } from '../clone.js';

const STORAGE_KEY = 'lsim_project_v10';
const SAVE_DEBOUNCE_MS = 350;

function serializeBehavioralState(val) {
    if (!val || typeof val !== 'object') return null;
    if (val.kind === 'ROM') return null; // ROM contents live in comp.props.data
    if (val.kind === 'RAM' && val.memLo) {
        const out = {
            kind: 'RAM',
            addrBits: val.addrBits,
            dataBits: val.dataBits,
            trigger: val.trigger || 'rising',
            lastAddr: val.lastAddr || 0,
            prevClk: val.prevClk || 0,
            memLo: Array.from(val.memLo),
        };
        if (val.dataBits > 32 && val.memHi) {
            out.memHi = Array.from(val.memHi);
        }
        return out;
    }
    if (Object.keys(val).length === 0) return null;
    return deepClone(val);
}

function hydrateUint32(src, size) {
    const arr = new Uint32Array(size);
    if (!src) return arr;
    if (Array.isArray(src) || ArrayBuffer.isView(src)) {
        const len = Math.min(size, src.length);
        for (let i = 0; i < len; i++) {
            arr[i] = Number(src[i]) >>> 0;
        }
    } else if (typeof src === 'object') {
        for (let i = 0; i < size; i++) {
            const v = src[i];
            if (v !== undefined) arr[i] = Number(v) >>> 0;
        }
    }
    return arr;
}

function deserializeBehavioralState(raw) {
    if (!raw || typeof raw !== 'object') return null;
    if (raw.kind === 'ROM') return null;
    if (raw.kind === 'RAM') {
        const addrBits = Math.max(1, Math.min(10, Number(raw.addrBits) || 5));
        const dataBits = Math.max(1, Math.min(64, Number(raw.dataBits) || 5));
        const size = 1 << addrBits;
        return {
            kind: 'RAM',
            addrBits,
            dataBits,
            trigger: raw.trigger || 'rising',
            lastAddr: Number(raw.lastAddr) || 0,
            prevClk: Number(raw.prevClk) || 0,
            memLo: hydrateUint32(raw.memLo, size),
            memHi: hydrateUint32(raw.memHi, size),
            heat: new Uint8Array(size),
        };
    }
    if (Object.keys(raw).length === 0) return null;
    return deepClone(raw);
}

export const persistenceMethods = {
    _extractProjectBundle(parsed) {
        if (!parsed || !parsed.modules || !parsed.rootModuleId || !parsed.modules[parsed.rootModuleId]) {
            return null;
        }
        const { settings = null, simState = null, ...projectOnly } = parsed;
        return { project: projectOnly, settings, simState };
    },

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
    },

    _buildProjectSettings() {
        return {
            running: !!this.running,
            stepMode: this.stepMode,
            clockHz: this.clockHz,
            simTimingMode: this.simTimingMode,
            timedSpeed: this.timedSpeed,
            timedClockHz: this.timedClockHz,
            npnDelayHL: this.npnDelayHL,
            npnDelayLH: this.npnDelayLH,
            diodeDelayHL: this.diodeDelayHL,
            diodeDelayLH: this.diodeDelayLH,
            gridSnap: this.gridSnap,
            afterPlaceTool: this.afterPlaceTool,
            busLanes: this.busLanes,
            busPitch: this.busPitch,
            showInternals: !!this.showInternals,
            xrayMaxDepth: this.xrayMaxDepth,
            xrayAutoLod: !!this.xrayAutoLod,
            showModuleBg: !!this.showModuleBg,
            showFlipFlopInternals: !!this.showFlipFlopInternals,
            showFlipFlopBg: !!this.showFlipFlopBg,
            showFlipFlopSymbols: !!this.showFlipFlopSymbols,
            showGateInternals: !!this.showGateInternals,
            showGateBg: !!this.showGateBg,
            showGateSymbols: !!this.showGateSymbols,
            showSwitchInternals: !!this.showSwitchInternals,
            showInputBg: !!this.showInputBg,
            showModuleLabels: !!this.showModuleLabels,
            moduleLabelPosBox: this.moduleLabelPosBox,
            moduleLabelPlacementBox: this.moduleLabelPlacementBox,
            moduleLabelPosXray: this.moduleLabelPosXray,
            moduleLabelPlacementXray: this.moduleLabelPlacementXray,
            moduleLabelSize: this.moduleLabelSize,
            showCompLabels: !!this.showCompLabels,
            compLabelSide: this.compLabelSide,
            compLabelSize: this.compLabelSize,
            showHotkeys: !!this.showHotkeys,
            hotkeyPlacement: this.hotkeyPlacement,
            hotkeySide: this.hotkeySide,
            showScaleTags: !!this.showScaleTags,
            transistorFx: this.transistorFx,
            projectLocked: !!this.projectLocked,
            activeModuleId: this.activeModuleId,
            camera: {
                zoom: Number(this.camera.zoom.toFixed(4)),
                offsetX: Math.round(this.camera.offsetX),
                offsetY: Math.round(this.camera.offsetY),
            },
        };
    },

    _applyProjectSettings(s) {
        if (!s || typeof s !== 'object') return;
        if (typeof s.running === 'boolean') this.running = s.running;
        if (['delta', 'half-clock', 'full-clock'].includes(s.stepMode)) this.stepMode = s.stepMode;
        if (Number.isFinite(Number(s.clockHz))) {
            const cVal = Number(s.clockHz);
            this.clockHz = cVal < 0 ? -1 : cVal === 0 ? 2 : Math.max(0.001, Math.min(1e6, cVal));
            this._clockAccum = 0;
        }
        if (s.simTimingMode === 'delta' || s.simTimingMode === 'timed') {
            this.simTimingMode = s.simTimingMode;
        }
        if (Number.isFinite(Number(s.timedSpeed))) {
            const tsVal = Number(s.timedSpeed);
            this.timedSpeed = tsVal <= 0 ? -1 : Math.max(0.1, Math.min(1e10, tsVal));
        }
        if (Number.isFinite(Number(s.timedClockHz))) {
            const tcVal = Number(s.timedClockHz);
            this.timedClockHz = tcVal < 0 ? -1 : tcVal === 0 ? 1000000 : Math.max(0.001, Math.min(1e9, tcVal));
            this._nextClockEdgeNs = null;
        }
        if (Number.isFinite(Number(s.npnDelayHL))) {
            this.npnDelayHL = clampDelayNs(s.npnDelayHL, DEFAULT_TIMING.npnDelayHL);
        }
        if (Number.isFinite(Number(s.npnDelayLH))) {
            this.npnDelayLH = clampDelayNs(s.npnDelayLH, DEFAULT_TIMING.npnDelayLH);
        }
        if (Number.isFinite(Number(s.diodeDelayHL))) {
            this.diodeDelayHL = clampDelayNs(s.diodeDelayHL, DEFAULT_TIMING.diodeDelayHL);
        }
        if (Number.isFinite(Number(s.diodeDelayLH))) {
            this.diodeDelayLH = clampDelayNs(s.diodeDelayLH, DEFAULT_TIMING.diodeDelayLH);
        }
        if (Number.isFinite(Number(s.gridSnap)) && Number(s.gridSnap) >= 1) {
            this.gridSnap = Math.max(1, Math.min(16, Math.round(Number(s.gridSnap))));
        }
        if (['keep', 'select', 'hand'].includes(s.afterPlaceTool)) {
            this.afterPlaceTool = s.afterPlaceTool;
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
        if (typeof s.showFlipFlopInternals === 'boolean') this.showFlipFlopInternals = s.showFlipFlopInternals;
        if (typeof s.showFlipFlopBg === 'boolean') this.showFlipFlopBg = s.showFlipFlopBg;
        if (typeof s.showFlipFlopSymbols === 'boolean') this.showFlipFlopSymbols = s.showFlipFlopSymbols;
        if (typeof s.showGateInternals === 'boolean') this.showGateInternals = s.showGateInternals;
        if (typeof s.showGateBg === 'boolean') this.showGateBg = s.showGateBg;
        if (typeof s.showGateSymbols === 'boolean') this.showGateSymbols = s.showGateSymbols;
        if (typeof s.showSwitchInternals === 'boolean') this.showSwitchInternals = s.showSwitchInternals;
        if (typeof s.showInputBg === 'boolean') this.showInputBg = s.showInputBg;
        if (typeof s.showModuleLabels === 'boolean') this.showModuleLabels = s.showModuleLabels;
        const validAnchors = ['center', 'top', 'bottom', 'left', 'right', 'top-left', 'top-right', 'bottom-left', 'bottom-right'];
        const hasSplitModLabels =
            s.moduleLabelPosBox !== undefined ||
            s.moduleLabelPosXray !== undefined ||
            s.moduleLabelPlacementBox !== undefined ||
            s.moduleLabelPlacementXray !== undefined;
        if (hasSplitModLabels) {
            if (validAnchors.includes(s.moduleLabelPosBox)) this.moduleLabelPosBox = s.moduleLabelPosBox;
            if (['inside', 'outside'].includes(s.moduleLabelPlacementBox)) this.moduleLabelPlacementBox = s.moduleLabelPlacementBox;
            if (validAnchors.includes(s.moduleLabelPosXray)) this.moduleLabelPosXray = s.moduleLabelPosXray;
            if (['inside', 'outside'].includes(s.moduleLabelPlacementXray)) this.moduleLabelPlacementXray = s.moduleLabelPlacementXray;
        } else {
            if (s.moduleLabelPos === 'auto') {
                this.moduleLabelPosBox = 'center';
                this.moduleLabelPosXray = 'top';
            } else if (validAnchors.includes(s.moduleLabelPos)) {
                this.moduleLabelPosBox = s.moduleLabelPos;
                this.moduleLabelPosXray = s.moduleLabelPos;
            }
            if (['inside', 'outside'].includes(s.moduleLabelPlacement)) {
                this.moduleLabelPlacementBox = s.moduleLabelPlacement;
                this.moduleLabelPlacementXray = s.moduleLabelPlacement;
            }
        }
        if (Number.isFinite(Number(s.moduleLabelSize)) && Number(s.moduleLabelSize) > 0) {
            this.moduleLabelSize = Math.max(0.5, Math.min(16, Number(s.moduleLabelSize)));
        }
        if (typeof s.showCompLabels === 'boolean') this.showCompLabels = s.showCompLabels;
        if (['auto', 'top', 'bottom', 'left', 'right'].includes(s.compLabelSide)) this.compLabelSide = s.compLabelSide;
        if (Number.isFinite(Number(s.compLabelSize)) && Number(s.compLabelSize) > 0) {
            this.compLabelSize = Math.max(0.5, Math.min(16, Number(s.compLabelSize)));
        }
        if (typeof s.showHotkeys === 'boolean') this.showHotkeys = s.showHotkeys;
        if (['outside', 'inside'].includes(s.hotkeyPlacement)) this.hotkeyPlacement = s.hotkeyPlacement;
        const validHotkeySides = ['auto', 'top', 'bottom', 'left', 'right', 'top-left', 'top-right', 'bottom-left', 'bottom-right'];
        if (validHotkeySides.includes(s.hotkeySide)) this.hotkeySide = s.hotkeySide;
        if (typeof s.showScaleTags === 'boolean') this.showScaleTags = s.showScaleTags;
        if (['off', 'conduction', 'pulse'].includes(s.transistorFx)) this.transistorFx = s.transistorFx;
        if (!this.embedMode) {
            this.projectLocked = typeof s.projectLocked === 'boolean' ? s.projectLocked : false;
            if (this.projectLocked) {
                this.tool = 'hand';
                this.placeModuleId = null;
            } else if (this.tool === 'hand') {
                this.tool = 'select';
            }
        }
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
    },

    _buildSimState() {
        this._syncClockPropsToModel();
        const behavioralStates = {};
        for (const [key, val] of this.behavioralStates.entries()) {
            const serialized = serializeBehavioralState(val);
            if (serialized) behavioralStates[key] = serialized;
        }
        const wireMap = this._captureWireStatesByPos();
        const wireStatesByPos = wireMap ? Object.fromEntries(wireMap.entries()) : {};
        return {
            behavioralStates,
            wireStatesByPos,
        };
    },

    _restoreSimState(simState) {
        this.behavioralStates.clear();
        if (!simState || typeof simState !== 'object') return null;
        if (simState.behavioralStates && typeof simState.behavioralStates === 'object') {
            for (const [key, val] of Object.entries(simState.behavioralStates)) {
                const hydrated = deserializeBehavioralState(val);
                if (hydrated) this.behavioralStates.set(key, hydrated);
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
    },

    _buildFullProjectPayload() {
        return {
            ...this.project,
            settings: this._buildProjectSettings(),
            simState: this._buildSimState(),
        };
    },

    _flushSaveProject({ force = false } = {}) {
        if (this._saveTimer !== null) {
            clearTimeout(this._saveTimer);
            this._saveTimer = null;
        }
        if (!force && !this._savePending) return;
        this._savePending = false;
        this._simRanSinceFlush = false;
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(this._buildFullProjectPayload()));
        } catch {
            // Ignore quota errors
        }
    },

    _saveProject({ immediate = false } = {}) {
        this._savePending = true;
        if (immediate) {
            this._flushSaveProject({ force: true });
            return;
        }
        if (this._saveTimer !== null) {
            clearTimeout(this._saveTimer);
        }
        this._saveTimer = setTimeout(() => {
            this._saveTimer = null;
            this._flushSaveProject();
        }, SAVE_DEBOUNCE_MS);
    },

    newBlankProject() {
        if (this.projectLocked) return;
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
        this._flushSaveProject({ force: true });
    },

    resetDemoProject() {
        if (this.projectLocked) return;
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
        this._flushSaveProject({ force: true });
    },

    exportProjectJson() {
        return JSON.stringify(this._buildFullProjectPayload(), null, 4);
    },

    importProjectJson(jsonText) {
        if (this.projectLocked) return;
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
        this._flushSaveProject({ force: true });
    },
};
