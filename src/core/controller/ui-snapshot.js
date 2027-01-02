import { isPrimitive, getPrimitiveLayout } from '../model.js';
import { resolveModuleDef, getModuleMetrics, getComponentWorldPins, isFreeEndpointComp } from '../geometry.js';
import { STANDARD_MODULES, EMULATORS, LOGIC_GATE_LIST, FLIP_FLOP_LIST, STANDARD_IC_LIST, STANDARD_MODULE_LIST, isStandardModule } from '../../ics/index.js';

function shallowStatsEqual(a, b) {
    if (!a || !b) return false;
    return (
        a.wires === b.wires &&
        a.diodes === b.diodes &&
        a.inverters === b.inverters &&
        a.resistors === b.resistors &&
        a.inputs === b.inputs &&
        a.outputs === b.outputs &&
        a.gates === b.gates &&
        a.flipFlops === b.flipFlops &&
        a.modules === b.modules &&
        a.roms === b.roms &&
        a.rams === b.rams &&
        a.romSummary === b.romSummary &&
        a.ramSummary === b.ramSummary &&
        a.emulated === b.emulated &&
        a.deltasPerSec === b.deltasPerSec &&
        a.clockActualHz === b.clockActualHz &&
        a.activeQueue === b.activeQueue &&
        a.isOscillating === b.isOscillating &&
        a.isPropagating === b.isPropagating &&
        a.lastSettleDeltas === b.lastSettleDeltas &&
        a.timedMode === b.timedMode &&
        a.simTimeNs === b.simTimeNs &&
        a.lastSettleTimeNs === b.lastSettleTimeNs
    );
}

export const uiSnapshotMethods = {
    getStatsSnapshot() {
        const engine = this.compilation?.engine;
        const base = this.compilation?.stats || {
            wires: 0, diodes: 0, inverters: 0, resistors: 0,
            inputs: 0, outputs: 0, gates: 0, flipFlops: 0, modules: 0,
            roms: 0, rams: 0, romSummary: '', ramSummary: '', emulated: 0,
        };
        const activeQueue = engine?.activeCount || 0;
        const isOscillating = !!engine?.isOscillating;
        return {
            wires: base.wires,
            diodes: base.diodes,
            inverters: base.inverters,
            resistors: base.resistors ?? 0,
            inputs: base.inputs ?? 0,
            outputs: base.outputs ?? 0,
            gates: base.gates ?? 0,
            flipFlops: base.flipFlops ?? 0,
            modules: base.modules ?? 0,
            roms: base.roms,
            rams: base.rams,
            romSummary: base.romSummary || '',
            ramSummary: base.ramSummary || '',
            emulated: base.emulated,
            deltasPerSec: this.deltasPerSec,
            clockActualHz: this.clockActualHz,
            activeQueue,
            isOscillating,
            isPropagating: activeQueue > 0 && !isOscillating,
            lastSettleDeltas: engine?.lastSettleDeltas || 0,
            timedMode: !!engine?.timedMode,
            simTimeNs: engine?.simTime || 0,
            lastSettleTimeNs: engine?.lastSettleTimeNs || 0,
        };
    },

    _emitStats({ force = false } = {}) {
        if (!this.onStatsChange) return;
        const next = this.getStatsSnapshot();
        if (!force && shallowStatsEqual(this._lastEmittedStats, next)) {
            return;
        }
        this._lastEmittedStats = next;
        this.onStatsChange(next);
    },

    _getStructuralUiCache(activeMod) {
        const cached = this._cachedStructuralUi;
        if (
            cached &&
            cached.compilation === this.compilation &&
            cached.activeModuleId === this.activeModuleId
        ) {
            return cached;
        }

        // Count direct placements of every custom module and Standard IC across all user schematics
        const usageMap = new Map();
        for (const owner of Object.values(this.project.modules)) {
            const perOwner = new Map();
            for (const c of owner.components) {
                if (isPrimitive(c.moduleId)) continue;
                perOwner.set(c.moduleId, (perOwner.get(c.moduleId) || 0) + 1);
            }
            for (const [targetId, cnt] of perOwner.entries()) {
                let entry = usageMap.get(targetId);
                if (!entry) {
                    entry = { count: 0, usedBy: [] };
                    usageMap.set(targetId, entry);
                }
                entry.count += cnt;
                entry.usedBy.push({ id: owner.id, name: owner.name, count: cnt });
            }
        }

        const modules = Object.values(this.project.modules).map((m) => {
            const u = usageMap.get(m.id);
            return {
                id: m.id,
                name: m.name,
                isRoot: m.id === this.project.rootModuleId,
                isStandard: false,
                defaultScaleShift: m.defaultScaleShift ?? 0,
                emulatorId: m.emulatorId || '',
                componentCount: m.components.length,
                usageCount: u ? u.count : 0,
                usedBy: u ? u.usedBy : [],
            };
        });

        const mapStdEntry = (m) => {
            const u = usageMap.get(m.id);
            return {
                id: m.id,
                name: m.name,
                category: m.category,
                isStandard: true,
                isGate: !!m.isGate,
                gateSymbol: m.gateSymbol || '',
                isFlipFlop: !!m.isFlipFlop,
                ffKind: m.ffKind || '',
                ffSymbol: m.ffSymbol || '',
                inputCount: m.isGate ? (EMULATORS[m.emulatorId]?.inPorts?.length || 0) : 0,
                defaultScaleShift: m.defaultScaleShift ?? 0,
                emulatorId: m.emulatorId || '',
                usageCount: u ? u.count : 0,
                usedBy: u ? u.usedBy : [],
            };
        };

        const logicGates = LOGIC_GATE_LIST.map(mapStdEntry);
        const flipFlops = FLIP_FLOP_LIST.map(mapStdEntry);
        const standardIcs = STANDARD_IC_LIST.map(mapStdEntry);
        const standardModules = STANDARD_MODULE_LIST.map(mapStdEntry);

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

        const next = {
            compilation: this.compilation,
            activeModuleId: this.activeModuleId,
            usageMap,
            modules,
            logicGates,
            flipFlops,
            standardIcs,
            standardModules,
            hotkeyOverrides,
        };
        this._cachedStructuralUi = next;
        return next;
    },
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
                    const pins = getComponentWorldPins(c, this.project, STANDARD_MODULES, this._getMetricsCache());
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
    },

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
                const selMetricsCache = this._getMetricsCache();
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
                    worldPins: getComponentWorldPins(c, this.project, STANDARD_MODULES, selMetricsCache).map((p) => ({
                        name: p.name,
                        x: p.wx,
                        y: p.wy,
                    })),
                };
                if (!selectedComponent.isPrimitive) {
                    selectedModuleDef = resolveModuleDef(this.project, c.moduleId, STANDARD_MODULES);
                    if (selectedModuleDef) {
                        const m = getModuleMetrics(selectedModuleDef, this.project, c.scaleShift, STANDARD_MODULES, null, selMetricsCache);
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

        const {
            usageMap,
            modules,
            logicGates,
            flipFlops,
            standardIcs,
            standardModules,
            hotkeyOverrides,
        } = this._getStructuralUiCache(activeMod);

        if (selectedModuleDef) {
            const u = usageMap.get(selectedModuleDef.id);
            selectedModuleDef = {
                ...selectedModuleDef,
                usageCount: u ? u.count : 0,
                usedBy: u ? u.usedBy : [],
            };
        }

        const activeStandardModule = isStandardModule(this.activeModuleId)
            ? STANDARD_MODULES[this.activeModuleId]
            : null;

        const hygiene = this.compilation?.wireHygiene || { overlaps: [], redundantSplits: [] };

        return {
            modules,
            logicGates,
            flipFlops,
            standardIcs,
            standardModules,
            activeStandardModule,
            isReadOnlyView: this.isReadOnlyView(),
            projectLocked: !!this.projectLocked,
            embedMode: !!this.embedMode,
            activeModuleId: this.activeModuleId,
            isSubmoduleView: this.activeModuleId !== this.project.rootModuleId,
            tool: this.tool,
            placeModuleId: this.placeModuleId,
            busLanes: this.busLanes,
            busPitch: this.busPitch,
            running: this.running,
            stepMode: this.stepMode,
            simTimingMode: this.simTimingMode,
            timedSpeed: this.timedSpeed,
            timedClockHz: this.timedClockHz,
            npnDelayHL: this.npnDelayHL,
            npnDelayLH: this.npnDelayLH,
            diodeDelayHL: this.diodeDelayHL,
            diodeDelayLH: this.diodeDelayLH,
            gridSnap: this.gridSnap,
            afterPlaceTool: this.afterPlaceTool,
            clockHz: this.clockHz,
            clockCount: this.compilation?.clocks?.length || 0,
            hotkeyOverrides,
            showInternals: this.showInternals,
            xrayMaxDepth: this.xrayMaxDepth,
            xrayAutoLod: this.xrayAutoLod,
            showModuleLabels: this.showModuleLabels,
            moduleLabelPosBox: this.moduleLabelPosBox,
            moduleLabelPlacementBox: this.moduleLabelPlacementBox,
            moduleLabelPosXray: this.moduleLabelPosXray,
            moduleLabelPlacementXray: this.moduleLabelPlacementXray,
            moduleLabelSize: this.moduleLabelSize,
            showCompLabels: this.showCompLabels,
            compLabelSide: this.compLabelSide,
            compLabelSize: this.compLabelSize,
            showHotkeys: this.showHotkeys,
            hotkeyPlacement: this.hotkeyPlacement,
            hotkeySide: this.hotkeySide,
            showModuleBg: this.showModuleBg,
            showFlipFlopInternals: this.showFlipFlopInternals,
            showFlipFlopBg: this.showFlipFlopBg,
            showFlipFlopSymbols: this.showFlipFlopSymbols,
            showGateInternals: this.showGateInternals,
            showGateBg: this.showGateBg,
            showGateSymbols: this.showGateSymbols,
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
        };
    },

    _emitUi() {
        this._markRenderDirty();
        if (this.onUiChange) this.onUiChange(this.getUiSnapshot());
        this._emitStats();
    },
};
