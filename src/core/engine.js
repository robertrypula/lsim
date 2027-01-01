/**
 * High-speed Pure-DTL (WeakHigh = 1, HardLow = 0) Event-Driven Simulation Engine.
 *
 * - Supports two execution modes:
 *   1. Fast (`timedMode = false`): zero-overhead unit-delta propagation (`stepDelta()`).
 *   2. Timed (`timedMode = true`): event-driven TypedArray min-heap with separate
 *      asymmetric HIGH -> LOW and LOW -> HIGH delays per NPN Inverter and Diode,
 *      plus inertial glitch cancellation.
 * - Every active wire defaults to WeakHigh (1) when lowCount === 0, and drops to
 *   HardLow (0) whenever one or more diodes, inverters, external drivers, or behavioral
 *   outputs pull it to ground.
 * - Floating High-Z nets and ERC-clamped illegal nets are clamped via `clampWireLow()`
 *   at compile time (`lowCount = 1`, permanent `0`) - zero runtime overhead in `stepDelta()`.
 * - Cold-boot Gauss-Seidel pass breaks artificial lockstep symmetry in bistable latches
 *   while preserving true odd-inverter ring oscillators.
 * - Warm-restart seeding preserves untouched discrete flip-flops across live edits.
 */

export const NodeType = Object.freeze({
    INVERTER: 0, // Pulls out LOW (1) when in === 1
    DIODE: 1,    // Pulls out LOW (1) when in === 0 (cathode = in, anode = out)
});

const MIN_DELAY_NS = 0;
const MAX_DELAY_NS = 10000;

export const DEFAULT_TIMING = Object.freeze({
    mode: 'delta',    // 'delta' | 'timed'
    npnDelayHL: 20,   // ns: NPN turns ON, pulls output HIGH -> LOW
    npnDelayLH: 80,   // ns: NPN turns OFF, pull-up rises LOW -> HIGH
    diodeDelayHL: 5,  // ns: Diode conducts, pulls base HIGH -> LOW
    diodeDelayLH: 15, // ns: Diode releases, base pull-up rises LOW -> HIGH
});

export function clampDelayNs(val, fallback = 0) {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(MIN_DELAY_NS, Math.min(MAX_DELAY_NS, Math.round(n)));
}

export function stepDelayNs(cur, dir) {
    const n = Number(cur) || 0;
    const step = dir > 0
        ? (n < 10 ? 1 : n < 100 ? 5 : n < 500 ? 25 : 100)
        : (n <= 10 ? 1 : n <= 100 ? 5 : n <= 500 ? 25 : 100);
    return clampDelayNs(n + dir * step, n);
}

const STEADY_CONDUCTION_OFF = Object.freeze({ stateOn: false, level: 0, transitioning: false });
const STEADY_CONDUCTION_ON = Object.freeze({ stateOn: true, level: 1, transitioning: false });

export class SimEngine {
    constructor() {
        this._numWires = 0;
        this._tempNodes = [];      // { type, inWire, outWire, delayHL, delayLH }
        this._tempBehavioral = []; // { inWires, outWires, emulate, state }
        this._tempExt = [];        // { wireId, initialPull }
        this._wireClamped = [];    // boolean[] (floating or ERC error clamp to 0)

        this.numWires = 0;
        this.numPrimitives = 0;
        this.totalNodes = 0;
        this.timedMode = false;

        this.wireState = new Uint8Array(0);
        this.lowCount = new Uint16Array(0);

        this.nodeType = new Uint8Array(0);
        this.nodeIn = new Int32Array(0);
        this.nodeOut = new Int32Array(0);
        this.nodePulls = new Uint8Array(0);

        // Timed-mode per-node asymmetric delays & inertial scheduling tables
        this.nodeDelayHL = new Uint16Array(0);
        this.nodeDelayLH = new Uint16Array(0);
        this.nodeSchedStart = new Float64Array(0);
        this.nodeSchedEnd = new Float64Array(0);
        this.nodePendingPull = new Uint8Array(0);
        this.behPending = new Uint8Array(0);
        this.nodeGen = new Uint32Array(0);

        this._heapCap = 0;
        this._heapSize = 0;
        this._heapTime = new Float64Array(0);
        this._heapNode = new Int32Array(0);
        this._heapGen = new Uint32Array(0);
        this._batchNodes = new Int32Array(0);

        this.behavioralNodes = [];

        this.extWire = new Int32Array(0);
        this.extPulls = new Uint8Array(0);

        this.fanoutOffsets = new Int32Array(0);
        this.fanoutNodes = new Int32Array(0);

        this.activeQueue = new Int32Array(0);
        this.nextQueue = new Int32Array(0);
        this.inActiveQueue = new Uint8Array(0);
        this.inNextQueue = new Uint8Array(0);
        this.activeCount = 0;

        this.pendingWireId = new Int32Array(0);
        this.pendingDelta = new Int8Array(0);

        this.dirtyWires = new Int32Array(0);
        this.isWireDirty = new Uint8Array(0);

        this.deltaCount = 0;
        this.simTime = 0;
        this.isOscillating = false;
        this.lastSettleDeltas = 0;
        this.lastSettleTimeNs = 0;
        this._burstDeltas = 0;
        this._burstActive = false;
        this._burstStartTime = 0;
    }

    // --- 1. Build Phase ---

    addWire() {
        const id = this._numWires++;
        this._wireClamped.push(false);
        return id;
    }

    clampWireLow(wireId) {
        if (wireId >= 0) this._wireClamped[wireId] = true;
    }

    addNode(type, inWire, outWire, delayHL = 1, delayLH = 1) {
        const id = this._tempNodes.length;
        this._tempNodes.push({
            type,
            inWire,
            outWire,
            delayHL: clampDelayNs(delayHL, 1),
            delayLH: clampDelayNs(delayLH, 1),
        });
        return id;
    }

    addBehavioralNode({ inWires, outWires, emulate, state }) {
        const idx = this._tempBehavioral.length;
        this._tempBehavioral.push({ inWires, outWires, emulate, state });
        return idx;
    }

    addExternalDriver(wireId, initialClosed = false) {
        const id = this._tempExt.length;
        this._tempExt.push({ wireId, initialPull: initialClosed ? 1 : 0 });
        return id;
    }

    // --- 2. Compile Phase ---

    compile({ initialWireStates = null, timedMode = false } = {}) {
        const numWires = this._numWires;
        const numPrimitives = this._tempNodes.length;
        const numBehavioral = this._tempBehavioral.length;
        const totalNodes = numPrimitives + numBehavioral;

        this.numWires = numWires;
        this.numPrimitives = numPrimitives;
        this.totalNodes = totalNodes;
        this.timedMode = !!timedMode;

        this.wireState = new Uint8Array(numWires);
        this.wireState.fill(1);
        this.lowCount = new Uint16Array(numWires);

        const forcedLow = new Uint8Array(numWires);
        for (let w = 0; w < numWires; w++) {
            if (this._wireClamped[w]) {
                this.lowCount[w] = 1;
                this.wireState[w] = 0;
                forcedLow[w] = 1;
            }
        }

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
                forcedLow[wireId] = 1;
            }
        }

        const seededWires = new Uint8Array(numWires);
        if (initialWireStates) {
            for (const [wid, val] of initialWireStates) {
                if (wid >= 0 && wid < numWires && forcedLow[wid] === 0) {
                    this.wireState[wid] = val ? 1 : 0;
                    seededWires[wid] = 1;
                }
            }
        }

        this.nodeType = new Uint8Array(numPrimitives);
        this.nodeIn = new Int32Array(numPrimitives);
        this.nodeOut = new Int32Array(numPrimitives);
        this.nodePulls = new Uint8Array(numPrimitives);

        if (this.timedMode) {
            this.nodeDelayHL = new Uint16Array(numPrimitives);
            this.nodeDelayLH = new Uint16Array(numPrimitives);
            this.nodeSchedStart = new Float64Array(numPrimitives);
            this.nodeSchedEnd = new Float64Array(numPrimitives);
            this.nodePendingPull = new Uint8Array(numPrimitives);
            this.nodePendingPull.fill(255);
            this.behPending = new Uint8Array(numBehavioral);
            this.nodeGen = new Uint32Array(totalNodes);

            this._heapCap = Math.max(64, totalNodes * 2);
            this._heapSize = 0;
            this._heapTime = new Float64Array(this._heapCap);
            this._heapNode = new Int32Array(this._heapCap);
            this._heapGen = new Uint32Array(this._heapCap);
            this._batchNodes = new Int32Array(Math.max(16, totalNodes));
        } else {
            this.nodeDelayHL = new Uint16Array(0);
            this.nodeDelayLH = new Uint16Array(0);
            this.nodeSchedStart = new Float64Array(0);
            this.nodeSchedEnd = new Float64Array(0);
            this.nodePendingPull = new Uint8Array(0);
            this.behPending = new Uint8Array(0);
            this.nodeGen = new Uint32Array(0);
            this._heapCap = 0;
            this._heapSize = 0;
            this._heapTime = new Float64Array(0);
            this._heapNode = new Int32Array(0);
            this._heapGen = new Uint32Array(0);
            this._batchNodes = new Int32Array(0);
        }

        const fanoutCounts = new Int32Array(numWires);
        let totalConnections = 0;

        for (let i = 0; i < numPrimitives; i++) {
            const n = this._tempNodes[i];
            this.nodeType[i] = n.type;
            this.nodeIn[i] = n.inWire;
            this.nodeOut[i] = n.outWire;
            if (this.timedMode) {
                this.nodeDelayHL[i] = n.delayHL;
                this.nodeDelayLH[i] = n.delayLH;
            }
            fanoutCounts[n.inWire]++;
            totalConnections++;
        }

        this.behavioralNodes = new Array(numBehavioral);
        let totalBehavioralOutputs = 0;

        for (let b = 0; b < numBehavioral; b++) {
            const def = this._tempBehavioral[b];
            const inWires = new Int32Array(def.inWires);
            const outWires = new Int32Array(def.outWires);
            const outBuf = new Uint8Array(outWires.length);
            outBuf.fill(1);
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

        this.fanoutOffsets = new Int32Array(numWires + 1);
        for (let w = 0; w < numWires; w++) {
            this.fanoutOffsets[w + 1] = this.fanoutOffsets[w] + fanoutCounts[w];
        }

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

        if (!this.timedMode) {
            this.activeQueue = new Int32Array(totalNodes);
            this.nextQueue = new Int32Array(totalNodes);
            this.inActiveQueue = new Uint8Array(totalNodes);
            this.inNextQueue = new Uint8Array(totalNodes);
        } else {
            this.activeQueue = new Int32Array(0);
            this.nextQueue = new Int32Array(0);
            this.inActiveQueue = new Uint8Array(0);
            this.inNextQueue = new Uint8Array(0);
        }

        const maxPending = numPrimitives + totalBehavioralOutputs;
        this.pendingWireId = new Int32Array(maxPending);
        this.pendingDelta = new Int8Array(maxPending);

        this.dirtyWires = new Int32Array(numWires);
        this.isWireDirty = new Uint8Array(numWires);

        // Initial pull pass with Gauss-Seidel update on unseeded wires:
        // breaks artificial power-on lockstep symmetry in bistable latches while keeping
        // untouched warm-restarted latches and odd-inverter ring oscillators intact.
        for (let i = 0; i < numPrimitives; i++) {
            const p = this.wireState[this.nodeIn[i]] ^ this.nodeType[i];
            this.nodePulls[i] = p;
            if (p === 1) {
                const ow = this.nodeOut[i];
                this.lowCount[ow]++;
                if (seededWires[ow] === 0 && forcedLow[ow] === 0) {
                    this.wireState[ow] = 0;
                }
            }
        }

        for (let b = 0; b < numBehavioral; b++) {
            const node = this.behavioralNodes[b];
            node.emulate(this.wireState, node.inWires, node.outBuf, node.state);
            for (let k = 0; k < node.outWires.length; k++) {
                const outWid = node.outWires[k];
                if (outWid < 0) continue;
                const p = node.outBuf[k] === 0 ? 1 : 0;
                node.outPulls[k] = p;
                if (p === 1) {
                    this.lowCount[outWid]++;
                    if (seededWires[outWid] === 0 && forcedLow[outWid] === 0) {
                        this.wireState[outWid] = 0;
                    }
                }
            }
        }

        this.activeCount = 0;
        this.deltaCount = 0;
        this.simTime = 0;
        this.isOscillating = false;
        this.lastSettleDeltas = 0;
        this.lastSettleTimeNs = 0;
        this._burstDeltas = 0;
        this._burstActive = false;
        this._burstStartTime = 0;

        const enqueue = (target) => {
            if (this.timedMode) {
                this._scheduleTimedNode(target);
            } else if (this.inActiveQueue[target] === 0) {
                this.inActiveQueue[target] = 1;
                this.activeQueue[this.activeCount++] = target;
            }
        };

        for (let w = 0; w < numWires; w++) {
            const resolved = this.lowCount[w] === 0 ? 1 : 0;
            if (this.wireState[w] !== resolved) {
                this.wireState[w] = resolved;
                const start = this.fanoutOffsets[w];
                const end = this.fanoutOffsets[w + 1];
                for (let f = start; f < end; f++) {
                    enqueue(this.fanoutNodes[f]);
                }
            }
        }

        for (let i = 0; i < numPrimitives; i++) {
            if ((this.wireState[this.nodeIn[i]] ^ this.nodeType[i]) !== this.nodePulls[i]) {
                enqueue(i);
            }
        }

        this._tempNodes = [];
        this._tempBehavioral = [];
        this._tempExt = [];
        this._wireClamped = [];
    }

    // --- 2b. Timed Event Heap Helpers (allocated & used only when timedMode === true) ---

    _growHeap() {
        const nextCap = Math.max(64, this._heapCap * 2);
        const nextTime = new Float64Array(nextCap);
        const nextNode = new Int32Array(nextCap);
        const nextGen = new Uint32Array(nextCap);
        nextTime.set(this._heapTime);
        nextNode.set(this._heapNode);
        nextGen.set(this._heapGen);
        this._heapTime = nextTime;
        this._heapNode = nextNode;
        this._heapGen = nextGen;
        this._heapCap = nextCap;
    }

    _heapPush(time, nid, gen) {
        if (this._heapSize >= this._heapCap) {
            this._growHeap();
        }
        const hTime = this._heapTime;
        const hNode = this._heapNode;
        const hGen = this._heapGen;

        let idx = this._heapSize++;
        while (idx > 0) {
            const parent = (idx - 1) >> 1;
            const pt = hTime[parent];
            if (time < pt || (time === pt && nid < hNode[parent])) {
                hTime[idx] = pt;
                hNode[idx] = hNode[parent];
                hGen[idx] = hGen[parent];
                idx = parent;
            } else {
                break;
            }
        }
        hTime[idx] = time;
        hNode[idx] = nid;
        hGen[idx] = gen;
    }

    _heapPop() {
        const size = --this._heapSize;
        if (size <= 0) return;

        const hTime = this._heapTime;
        const hNode = this._heapNode;
        const hGen = this._heapGen;

        const lastTime = hTime[size];
        const lastNode = hNode[size];
        const lastGen = hGen[size];

        let idx = 0;
        const half = size >> 1;
        while (idx < half) {
            let best = (idx << 1) + 1;
            const right = best + 1;
            if (right < size) {
                const rt = hTime[right];
                const bt = hTime[best];
                if (rt < bt || (rt === bt && hNode[right] < hNode[best])) {
                    best = right;
                }
            }
            const bt = hTime[best];
            if (bt < lastTime || (bt === lastTime && hNode[best] < lastNode)) {
                hTime[idx] = bt;
                hNode[idx] = hNode[best];
                hGen[idx] = hGen[best];
                idx = best;
            } else {
                break;
            }
        }
        hTime[idx] = lastTime;
        hNode[idx] = lastNode;
        hGen[idx] = lastGen;
    }

    _scheduleTimedNode(nid, immediate = false) {
        if (nid < this.numPrimitives) {
            const targetPull = this.wireState[this.nodeIn[nid]] ^ this.nodeType[nid];
            const curPull = this.nodePulls[nid];
            const pend = this.nodePendingPull[nid];

            if (targetPull === curPull) {
                // Inertial delay: input returned before scheduled edge fired -> cancel pending event
                if (pend !== 255) {
                    this.nodePendingPull[nid] = 255;
                    this.nodeGen[nid] = (this.nodeGen[nid] + 1) >>> 0;
                    this.activeCount--;
                }
                return;
            }
            if (pend === targetPull) return;

            const delay = immediate
                ? 0
                : targetPull === 1
                    ? this.nodeDelayHL[nid]
                    : this.nodeDelayLH[nid];

            if (!this._burstActive) {
                this._burstActive = true;
                this._burstStartTime = this.simTime;
            }
            this.nodePendingPull[nid] = targetPull;
            this.nodeSchedStart[nid] = this.simTime;
            this.nodeSchedEnd[nid] = this.simTime + delay;
            const gen = (this.nodeGen[nid] + 1) >>> 0;
            this.nodeGen[nid] = gen;
            this.activeCount++;
            this._heapPush(this.simTime + delay, nid, gen);
        } else {
            const b = nid - this.numPrimitives;
            if (this.behPending[b] === 0) {
                if (!this._burstActive) {
                    this._burstActive = true;
                    this._burstStartTime = this.simTime;
                }
                this.behPending[b] = 1;
                const gen = (this.nodeGen[nid] + 1) >>> 0;
                this.nodeGen[nid] = gen;
                this.activeCount++;
                this._heapPush(this.simTime + (immediate ? 0 : 1), nid, gen);
            }
        }
    }

    // --- 3. Simulation Phase ---

    triggerBehavioralNode(behavioralIdx) {
        if (behavioralIdx < 0 || behavioralIdx >= this.behavioralNodes.length) return;
        const nid = this.numPrimitives + behavioralIdx;
        if (this.timedMode) {
            this._scheduleTimedNode(nid, true);
        } else if (this.inActiveQueue[nid] === 0) {
            this.inActiveQueue[nid] = 1;
            this.activeQueue[this.activeCount++] = nid;
        }
    }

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

        if (this.timedMode) {
            for (let i = start; i < end; i++) {
                this._scheduleTimedNode(fanout[i]);
            }
            return;
        }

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

    _stepTimed() {
        if (this.activeCount === 0) {
            this._heapSize = 0;
            return false;
        }

        const hTime = this._heapTime;
        const hNode = this._heapNode;
        const hGen = this._heapGen;
        const nodeGen = this.nodeGen;

        // Discard stale / cancelled inertial entries at heap head
        while (this._heapSize > 0 && hGen[0] !== nodeGen[hNode[0]]) {
            this._heapPop();
        }
        if (this._heapSize === 0) {
            this.activeCount = 0;
            return false;
        }

        const nextTime = hTime[0];
        this.simTime = nextTime;
        this.deltaCount++;

        const numPrim = this.numPrimitives;
        const pendingPull = this.nodePendingPull;
        const behPending = this.behPending;
        const batchNodes = this._batchNodes;
        let batchCount = 0;

        // Pop all valid events scheduled at this exact timestamp
        while (this._heapSize > 0 && hTime[0] === nextTime) {
            const nid = hNode[0];
            const gen = hGen[0];
            this._heapPop();
            if (gen !== nodeGen[nid]) continue;

            if (nid < numPrim) {
                pendingPull[nid] = 255;
            } else {
                behPending[nid - numPrim] = 0;
            }
            this.activeCount--;
            batchNodes[batchCount++] = nid;
        }

        const wires = this.wireState;
        const nType = this.nodeType;
        const nIn = this.nodeIn;
        const nOut = this.nodeOut;
        const pulls = this.nodePulls;
        const pWire = this.pendingWireId;
        const pDelta = this.pendingDelta;

        let pendingCount = 0;

        for (let i = 0; i < batchCount; i++) {
            const nid = batchNodes[i];
            if (nid < numPrim) {
                const nextPull = wires[nIn[nid]] ^ nType[nid];
                if (pulls[nid] !== nextPull) {
                    pulls[nid] = nextPull;
                    pWire[pendingCount] = nOut[nid];
                    pDelta[pendingCount] = (nextPull << 1) - 1;
                    pendingCount++;
                }
            } else {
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
                        pWire[pendingCount] = outWid;
                        pDelta[pendingCount] = (nextPull << 1) - 1;
                        pendingCount++;
                    }
                }
            }
        }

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

        const offsets = this.fanoutOffsets;
        const fanout = this.fanoutNodes;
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
                    this._scheduleTimedNode(fanout[f]);
                }
            }
        }

        if (this.activeCount === 0) {
            this._heapSize = 0;
        }

        return anyChanged;
    }

    stepDelta() {
        if (this.timedMode) {
            return this._stepTimed();
        }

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

        for (let i = 0; i < activeCount; i++) {
            const nid = actQ[i];
            inAct[nid] = 0;

            if (nid < numPrim) {
                const nextPull = wires[nIn[nid]] ^ nType[nid];
                if (pulls[nid] !== nextPull) {
                    pulls[nid] = nextPull;
                    pWire[pendingCount] = nOut[nid];
                    pDelta[pendingCount] = (nextPull << 1) - 1;
                    pendingCount++;
                }
            } else {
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
                        pWire[pendingCount] = outWid;
                        pDelta[pendingCount] = (nextPull << 1) - 1;
                        pendingCount++;
                    }
                }
            }
        }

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

        this.activeQueue = nextQ;
        this.nextQueue = actQ;
        this.inActiveQueue = inNext;
        this.inNextQueue = inAct;
        this.activeCount = nextCount;

        return anyChanged;
    }

    propagate(maxIterations = 512) {
        if (this.activeCount === 0) {
            this.isOscillating = false;
            this._burstActive = false;
            return 0;
        }

        let steps = 0;
        while (this.activeCount > 0 && steps < maxIterations) {
            this.stepDelta();
            steps++;
        }

        this._burstDeltas += steps;
        if (this.activeCount === 0) {
            this.lastSettleDeltas = this._burstDeltas;
            this.lastSettleTimeNs = this.timedMode
                ? Math.max(0, this.simTime - this._burstStartTime)
                : 0;
            this._burstDeltas = 0;
            this._burstActive = false;
            this.isOscillating = false;
        } else if (this._burstDeltas >= 64) {
            this.isOscillating = true;
        }

        return steps;
    }

    getPrimitiveConductionLevel(nid) {
        if (nid < 0 || nid >= this.numPrimitives) {
            return STEADY_CONDUCTION_OFF;
        }
        const stateOn = this.nodePulls[nid] === 1;
        if (!this.timedMode) {
            return stateOn ? STEADY_CONDUCTION_ON : STEADY_CONDUCTION_OFF;
        }
        const pend = this.nodePendingPull[nid];
        if (pend === 255) {
            return stateOn ? STEADY_CONDUCTION_ON : STEADY_CONDUCTION_OFF;
        }
        const start = this.nodeSchedStart[nid];
        const end = this.nodeSchedEnd[nid];
        const span = end - start;
        const progress = span > 0
            ? Math.max(0, Math.min(1, (this.simTime - start) / span))
            : 1;
        return {
            stateOn,
            level: pend === 1 ? progress : 1 - progress,
            transitioning: true,
        };
    }

    advanceTime(deltaNs, maxSteps = 1024, advanceWhenIdle = false) {
        if (!this.timedMode) {
            return this.propagate(maxSteps);
        }
        const span = Math.max(0, Number(deltaNs) || 0);
        if (this.activeCount === 0) {
            if (advanceWhenIdle && span > 0) {
                this.simTime += span;
            }
            this.isOscillating = false;
            this._burstActive = false;
            return 0;
        }

        const targetTime = this.simTime + span;
        const nodeGen = this.nodeGen;

        let steps = 0;
        while (this.activeCount > 0 && steps < maxSteps) {
            // Read live heap arrays every iteration because _stepTimed() may call _growHeap()
            while (this._heapSize > 0 && this._heapGen[0] !== nodeGen[this._heapNode[0]]) {
                this._heapPop();
            }
            if (this._heapSize === 0) {
                this.activeCount = 0;
                break;
            }
            if (this._heapTime[0] > targetTime) {
                this.simTime = targetTime;
                break;
            }
            this._stepTimed();
            steps++;
        }

        this._burstDeltas += steps;
        if (this.activeCount === 0) {
            this.lastSettleDeltas = this._burstDeltas;
            this.lastSettleTimeNs = Math.max(0, this.simTime - this._burstStartTime);
            this._burstDeltas = 0;
            this._burstActive = false;
            this.isOscillating = false;
            if (advanceWhenIdle && this.simTime < targetTime) {
                this.simTime = targetTime;
            }
        } else if (this._burstDeltas >= 64) {
            this.isOscillating = true;
        }

        return steps;
    }
}
