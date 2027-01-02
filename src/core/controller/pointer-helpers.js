import { isPrimitive } from '../model.js';
import {
    getComponentWorldPins,
    getComponentWorldBounds,
    computeCenteredPlaceOrigin,
    isFreeEndpointComp,
    rectsIntersect,
    hitTestComponent,
    splitWiresAtPoints,
    cleanWires,
} from '../geometry.js';
import { STANDARD_MODULES } from '../../ics/index.js';
import { createEmptySelection } from './selection.js';

export function snapPreviewChanged(a, b) {
    if (a === b) return false;
    if (!a || !b) return true;
    return a.x !== b.x || a.y !== b.y || a.kind !== b.kind;
}

// Right-handed touch placement offset (screen px) so fingertip stays below-right
// of the ghost component and never hides the body or pins while aligning.
const TOUCH_PLACE_OFFSET_X = -28;
const TOUCH_PLACE_OFFSET_Y = -52;

export const pointerHelperMethods = {
    _screenToTouchPlaceGridFloat(clientX, clientY) {
        return this._screenToGridFloat(clientX + TOUCH_PLACE_OFFSET_X, clientY + TOUCH_PLACE_OFFSET_Y);
    },

    _resolvePlaceOrigin(moduleId, targetX, targetY, { rotation = this.placeRotation, flipX = this.placeFlipX, flipY = this.placeFlipY, altFine = false } = {}) {
        const snap = altFine ? 1 : this.gridSnap;
        const probe =
            this.ghost && this.ghost.moduleId === moduleId
                ? { ...this.ghost, rotation, flipX, flipY }
                : this._createInstance(moduleId, 0, 0, rotation, flipX, flipY);
        return computeCenteredPlaceOrigin(
            probe,
            targetX,
            targetY,
            snap,
            (v, s) => this._snapVal(v, s),
            this.project,
            STANDARD_MODULES,
            this._getMetricsCache()
        );
    },

    _syncGhostAt(targetX, targetY, { altFine = false, overrideOrigin = null } = {}) {
        if (!this.placeModuleId) return;
        this._ghostTarget = { x: targetX, y: targetY, altFine };
        const origin = overrideOrigin || this._resolvePlaceOrigin(this.placeModuleId, targetX, targetY, { altFine });
        if (!this.ghost || this.ghost.moduleId !== this.placeModuleId) {
            this.ghost = this._createInstance(this.placeModuleId, origin.x, origin.y, this.placeRotation);
            this._markRenderDirty();
        } else if (
            this.ghost.x !== origin.x ||
            this.ghost.y !== origin.y ||
            this.ghost.rotation !== this.placeRotation ||
            this.ghost.flipX !== this.placeFlipX ||
            this.ghost.flipY !== this.placeFlipY
        ) {
            this.ghost.x = origin.x;
            this.ghost.y = origin.y;
            this.ghost.rotation = this.placeRotation;
            this.ghost.flipX = this.placeFlipX;
            this.ghost.flipY = this.placeFlipY;
            this._markRenderDirty();
        }
    },

    _commitPlacedComponent(mod, moduleId, x, y, rotation) {
        this._pushUndo(this._snapshot());
        const comp = this._createInstance(moduleId, x, y, rotation);
        mod.components.push(comp);
        const pins = getComponentWorldPins(comp, this.project, STANDARD_MODULES, this._getMetricsCache());
        mod.wires = splitWiresAtPoints(mod.wires, pins.map((p) => [p.wx, p.wy]));
        mod.wires = cleanWires(mod.wires);
        this.clearSelection();
        this.selection.components.add(comp.id);
        this._applyAfterPlaceTool();
        this.recompile();
        return comp;
    },
    _screenToGridFloat(clientX, clientY) {
        const rect = this.canvas.getBoundingClientRect();
        const sx = clientX - rect.left;
        const sy = clientY - rect.top;
        const scale = this.camera.gridSize * this.camera.zoom;
        return [
            (sx - this.camera.offsetX) / scale,
            (sy - this.camera.offsetY) / scale,
        ];
    },

    _findMagneticSnapPoint(gfx, gfy, excludeSelection = false) {
        const mod = this.getActiveModule();
        if (!mod) return null;
        const tol = Math.max(0.65, this._gridTol(10));
        let best = null;
        let bestDist = tol;
        const metricsCache = this._getMetricsCache();

        for (const comp of mod.components) {
            if (excludeSelection && this.selection.components.has(comp.id)) continue;
            const pins = getComponentWorldPins(comp, this.project, STANDARD_MODULES, metricsCache);
            for (let pi = 0; pi < pins.length; pi++) {
                if (excludeSelection && this.selection.compEnds.has(`${comp.id}:${pi}`)) continue;
                const p = pins[pi];
                const d = Math.hypot(gfx - p.wx, gfy - p.wy);
                if (d < bestDist) {
                    bestDist = d;
                    best = { x: p.wx, y: p.wy, kind: 'pin' };
                }
            }
        }

        for (const w of mod.wires) {
            if (excludeSelection && this.selection.wires.has(w.id)) continue;
            if (!excludeSelection || !this.selection.wireEnds.has(`${w.id}:1`)) {
                const d1 = Math.hypot(gfx - w.x1, gfy - w.y1);
                if (d1 < bestDist) {
                    bestDist = d1;
                    best = { x: w.x1, y: w.y1, kind: 'wire' };
                }
            }
            if (!excludeSelection || !this.selection.wireEnds.has(`${w.id}:2`)) {
                const d2 = Math.hypot(gfx - w.x2, gfy - w.y2);
                if (d2 < bestDist) {
                    bestDist = d2;
                    best = { x: w.x2, y: w.y2, kind: 'wire' };
                }
            }
        }

        return best;
    },

    _resolvePointerGrid(gfx, gfy, { allowMagnetic = false, altFine = false, excludeSelection = false } = {}) {
        if (allowMagnetic && !altFine) {
            const mag = this._findMagneticSnapPoint(gfx, gfy, excludeSelection);
            if (mag) return { x: mag.x, y: mag.y, magnetic: mag };
        }
        const snap = altFine ? 1 : this.gridSnap;
        return {
            x: this._snapVal(gfx, snap),
            y: this._snapVal(gfy, snap),
            magnetic: null,
        };
    },

    _getSingleEndpointOrigin() {
        const mod = this.getActiveModule();
        if (!mod) return null;
        if (this.selection.components.size > 0 || this.selection.wires.size > 0) return null;
        if (this.selection.wireEnds.size === 0 && this.selection.compEnds.size === 0) return null;

        let x = null;
        let y = null;
        for (const key of this.selection.wireEnds) {
            const [wid, which] = key.split(':');
            const w = mod.wires.find((item) => item.id === wid);
            if (!w) continue;
            const px = which === '1' ? w.x1 : w.x2;
            const py = which === '1' ? w.y1 : w.y2;
            if (x === null) {
                x = px;
                y = py;
            } else if (x !== px || y !== py) {
                return null;
            }
        }
        for (const key of this.selection.compEnds) {
            const [cid, idxStr] = key.split(':');
            const c = mod.components.find((item) => item.id === cid);
            if (!c) continue;
            const pins = getComponentWorldPins(c, this.project, STANDARD_MODULES, this._getMetricsCache());
            const p = pins[Number(idxStr)];
            if (!p) continue;
            if (x === null) {
                x = p.wx;
                y = p.wy;
            } else if (x !== p.wx || y !== p.wy) {
                return null;
            }
        }
        return x !== null ? { x, y } : null;
    },

    _computePinchMetrics() {
        const pts = Array.from(this._activePointers.values());
        const a = pts[0];
        const b = pts[1];
        return {
            prevMidX: (a.x + b.x) / 2,
            prevMidY: (a.y + b.y) / 2,
            prevDist: Math.hypot(b.x - a.x, b.y - a.y),
        };
    },

    cancelPointerInteraction() {
        for (const pid of this._activePointers.keys()) {
            if (this.canvas?.hasPointerCapture?.(pid)) {
                try {
                    this.canvas.releasePointerCapture(pid);
                } catch {
                    // Ignore release errors
                }
            }
        }
        this._activePointers.clear();
        this._abortActivePointerAction();
        this._pointer.mode = null;
        this._pointer.activePointerId = null;
        this._releaseAllButtons();
    },

    _applyAfterPlaceTool() {
        if (this.afterPlaceTool === 'select' || this.afterPlaceTool === 'hand') {
            this.tool = this.afterPlaceTool;
            this.placeModuleId = null;
            this.ghost = null;
            this._ghostTarget = null;
            this.snapPreview = null;
        }
    },

    _abortActivePointerAction() {
        const mode = this._pointer.mode;
        if (this._pointerPressedButtonId) {
            const mod = this.getActiveModule();
            const btn = mod?.components.find((c) => c.id === this._pointerPressedButtonId);
            if (btn) this._setButtonPressed(btn, false);
            this._pointerPressedButtonId = null;
        }
        if (mode === 'dragSelection' && this._pointer.moved && this._pointer.beforeSnapshot) {
            this._restoreSnapshot(this._pointer.beforeSnapshot);
            this.recompile();
        }
        if (mode === 'placeTouch') {
            this.ghost = null;
            this._ghostTarget = null;
            this._markRenderDirty();
        }
        if (this.wireDraft || this.diodeDraft || this.marquee || this.snapPreview) {
            this._markRenderDirty();
        }
        this.wireDraft = null;
        this.diodeDraft = null;
        this.marquee = null;
        this.snapPreview = null;
        this._pointer.clickedComp = null;
        this._pointer.beforeSnapshot = null;
        this._pointer.panIsHand = false;
        this._pointer.moved = false;
    },

    _findInteractiveComponentAt(mod, gfx, gfy) {
        if (!mod) return null;
        const metricsCache = this._getMetricsCache();
        for (let i = mod.components.length - 1; i >= 0; i--) {
            const comp = mod.components[i];
            if (!hitTestComponent(comp, gfx, gfy, this.project, STANDARD_MODULES, metricsCache)) continue;
            if (comp.moduleId === 'INPUT_SWITCH' || comp.moduleId === 'BUTTON') {
                return comp;
            }
            if (
                comp.moduleId === 'PORT' &&
                this.activeModuleId !== this.project.rootModuleId &&
                this.compilation?.standaloneInputPorts?.has(comp.id)
            ) {
                return comp;
            }
            return null;
        }
        return null;
    },

    _beginDragSelection(gfx, gfy, clickedComp) {
        const singleEnd = this._getSingleEndpointOrigin();
        this._pointer.mode = 'dragSelection';
        this._pointer.dragStartGfx = gfx;
        this._pointer.dragStartGfy = gfy;
        this._pointer.lastAppliedDx = 0;
        this._pointer.lastAppliedDy = 0;
        this._pointer.singleEndOrigin = singleEnd;
        this._pointer.clickedComp = clickedComp;
        this._pointer.beforeSnapshot = this._snapshot();
        this._pointer.moved = false;
    },

    _updateMarqueeSelection() {
        const mod = this.getActiveModule();
        if (!mod || !this.marquee) return;

        const box = {
            minX: Math.min(this.marquee.x1, this.marquee.x2),
            minY: Math.min(this.marquee.y1, this.marquee.y2),
            maxX: Math.max(this.marquee.x1, this.marquee.x2),
            maxY: Math.max(this.marquee.y1, this.marquee.y2),
        };
        const inside = (x, y) => x >= box.minX && x <= box.maxX && y >= box.minY && y <= box.maxY;

        const next = this._pointer.marqueeAdditive
            ? this._cloneSelection(this._pointer.marqueeBaseSelection)
            : createEmptySelection();
        const metricsCache = this._getMetricsCache();

        for (const comp of mod.components) {
            if (comp.moduleId === 'DIODE') {
                const pins = getComponentWorldPins(comp, this.project, STANDARD_MODULES, metricsCache);
                if (pins.length >= 2) {
                    const in0 = inside(pins[0].wx, pins[0].wy);
                    const in1 = inside(pins[1].wx, pins[1].wy);
                    if (in0 && in1) {
                        next.components.add(comp.id);
                        next.compEnds.delete(`${comp.id}:0`);
                        next.compEnds.delete(`${comp.id}:1`);
                        continue;
                    }
                    if (in0) {
                        if (!next.components.has(comp.id)) next.compEnds.add(`${comp.id}:0`);
                        continue;
                    }
                    if (in1) {
                        if (!next.components.has(comp.id)) next.compEnds.add(`${comp.id}:1`);
                        continue;
                    }
                    if (isFreeEndpointComp(comp)) {
                        // Also allow selecting whole free diode when dragging box across its center body
                        const mx = (comp.x + comp.x2) / 2;
                        const my = (comp.y + comp.y2) / 2;
                        if (inside(mx, my)) {
                            next.components.add(comp.id);
                        }
                        continue;
                    }
                }
            }
            const cb = getComponentWorldBounds(comp, this.project, STANDARD_MODULES, metricsCache);
            if (rectsIntersect(box, cb)) {
                next.components.add(comp.id);
            }
        }

        for (const w of mod.wires) {
            const in1 = inside(w.x1, w.y1);
            const in2 = inside(w.x2, w.y2);
            if (in1 && in2) {
                next.wires.add(w.id);
                next.wireEnds.delete(`${w.id}:1`);
                next.wireEnds.delete(`${w.id}:2`);
            } else if (in1) {
                if (!next.wires.has(w.id)) next.wireEnds.add(`${w.id}:1`);
            } else if (in2) {
                if (!next.wires.has(w.id)) next.wireEnds.add(`${w.id}:2`);
            }
        }

        this.selection = next;
    },

    _toggleSwitchComponent(comp) {
        const rootView = this.compilation?.instanceViews.get('root');
        if (!rootView) return;
        const nextClosed = !comp.props?.closed;
        comp.props = { ...(comp.props || {}), closed: nextClosed };
        const extId = rootView.compToExtDriverId.get(comp.id);
        if (extId !== undefined) {
            this.compilation.engine.setExternalDriver(extId, nextClosed);
            if (!this.running) this.compilation.engine.propagate(256);
        }
        this._saveProject();
    },

    _handleComponentClick(comp) {
        const rootView = this.compilation.instanceViews.get('root');
        if (!rootView) return;

        if (comp.moduleId === 'INPUT_SWITCH') {
            this._toggleSwitchComponent(comp);
            this._emitUi();
            return;
        }

        if (comp.moduleId === 'PORT' && this.activeModuleId !== this.project.rootModuleId) {
            if (!this.compilation?.standaloneInputPorts?.has(comp.id)) return;
            const nextClosed = !this.standalonePortStates.get(comp.id);
            this.standalonePortStates.set(comp.id, nextClosed);
            const extId = rootView.compToExtDriverId.get(comp.id);
            if (extId !== undefined) {
                this.compilation.engine.setExternalDriver(extId, nextClosed);
                if (!this.running) this.compilation.engine.propagate(256);
                }
            this._emitUi();
        }
    },

    _handleDblClick(e) {
        const mod = this.getActiveModule();
        const [gfx, gfy] = this._screenToGridFloat(e.clientX, e.clientY);
        const metricsCache = this._getMetricsCache();
        for (let i = mod.components.length - 1; i >= 0; i--) {
            const comp = mod.components[i];
            if (!hitTestComponent(comp, gfx, gfy, this.project, STANDARD_MODULES, metricsCache)) continue;
            if (comp.moduleId === 'ROM' || comp.moduleId === 'RAM') {
                this.openMemoryDrawer(comp.id);
                return;
            }
            if (!isPrimitive(comp.moduleId)) {
                this.openModule(comp.moduleId);
                return;
            }
        }
    },

    _handleWheel(e) {
        e.preventDefault();
        const rect = this.canvas.getBoundingClientRect();
        const sx = e.clientX - rect.left;
        const sy = e.clientY - rect.top;
        const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
        this.setZoom(this.camera.zoom * factor, sx, sy);
    },
};
