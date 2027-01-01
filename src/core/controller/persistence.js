import { createBlankProject, createStarterProject } from '../model.js';
import { resolveModuleDef } from '../geometry.js';
import { STANDARD_MODULES } from '../../ics/index.js';
import { DEFAULT_TIMING, clampDelayNs } from '../engine.js';

const STORAGE_KEY = 'lsim_project_v10';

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
            simRate: this.simRate,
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
            showGateInternals: !!this.showGateInternals,
            showGateBg: !!this.showGateBg,
            showGateSymbols: !!this.showGateSymbols,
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
    },

    _applyProjectSettings(s) {
        if (!s || typeof s !== 'object') return;
        if (typeof s.running === 'boolean') this.running = s.running;
        if (['delta', 'half-clock', 'full-clock'].includes(s.stepMode)) this.stepMode = s.stepMode;
        if (Number.isFinite(Number(s.clockHz))) {
            const cVal = Number(s.clockHz);
            this.clockHz = cVal < 0 ? -1 : cVal === 0 ? 0 : Math.max(0.001, Math.min(1e6, cVal));
            this._clockAccum = 0;
        }
        if (Number.isFinite(Number(s.simRate)) && Number(s.simRate) > 0) {
            this.simRate = Math.max(0.05, Math.min(10000000, Number(s.simRate)));
            this._deltaAccum = 0;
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
            this.timedClockHz = tcVal < 0 ? -1 : tcVal === 0 ? 0 : Math.max(0.001, Math.min(1e9, tcVal));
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
        if (typeof s.showGateInternals === 'boolean') this.showGateInternals = s.showGateInternals;
        if (typeof s.showGateBg === 'boolean') this.showGateBg = s.showGateBg;
        if (typeof s.showGateSymbols === 'boolean') this.showGateSymbols = s.showGateSymbols;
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
    },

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
    },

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
    },

    _buildFullProjectPayload() {
        return {
            ...this.project,
            settings: this._buildProjectSettings(),
            simState: this._buildSimState(),
        };
    },

    _saveProject() {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(this._buildFullProjectPayload()));
        } catch {
            // Ignore quota errors
        }
    },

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
    },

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
    },

    exportProjectJson() {
        return JSON.stringify(this._buildFullProjectPayload(), null, 4);
    },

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
    },
};
