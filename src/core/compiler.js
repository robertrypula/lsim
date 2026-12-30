import { DtlEngine, DtlNodeType } from './dtlEngine.js';
import { PRIMITIVES, PinRole, isPrimitive } from './model.js';
import { getComponentWorldPins, computeJunctionDots } from './geometry.js';
import { EMULATORS } from '../emulators/index.js';

// Bitmask flags for the Two-Net-Class Electrical Rule Check (ERC)
const ERC_SIGNAL_DRIVER = 1 << 0; // INVERTER.out, SWITCH, CLOCK, EMULATED.out
const ERC_SIGNAL_LOAD = 1 << 1;   // DIODE.in, LED, EMULATED.in
const ERC_BASE_DRIVER = 1 << 2;   // DIODE.out
const ERC_BASE_LOAD = 1 << 3;     // INVERTER.in
const ERC_MODULE_PORT = 1 << 4;   // Any submodule PORT boundary (Option B)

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

/**
 * Two-Pass Global Disjoint-Set (DSU) Compiler with Option B Two-Net-Class ERC.
 *
 * - Pass 1 flattens all non-emulated submodules into ONE shared DSU (submodules are
 *   completely invisible to DtlEngine at runtime) and collects electrical pin roles.
 * - Pass 2 resolves dense engine wire IDs, runs Two-Net-Class ERC per global net
 *   (clamping hard-error nets to 0 at compile time — zero runtime cost), warms up
 *   initial wire states from the previous compilation so untouched discrete flip-flops
 *   keep their state, and compiles `DtlEngine`.
 */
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
    const pendingPrimitives = [];  // { type, inDsu, outDsu }
    const pendingBehavioral = [];  // { instancePath, emulator, inDsu, outDsu }
    const pendingExtDrivers = [];  // { instancePath, compId, dsuNode, initialClosed, isClock }
    const pullUpDsuNodes = [];     // dsuNode[]
    const ercTags = [];            // { dsuNode, flag, isBaseLoad, scope }
    const rawViews = new Map();    // instancePath -> { moduleId, pointToDsu, wireToDsu, junctionDots }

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

        // 1. Wires inside this module
        const wireToDsu = new Map();
        for (const w of moduleDef.wires) {
            const p1 = getPointDsu(w.x1, w.y1);
            const p2 = getPointDsu(w.x2, w.y2);
            dsu.union(p1, p2);
            wireToDsu.set(w.id, p1);
        }

        // 2. Components inside this module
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
                        // Standalone submodule test mode: allow clicking PORT diamonds to pull LOW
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
                    pendingExtDrivers.push({
                        instancePath,
                        compId: comp.id,
                        dsuNode: pinDsu[0],
                        initialClosed: !!comp.props?.closed,
                        isClock: !!prim.isClock,
                    });
                } else if (prim.dtlNodeType !== undefined) {
                    pendingPrimitives.push({
                        type: prim.dtlNodeType,
                        inDsu: pinDsu[0],
                        outDsu: pinDsu[1],
                    });
                }
            } else {
                // User submodule instance
                const childMod = project.modules[comp.moduleId];
                if (!childMod || ancestors.has(childMod.id)) continue;

                const childPath = `${instancePath}/${comp.id}`;
                const emuId = comp.useEmulation && childMod.emulatorId ? childMod.emulatorId : '';
                const emulator = emuId ? EMULATORS[emuId] : null;

                // Option B: every module boundary pin is tagged as a module PORT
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
                        emulator,
                        inDsu,
                        outDsu,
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

    // Evaluate Two-Net-Class ERC per global wire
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
                reasons.push('Signal driver (Inverter/Switch/Clock) wired directly to Inverter base — insert a Diode.');
            } else if ((mask & ERC_BASE_DRIVER) && (mask & ERC_SIGNAL_LOAD)) {
                reasons.push('Diode output wired directly to a logic load (LED/Diode/Module) — add an Inverter stage.');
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
            // Force user to fix the illegal connection by clamping it to 0 (like real BJT clamping)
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

    // Emit primitives — skip diodes with a floating cathode (open wire cannot sink base current)
    for (const p of pendingPrimitives) {
        const inWid = resolveWireId(p.inDsu);
        const outWid = resolveWireId(p.outDsu);
        if (p.type === DtlNodeType.DIODE && floatingWires.has(inWid)) {
            continue;
        }
        engine.addNode(p.type, inWid, outWid);
    }

    // Emit behavioral nodes with persistent state isolated per instancePath
    const activeBehavioralPaths = new Set();
    for (const b of pendingBehavioral) {
        activeBehavioralPaths.add(b.instancePath);
        let state = behavioralStates.get(b.instancePath);
        if (!state) {
            state = b.emulator.createState ? b.emulator.createState() : {};
            behavioralStates.set(b.instancePath, state);
        }
        engine.addBehavioralNode({
            inWires: b.inDsu.map((d) => {
                const wid = resolveWireId(d);
                return wid >= 0 && floatingWires.has(wid) ? -1 : wid;
            }),
            outWires: b.outDsu.map((d) => resolveWireId(d)),
            emulate: b.emulator.emulate,
            state,
        });
    }
    for (const key of behavioralStates.keys()) {
        if (!activeBehavioralPaths.has(key)) behavioralStates.delete(key);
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
            junctionDots: raw.junctionDots,
        });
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
        stats: {
            wires: engine.numWires,
            primitives: engine.numPrimitives,
            behavioral: engine.behavioralNodes.length,
        },
    };
}
