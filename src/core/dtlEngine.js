/**
 * High-speed Pure-DTL (WeakHigh = 1, HardLow = 0) Event-Driven Simulation Engine.
 *
 * - Every wire defaults to WeakHigh (1) when lowCount === 0, and drops to HardLow (0)
 *   whenever one or more diodes, inverters, external drivers, or behavioral outputs
 *   pull it to ground.
 * - Diodes and grounded-emitter inverters evaluate with a single branchless XOR:
 *     nextPull = wireState[inWire] ^ nodeType[nid]
 * - Pull-up resistors are compile-time-only (zero instructions in stepDelta).
 */

export const DtlNodeType = Object.freeze({
  INVERTER: 0, // Pulls out LOW (1) when in === 1
  DIODE: 1,    // Pulls out LOW (1) when in === 0 (cathode = in, anode = out)
});

export class DtlEngine {
  constructor() {
    // --- Build-time lists (cleared on compile) ---
    this._numWires = 0;
    this._tempNodes = [];      // { type, inWire, outWire }
    this._tempBehavioral = []; // { inWires, outWires, emulate, state }
    this._tempExt = [];        // { wireId, initialPull }
    this._wireHasPullUp = [];  // boolean[]

    // --- Compiled flat TypedArrays ---
    this.numWires = 0;
    this.numPrimitives = 0;
    this.totalNodes = 0;

    this.wireState = new Uint8Array(0);
    this.lowCount = new Uint16Array(0);

    this.nodeType = new Uint8Array(0);
    this.nodeIn = new Int32Array(0);
    this.nodeOut = new Int32Array(0);
    this.nodePulls = new Uint8Array(0);

    this.behavioralNodes = [];

    this.extWire = new Int32Array(0);
    this.extPulls = new Uint8Array(0);

    // CSR fanout graph: wire -> downstream nodes (primitives + behavioral)
    this.fanoutOffsets = new Int32Array(0);
    this.fanoutNodes = new Int32Array(0);

    // Double-buffered delta-cycle queues with swapped dedup flags
    this.activeQueue = new Int32Array(0);
    this.nextQueue = new Int32Array(0);
    this.inActiveQueue = new Uint8Array(0);
    this.inNextQueue = new Uint8Array(0);
    this.activeCount = 0;

    // Pending pull deltas (Phase 1 -> Phase 2A)
    this.pendingWireId = new Int32Array(0);
    this.pendingDelta = new Int8Array(0);

    // Dirty wire deduplication (Phase 2A -> Phase 2B)
    this.dirtyWires = new Int32Array(0);
    this.isWireDirty = new Uint8Array(0);

    // Stats
    this.deltaCount = 0;
  }

  // --- 1. Build Phase ---

  addWire() {
    const id = this._numWires++;
    this._wireHasPullUp.push(false);
    return id;
  }

  markPullUp(wireId) {
    this._wireHasPullUp[wireId] = true;
  }

  addNode(type, inWire, outWire) {
    const id = this._tempNodes.length;
    this._tempNodes.push({ type, inWire, outWire });
    return id;
  }

  /**
   * Registers a multi-pin behavioral module.
   * `emulate(wires, inWires, outBuf, state)` writes 0 (HardLow / pull) or 1 (WeakHigh / release)
   * into `outBuf[0..outWires.length-1]`.
   */
  addBehavioralNode({ inWires, outWires, emulate, state }) {
    const idx = this._tempBehavioral.length;
    this._tempBehavioral.push({ inWires, outWires, emulate, state });
    return idx;
  }

  /**
   * Registers an interactive switch or clock (zero cost in stepDelta hot loop).
   * initialClosed = true -> HardLow (0), false -> WeakHigh (1).
   */
  addExternalDriver(wireId, initialClosed = false) {
    const id = this._tempExt.length;
    this._tempExt.push({ wireId, initialPull: initialClosed ? 1 : 0 });
    return id;
  }

  // --- 2. Compile Phase ---

  compile({ enforcePullUps = false } = {}) {
    const numWires = this._numWires;
    const numPrimitives = this._tempNodes.length;
    const numBehavioral = this._tempBehavioral.length;
    const totalNodes = numPrimitives + numBehavioral;

    this.numWires = numWires;
    this.numPrimitives = numPrimitives;
    this.totalNodes = totalNodes;

    // Every wire starts WeakHigh (1) with lowCount = 0
    this.wireState = new Uint8Array(numWires);
    this.wireState.fill(1);
    this.lowCount = new Uint16Array(numWires);

    // Optional strict pull-up enforcement (zero runtime cost in stepDelta!)
    if (enforcePullUps) {
      for (let w = 0; w < numWires; w++) {
        if (!this._wireHasPullUp[w]) {
          this.lowCount[w] = 1;
          this.wireState[w] = 0;
        }
      }
    }

    // Apply external drivers (switches / clocks)
    const numExt = this._tempExt.length;
    this.extWire = new Int32Array(numExt);
    this.extPulls = new Uint8Array(numExt);
    for (let i = 0; i < numExt; i++) {
      const { wireId, initialPull } = this._tempExt[i];
      this.extWire[i] = wireId;
      this.extPulls[i] = initialPull;
      if (initialPull === 1) {
        this.lowCount[wireId]++;
        this.wireState[wireId] = 0;
      }
    }

    // Flatten primitive nodes
    this.nodeType = new Uint8Array(numPrimitives);
    this.nodeIn = new Int32Array(numPrimitives);
    this.nodeOut = new Int32Array(numPrimitives);
    this.nodePulls = new Uint8Array(numPrimitives);

    const fanoutCounts = new Int32Array(numWires);
    let totalConnections = 0;

    for (let i = 0; i < numPrimitives; i++) {
      const n = this._tempNodes[i];
      this.nodeType[i] = n.type;
      this.nodeIn[i] = n.inWire;
      this.nodeOut[i] = n.outWire;
      fanoutCounts[n.inWire]++;
      totalConnections++;
    }

    // Flatten behavioral nodes & count unique input fanout connections
    this.behavioralNodes = new Array(numBehavioral);
    let totalBehavioralOutputs = 0;

    for (let b = 0; b < numBehavioral; b++) {
      const def = this._tempBehavioral[b];
      const inWires = new Int32Array(def.inWires);
      const outWires = new Int32Array(def.outWires);
      const outBuf = new Uint8Array(outWires.length);
      outBuf.fill(1); // Default released (WeakHigh)
      const outPulls = new Uint8Array(outWires.length);

      this.behavioralNodes[b] = {
        inWires,
        outWires,
        outBuf,
        outPulls,
        emulate: def.emulate,
        state: def.state,
      };
      totalBehavioralOutputs += outWires.length;

      // Deduplicate input wires per behavioral node
      const seen = new Set();
      for (let k = 0; k < inWires.length; k++) {
        const wid = inWires[k];
        if (wid >= 0 && !seen.has(wid)) {
          seen.add(wid);
          fanoutCounts[wid]++;
          totalConnections++;
        }
      }
    }

    // Build CSR fanout offsets
    this.fanoutOffsets = new Int32Array(numWires + 1);
    for (let w = 0; w < numWires; w++) {
      this.fanoutOffsets[w + 1] = this.fanoutOffsets[w] + fanoutCounts[w];
    }

    // Populate CSR fanout array
    this.fanoutNodes = new Int32Array(totalConnections);
    const cursor = new Int32Array(this.fanoutOffsets.subarray(0, numWires));

    for (let i = 0; i < numPrimitives; i++) {
      const wid = this.nodeIn[i];
      this.fanoutNodes[cursor[wid]++] = i;
    }

    for (let b = 0; b < numBehavioral; b++) {
      const nid = numPrimitives + b;
      const inWires = this.behavioralNodes[b].inWires;
      const seen = new Set();
      for (let k = 0; k < inWires.length; k++) {
        const wid = inWires[k];
        if (wid >= 0 && !seen.has(wid)) {
          seen.add(wid);
          this.fanoutNodes[cursor[wid]++] = nid;
        }
      }
    }

    // Allocate reusable runtime buffers
    this.activeQueue = new Int32Array(totalNodes);
    this.nextQueue = new Int32Array(totalNodes);
    this.inActiveQueue = new Uint8Array(totalNodes);
    this.inNextQueue = new Uint8Array(totalNodes);

    const maxPending = numPrimitives + totalBehavioralOutputs;
    this.pendingWireId = new Int32Array(maxPending);
    this.pendingDelta = new Int8Array(maxPending);

    this.dirtyWires = new Int32Array(numWires);
    this.isWireDirty = new Uint8Array(numWires);

    // Seed all nodes for initial stabilization
    for (let i = 0; i < totalNodes; i++) {
      this.activeQueue[i] = i;
      this.inActiveQueue[i] = 1;
    }
    this.activeCount = totalNodes;
    this.deltaCount = 0;

    // Free build-time arrays
    this._tempNodes = [];
    this._tempBehavioral = [];
    this._tempExt = [];
    this._wireHasPullUp = [];
  }

  // --- 3. Simulation Phase ---

  /**
   * Toggles an external switch or clock.
   * closed = true -> HardLow (0), closed = false -> WeakHigh (1).
   */
  setExternalDriver(extId, closed) {
    if (extId < 0 || extId >= this.extPulls.length) return;
    const nextPull = closed ? 1 : 0;
    if (this.extPulls[extId] === nextPull) return;

    this.extPulls[extId] = nextPull;
    const wid = this.extWire[extId];
    this.lowCount[wid] += (nextPull << 1) - 1;

    const nextState = this.lowCount[wid] === 0 ? 1 : 0;
    if (this.wireState[wid] === nextState) return;
    this.wireState[wid] = nextState;

    const start = this.fanoutOffsets[wid];
    const end = this.fanoutOffsets[wid + 1];
    const fanout = this.fanoutNodes;
    const inAct = this.inActiveQueue;
    const actQ = this.activeQueue;

    for (let i = start; i < end; i++) {
      const target = fanout[i];
      if (inAct[target] === 0) {
        inAct[target] = 1;
        actQ[this.activeCount++] = target;
      }
    }
  }

  /**
   * Runs one delta-cycle. Returns true if any wire flipped state.
   */
  stepDelta() {
    const activeCount = this.activeCount;
    if (activeCount === 0) return false;

    this.deltaCount++;

    const wires = this.wireState;
    const nType = this.nodeType;
    const nIn = this.nodeIn;
    const nOut = this.nodeOut;
    const pulls = this.nodePulls;
    const numPrim = this.numPrimitives;
    const actQ = this.activeQueue;
    const inAct = this.inActiveQueue;
    const pWire = this.pendingWireId;
    const pDelta = this.pendingDelta;

    let pendingCount = 0;

    // --- Phase 1: Evaluate all active primitives & behavioral nodes ---
    for (let i = 0; i < activeCount; i++) {
      const nid = actQ[i];
      inAct[nid] = 0;

      if (nid < numPrim) {
        // Hot path: branchless DTL Diode / Inverter
        const nextPull = wires[nIn[nid]] ^ nType[nid];
        if (pulls[nid] !== nextPull) {
          pulls[nid] = nextPull;
          pWire[pendingCount] = nOut[nid];
          pDelta[pendingCount] = (nextPull << 1) - 1;
          pendingCount++;
        }
      } else {
        // Behavioral module path
        const node = this.behavioralNodes[nid - numPrim];
        node.emulate(wires, node.inWires, node.outBuf, node.state);

        const outWires = node.outWires;
        const outBuf = node.outBuf;
        const outPulls = node.outPulls;
        for (let k = 0; k < outWires.length; k++) {
          const outWid = outWires[k];
          if (outWid < 0) continue;
          const nextPull = outBuf[k] === 0 ? 1 : 0;
          if (outPulls[k] !== nextPull) {
            outPulls[k] = nextPull;
            pWire[pendingCount] = outWires[k];
            pDelta[pendingCount] = (nextPull << 1) - 1;
            pendingCount++;
          }
        }
      }
    }

    // --- Phase 2A: Apply +1 / -1 pull deltas & collect unique dirty wires ---
    let dirtyCount = 0;
    const lowCount = this.lowCount;
    const isDirty = this.isWireDirty;
    const dirtyWires = this.dirtyWires;

    for (let i = 0; i < pendingCount; i++) {
      const wid = pWire[i];
      lowCount[wid] += pDelta[i];
      if (isDirty[wid] === 0) {
        isDirty[wid] = 1;
        dirtyWires[dirtyCount++] = wid;
      }
    }

    // --- Phase 2B: Flip wires crossing 0 <-> 1 & schedule fanout ---
    let nextCount = 0;
    const offsets = this.fanoutOffsets;
    const fanout = this.fanoutNodes;
    const nextQ = this.nextQueue;
    const inNext = this.inNextQueue;
    let anyChanged = false;

    for (let i = 0; i < dirtyCount; i++) {
      const wid = dirtyWires[i];
      isDirty[wid] = 0;

      const nextState = lowCount[wid] === 0 ? 1 : 0;
      if (wires[wid] !== nextState) {
        wires[wid] = nextState;
        anyChanged = true;

        const start = offsets[wid];
        const end = offsets[wid + 1];
        for (let f = start; f < end; f++) {
          const target = fanout[f];
          if (inNext[target] === 0) {
            inNext[target] = 1;
            nextQ[nextCount++] = target;
          }
        }
      }
    }

    // Swap active & next queues + their dedup flag arrays
    this.activeQueue = nextQ;
    this.nextQueue = actQ;
    this.inActiveQueue = inNext;
    this.inNextQueue = inAct;
    this.activeCount = nextCount;

    return anyChanged;
  }

  /**
   * Runs delta-cycles until settled or maxIterations is reached (oscillation guard).
   */
  propagate(maxIterations = 512) {
    let steps = 0;
    while (this.activeCount > 0 && steps < maxIterations) {
      this.stepDelta();
      steps++;
    }
    return steps;
  }
}
