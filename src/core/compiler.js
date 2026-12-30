import { DtlEngine } from './dtlEngine.js';
import { PRIMITIVES, isPrimitive } from './model.js';
import { getComponentWorldPins, computeJunctionDots } from './geometry.js';
import { EMULATORS } from './emulators.js';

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
 * Two-Pass Global Disjoint-Set (DSU) Compiler.
 *
 * - Pass 1 recursively walks from `activeModuleId` down to all leaf primitives,
 *   unifying parent module pins directly with child PORT nodes in ONE global DSU.
 *   Submodule boundaries vanish completely at runtime (zero runtime overhead), and
 *   pass-through wires / cross-boundary wired-AND work natively.
 * - Pass 2 maps DSU roots to dense engine wire IDs and emits primitives, behavioral
 *   emulators (with isolated state per instancePath), and external drivers.
 * - Outputs `instanceViews` keyed by `instancePath` (e.g. "root/mc_n1") so both the
 *   main canvas and recursive X-Ray internals can inspect live wire voltages in O(1).
 */
export function compileProject(
  project,
  activeModuleId,
  {
    behavioralStates = new Map(),
    portTestStates = new Map(),
    enforcePullUps = false,
  } = {}
) {
  const dsu = new DisjointSet();
  const pendingPrimitives = [];  // { type, inDsu, outDsu }
  const pendingBehavioral = [];  // { instancePath, emulator, inDsu, outDsu }
  const pendingExtDrivers = [];  // { instancePath, compId, dsuNode, initialClosed, isClock }
  const pullUpDsuNodes = [];     // dsuNode[]
  const rawViews = new Map();    // instancePath -> { moduleId, pointToDsu, wireToDsu, junctionDots }

  const rootMod = project.modules[activeModuleId];
  if (!rootMod) {
    const emptyEngine = new DtlEngine();
    emptyEngine.compile();
    return { engine: emptyEngine, instanceViews: new Map(), clocks: [], stats: { wires: 0, primitives: 0, behavioral: 0 } };
  }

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
          if (pins[i].isPullUp) {
            pullUpDsuNodes.push(pinDsu[i]);
          }
        }

        if (prim.isPort) {
          const portId = comp.props?.portId;
          if (parentPortDsuMap && parentPortDsuMap.has(portId)) {
            // Stitch child PORT straight onto parent's pin DSU node!
            dsu.union(pinDsu[0], parentPortDsuMap.get(portId));
          } else if (!parentPortDsuMap) {
            // Editing a submodule standalone: let user click PORTs as test inputs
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

        if (emulator) {
          // Bind emulator inputs/outputs by port label
          const labelToDsu = new Map();
          for (let i = 0; i < pins.length; i++) {
            labelToDsu.set(pins[i].name, pinDsu[i]);
          }
          const inDsu = emulator.inPorts.map((lbl) => (labelToDsu.has(lbl) ? labelToDsu.get(lbl) : -1));
          const outDsu = emulator.outPorts.map((lbl) => (labelToDsu.has(lbl) ? labelToDsu.get(lbl) : -1));

          for (const d of outDsu) {
            if (d >= 0) pullUpDsuNodes.push(d);
          }

          pendingBehavioral.push({
            instancePath: childPath,
            emulator,
            inDsu,
            outDsu,
          });
        } else {
          // Gate-level flattening: bind child PORTs by stable portId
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

  // --- Pass 2: Allocate dense engine wires & emit flat circuit ---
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

  // Ensure every visible point gets a wire ID (even isolated unconnected wires)
  for (const raw of rawViews.values()) {
    for (const dsuNode of raw.pointToDsu.values()) {
      resolveWireId(dsuNode);
    }
  }

  // Mark pull-ups (zero runtime cost)
  for (const dsuNode of pullUpDsuNodes) {
    engine.markPullUp(resolveWireId(dsuNode));
  }

  // Emit primitives
  for (const p of pendingPrimitives) {
    engine.addNode(p.type, resolveWireId(p.inDsu), resolveWireId(p.outDsu));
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
      inWires: b.inDsu.map((d) => resolveWireId(d)),
      outWires: b.outDsu.map((d) => resolveWireId(d)),
      emulate: b.emulator.emulate,
      state,
    });
  }
  // Prune stale states from deleted components
  for (const key of behavioralStates.keys()) {
    if (!activeBehavioralPaths.has(key)) behavioralStates.delete(key);
  }

  // Build final instanceViews + emit external drivers
  const instanceViews = new Map();
  for (const [path, raw] of rawViews) {
    const pointToEngineId = new Map();
    for (const [ptKey, dsuNode] of raw.pointToDsu) {
      pointToEngineId.set(ptKey, resolveWireId(dsuNode));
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

  engine.compile({ enforcePullUps });
  engine.propagate(256);

  return {
    engine,
    instanceViews,
    clocks,
    stats: {
      wires: engine.numWires,
      primitives: engine.numPrimitives,
      behavioral: engine.behavioralNodes.length,
    },
  };
}
