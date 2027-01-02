import {
    getComponentWorldPins,
    isFreeEndpointComp,
    rotateFreeEndpoints,
    promoteToFreeEndpointDiode,
    applyScreenFlipFlags,
    flipComponentInPlace,
    mergeCollinearWires,
    splitWiresAtPoints,
    cleanWires,
    clampModuleScaleShift,
} from '../geometry.js';
import { clampDataBits, formatWord } from '../memory-format.js';
import { STANDARD_MODULES } from '../../ics/index.js';
import { clampDelayNs } from '../engine.js';

export function createEmptySelection() {
    return {
        components: new Set(),
        compEnds: new Set(),
        wires: new Set(),
        wireEnds: new Set(),
    };
}

export const selectionMethods = {
    clearSelection() {
        this.selection = createEmptySelection();
    },

    selectAll() {
        const mod = this.getActiveModule();
        if (!mod) return;
        const next = createEmptySelection();
        for (const c of mod.components) next.components.add(c.id);
        for (const w of mod.wires) next.wires.add(w.id);
        this.selection = next;
        this._emitUi();
    },

    _selectionCount() {
        return (
            this.selection.components.size +
            this.selection.compEnds.size +
            this.selection.wires.size +
            this.selection.wireEnds.size
        );
    },

    _cloneSelection(sel) {
        return {
            components: new Set(sel.components),
            compEnds: new Set(sel.compEnds),
            wires: new Set(sel.wires),
            wireEnds: new Set(sel.wireEnds),
        };
    },

    _moveSelectionBy(dx, dy) {
        if (dx === 0 && dy === 0) return false;
        const mod = this.getActiveModule();
        if (!mod || this._selectionCount() === 0) return false;

        for (const comp of mod.components) {
            if (this.selection.components.has(comp.id)) {
                comp.x += dx;
                comp.y += dy;
                if (isFreeEndpointComp(comp)) {
                    comp.x2 += dx;
                    comp.y2 += dy;
                }
            } else if (comp.moduleId === 'DIODE') {
                const end0 = this.selection.compEnds.has(`${comp.id}:0`);
                const end1 = this.selection.compEnds.has(`${comp.id}:1`);
                if (end0 && end1) {
                    comp.x += dx;
                    comp.y += dy;
                    if (isFreeEndpointComp(comp)) {
                        comp.x2 += dx;
                        comp.y2 += dy;
                    }
                } else if (end0) {
                    promoteToFreeEndpointDiode(comp, this.project, STANDARD_MODULES);
                    if (comp.x + dx !== comp.x2 || comp.y + dy !== comp.y2) {
                        comp.x += dx;
                        comp.y += dy;
                    }
                } else if (end1) {
                    promoteToFreeEndpointDiode(comp, this.project, STANDARD_MODULES);
                    if (comp.x2 + dx !== comp.x || comp.y2 + dy !== comp.y) {
                        comp.x2 += dx;
                        comp.y2 += dy;
                    }
                }
            }
        }

        for (const w of mod.wires) {
            if (this.selection.wires.has(w.id)) {
                w.x1 += dx;
                w.y1 += dy;
                w.x2 += dx;
                w.y2 += dy;
            } else {
                if (this.selection.wireEnds.has(`${w.id}:1`)) {
                    w.x1 += dx;
                    w.y1 += dy;
                }
                if (this.selection.wireEnds.has(`${w.id}:2`)) {
                    w.x2 += dx;
                    w.y2 += dy;
                }
            }
        }
        return true;
    },

    _finalizeMovedGeometry() {
        const mod = this.getActiveModule();
        if (!mod) return;

        const pointsToSplit = [];
        const metricsCache = this._getMetricsCache();
        for (const comp of mod.components) {
            const hasEnd0 = this.selection.compEnds.has(`${comp.id}:0`);
            const hasEnd1 = this.selection.compEnds.has(`${comp.id}:1`);
            if (this.selection.components.has(comp.id) || hasEnd0 || hasEnd1) {
                for (const p of getComponentWorldPins(comp, this.project, STANDARD_MODULES, metricsCache)) {
                    pointsToSplit.push([p.wx, p.wy]);
                }
            }
        }
        for (const w of mod.wires) {
            if (this.selection.wires.has(w.id)) {
                pointsToSplit.push([w.x1, w.y1], [w.x2, w.y2]);
            } else {
                if (this.selection.wireEnds.has(`${w.id}:1`)) pointsToSplit.push([w.x1, w.y1]);
                if (this.selection.wireEnds.has(`${w.id}:2`)) pointsToSplit.push([w.x2, w.y2]);
            }
        }

        mod.wires = splitWiresAtPoints(mod.wires, pointsToSplit);
        mod.wires = cleanWires(mod.wires);

        const validWireIds = new Set(mod.wires.map((w) => w.id));
        for (const wid of Array.from(this.selection.wires)) {
            if (!validWireIds.has(wid)) this.selection.wires.delete(wid);
        }
        for (const key of Array.from(this.selection.wireEnds)) {
            const wid = key.slice(0, key.lastIndexOf(':'));
            if (!validWireIds.has(wid)) this.selection.wireEnds.delete(key);
        }
        const validCompIds = new Set(mod.components.map((c) => c.id));
        for (const key of Array.from(this.selection.compEnds)) {
            const cid = key.slice(0, key.lastIndexOf(':'));
            if (!validCompIds.has(cid)) this.selection.compEnds.delete(key);
        }
    },

    cleanActiveWires() {
        if (this.isReadOnlyView()) return;
        const mod = this.getActiveModule();
        if (!mod) return;
        const before = mod.wires.length;
        const cleaned = mergeCollinearWires(mod.wires, mod.components, this.project, STANDARD_MODULES, this._getMetricsCache());

        const canonicalKey = (w) => {
            if (w.x1 < w.x2 || (w.x1 === w.x2 && w.y1 <= w.y2)) {
                return `${w.x1},${w.y1},${w.x2},${w.y2}`;
            }
            return `${w.x2},${w.y2},${w.x1},${w.y1}`;
        };
        let changed = cleaned.length !== before;
        if (!changed && before > 0) {
            const oldKeys = mod.wires.map(canonicalKey).sort();
            const newKeys = cleaned.map(canonicalKey).sort();
            for (let i = 0; i < oldKeys.length; i++) {
                if (oldKeys[i] !== newKeys[i]) {
                    changed = true;
                    break;
                }
            }
        }

        if (!changed) {
            this.statusMessage = 'Wires are already clean.';
            this._emitUi();
            return;
        }

        this._pushUndo(this._snapshot());
        mod.wires = cleaned;
        this.clearSelection();
        this.statusMessage = cleaned.length !== before
            ? `Cleaned wires (${before} -> ${cleaned.length} segments).`
            : 'Cleaned overlapping wires.';
        this.recompile();
    },

    updateSelectedComponent(patch) {
        if (this.isReadOnlyView()) return;
        if (this.selection.components.size !== 1) return;
        const [compId] = this.selection.components;
        const mod = this.getActiveModule();
        const comp = mod.components.find((c) => c.id === compId);
        if (!comp) return;

        this._pushUndo(this._snapshot());
        if (patch.rotation !== undefined) comp.rotation = patch.rotation & 3;
        if (patch.flipX !== undefined) comp.flipX = !!patch.flipX;
        if (patch.flipY !== undefined) comp.flipY = !!patch.flipY;
        if (patch.scaleShift !== undefined) comp.scaleShift = clampModuleScaleShift(patch.scaleShift);
        if (patch.useEmulation !== undefined) comp.useEmulation = !!patch.useEmulation;
        if (patch.xrayMode !== undefined) comp.xrayMode = patch.xrayMode;
        if (patch.bgMode !== undefined) comp.bgMode = patch.bgMode;
        if (patch.labelMode !== undefined) comp.labelMode = patch.labelMode;
        if (patch.labelPos !== undefined) comp.labelPos = patch.labelPos;
        if (patch.labelPlacement !== undefined) comp.labelPlacement = patch.labelPlacement;
        if (patch.labelPosBox !== undefined) {
            comp.labelPosBox = patch.labelPosBox;
            if (comp.labelPos !== undefined) delete comp.labelPos;
        }
        if (patch.labelPlacementBox !== undefined) {
            comp.labelPlacementBox = patch.labelPlacementBox;
            if (comp.labelPlacement !== undefined) delete comp.labelPlacement;
        }
        if (patch.labelPosXray !== undefined) {
            comp.labelPosXray = patch.labelPosXray;
            if (comp.labelPos !== undefined) delete comp.labelPos;
        }
        if (patch.labelPlacementXray !== undefined) {
            comp.labelPlacementXray = patch.labelPlacementXray;
            if (comp.labelPlacement !== undefined) delete comp.labelPlacement;
        }
        if (patch.labelSide !== undefined) comp.labelSide = patch.labelSide;
        if (patch.hotkeyMode !== undefined) comp.hotkeyMode = patch.hotkeyMode;
        if (patch.hotkeyPlacement !== undefined) comp.hotkeyPlacement = patch.hotkeyPlacement;
        if (patch.hotkeySide !== undefined) comp.hotkeySide = patch.hotkeySide;
        if (patch.labelSize !== undefined) {
            if (patch.labelSize === null || patch.labelSize === 'inherit') {
                comp.labelSize = null;
            } else {
                const n = Number(patch.labelSize);
                if (Number.isFinite(n) && n > 0) comp.labelSize = Math.max(0.5, Math.min(16, n));
            }
        }
        if (patch.scaleTagMode !== undefined) comp.scaleTagMode = patch.scaleTagMode;
        if (patch.symbolMode !== undefined) comp.symbolMode = patch.symbolMode;
        if (patch.fxMode !== undefined) comp.fxMode = patch.fxMode;
        if (patch.delayHL !== undefined) {
            if (patch.delayHL === null || patch.delayHL === 'inherit') {
                delete comp.delayHL;
            } else {
                const n = Number(patch.delayHL);
                if (Number.isFinite(n)) comp.delayHL = clampDelayNs(n, 0);
            }
        }
        if (patch.delayLH !== undefined) {
            if (patch.delayLH === null || patch.delayLH === 'inherit') {
                delete comp.delayLH;
            } else {
                const n = Number(patch.delayLH);
                if (Number.isFinite(n)) comp.delayLH = clampDelayNs(n, 0);
            }
        }
        if (patch.props) {
            const nextProps = { ...(comp.props || {}), ...patch.props };
            if (typeof nextProps.hotkey === 'string') {
                nextProps.hotkey = nextProps.hotkey.trim().slice(-1).toLowerCase();
            }
            // Resize persisted ROM/RAM array cleanly if addrBits or dataBits changed (1..64 bits)
            if (comp.moduleId === 'ROM' || comp.moduleId === 'RAM') {
                const aBits = Math.max(1, Math.min(10, Number(nextProps.addrBits) || 8));
                const dBits = clampDataBits(nextProps.dataBits ?? 5);
                nextProps.addrBits = aBits;
                nextProps.dataBits = dBits;
                const size = 1 << aBits;
                const zeroHex = formatWord(0n, dBits, 'hex');
                const oldData = Array.isArray(nextProps.data) ? nextProps.data : [];
                const resized = new Array(size).fill(zeroHex);
                for (let i = 0; i < Math.min(size, oldData.length); i++) {
                    resized[i] = formatWord(oldData[i], dBits, 'hex');
                }
                nextProps.data = resized;
            }
            comp.props = nextProps;
        }
        this.recompile();
    },

    rotateAction() {
        if (this.isReadOnlyView()) return;
        if (this._pointer.mode === 'placeDiode' && this.diodeDraft) {
            this.diodeDraft.reversed = !this.diodeDraft.reversed;
            this._markRenderDirty();
            return;
        }
        if (this.tool === 'wire' && !this.isReadOnlyView()) {
            this.wireFlipCorner = !this.wireFlipCorner;
            if (this.wireDraft) this.wireDraft.flipCorner = this.wireFlipCorner;
            this._markRenderDirty();
            return;
        }
        if (this.tool === 'place') {
            this.placeRotation = (this.placeRotation + 1) & 3;
            if (this.ghost) {
                this.ghost.rotation = this.placeRotation;
                if (this._ghostTarget && this.placeModuleId !== 'DIODE') {
                    this._syncGhostAt(this._ghostTarget.x, this._ghostTarget.y, { altFine: !!this._ghostTarget.altFine });
                }
            }
            this._markRenderDirty();
            return;
        }
        if (this.selection.components.size > 0) {
            const mod = this.getActiveModule();
            this._pushUndo(this._snapshot());
            for (const comp of mod.components) {
                if (!this.selection.components.has(comp.id)) continue;
                if (isFreeEndpointComp(comp)) {
                    const rot = rotateFreeEndpoints(comp.x, comp.y, comp.x2, comp.y2);
                    comp.x = rot.x;
                    comp.y = rot.y;
                    comp.x2 = rot.x2;
                    comp.y2 = rot.y2;
                } else {
                    comp.rotation = (comp.rotation + 1) & 3;
                }
            }
            this._finalizeMovedGeometry();
            this.recompile();
        }
    },

    flipAction(axis) {
        if (this.isReadOnlyView()) return;
        if (axis !== 'x' && axis !== 'y') return;

        if (this._pointer.mode === 'placeDiode' && this.diodeDraft) {
            this.diodeDraft.reversed = !this.diodeDraft.reversed;
            this._markRenderDirty();
            return;
        }
        if (this.tool === 'place') {
            const next = applyScreenFlipFlags(this.placeRotation, this.placeFlipX, this.placeFlipY, axis);
            this.placeFlipX = next.flipX;
            this.placeFlipY = next.flipY;
            if (this.ghost) {
                this.ghost.flipX = this.placeFlipX;
                this.ghost.flipY = this.placeFlipY;
                if (this._ghostTarget && this.placeModuleId !== 'DIODE') {
                    this._syncGhostAt(this._ghostTarget.x, this._ghostTarget.y, { altFine: !!this._ghostTarget.altFine });
                }
            }
            this._markRenderDirty();
            return;
        }
        if (this.selection.components.size > 0) {
            const mod = this.getActiveModule();
            this._pushUndo(this._snapshot());
            for (const comp of mod.components) {
                if (!this.selection.components.has(comp.id)) continue;
                flipComponentInPlace(comp, axis, this.project, STANDARD_MODULES);
            }
            this._finalizeMovedGeometry();
            this.recompile();
        }
    },

    reverseSelectedDiode() {
        if (this.isReadOnlyView()) return;
        if (this.selection.components.size === 0) return;
        const mod = this.getActiveModule();
        let changed = false;
        const snap = this._snapshot();
        for (const comp of mod.components) {
            if (!this.selection.components.has(comp.id) || comp.moduleId !== 'DIODE') continue;
            if (isFreeEndpointComp(comp)) {
                const tx = comp.x;
                const ty = comp.y;
                comp.x = comp.x2;
                comp.y = comp.y2;
                comp.x2 = tx;
                comp.y2 = ty;
            } else {
                comp.rotation = (comp.rotation + 2) & 3;
            }
            changed = true;
        }
        if (changed) {
            this._pushUndo(snap);
            this.recompile();
        }
    },

    deleteSelection() {
        if (this.isReadOnlyView()) return;
        if (this._selectionCount() === 0) return;
        const mod = this.getActiveModule();
        this._pushUndo(this._snapshot());

        const compIdsToRemove = new Set(this.selection.components);
        for (const key of this.selection.compEnds) {
            compIdsToRemove.add(key.slice(0, key.lastIndexOf(':')));
        }
        if (compIdsToRemove.size > 0) {
            mod.components = mod.components.filter((c) => !compIdsToRemove.has(c.id));
        }

        const wireIdsToRemove = new Set(this.selection.wires);
        for (const key of this.selection.wireEnds) {
            wireIdsToRemove.add(key.slice(0, key.lastIndexOf(':')));
        }
        if (wireIdsToRemove.size > 0) {
            mod.wires = mod.wires.filter((w) => !wireIdsToRemove.has(w.id));
        }

        this.clearSelection();
        this.recompile();
    },

    nudgeSelection(dx, dy) {
        if (this.isReadOnlyView()) return;
        if (this._selectionCount() === 0) return;
        this._pushUndo(this._snapshot());
        this._moveSelectionBy(dx, dy);
        this._finalizeMovedGeometry();
        this.recompile();
    },
};
