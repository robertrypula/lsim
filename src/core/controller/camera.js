import { getComponentWorldBounds } from '../geometry.js';
import { STANDARD_MODULES } from '../../ics/index.js';

export const cameraMethods = {
    _emitZoom() {
        this._markRenderDirty();
        if (this.onZoomChange) {
            this.onZoomChange(Math.round(this.camera.zoom * 100));
        }
    },

    setZoom(nextZoom, anchorScreenX = null, anchorScreenY = null) {
        const clamped = Math.max(0.05, Math.min(64.0, nextZoom));
        if (this.canvas) {
            const rect = this.canvas.getBoundingClientRect();
            const sx = anchorScreenX ?? rect.width / 2;
            const sy = anchorScreenY ?? rect.height / 2;
            const ratio = clamped / this.camera.zoom;
            this.camera.offsetX = sx - (sx - this.camera.offsetX) * ratio;
            this.camera.offsetY = sy - (sy - this.camera.offsetY) * ratio;
        }
        this.camera.zoom = clamped;
        this._emitZoom();
    },

    zoomIn() {
        this.setZoom(this.camera.zoom * 1.2);
    },

    zoomOut() {
        this.setZoom(this.camera.zoom / 1.2);
    },

    resetView() {
        this.camera.zoom = 1.0;
        this.camera.offsetX = 96;
        this.camera.offsetY = 80;
        this._emitZoom();
    },

    fitView() {
        const mod = this.getActiveModule();
        if (!this.canvas || !mod || (mod.components.length === 0 && mod.wires.length === 0)) {
            this.resetView();
            return;
        }
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;

        for (const w of mod.wires) {
            minX = Math.min(minX, w.x1, w.x2);
            minY = Math.min(minY, w.y1, w.y2);
            maxX = Math.max(maxX, w.x1, w.x2);
            maxY = Math.max(maxY, w.y1, w.y2);
        }
        const metricsCache = this._getMetricsCache();
        for (const c of mod.components) {
            const b = getComponentWorldBounds(c, this.project, STANDARD_MODULES, metricsCache);
            minX = Math.min(minX, b.minX);
            minY = Math.min(minY, b.minY);
            maxX = Math.max(maxX, b.maxX);
            maxY = Math.max(maxY, b.maxY);
        }
        if (!Number.isFinite(minX)) {
            this.resetView();
            return;
        }

        const rect = this.canvas.getBoundingClientRect();
        const padPx = 56;
        const worldW = Math.max(8, (maxX - minX) * this.camera.gridSize);
        const worldH = Math.max(8, (maxY - minY) * this.camera.gridSize);
        const availW = Math.max(100, rect.width - padPx * 2);
        const availH = Math.max(100, rect.height - padPx * 2);
        const nextZoom = Math.max(0.05, Math.min(4.0, Math.min(availW / worldW, availH / worldH)));

        this.camera.zoom = nextZoom;
        const cx = ((minX + maxX) / 2) * this.camera.gridSize * nextZoom;
        const cy = ((minY + maxY) / 2) * this.camera.gridSize * nextZoom;
        this.camera.offsetX = rect.width / 2 - cx;
        this.camera.offsetY = rect.height / 2 - cy;
        this._emitZoom();
    },

    focusHotkeyOverride(key) {
        if (this.activeModuleId !== this.project.rootModuleId) return;
        const k = String(key || '').toLowerCase();
        if (k.length !== 1) return;
        const mod = this.getActiveModule();
        if (!mod) return;
        const matches = mod.components.filter(
            (c) =>
                (c.moduleId === 'INPUT_SWITCH' || c.moduleId === 'BUTTON') &&
                c.props?.hotkey &&
                c.props.hotkey.toLowerCase() === k
        );
        if (matches.length === 0) return;

        let idx = 0;
        if (this.selection.components.size === 1) {
            const [curId] = this.selection.components;
            const foundIdx = matches.findIndex((c) => c.id === curId);
            if (foundIdx >= 0) idx = (foundIdx + 1) % matches.length;
        }
        const target = matches[idx];

        this.tool = 'select';
        this.placeModuleId = null;
        this.ghost = null;
        this.wireDraft = null;
        this.clearSelection();
        this.selection.components.add(target.id);

        if (this.canvas) {
            const b = getComponentWorldBounds(target, this.project, STANDARD_MODULES, this._getMetricsCache());
            const rect = this.canvas.getBoundingClientRect();
            const nextZoom = Math.max(0.8, this.camera.zoom);
            this.camera.zoom = nextZoom;
            const cx = ((b.minX + b.maxX) / 2) * this.camera.gridSize * nextZoom;
            const cy = ((b.minY + b.maxY) / 2) * this.camera.gridSize * nextZoom;
            this.camera.offsetX = rect.width / 2 - cx;
            this.camera.offsetY = rect.height / 2 - cy;
            this._emitZoom();
        }
        this._emitUi();
    },
};
