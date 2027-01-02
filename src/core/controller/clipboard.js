import { isPrimitive, nextId } from '../model.js';
import { resolveModuleDef, getComponentWorldBounds, isFreeEndpointComp, wouldCreateCycle } from '../geometry.js';
import { STANDARD_MODULES, isStandardModule } from '../../ics/index.js';
import { createEmptySelection } from './selection.js';
import { deepClone } from '../clone.js';

const CLIPBOARD_STORAGE_KEY = 'lsim_clipboard_v1';

export const clipboardMethods = {
    _collectReferencedCustomModules(comps, collected = {}) {
        for (const c of comps) {
            const mid = c.moduleId;
            if (isPrimitive(mid) || isStandardModule(mid)) continue;
            if (collected[mid]) continue;
            const def = this.project.modules[mid];
            if (!def || mid === this.project.rootModuleId) continue;
            collected[mid] = deepClone(def);
            this._collectReferencedCustomModules(def.components || [], collected);
        }
        return collected;
    },

    _readSharedClipboard() {
        try {
            const raw = localStorage.getItem(CLIPBOARD_STORAGE_KEY);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (parsed && Array.isArray(parsed.components) && Array.isArray(parsed.wires)) {
                    if (!this.clipboard || parsed.copiedAt !== this.clipboard.copiedAt) {
                        this.clipboard = parsed;
                        this._pasteBump = 0;
                    }
                    return parsed;
                }
            }
        } catch {
            // Ignore storage access errors
        }
        return this.clipboard;
    },

    copySelection({ persistShared = true } = {}) {
        const mod = this.getActiveModule();
        if (!mod) return false;
        const comps = mod.components.filter((c) => this.selection.components.has(c.id));
        const wires = mod.wires.filter((w) => this.selection.wires.has(w.id));
        if (comps.length === 0 && wires.length === 0) return false;

        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        const metricsCache = this._getMetricsCache();
        for (const c of comps) {
            const b = getComponentWorldBounds(c, this.project, STANDARD_MODULES, metricsCache);
            minX = Math.min(minX, b.minX, c.x);
            minY = Math.min(minY, b.minY, c.y);
            maxX = Math.max(maxX, b.maxX, c.x);
            maxY = Math.max(maxY, b.maxY, c.y);
            if (isFreeEndpointComp(c)) {
                minX = Math.min(minX, c.x2);
                minY = Math.min(minY, c.y2);
                maxX = Math.max(maxX, c.x2);
                maxY = Math.max(maxY, c.y2);
            }
        }
        for (const w of wires) {
            minX = Math.min(minX, w.x1, w.x2);
            minY = Math.min(minY, w.y1, w.y2);
            maxX = Math.max(maxX, w.x1, w.x2);
            maxY = Math.max(maxY, w.y1, w.y2);
        }

        const payload = {
            version: 1,
            copiedAt: Date.now() + Math.random(),
            sourceModuleId: this.activeModuleId,
            originX: Math.round(minX),
            originY: Math.round(minY),
            centerX: Math.round((minX + maxX) / 2),
            centerY: Math.round((minY + maxY) / 2),
            exactCenterX: (minX + maxX) / 2,
            exactCenterY: (minY + maxY) / 2,
            components: deepClone(comps),
            wires: deepClone(wires),
            moduleDefs: this._collectReferencedCustomModules(comps),
        };

        this.clipboard = payload;
        this._pasteBump = 0;
        if (persistShared) {
            try {
                localStorage.setItem(CLIPBOARD_STORAGE_KEY, JSON.stringify(payload));
            } catch {
                // Ignore storage quota errors
            }
            this.statusMessage = `Copied ${comps.length} component(s) and ${wires.length} wire(s).`;
            this._emitUi();
        }
        return true;
    },

    pasteClipboard({ dxOverride = null, dyOverride = null, useInternalClipboard = false } = {}) {
        if (this.isReadOnlyView()) return false;
        const clip = useInternalClipboard ? this.clipboard : this._readSharedClipboard();
        if (!clip) return false;
        const mod = this.getActiveModule();
        if (!mod) return false;

        // Import any referenced custom module definitions missing in this project (cross-browser-tab paste)
        if (clip.moduleDefs && typeof clip.moduleDefs === 'object') {
            for (const [mid, def] of Object.entries(clip.moduleDefs)) {
                if (!this.project.modules[mid] && !isStandardModule(mid) && mid !== this.project.rootModuleId) {
                    this.project.modules[mid] = deepClone(def);
                }
            }
        }

        const allowedComps = clip.components.filter((c) => {
            if (isPrimitive(c.moduleId)) return true;
            if (!resolveModuleDef(this.project, c.moduleId, STANDARD_MODULES)) return false;
            return !wouldCreateCycle(this.project, this.activeModuleId, c.moduleId, STANDARD_MODULES);
        });
        const wires = clip.wires || [];
        if (allowedComps.length === 0 && wires.length === 0) return false;

        const bumpStep = Math.max(2, this.gridSnap);
        let dx;
        let dy;
        if (dxOverride !== null && dyOverride !== null) {
            dx = dxOverride;
            dy = dyOverride;
        } else if (this.cursorGrid.inside) {
            const targetX = this._snapVal(this.cursorGrid.x, this.gridSnap);
            const targetY = this._snapVal(this.cursorGrid.y, this.gridSnap);
            dx = targetX - clip.originX + this._pasteBump * bumpStep;
            dy = targetY - clip.originY + this._pasteBump * bumpStep;
            this._pasteBump++;
        } else if (this.canvas) {
            const rect = this.canvas.getBoundingClientRect();
            const scale = this.camera.gridSize * this.camera.zoom;
            const viewCenterX = (rect.width / 2 - this.camera.offsetX) / scale;
            const viewCenterY = (rect.height / 2 - this.camera.offsetY) / scale;
            const srcCenterX = clip.centerX ?? clip.originX;
            const srcCenterY = clip.centerY ?? clip.originY;
            dx = this._snapVal(viewCenterX - srcCenterX, this.gridSnap) + this._pasteBump * bumpStep;
            dy = this._snapVal(viewCenterY - srcCenterY, this.gridSnap) + this._pasteBump * bumpStep;
            this._pasteBump++;
        } else {
            this._pasteBump++;
            dx = this._pasteBump * bumpStep;
            dy = this._pasteBump * bumpStep;
        }

        this._pushUndo(this._snapshot());
        const nextSel = createEmptySelection();

        for (const rawComp of allowedComps) {
            const clone = deepClone(rawComp);
            clone.id = nextId(isPrimitive(clone.moduleId) ? 'c' : 'm');
            clone.x += dx;
            clone.y += dy;
            if (isFreeEndpointComp(clone)) {
                clone.x2 += dx;
                clone.y2 += dy;
            }
            if (clone.moduleId === 'PORT' && clone.props) {
                clone.props.portId = nextId('port');
            }
            mod.components.push(clone);
            nextSel.components.add(clone.id);
        }

        for (const rawWire of wires) {
            const clone = {
                id: nextId('w'),
                x1: rawWire.x1 + dx,
                y1: rawWire.y1 + dy,
                x2: rawWire.x2 + dx,
                y2: rawWire.y2 + dy,
            };
            mod.wires.push(clone);
            nextSel.wires.add(clone.id);
        }

        this.selection = nextSel;
        this._finalizeMovedGeometry();
        this.statusMessage = '';
        this.recompile();
        return true;
    },

    duplicateSelection({ atCursor = true, fineSnap = false } = {}) {
        if (this.isReadOnlyView()) return false;
        const mod = this.getActiveModule();
        if (!mod) return false;
        const comps = mod.components.filter((c) => this.selection.components.has(c.id));
        const wires = mod.wires.filter((w) => this.selection.wires.has(w.id));
        if (comps.length === 0 && wires.length === 0) return false;

        const prevClipboard = this.clipboard;
        this.copySelection({ persistShared: false });
        const clip = this.clipboard;
        const step = fineSnap ? 1 : this.gridSnap;
        const verticalOnly = comps.length === 0 && wires.length > 0 && wires.every((w) => w.x1 === w.x2);

        // Place duplicated selection centered directly under the mouse cursor when triggered
        // over the canvas (factory-line equal-step stamping), keeping visual-bounds center
        // consistent with unified component placement origin.
        let dx = verticalOnly ? step : 0;
        let dy = verticalOnly ? 0 : step;
        if (atCursor && this.cursorGrid.inside && clip) {
            const anchorX = clip.exactCenterX ?? clip.centerX ?? clip.originX;
            const anchorY = clip.exactCenterY ?? clip.centerY ?? clip.originY;
            const candDx = this._snapVal(this.cursorGrid.x - anchorX, step);
            const candDy = this._snapVal(this.cursorGrid.y - anchorY, step);
            if (candDx !== 0 || candDy !== 0) {
                dx = candDx;
                dy = candDy;
            }
        }

        const ok = this.pasteClipboard({ dxOverride: dx, dyOverride: dy, useInternalClipboard: true });
        this.clipboard = prevClipboard;
        return ok;
    },
};
