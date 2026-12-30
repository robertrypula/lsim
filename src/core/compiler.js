import { DtlEngine, DtlNodeType } from './dtlEngine.js';
import { PRIMITIVES, PinRole, isPrimitive } from './model.js';
import { getComponentWorldPins, computeJunctionDots, analyzeWireHygiene } from './geometry.js';
import { maskForBits } from './memoryFormat.js';
import { EMULATORS } from '../emulators/index.js';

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

function createRomEmulator(addrBits, dataBits) {
    const mask = maskForBits(dataBits);
    const size = 1 << addrBits;
    return {
        createState(comp) {
            const mem = new Uint16Array(size);
            const raw = comp.props?.data || [];
            for (let i = 0; i < Math.min(size, raw.length); i++) {
                mem[i] = (Number(raw[i]) || 0) & mask;
            }
            return { mem, lastAddr: 0, addrBits, dataBits, kind: 'ROM' };
        },
        emulate(wires, inWires, outBuf, state) {
            let addr = 0;
            for (let i = 0; i < addrBits; i++) {
                const w = inWires[i];
                if (w >= 0 && wires[w]) addr |= 1 << i;
            }
            state.lastAddr = addr;
            const val = state.mem[addr] & mask;
            for (let i = 0; i < dataBits; i++) {
                outBuf[i] = (val >> i) & 1;
            }
        },
    };
}

function createRamEmulator(addrBits, dataBits, trigger) {
    const mask = maskForBits(dataBits);
    const size = 1 << addrBits;
    const isRising = trigger !== 'level';
    const addrOffset = isRising ? 2 : 1;
    const dataInOffset = addrOffset + addrBits;

    return {
        createState(comp) {
            const mem = new Uint16Array(size);
            const raw = comp.props?.data || [];
            for (let i = 0; i < Math.min(size, raw.length); i++) {
                mem[i] = (Number(raw[i]) || 0) & mask;
            }
            return { mem, lastAddr: 0, prevClk: 0, addrBits, dataBits, trigger, kind: 'RAM' };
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

            let dIn = 0;
            for (let i = 0; i < dataBits; i++) {
                const w = inWires[dataInOffset + i];
                if (w >= 0 && wires[w]) dIn |= 1 << i;
            }

            if (isRising) {
                if (clk === 1 && state.prevClk === 0 && we === 1) {
                    state.mem[addr] = dIn & mask;
                }
                state.prevClk = clk;
            } else if (we === 1) {
                state.mem[addr] = dIn & mask;
            }

            const val = state.mem[addr] & mask;
            for (let i = 0; i < dataBits; i++) {
                outBuf[i] = (val >> i) & 1;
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
    } = {}
) {
    const dsu = new DisjointSet();
    const pendingPrimitives = [];
    const pendingBehavioral = []; // { instancePath, compId, parentPath, emulator, comp, inDsu, outDsu }
    const pendingExtDrivers = [];
    const pullUpDsuNodes = [];
    const ercTags = [];
    const rawViews = new Map();

    const rootMod = project.modules[activeModuleId];
    if (!rootMod) {
        const emptyEngine = new DtlEngine();
        emptyEngine.compile();
        return {
            engine: emptyEngine,
            instanceViews: new Map(),
            clocks: [],
            errorWires: new Set(),
            floatingWires: new Set(),
            ercErrors: [],
            wireHygiene: { overlaps: [], redundantSplits: [] },
            stats: { wires: 0, primitives: 0, behavioral: 0 },
        };
    }

    const addErcTag = (dsuNode, flag, scope, isBaseLoad = false) => {
        if (dsuNode < 0) return;
        ercTags.push({ dsuNode, flag, scope, isBaseLoad });
    };

    // --- Pass 1: Recursive flatten into global DSU ---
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
            const pins = getComponentWorldPins(comp, project);
            const pinDsu = pins.map((p) => getPointDsu(p.wx, p.wy));

            if (isPrimitive(comp.moduleId)) {
                const prim = PRIMITIVES[comp.moduleId];

                for (let i = 0; i < pins.length; i++) {
                    const pin = pins[i];
                    if (pin.isPullUp) {
                        pullUpDsuNodes.push(pinDsu[i]);
                    }
                    if (pin.role === PinRole.SIGNAL_DRIVER) {
                        addErcTag(pinDsu[i], ERC_SIGNAL_DRIVER, moduleDef.name);
                    } else if (pin.role === PinRole.SIGNAL_LOAD) {
                        addErcTag(pinDsu[i], ERC_SIGNAL_LOAD, moduleDef.name);
                    } else if (pin.role === PinRole.BASE_DRIVER) {
                        addErcTag(pinDsu[i], ERC_BASE_DRIVER, moduleDef.name);
                    } else if (pin.role === PinRole.BASE_LOAD) {
                        addErcTag(pinDsu[i], ERC_BASE_LOAD, moduleDef.name, true);
                    } else if (pin.role === PinRole.PORT) {
                        addErcTag(pinDsu[i], ERC_MODULE_PORT, moduleDef.name);
                    }
                }

                if (prim.isPort) {
                    const portId = comp.props?.portId;
                    if (parentPortDsuMap && parentPortDsuMap.has(portId)) {
                        dsu.union(pinDsu[0], parentPortDsuMap.get(portId));
                    } else if (!parentPortDsuMap) {
                        pullUpDsuNodes.push(pinDsu[0]);
                        const closed = !!portTestStates.get(comp.id);
                        pendingExtDrivers.push({
                            instancePath,
                            compId: comp.id,
                            dsuNode: pinDsu[0],
                            initialClosed: closed,
                            isClock: false,
                        });
                    }
                } else if (prim.isExternalDriver) {
                    // For momentary BUTTON: activeHigh rests LOW (closed=true), activeLow rests HIGH (closed=false)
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
                    const dataBits = Math.max(1, Math.min(16, Number(comp.props?.dataBits) || 5));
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
                } else if (prim.dtlNodeType !== undefined) {
                    pendingPrimitives.push({
                        type: prim.dtlNodeType,
                        inDsu: pinDsu[0],
                        outDsu: pinDsu[1],
                    });
                }
            } else {
                const childMod = project.modules[comp.moduleId];
                if (!childMod || ancestors.has(childMod.id)) continue;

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
                        if (d >= 0) {
                            pullUpDsuNodes.push(d);
                            addErcTag(d, ERC_SIGNAL_DRIVER, moduleDef.name);
                        }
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

        rawViews.set(instancePath, {
            moduleId: moduleDef.id,
            pointToDsu,
            wireToDsu,
            junctionDots: computeJunctionDots(moduleDef, project),
        });
    }

    visit(rootMod, 'root', null, new Set([rootMod.id]));

    // --- Pass 2: Allocate dense engine wires, run ERC, & emit flat circuit ---
    const engine = new DtlEngine();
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
    const netScope = new Array(totalWires);

    for (const tag of ercTags) {
        const wid = resolveWireId(tag.dsuNode);
        if (wid < 0) continue;
        netMasks[wid] |= tag.flag;
        if (tag.isBaseLoad) baseLoadCounts[wid]++;
        if (!netScope[wid]) netScope[wid] = tag.scope;
    }

    const errorWires = new Set();
    const ercErrors = [];

    for (let wid = 0; wid < totalWires; wid++) {
        const mask = netMasks[wid];
        const hasSignal = (mask & (ERC_SIGNAL_DRIVER | ERC_SIGNAL_LOAD)) !== 0;
        const hasBase = (mask & (ERC_BASE_DRIVER | ERC_BASE_LOAD)) !== 0;
        const hasPort = (mask & ERC_MODULE_PORT) !== 0;
        const scope = netScope[wid] || rootMod.name;

        const reasons = [];

        if (hasSignal && hasBase) {
            if ((mask & ERC_SIGNAL_DRIVER) && (mask & ERC_BASE_LOAD)) {
                reasons.push('Signal driver (Inverter/Switch/Button/Clock/ROM/RAM) wired directly to Inverter base — insert a Diode.');
            } else if ((mask & ERC_BASE_DRIVER) && (mask & ERC_SIGNAL_LOAD)) {
                reasons.push('Diode output wired directly to a logic load — add an Inverter stage.');
            } else if ((mask & ERC_BASE_DRIVER) && (mask & ERC_SIGNAL_DRIVER)) {
                reasons.push('Diode output shorted directly to a Signal driver — add an Inverter stage.');
            } else {
                reasons.push('Illegal mix of Signal net and Diode-Base net.');
            }
        }

        if (hasPort && hasBase) {
            reasons.push('Module PORT cannot carry a Diode-Base net — modules must expose clean Signal levels.');
        }

        if (baseLoadCounts[wid] > 1) {
            reasons.push(`Multiple Inverter bases (${baseLoadCounts[wid]}) share one Base net — causes BJT current hogging.`);
        }

        if (reasons.length > 0) {
            errorWires.add(wid);
            engine.clampWireLow(wid);
            for (const message of reasons) {
                ercErrors.push({ wireId: wid, scope, message });
            }
        }
    }

    // Mark pull-ups (zero runtime cost) and identify floating (High-Z) nets
    const pullUpWires = new Set();
    for (const dsuNode of pullUpDsuNodes) {
        const wid = resolveWireId(dsuNode);
        if (wid >= 0) {
            pullUpWires.add(wid);
            engine.markPullUp(wid);
        }
    }

    const floatingWires = new Set();
    for (let wid = 0; wid < totalWires; wid++) {
        if (!pullUpWires.has(wid) && !errorWires.has(wid)) {
            floatingWires.add(wid);
        }
    }

    // Emit primitives — skip diodes with a floating cathode
    for (const p of pendingPrimitives) {
        const inWid = resolveWireId(p.inDsu);
        const outWid = resolveWireId(p.outDsu);
        if (p.type === DtlNodeType.DIODE && floatingWires.has(inWid)) {
            continue;
        }
        engine.addNode(p.type, inWid, outWid);
    }

    // Build final instanceViews & collect warm-restart wire seeds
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
            compToExtDriverId: new Map(),
            compToBehavioralIdx: new Map(),
            compToBehavioralState: new Map(),
            junctionDots: raw.junctionDots,
        });
    }

    // Emit behavioral nodes (emulated submodules + built-in ROM/RAM)
    const activeBehavioralPaths = new Set();
    for (const b of pendingBehavioral) {
        activeBehavioralPaths.add(b.instancePath);
        let state = behavioralStates.get(b.instancePath);

        if (b.isBuiltInMemory) {
            const addrBits = Math.max(1, Math.min(10, Number(b.comp.props?.addrBits) || (b.comp.moduleId === 'ROM' ? 8 : 5)));
            const dataBits = Math.max(1, Math.min(16, Number(b.comp.props?.dataBits) || 5));
            const size = 1 << addrBits;
            const mask = maskForBits(dataBits);

            if (!state || state.kind !== b.comp.moduleId || state.addrBits !== addrBits || state.dataBits !== dataBits) {
                state = b.emulator.createState(b.comp);
                behavioralStates.set(b.instancePath, state);
            } else if (b.comp.moduleId === 'ROM') {
                // Keep ROM synchronized with comp.props.data
                const raw = b.comp.props?.data || [];
                for (let i = 0; i < size; i++) {
                    state.mem[i] = (Number(raw[i]) || 0) & mask;
                }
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

    engine.compile({ initialWireStates });
    engine.propagate(256);

    return {
        engine,
        instanceViews,
        clocks,
        errorWires,
        floatingWires,
        ercErrors,
        wireHygiene: analyzeWireHygiene(rootMod, project),
        stats: {
            wires: engine.numWires,
            primitives: engine.numPrimitives,
            behavioral: engine.behavioralNodes.length,
        },
    };
}
