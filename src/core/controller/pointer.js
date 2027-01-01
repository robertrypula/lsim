import { nextId } from '../model.js';
import {
    getComponentWorldPins,
    buildBusWireSegments,
    hitTestComponent,
    pointToSegmentDist,
    splitWiresAtPoints,
    cleanWires,
} from '../geometry.js';
import { STANDARD_MODULES } from '../../ics/index.js';
import { snapPreviewChanged, pointerHelperMethods } from './pointer-helpers.js';

export const pointerMethods = {
    ...pointerHelperMethods,

    _bindEvents() {
        this._onPointerDown = (e) => this._handlePointerDown(e);
        this._onPointerMove = (e) => this._handlePointerMove(e);
        this._onPointerUp = (e) => this._handlePointerUp(e);
        this._onPointerCancel = (e) => this._handlePointerCancel(e);
        this._onPointerLeave = () => {
            this.cursorGrid.inside = false;
            if (this.snapPreview) {
                this.snapPreview = null;
                this._markRenderDirty();
            }
            if (this.onCursorChange) this.onCursorChange({ ...this.cursorGrid });
        };
        this._onDblClick = (e) => this._handleDblClick(e);
        this._onWheel = (e) => this._handleWheel(e);
        this._onContextMenu = (e) => e.preventDefault();
        this._onKeyDown = (e) => this._handleKeyDown(e);
        this._onKeyUp = (e) => this._handleKeyUp(e);
        this._onBlur = () => {
            this._spaceDown = false;
            this._activePointers.clear();
            this._abortActivePointerAction();
            this._pointer.mode = null;
            this._pointer.activePointerId = null;
            this._releaseAllButtons();
        };

        this.canvas.addEventListener('pointerdown', this._onPointerDown);
        this.canvas.addEventListener('pointerleave', this._onPointerLeave);
        window.addEventListener('pointermove', this._onPointerMove);
        window.addEventListener('pointerup', this._onPointerUp);
        window.addEventListener('pointercancel', this._onPointerCancel);
        this.canvas.addEventListener('dblclick', this._onDblClick);
        this.canvas.addEventListener('wheel', this._onWheel, { passive: false });
        this.canvas.addEventListener('contextmenu', this._onContextMenu);
        window.addEventListener('keydown', this._onKeyDown);
        window.addEventListener('keyup', this._onKeyUp);
        window.addEventListener('blur', this._onBlur);
    },

    _unbindEvents() {
        if (!this.canvas) return;
        this.canvas.removeEventListener('pointerdown', this._onPointerDown);
        this.canvas.removeEventListener('pointerleave', this._onPointerLeave);
        window.removeEventListener('pointermove', this._onPointerMove);
        window.removeEventListener('pointerup', this._onPointerUp);
        window.removeEventListener('pointercancel', this._onPointerCancel);
        this.canvas.removeEventListener('dblclick', this._onDblClick);
        this.canvas.removeEventListener('wheel', this._onWheel);
        this.canvas.removeEventListener('contextmenu', this._onContextMenu);
        window.removeEventListener('keydown', this._onKeyDown);
        window.removeEventListener('keyup', this._onKeyUp);
        window.removeEventListener('blur', this._onBlur);
    },

    _handlePointerDown(e) {
        if (e.pointerType === 'touch') {
            this._activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY, type: 'touch' });
            try {
                this.canvas.setPointerCapture(e.pointerId);
            } catch {
                // Ignore capture failures on detached pointers
            }
            if (this._activePointers.size >= 2) {
                this._abortActivePointerAction();
                this._pointer.mode = 'pinch';
                this._pointer.activePointerId = null;
                this._pointer.pointerType = 'touch';
                this._pinch = this._computePinchMetrics();
                this._lastTap.time = 0;
                return;
            }
            if (this._pointer.mode === 'pinchCooldown') {
                return;
            }
        }

        if (e.button === 1 || e.button === 2 || (e.button === 0 && this._spaceDown)) {
            this._pointer.mode = 'pan';
            this._pointer.activePointerId = e.pointerId;
            this._pointer.pointerType = e.pointerType || 'mouse';
            this._pointer.panIsHand = false;
            this._pointer.clickedComp = null;
            this._pointer.startScreenX = e.clientX;
            this._pointer.startScreenY = e.clientY;
            this._pointer.lastScreenX = e.clientX;
            this._pointer.lastScreenY = e.clientY;
            this._pointer.moved = false;
            return;
        }

        if (e.button !== 0 && e.pointerType !== 'touch') return;

        const mod = this.getActiveModule();
        const [gfx, gfy] = this._screenToGridFloat(e.clientX, e.clientY);
        const additive = e.shiftKey;
        const isTouch = e.pointerType === 'touch';

        this._pointer.activePointerId = e.pointerId;
        this._pointer.pointerType = e.pointerType || 'mouse';
        this._pointer.panIsHand = false;

        if (this.tool === 'hand') {
            const interactiveComp = this._findInteractiveComponentAt(mod, gfx, gfy);
            if (interactiveComp && interactiveComp.moduleId === 'BUTTON') {
                this._setButtonPressed(interactiveComp, true);
                this._pointerPressedButtonId = interactiveComp.id;
            }
            this._pointer.mode = 'pan';
            this._pointer.panIsHand = true;
            this._pointer.clickedComp = interactiveComp;
            this._pointer.startScreenX = e.clientX;
            this._pointer.startScreenY = e.clientY;
            this._pointer.lastScreenX = e.clientX;
            this._pointer.lastScreenY = e.clientY;
            this._pointer.moved = false;
            return;
        }

        if (this.tool === 'place' && this.placeModuleId && !this.isReadOnlyView()) {
            if (this.placeModuleId === 'DIODE') {
                const pt = this._resolvePointerGrid(gfx, gfy, { allowMagnetic: true, altFine: e.altKey });
                this._pointer.mode = 'placeDiode';
                this.diodeDraft = { x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y, reversed: false };
                this.snapPreview = pt.magnetic;
                this._markRenderDirty();
                return;
            }
            const pt = this._resolvePointerGrid(gfx, gfy, { allowMagnetic: false, altFine: e.altKey });
            this._pushUndo(this._snapshot());
            const comp = this._createInstance(this.placeModuleId, pt.x, pt.y, this.placeRotation);
            mod.components.push(comp);

            const pins = getComponentWorldPins(comp, this.project, STANDARD_MODULES, this._getMetricsCache());
            mod.wires = splitWiresAtPoints(mod.wires, pins.map((p) => [p.wx, p.wy]));
            mod.wires = cleanWires(mod.wires);
            this.clearSelection();
            this.selection.components.add(comp.id);
            this._applyAfterPlaceTool();
            this.recompile();
            return;
        }

        if (this.tool === 'wire' && !this.isReadOnlyView()) {
            const pt = this._resolvePointerGrid(gfx, gfy, { allowMagnetic: true, altFine: e.altKey });
            this._pointer.mode = 'wire';
            this.wireDraft = {
                x1: pt.x,
                y1: pt.y,
                x2: pt.x,
                y2: pt.y,
                lanes: this.busLanes,
                pitch: this.busPitch,
                flipCorner: this.wireFlipCorner,
            };
            this.snapPreview = pt.magnetic;
            this._markRenderDirty();
            return;
        }

        const touchScale = isTouch ? 1.7 : 1;
        const endTolSelected = this._gridTol(8 * touchScale);
        const endTol = this._gridTol(6.5 * touchScale);
        const wireTol = this._gridTol(5.5 * touchScale);

        // 1. Hit-test any already-selected wire or diode endpoint handle first
        const hitSelectedEnds = [];
        for (const w of mod.wires) {
            if ((this.selection.wires.has(w.id) || this.selection.wireEnds.has(`${w.id}:1`)) &&
                Math.hypot(gfx - w.x1, gfy - w.y1) < endTolSelected) {
                hitSelectedEnds.push(`${w.id}:1`);
            }
            if ((this.selection.wires.has(w.id) || this.selection.wireEnds.has(`${w.id}:2`)) &&
                Math.hypot(gfx - w.x2, gfy - w.y2) < endTolSelected) {
                hitSelectedEnds.push(`${w.id}:2`);
            }
        }
        const hitSelectedCompEnds = [];
        for (const comp of mod.components) {
            if (comp.moduleId !== 'DIODE') continue;
            const isSelComp = this.selection.components.has(comp.id);
            const has0 = this.selection.compEnds.has(`${comp.id}:0`);
            const has1 = this.selection.compEnds.has(`${comp.id}:1`);
            if (!isSelComp && !has0 && !has1) continue;
            const pins = getComponentWorldPins(comp, this.project, STANDARD_MODULES, this._getMetricsCache());
            if (pins.length < 2) continue;
            if ((isSelComp || has0) && Math.hypot(gfx - pins[0].wx, gfy - pins[0].wy) < endTolSelected) {
                hitSelectedCompEnds.push(`${comp.id}:0`);
            }
            if ((isSelComp || has1) && Math.hypot(gfx - pins[1].wx, gfy - pins[1].wy) < endTolSelected) {
                hitSelectedCompEnds.push(`${comp.id}:1`);
            }
        }
        if ((hitSelectedEnds.length > 0 || hitSelectedCompEnds.length > 0) && !additive) {
            const singleWire =
                this.selection.components.size === 0 &&
                this.selection.compEnds.size === 0 &&
                this.selection.wires.size === 1 &&
                this.selection.wireEnds.size === 0;
            const singleDiode =
                this.selection.components.size === 1 &&
                this.selection.compEnds.size === 0 &&
                this.selection.wires.size === 0 &&
                this.selection.wireEnds.size === 0 &&
                hitSelectedCompEnds.length > 0;
            if (singleWire || singleDiode) {
                this.clearSelection();
                for (const key of hitSelectedEnds) this.selection.wireEnds.add(key);
                for (const key of hitSelectedCompEnds) this.selection.compEnds.add(key);
            }
            this._beginDragSelection(gfx, gfy, null);
            this._emitUi();
            return;
        }

        // 2. Hit-test components (topmost first)
        const hitMetricsCache = this._getMetricsCache();
        for (let i = mod.components.length - 1; i >= 0; i--) {
            const comp = mod.components[i];
            if (hitTestComponent(comp, gfx, gfy, this.project, STANDARD_MODULES, hitMetricsCache)) {
                if (additive) {
                    if (this.selection.components.has(comp.id)) {
                        this.selection.components.delete(comp.id);
                    } else {
                        this.selection.components.add(comp.id);
                    }
                    this._emitUi();
                    return;
                }
                if (!this.selection.components.has(comp.id)) {
                    this.clearSelection();
                    this.selection.components.add(comp.id);
                }
                if (comp.moduleId === 'BUTTON') {
                    this._setButtonPressed(comp, true);
                    this._pointerPressedButtonId = comp.id;
                }
                this._beginDragSelection(gfx, gfy, comp);
                this._emitUi();
                return;
            }
        }

        // 3. Hit-test wire endpoints (direct node / corner selection)
        const hitEnds = [];
        for (const w of mod.wires) {
            if (Math.hypot(gfx - w.x1, gfy - w.y1) < endTol) hitEnds.push(`${w.id}:1`);
            if (Math.hypot(gfx - w.x2, gfy - w.y2) < endTol) hitEnds.push(`${w.id}:2`);
        }
        if (hitEnds.length > 0) {
            if (additive) {
                const allPresent = hitEnds.every((k) => this.selection.wireEnds.has(k));
                for (const k of hitEnds) {
                    if (allPresent) this.selection.wireEnds.delete(k);
                    else this.selection.wireEnds.add(k);
                }
                this._emitUi();
                return;
            }
            if (!hitEnds.every((k) => this.selection.wireEnds.has(k))) {
                this.clearSelection();
                for (const k of hitEnds) this.selection.wireEnds.add(k);
            }
            this._beginDragSelection(gfx, gfy, null);
            this._emitUi();
            return;
        }

        // 4. Hit-test wire bodies
        let bestWire = null;
        let bestDist = wireTol;
        for (const w of mod.wires) {
            const d = pointToSegmentDist(gfx, gfy, w.x1, w.y1, w.x2, w.y2);
            if (d < bestDist) {
                bestDist = d;
                bestWire = w;
            }
        }
        if (bestWire) {
            if (additive) {
                if (this.selection.wires.has(bestWire.id)) this.selection.wires.delete(bestWire.id);
                else this.selection.wires.add(bestWire.id);
                this._emitUi();
                return;
            }
            if (!this.selection.wires.has(bestWire.id)) {
                this.clearSelection();
                this.selection.wires.add(bestWire.id);
            }
            this._beginDragSelection(gfx, gfy, null);
            this._emitUi();
            return;
        }

        // 5. Empty canvas -> start marquee box selection
        if (!additive) {
            this.clearSelection();
        }
        this._pointer.mode = 'marquee';
        this._pointer.marqueeAdditive = additive;
        this._pointer.marqueeBaseSelection = this._cloneSelection(this.selection);
        this.marquee = { x1: gfx, y1: gfy, x2: gfx, y2: gfy };
        this._emitUi();
    },

    _handlePointerMove(e) {
        if (!this.canvas) return;

        if (this._activePointers.has(e.pointerId)) {
            this._activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY, type: e.pointerType || 'touch' });
        }

        const mode = this._pointer.mode;
        if (mode === 'pinch') {
            if (this._activePointers.size >= 2) {
                const cur = this._computePinchMetrics();
                const dx = cur.prevMidX - this._pinch.prevMidX;
                const dy = cur.prevMidY - this._pinch.prevMidY;
                this.camera.offsetX += dx;
                this.camera.offsetY += dy;
                if (dx !== 0 || dy !== 0) this._markRenderDirty();

                if (this._pinch.prevDist > 4 && cur.prevDist > 4) {
                    const rect = this.canvas.getBoundingClientRect();
                    const factor = cur.prevDist / this._pinch.prevDist;
                    this.setZoom(
                        this.camera.zoom * factor,
                        cur.prevMidX - rect.left,
                        cur.prevMidY - rect.top
                    );
                }
                this._pinch = cur;
            }
            return;
        }
        if (mode === 'pinchCooldown') return;
        if (mode && this._pointer.activePointerId !== null && e.pointerId !== this._pointer.activePointerId) {
            return;
        }

        const rect = this.canvas.getBoundingClientRect();
        const overCanvas = mode ? true : (e.target === this.canvas);
        const insideCanvas =
            overCanvas &&
            e.clientX >= rect.left && e.clientX <= rect.right &&
            e.clientY >= rect.top && e.clientY <= rect.bottom;

        const [gfx, gfy] = this._screenToGridFloat(e.clientX, e.clientY);

        let displayX = Math.round(gfx);
        let displayY = Math.round(gfy);
        let nextSnapPreview = null;

        if (!mode && insideCanvas) {
            if (this.tool === 'wire' && !this.isReadOnlyView()) {
                const pt = this._resolvePointerGrid(gfx, gfy, { allowMagnetic: true, altFine: e.altKey });
                displayX = pt.x;
                displayY = pt.y;
                nextSnapPreview = pt.magnetic;
            } else if (this.tool === 'place' && this.placeModuleId) {
                const allowMag = this.placeModuleId === 'DIODE';
                const pt = this._resolvePointerGrid(gfx, gfy, { allowMagnetic: allowMag, altFine: e.altKey });
                displayX = pt.x;
                displayY = pt.y;
                nextSnapPreview = pt.magnetic;
                if (!this.ghost || this.ghost.moduleId !== this.placeModuleId) {
                    this.ghost = this._createInstance(this.placeModuleId, pt.x, pt.y, this.placeRotation);
                    this._markRenderDirty();
                } else if (
                    this.ghost.x !== pt.x ||
                    this.ghost.y !== pt.y ||
                    this.ghost.rotation !== this.placeRotation ||
                    this.ghost.flipX !== this.placeFlipX ||
                    this.ghost.flipY !== this.placeFlipY
                ) {
                    this.ghost.x = pt.x;
                    this.ghost.y = pt.y;
                    this.ghost.rotation = this.placeRotation;
                    this.ghost.flipX = this.placeFlipX;
                    this.ghost.flipY = this.placeFlipY;
                    this._markRenderDirty();
                }
            }
        } else if (this.tool === 'place' && this.placeModuleId && mode !== 'placeDiode') {
            const pt = this._resolvePointerGrid(gfx, gfy, { allowMagnetic: false, altFine: e.altKey });
            if (!this.ghost || this.ghost.moduleId !== this.placeModuleId) {
                this.ghost = this._createInstance(this.placeModuleId, pt.x, pt.y, this.placeRotation);
                this._markRenderDirty();
            } else if (
                this.ghost.x !== pt.x ||
                this.ghost.y !== pt.y ||
                this.ghost.rotation !== this.placeRotation ||
                this.ghost.flipX !== this.placeFlipX ||
                this.ghost.flipY !== this.placeFlipY
            ) {
                this.ghost.x = pt.x;
                this.ghost.y = pt.y;
                this.ghost.rotation = this.placeRotation;
                this.ghost.flipX = this.placeFlipX;
                this.ghost.flipY = this.placeFlipY;
                this._markRenderDirty();
            }
        }

        if (insideCanvas) {
            if (!this.cursorGrid.inside || displayX !== this.cursorGrid.x || displayY !== this.cursorGrid.y) {
                this.cursorGrid = { x: displayX, y: displayY, inside: true };
                this._pasteBump = 0;
                if (this.onCursorChange) this.onCursorChange({ ...this.cursorGrid });
            }
        } else if (this.cursorGrid.inside) {
            this.cursorGrid = { x: this.cursorGrid.x, y: this.cursorGrid.y, inside: false };
            if (this.onCursorChange) this.onCursorChange({ ...this.cursorGrid });
        }

        if (!mode) {
            if (snapPreviewChanged(this.snapPreview, nextSnapPreview)) {
                this.snapPreview = nextSnapPreview;
                this._markRenderDirty();
            }
            return;
        }

        if (mode === 'pan') {
            if (this.snapPreview) {
                this.snapPreview = null;
                this._markRenderDirty();
            }
            const moveThresh = this._pointer.pointerType === 'touch' ? 5 : 3;
            const totalDist = Math.hypot(
                e.clientX - this._pointer.startScreenX,
                e.clientY - this._pointer.startScreenY
            );
            if (!this._pointer.moved && totalDist > moveThresh) {
                this._pointer.moved = true;
                if (this._pointerPressedButtonId) {
                    const mod = this.getActiveModule();
                    const btn = mod?.components.find((c) => c.id === this._pointerPressedButtonId);
                    if (btn) this._setButtonPressed(btn, false);
                    this._pointerPressedButtonId = null;
                }
            }
            if (this._pointer.moved || !this._pointer.clickedComp) {
                const dx = e.clientX - this._pointer.lastScreenX;
                const dy = e.clientY - this._pointer.lastScreenY;
                this.camera.offsetX += dx;
                this.camera.offsetY += dy;
                if (dx !== 0 || dy !== 0) this._markRenderDirty();
            }
            this._pointer.lastScreenX = e.clientX;
            this._pointer.lastScreenY = e.clientY;
            return;
        }

        if (mode === 'wire' && this.wireDraft) {
            const pt = this._resolvePointerGrid(gfx, gfy, { allowMagnetic: true, altFine: e.altKey });
            const changed =
                this.wireDraft.x2 !== pt.x ||
                this.wireDraft.y2 !== pt.y ||
                this.wireDraft.lanes !== this.busLanes ||
                this.wireDraft.pitch !== this.busPitch ||
                this.wireDraft.flipCorner !== this.wireFlipCorner ||
                snapPreviewChanged(this.snapPreview, pt.magnetic);
            this.wireDraft.x2 = pt.x;
            this.wireDraft.y2 = pt.y;
            this.wireDraft.lanes = this.busLanes;
            this.wireDraft.pitch = this.busPitch;
            this.wireDraft.flipCorner = this.wireFlipCorner;
            this.snapPreview = pt.magnetic;
            if (changed) this._markRenderDirty();
            return;
        }

        if (mode === 'placeDiode' && this.diodeDraft) {
            const pt = this._resolvePointerGrid(gfx, gfy, { allowMagnetic: true, altFine: e.altKey });
            const changed =
                this.diodeDraft.x2 !== pt.x ||
                this.diodeDraft.y2 !== pt.y ||
                snapPreviewChanged(this.snapPreview, pt.magnetic);
            this.diodeDraft.x2 = pt.x;
            this.diodeDraft.y2 = pt.y;
            this.snapPreview = pt.magnetic;
            if (changed) this._markRenderDirty();
            return;
        }

        if (mode === 'dragSelection' && !this.isReadOnlyView()) {
            const snap = e.altKey ? 1 : this.gridSnap;
            let targetDx;
            let targetDy;
            let mag = null;

            if (this._pointer.singleEndOrigin && !e.altKey) {
                mag = this._findMagneticSnapPoint(gfx, gfy, true);
            }

            if (mag && this._pointer.singleEndOrigin) {
                targetDx = mag.x - this._pointer.singleEndOrigin.x;
                targetDy = mag.y - this._pointer.singleEndOrigin.y;
            } else {
                targetDx = this._snapVal(gfx - this._pointer.dragStartGfx, snap);
                targetDy = this._snapVal(gfy - this._pointer.dragStartGfy, snap);
            }

            if (snapPreviewChanged(this.snapPreview, mag)) {
                this.snapPreview = mag;
                this._markRenderDirty();
            }
            const stepDx = targetDx - this._pointer.lastAppliedDx;
            const stepDy = targetDy - this._pointer.lastAppliedDy;
            if (stepDx !== 0 || stepDy !== 0) {
                if (this._pointerPressedButtonId) {
                    const mod = this.getActiveModule();
                    const btn = mod?.components.find((c) => c.id === this._pointerPressedButtonId);
                    if (btn) this._setButtonPressed(btn, false);
                    this._pointerPressedButtonId = null;
                }
                this._moveSelectionBy(stepDx, stepDy);
                this._pointer.lastAppliedDx = targetDx;
                this._pointer.lastAppliedDy = targetDy;
                this._pointer.moved = true;
                this._markRenderDirty();
            }
            return;
        }

        if (mode === 'marquee' && this.marquee) {
            this.marquee.x2 = gfx;
            this.marquee.y2 = gfy;
            this._updateMarqueeSelection();
            this._markRenderDirty();
        }
    },

    _handlePointerCancel(e) {
        this._activePointers.delete(e.pointerId);
        if (this.canvas?.hasPointerCapture?.(e.pointerId)) {
            try {
                this.canvas.releasePointerCapture(e.pointerId);
            } catch {
                // Ignore release errors
            }
        }
        if (this._activePointers.size >= 2) {
            this._pinch = this._computePinchMetrics();
            return;
        }
        if (this._activePointers.size === 1 && this._pointer.mode === 'pinch') {
            this._pointer.mode = 'pinchCooldown';
            return;
        }
        this._abortActivePointerAction();
        this._pointer.mode = null;
        this._pointer.activePointerId = null;
    },

    _handlePointerUp(e) {
        this._activePointers.delete(e.pointerId);
        if (this.canvas?.hasPointerCapture?.(e.pointerId)) {
            try {
                this.canvas.releasePointerCapture(e.pointerId);
            } catch {
                // Ignore release errors
            }
        }

        const mode = this._pointer.mode;
        if (mode === 'pinch') {
            if (this._activePointers.size >= 2) {
                this._pinch = this._computePinchMetrics();
            } else if (this._activePointers.size === 1) {
                this._pointer.mode = 'pinchCooldown';
            } else {
                this._pointer.mode = null;
                this._pointer.activePointerId = null;
            }
            return;
        }
        if (mode === 'pinchCooldown') {
            if (this._activePointers.size === 0) {
                this._pointer.mode = null;
                this._pointer.activePointerId = null;
            }
            return;
        }
        if (mode && this._pointer.activePointerId !== null && e.pointerId !== this._pointer.activePointerId) {
            return;
        }

        const mod = this.getActiveModule();

        if (this._pointerPressedButtonId) {
            const btn = mod?.components.find((c) => c.id === this._pointerPressedButtonId);
            if (btn) this._setButtonPressed(btn, false);
            this._pointerPressedButtonId = null;
        }

        if (!mode) return;

        const wasMoved = this._pointer.moved;
        const wasHandPan = this._pointer.panIsHand;
        const handComp = this._pointer.clickedComp;

        if (mode === 'pan' && !wasMoved) {
            if (wasHandPan && handComp) {
                this._handleComponentClick(handComp);
            } else if (e.button === 2 && this.tool !== 'select') {
                this.setTool('select');
            }
        }

        if (mode === 'placeDiode' && this.diodeDraft) {
            const d = this.diodeDraft;
            this.diodeDraft = null;
            this._pushUndo(this._snapshot());
            let comp;
            if (d.x1 !== d.x2 || d.y1 !== d.y2) {
                const inX = d.reversed ? d.x2 : d.x1;
                const inY = d.reversed ? d.y2 : d.y1;
                const outX = d.reversed ? d.x1 : d.x2;
                const outY = d.reversed ? d.y1 : d.y2;
                comp = {
                    id: nextId('c'),
                    moduleId: 'DIODE',
                    x: inX,
                    y: inY,
                    x2: outX,
                    y2: outY,
                    rotation: 0,
                    props: { scale: 1, customWidth: 0, customHeight: 0 },
                };
            } else {
                comp = this._createInstance('DIODE', d.x1, d.y1, this.placeRotation);
            }
            mod.components.push(comp);
            const pins = getComponentWorldPins(comp, this.project, STANDARD_MODULES, this._getMetricsCache());
            mod.wires = splitWiresAtPoints(mod.wires, pins.map((p) => [p.wx, p.wy]));
            mod.wires = cleanWires(mod.wires);
            this.clearSelection();
            this.selection.components.add(comp.id);
            this._applyAfterPlaceTool();
            this.recompile();
        }

        if (mode === 'wire' && this.wireDraft) {
            const d = this.wireDraft;
            this.wireDraft = null;
            this._markRenderDirty();
            const rawSegments = buildBusWireSegments(
                d.x1,
                d.y1,
                d.x2,
                d.y2,
                d.lanes || 1,
                !!d.flipCorner,
                d.pitch || 1
            );
            if (rawSegments.length > 0) {
                this._pushUndo(this._snapshot());
                const splitPts = [];
                for (const s of rawSegments) {
                    splitPts.push([s.x1, s.y1], [s.x2, s.y2]);
                    mod.wires.push({ id: nextId('w'), x1: s.x1, y1: s.y1, x2: s.x2, y2: s.y2 });
                }
                const metricsCache = this._getMetricsCache();
                for (const comp of mod.components) {
                    for (const p of getComponentWorldPins(comp, this.project, STANDARD_MODULES, metricsCache)) {
                        splitPts.push([p.wx, p.wy]);
                    }
                }
                mod.wires = splitWiresAtPoints(mod.wires, splitPts);
                mod.wires = cleanWires(mod.wires);
                this.recompile();
            }
        }

        if (mode === 'dragSelection') {
            if (this._pointer.moved) {
                this._pushUndo(this._pointer.beforeSnapshot);
                this._finalizeMovedGeometry();
                this.recompile();
            } else if (this._pointer.clickedComp) {
                this._handleComponentClick(this._pointer.clickedComp);
            }
        }

        if (mode === 'marquee') {
            this.marquee = null;
            this._emitUi();
        }

        this._pointer.mode = null;
        this._pointer.activePointerId = null;
        this._pointer.panIsHand = false;
        if (this.snapPreview) {
            this.snapPreview = null;
            this._markRenderDirty();
        }
        this._pointer.clickedComp = null;

        // Touch double-tap opens ROM/RAM memory drawer or enters a submodule
        if (
            e.pointerType === 'touch' &&
            !wasMoved &&
            (mode === 'pan' || mode === 'dragSelection' || mode === 'marquee')
        ) {
            const now = performance.now();
            const dt = now - this._lastTap.time;
            const dist = Math.hypot(e.clientX - this._lastTap.x, e.clientY - this._lastTap.y);
            if (dt > 0 && dt <= 340 && dist <= 32) {
                this._lastTap.time = 0;
                this._handleDblClick(e);
            } else {
                this._lastTap = { time: now, x: e.clientX, y: e.clientY };
            }
        }
    },
};
