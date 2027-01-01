import { SimEngine, NodeType, DEFAULT_TIMING, clampDelayNs } from './engine.js';
import { PRIMITIVES, PinRole, isPrimitive } from './model.js';
import {
    resolveModuleDef,
    getComponentWorldPins,
    computeJunctionDots,
    analyzeWireHygiene,
} from './geometry.js';
import { clampDataBits, bigIntToLoHi } from './memory-format.js';
import { STANDARD_MODULES, EMULATORS } from '../ics/index.js';

const ERC_SIGNAL_DRIVER = 1 << 0;
const ERC_SIGNAL_LOAD = 1 << 1;
const ERC_BASE_DRIVER = 1 << 2;
const ERC_BASE_LOAD = 1 << 3;
const ERC_MODULE_PORT = 1 << 4;

class DisjointSet {
    constructor() {
        this.parent = [];
    }
    add() {
        const id = this.parent.length;
        this.parent.push(id);
        return id;
    }
    find(i) {
        while (this.parent[i] !== i) {
            this.parent[i] = this.parent[this.parent[i]];
            i = this.parent[i];
        }
        return i;
    }
    union(a, b) {
        const ra = this.find(a);
        const rb = this.find(b);
        if (ra !== rb) this.parent[ra] = rb;
    }
}

function createMemoryMasks(dataBits) {
    const loBits = Math.min(32, dataBits);
    const hiBits = Math.max(0, dataBits - 32);
    const maskLo = loBits >= 32 ? 0xffffffff : ((1 << loBits) - 1) >>> 0;
    const maskHi = hiBits === 0 ? 0 : (hiBits >= 32 ? 0xffffffff : ((1 << hiBits) - 1) >>> 0);
    return { loBits, hiBits, maskLo, maskHi };
}

function loadRawIntoMem(raw, memLo, memHi, size, dataBits) {
    for (let i = 0; i < size; i++) {
        if (i < raw.length && raw[i] !== undefined && raw[i] !== 0 && raw[i] !== '0') {
            const { lo, hi } = bigIntToLoHi(raw[i], dataBits);
            memLo[i] = lo;
            memHi[i] = hi;
        } else {
            memLo[i] = 0;
            memHi[i] = 0;
        }
    }
}

function createRomEmulator(addrBits, dataBits) {
    const size = 1 << addrBits;
    const { loBits, hiBits, maskLo, maskHi } = createMemoryMasks(dataBits);

    return {
        createState(comp) {
            const memLo = new Uint32Array(size);
            const memHi = new Uint32Array(size);
            const heat = new Uint8Array(size);
            loadRawIntoMem(comp.props?.data || [], memLo, memHi, size, dataBits);
            return { memLo, memHi, heat, lastAddr: 0, addrBits, dataBits, kind: 'ROM' };
        },
        emulate(wires, inWires, outBuf, state) {
            let addr = 0;
            for (let i = 0; i < addrBits; i++) {
                const w = inWires[i];
                if (w >= 0 && wires[w]) addr |= 1 << i;
            }
            state.lastAddr = addr;
            state.heat[addr] = 255;

            const lo = (state.memLo[addr] & maskLo) >>> 0;
            for (let i = 0; i < loBits; i++) {
                outBuf[i] = (lo >>> i) & 1;
            }
            if (hiBits > 0) {
                const hi = (state.memHi[addr] & maskHi) >>> 0;
                for (let i = 0; i < hiBits; i++) {
                    outBuf[32 + i] = (hi >>> i) & 1;
                }
            }
        },
    };
}

function createRamEmulator(addrBits, dataBits, trigger) {
    const size = 1 << addrBits;
    const { loBits, hiBits, maskLo, maskHi } = createMemoryMasks(dataBits);
    const isRising = trigger !== 'level';
    const addrOffset = isRising ? 2 : 1;
    const dataInOffset = addrOffset + addrBits;

    return {
        createState(comp) {
            const memLo = new Uint32Array(size);
            const memHi = new Uint32Array(size);
            const heat = new Uint8Array(size);
            loadRawIntoMem(comp.props?.data || [], memLo, memHi, size, dataBits);
            return { memLo, memHi, heat, lastAddr: 0, prevClk: 0, addrBits, dataBits, trigger, kind: 'RAM' };
        },
        emulate(wires, inWires, outBuf, state) {
            const clk = isRising ? (inWires[0] >= 0 ? wires[inWires[0]] : 0) : 0;
            const weIdx = isRising ? 1 : 0;
            const we = inWires[weIdx] >= 0 ? wires[inWires[weIdx]] : 0;

            let addr = 0;
            for (let i = 0; i < addrBits; i++) {
                const w = inWires[addrOffset + i];
                if (w >= 0 && wires[w]) addr |= 1 << i;
            }
            state.lastAddr = addr;
            state.heat[addr] = 255;

            const shouldWrite = isRising
                ? (clk === 1 && state.prevClk === 0 && we === 1)
                : (we === 1);
            if (isRising) state.prevClk = clk;

            if (shouldWrite) {
                let dLo = 0;
                for (let i = 0; i < loBits; i++) {
                    const w = inWires[dataInOffset + i];
                    if (w >= 0 && wires[w]) dLo |= (1 << i);
                }
                state.memLo[addr] = (dLo & maskLo) >>> 0;

                if (hiBits > 0) {
                    let dHi = 0;
                    for (let i = 0; i < hiBits; i++) {
                        const w = inWires[dataInOffset + 32 + i];
                        if (w >= 0 && wires[w]) dHi |= (1 << i);
                    }
                    state.memHi[addr] = (dHi & maskHi) >>> 0;
                }
            }

            const lo = (state.memLo[addr] & maskLo) >>> 0;
            for (let i = 0; i < loBits; i++) {
                outBuf[i] = (lo >>> i) & 1;
            }
            if (hiBits > 0) {
                const hi = (state.memHi[addr] & maskHi) >>> 0;
                for (let i = 0; i < hiBits; i++) {
                    outBuf[32 + i] = (hi >>> i) & 1;
                }
            }
        },
    };
}

export function compileProject(
    project,
    activeModuleId,
    {
        behavioralStates = new Map(),
        portTestStates = new Map(),
        prevWireStateByPos = null,
        timing = DEFAULT_TIMING,
    } = {}
) {
    const dsu = new DisjointSet();
    const pendingPrimitives = [];
    const pendingBehavioral = [];
    const pendingExtDrivers = [];
    const pendingStandalonePorts = [];
    const ercTags = [];
    const rawViews = new Map();
    const metricsCache = new Map();
    const junctionDotsCache = new Map();
    let inputCount = 0;
    let outputCount = 0;
    let gateCount = 0;
    let flipFlopCount = 0;
    let moduleInstCount = 0;
    const romSpecs = [];
    const ramSpecs = [];

    const rootMod = resolveModuleDef(project, activeModuleId, STANDARD_MODULES);
    if (!rootMod) {
        const emptyEngine = new SimEngine();
        emptyEngine.compile();
        return {
            engine: emptyEngine,
            instanceViews: new Map(),
            clocks: [],
            standaloneInputPorts: new Set(),
            errorWires: new Set(),
            floatingWires: new Set(),
            ercErrors: [],
            wireHygiene: { overlaps: [], redundantSplits: [] },
            stats: {
                wires: 0, diodes: 0, inverters: 0, resistors: 0,
                inputs: 0, outputs: 0, gates: 0, flipFlops: 0, modules: 0,
                roms: 0, rams: 0, romSummary: '', ramSummary: '', emulated: 0,
            },
        };
    }

    const addErcTag = (
        dsuNode,
        flag,
        scope,
        { isBaseLoad = false, isSignalDriver = false, isInputSource = false } = {}
    ) => {
        if (dsuNode < 0) return;
        ercTags.push({ dsuNode, flag, scope, isBaseLoad, isSignalDriver, isInputSource });
    };

    function visit(moduleDef, instancePath, parentPortDsuMap, ancestors) {
        const pointToDsu = new Map();
        const getPointDsu = (x, y) => {
            const k = `${x},${y}`;
            let id = pointToDsu.get(k);
            if (id === undefined) {
                id = dsu.add();
                pointToDsu.set(k, id);
            }
            return id;
        };

        const wireToDsu = new Map();
        for (const w of moduleDef.wires) {
            const p1 = getPointDsu(w.x1, w.y1);
            const p2 = getPointDsu(w.x2, w.y2);
            dsu.union(p1, p2);
            wireToDsu.set(w.id, p1);
        }

        for (const comp of moduleDef.components) {
            const pins = getComponentWorldPins(comp, project, STANDARD_MODULES, metricsCache);
            const pinDsu = pins.map((p) => getPointDsu(p.wx, p.wy));

            if (isPrimitive(comp.moduleId)) {
                const prim = PRIMITIVES[comp.moduleId];

                for (let i = 0; i < pins.length; i++) {
                    const pin = pins[i];
                    if (pin.role === PinRole.SIGNAL_DRIVER) {
                        addErcTag(pinDsu[i], ERC_SIGNAL_DRIVER, moduleDef.name, {
                            isSignalDriver: true,
                            isInputSource: !!prim.isExternalDriver,
                        });
                    } else if (pin.role === PinRole.SIGNAL_LOAD) {
                        addErcTag(pinDsu[i], ERC_SIGNAL_LOAD, moduleDef.name);
                    } else if (pin.role === PinRole.BASE_DRIVER) {
                        addErcTag(pinDsu[i], ERC_BASE_DRIVER, moduleDef.name);
                    } else if (pin.role === PinRole.BASE_LOAD) {
                        addErcTag(pinDsu[i], ERC_BASE_LOAD, moduleDef.name, { isBaseLoad: true });
                    } else if (pin.role === PinRole.PORT) {
                        addErcTag(pinDsu[i], ERC_MODULE_PORT, moduleDef.name);
                    }
                }

                if (prim.isPort) {
                    const portId = comp.props?.portId;
                    if (parentPortDsuMap && parentPortDsuMap.has(portId)) {
                        dsu.union(pinDsu[0], parentPortDsuMap.get(portId));
                    } else if (!parentPortDsuMap) {
                        pendingStandalonePorts.push({
                            instancePath,
                            compId: comp.id,
                            dsuNode: pinDsu[0],
                            scope: moduleDef.name,
                        });
                    }
                } else if (prim.isExternalDriver) {
                    inputCount++;
                    const initialClosed = prim.isMomentary
                        ? (comp.props?.activeHigh !== false)
                        : !!comp.props?.closed;
                    pendingExtDrivers.push({
                        instancePath,
                        compId: comp.id,
                        dsuNode: pinDsu[0],
                        initialClosed,
                        isClock: !!prim.isClock,
                    });
                } else if (prim.isMemory) {
                    const addrBits = Math.max(1, Math.min(10, Number(comp.props?.addrBits) || (comp.moduleId === 'ROM' ? 8 : 5)));
                    const dataBits = clampDataBits(comp.props?.dataBits ?? 5);
                    if (comp.moduleId === 'ROM') romSpecs.push(`${1 << addrBits}×${dataBits}b`);
                    else if (comp.moduleId === 'RAM') ramSpecs.push(`${1 << addrBits}×${dataBits}b`);
                    const inDsu = [];
                    const outDsu = [];
                    for (let i = 0; i < pins.length; i++) {
                        if (pins[i].kind === 'dataOut') outDsu.push(pinDsu[i]);
                        else inDsu.push(pinDsu[i]);
                    }
                    const memPath = `${instancePath}/${comp.id}`;
                    const emulator = comp.moduleId === 'ROM'
                        ? createRomEmulator(addrBits, dataBits)
                        : createRamEmulator(addrBits, dataBits, comp.props?.trigger || 'rising');

                    pendingBehavioral.push({
                        instancePath: memPath,
                        parentPath: instancePath,
                        compId: comp.id,
                        emulator,
                        comp,
                        inDsu,
                        outDsu,
                        isBuiltInMemory: true,
                    });
                } else if (prim.nodeType !== undefined) {
                    const isDiode = prim.nodeType === NodeType.DIODE;
                    const globalHL = isDiode
                        ? clampDelayNs(timing?.diodeDelayHL, DEFAULT_TIMING.diodeDelayHL)
                        : clampDelayNs(timing?.npnDelayHL, DEFAULT_TIMING.npnDelayHL);
                    const globalLH = isDiode
                        ? clampDelayNs(timing?.diodeDelayLH, DEFAULT_TIMING.diodeDelayLH)
                        : clampDelayNs(timing?.npnDelayLH, DEFAULT_TIMING.npnDelayLH);
                    const delayHL = comp.delayHL !== null && comp.delayHL !== undefined
                        ? clampDelayNs(comp.delayHL, globalHL)
                        : globalHL;
                    const delayLH = comp.delayLH !== null && comp.delayLH !== undefined
                        ? clampDelayNs(comp.delayLH, globalLH)
                        : globalLH;
                    pendingPrimitives.push({
                        instancePath,
                        compId: comp.id,
                        type: prim.nodeType,
                        inDsu: pinDsu[0],
                        outDsu: pinDsu[1],
                        delayHL,
                        delayLH,
                        nodeId: -1,
                    });
                } else if (comp.moduleId === 'LED_PROBE' || comp.moduleId === 'SEVEN_SEG' || comp.moduleId === 'BUS_DISPLAY') {
                    outputCount++;
                }
            } else {
                const childMod = resolveModuleDef(project, comp.moduleId, STANDARD_MODULES);
                if (!childMod || ancestors.has(childMod.id)) continue;
                if (childMod.isGate) gateCount++;
                else if (childMod.isFlipFlop) flipFlopCount++;
                else moduleInstCount++;

                const childPath = `${instancePath}/${comp.id}`;
                const emuId = comp.useEmulation && childMod.emulatorId ? childMod.emulatorId : '';
                const emulator = emuId ? EMULATORS[emuId] : null;

                for (let i = 0; i < pinDsu.length; i++) {
                    addErcTag(pinDsu[i], ERC_MODULE_PORT, moduleDef.name);
                }

                if (emulator) {
                    const labelToDsu = new Map();
                    for (let i = 0; i < pins.length; i++) {
                        labelToDsu.set(pins[i].name, pinDsu[i]);
                    }
                    const inDsu = emulator.inPorts.map((lbl) => (labelToDsu.has(lbl) ? labelToDsu.get(lbl) : -1));
                    const outDsu = emulator.outPorts.map((lbl) => (labelToDsu.has(lbl) ? labelToDsu.get(lbl) : -1));

                    for (const d of inDsu) {
                        addErcTag(d, ERC_SIGNAL_LOAD, moduleDef.name);
                    }
                    for (const d of outDsu) {
                        addErcTag(d, ERC_SIGNAL_DRIVER, moduleDef.name, { isSignalDriver: true });
                    }

                    pendingBehavioral.push({
                        instancePath: childPath,
                        parentPath: instancePath,
                        compId: comp.id,
                        emulator,
                        comp,
                        inDsu,
                        outDsu,
                        isBuiltInMemory: false,
                    });
                } else {
                    const childPortBindings = new Map();
                    for (let i = 0; i < pins.length; i++) {
                        childPortBindings.set(pins[i].portId, pinDsu[i]);
                    }
                    const nextAncestors = new Set(ancestors);
                    nextAncestors.add(childMod.id);
                    visit(childMod, childPath, childPortBindings, nextAncestors);
                }
            }
        }

        let junctionDots = junctionDotsCache.get(moduleDef.id);
        if (!junctionDots) {
            junctionDots = computeJunctionDots(moduleDef, project, STANDARD_MODULES, metricsCache);
            junctionDotsCache.set(moduleDef.id, junctionDots);
        }

        rawViews.set(instancePath, {
            moduleId: moduleDef.id,
            pointToDsu,
            wireToDsu,
            junctionDots,
        });
    }

    visit(rootMod, 'root', null, new Set([rootMod.id]));

    const engine = new SimEngine();
    const rootToWire = new Map();
    const resolveWireId = (dsuNode) => {
        if (dsuNode < 0) return -1;
        const root = dsu.find(dsuNode);
        let wid = rootToWire.get(root);
        if (wid === undefined) {
            wid = engine.addWire();
            rootToWire.set(root, wid);
        }
        return wid;
    };

    for (const raw of rawViews.values()) {
        for (const dsuNode of raw.pointToDsu.values()) {
            resolveWireId(dsuNode);
        }
    }

    const totalWires = engine._numWires;
    const netMasks = new Uint8Array(totalWires);
    const baseLoadCounts = new Uint16Array(totalWires);
    const signalDriverCounts = new Uint16Array(totalWires);
    const inputSourceCounts = new Uint16Array(totalWires);
    const netScope = new Array(totalWires);

    for (const tag of ercTags) {
        const wid = resolveWireId(tag.dsuNode);
        if (wid < 0) continue;
        netMasks[wid] |= tag.flag;
        if (tag.isBaseLoad) baseLoadCounts[wid]++;
        if (tag.isSignalDriver) signalDriverCounts[wid]++;
        if (tag.isInputSource) inputSourceCounts[wid]++;
        if (!netScope[wid]) netScope[wid] = tag.scope;
    }

    // Only attach interactive pull-down test drivers to standalone PORTs whose net has no internal signal driver
    const standaloneInputPorts = new Set();
    const internallyDrivenWires = new Set();
    for (let wid = 0; wid < totalWires; wid++) {
        if ((netMasks[wid] & ERC_SIGNAL_DRIVER) !== 0) {
            internallyDrivenWires.add(wid);
        }
    }
    for (const sp of pendingStandalonePorts) {
        const wid = resolveWireId(sp.dsuNode);
        if (wid < 0) continue;
        if (!internallyDrivenWires.has(wid)) {
            standaloneInputPorts.add(sp.compId);
            netMasks[wid] |= ERC_SIGNAL_DRIVER;
            if (!netScope[wid]) netScope[wid] = sp.scope;
            pendingExtDrivers.push({
                instancePath: sp.instancePath,
                compId: sp.compId,
                dsuNode: sp.dsuNode,
                initialClosed: !!portTestStates.get(sp.compId),
                isClock: false,
            });
        }
    }

    const errorWires = new Set();
    const floatingWires = new Set();
    const ercErrors = [];

    for (let wid = 0; wid < totalWires; wid++) {
        const mask = netMasks[wid];
        const hasSignal = (mask & (ERC_SIGNAL_DRIVER | ERC_SIGNAL_LOAD)) !== 0;
        const hasBase = (mask & (ERC_BASE_DRIVER | ERC_BASE_LOAD)) !== 0;
        const hasPort = (mask & ERC_MODULE_PORT) !== 0;
        const isPowered = (mask & (ERC_SIGNAL_DRIVER | ERC_BASE_LOAD)) !== 0;
        const scope = netScope[wid] || rootMod.name;

        const reasons = [];

        if (hasSignal && hasBase) {
            if ((mask & ERC_SIGNAL_DRIVER) && (mask & ERC_BASE_LOAD)) {
                reasons.push('Signal driver wired directly to Inverter base - insert a Diode.');
            } else if ((mask & ERC_BASE_DRIVER) && (mask & ERC_SIGNAL_LOAD)) {
                reasons.push('Diode output wired directly to a logic load - add an Inverter stage.');
            } else if ((mask & ERC_BASE_DRIVER) && (mask & ERC_SIGNAL_DRIVER)) {
                reasons.push('Diode output shorted directly to a Signal driver - add an Inverter stage.');
            } else {
                reasons.push('Illegal mix of Signal net and Diode-Base net.');
            }
        }

        if (hasPort && hasBase) {
            reasons.push('Module PORT cannot carry a Diode-Base net - modules must expose clean Signal levels.');
        }

        if (signalDriverCounts[wid] > 1) {
            if (inputSourceCounts[wid] === signalDriverCounts[wid]) {
                reasons.push(
                    `Multiple input sources (${signalDriverCounts[wid]}) share one wire - combine via Diodes.`
                );
            } else {
                reasons.push(
                    `Multiple signal outputs (${signalDriverCounts[wid]}) shorted on one wire - combine via Diodes.`
                );
            }
        }

        if (baseLoadCounts[wid] > 1) {
            reasons.push(`Multiple Inverter bases (${baseLoadCounts[wid]}) share one Base net - causes NPN current hogging.`);
        }

        if (reasons.length > 0) {
            errorWires.add(wid);
            engine.clampWireLow(wid);
            for (const message of reasons) {
                ercErrors.push({ wireId: wid, scope, message });
            }
        } else if (!isPowered) {
            floatingWires.add(wid);
            engine.clampWireLow(wid);
        }
    }

    let diodeCount = 0;
    let inverterCount = 0;
    for (const p of pendingPrimitives) {
        const inWid = resolveWireId(p.inDsu);
        const outWid = resolveWireId(p.outDsu);
        if (p.type === NodeType.DIODE && floatingWires.has(inWid)) {
            continue;
        }
        p.nodeId = engine.addNode(p.type, inWid, outWid, p.delayHL, p.delayLH);
        if (p.type === NodeType.DIODE) diodeCount++;
        else if (p.type === NodeType.INVERTER) inverterCount++;
    }

    const instanceViews = new Map();
    const initialWireStates = prevWireStateByPos ? new Map() : null;

    for (const [path, raw] of rawViews) {
        const pointToEngineId = new Map();
        for (const [ptKey, dsuNode] of raw.pointToDsu) {
            const wid = resolveWireId(dsuNode);
            pointToEngineId.set(ptKey, wid);
            if (initialWireStates && !initialWireStates.has(wid)) {
                const prev = prevWireStateByPos.get(`${path}|${ptKey}`);
                if (prev !== undefined) initialWireStates.set(wid, prev);
            }
        }
        const wireToEngineId = new Map();
        for (const [wId, dsuNode] of raw.wireToDsu) {
            wireToEngineId.set(wId, resolveWireId(dsuNode));
        }
        instanceViews.set(path, {
            instancePath: path,
            moduleId: raw.moduleId,
            pointToEngineId,
            wireToEngineId,
            compToPrimNodeId: new Map(),
            compToExtDriverId: new Map(),
            compToBehavioralIdx: new Map(),
            compToBehavioralState: new Map(),
            junctionDots: raw.junctionDots,
        });
    }

    for (const p of pendingPrimitives) {
        if (p.nodeId >= 0) {
            const view = instanceViews.get(p.instancePath);
            if (view) view.compToPrimNodeId.set(p.compId, p.nodeId);
        }
    }

    let romCount = 0;
    let ramCount = 0;
    let emulatedCount = 0;
    const activeBehavioralPaths = new Set();

    for (const b of pendingBehavioral) {
        activeBehavioralPaths.add(b.instancePath);
        if (b.isBuiltInMemory) {
            if (b.comp.moduleId === 'ROM') romCount++;
            else if (b.comp.moduleId === 'RAM') ramCount++;
        } else {
            emulatedCount++;
        }

        let state = behavioralStates.get(b.instancePath);
        if (b.isBuiltInMemory) {
            const addrBits = Math.max(1, Math.min(10, Number(b.comp.props?.addrBits) || (b.comp.moduleId === 'ROM' ? 8 : 5)));
            const dataBits = clampDataBits(b.comp.props?.dataBits ?? 5);
            const size = 1 << addrBits;

            const validMemState =
                state &&
                state.kind === b.comp.moduleId &&
                state.addrBits === addrBits &&
                state.dataBits === dataBits &&
                state.memLo instanceof Uint32Array &&
                state.memLo.length === size &&
                state.memHi instanceof Uint32Array &&
                state.memHi.length === size &&
                state.heat instanceof Uint8Array &&
                state.heat.length === size;
            if (!validMemState) {
                state = b.emulator.createState(b.comp);
                behavioralStates.set(b.instancePath, state);
            } else if (b.comp.moduleId === 'ROM') {
                loadRawIntoMem(b.comp.props?.data || [], state.memLo, state.memHi, size, dataBits);
            } else if (b.comp.moduleId === 'RAM') {
                state.trigger = b.comp.props?.trigger || 'rising';
            }
        } else if (!state) {
            state = b.emulator.createState ? b.emulator.createState() : {};
            behavioralStates.set(b.instancePath, state);
        }

        const bIdx = engine.addBehavioralNode({
            inWires: b.inDsu.map((d) => {
                const wid = resolveWireId(d);
                return wid >= 0 && floatingWires.has(wid) ? -1 : wid;
            }),
            outWires: b.outDsu.map((d) => resolveWireId(d)),
            emulate: b.emulator.emulate,
            state,
        });

        const parentView = instanceViews.get(b.parentPath);
        if (parentView) {
            parentView.compToBehavioralIdx.set(b.compId, bIdx);
            parentView.compToBehavioralState.set(b.compId, state);
        }
    }
    for (const key of behavioralStates.keys()) {
        if (!activeBehavioralPaths.has(key)) behavioralStates.delete(key);
    }

    const clocks = [];
    for (const ext of pendingExtDrivers) {
        const extId = engine.addExternalDriver(resolveWireId(ext.dsuNode), ext.initialClosed);
        const view = instanceViews.get(ext.instancePath);
        if (view) view.compToExtDriverId.set(ext.compId, extId);
        if (ext.isClock) {
            clocks.push({ extId, instancePath: ext.instancePath, compId: ext.compId, closed: ext.initialClosed });
        }
    }

    engine.compile({ initialWireStates, timedMode: timing?.mode === 'timed' });
    engine.propagate(256);

    return {
        engine,
        instanceViews,
        metricsCache,
        clocks,
        standaloneInputPorts,
        errorWires,
        floatingWires,
        ercErrors,
        wireHygiene: analyzeWireHygiene(rootMod, project, STANDARD_MODULES, metricsCache),
        stats: {
            wires: engine.numWires,
            diodes: diodeCount,
            inverters: inverterCount,
            resistors: inverterCount * 2 + inputCount,
            inputs: inputCount,
            outputs: outputCount,
            gates: gateCount,
            flipFlops: flipFlopCount,
            modules: moduleInstCount,
            roms: romCount,
            rams: ramCount,
            romSummary: romSpecs.length === 1 ? romSpecs[0] : '',
            ramSummary: ramSpecs.length === 1 ? ramSpecs[0] : '',
            emulated: emulatedCount,
        },
    };
}
