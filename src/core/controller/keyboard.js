import { PRIMITIVES } from '../model.js';

export const keyboardMethods = {
    _setButtonPressed(comp, pressed) {
        const rootView = this.compilation?.instanceViews.get('root');
        if (!rootView) return;
        const extId = rootView.compToExtDriverId.get(comp.id);
        if (extId === undefined) return;

        if (pressed) this.pressedButtons.add(comp.id);
        else this.pressedButtons.delete(comp.id);

        const activeHigh = comp.props?.activeHigh !== false;
        // activeHigh: pressed -> open (1, closed=false); resting -> closed to GND (0, closed=true)
        const closed = activeHigh ? !pressed : pressed;
        this.compilation.engine.setExternalDriver(extId, closed);
        if (!this.running) this.compilation.engine.propagate(256);
        this._markRenderDirty();
    },

    _releaseAllButtons() {
        if (this.pressedButtons.size === 0) return;
        const mod = this.getActiveModule();
        if (mod) {
            for (const compId of Array.from(this.pressedButtons)) {
                const comp = mod.components.find((c) => c.id === compId);
                if (comp && comp.moduleId === 'BUTTON') {
                    this._setButtonPressed(comp, false);
                }
            }
        }
        this.pressedButtons.clear();
        this._pointerPressedButtonId = null;
    },

    _handleKeyDown(e) {
        const tag = document.activeElement?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

        if (e.code === 'Space') {
            this._spaceDown = true;
            e.preventDefault();
            return;
        }

        const k = e.key.toLowerCase();

        if (e.ctrlKey || e.metaKey) {
            if (this.projectLocked) return;
            if (k === 'z') {
                e.preventDefault();
                if (e.shiftKey) this.redo();
                else this.undo();
                return;
            }
            if (k === 'y') {
                e.preventDefault();
                this.redo();
                return;
            }
            if (k === 'a') {
                e.preventDefault();
                this.selectAll();
                return;
            }
            if (k === 'c') {
                e.preventDefault();
                this.copySelection();
                return;
            }
            if (k === 'v') {
                e.preventDefault();
                this.pasteClipboard();
                return;
            }
            if (k === 'd') {
                e.preventDefault();
                this.duplicateSelection({ atCursor: true, fineSnap: e.altKey });
                return;
            }
            return;
        }

        if (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
            if (!this.isReadOnlyView() && this._selectionCount() > 0) {
                e.preventDefault();
                const step = e.altKey ? 1 : this.gridSnap;
                if (e.key === 'ArrowUp') this.nudgeSelection(0, -step);
                else if (e.key === 'ArrowDown') this.nudgeSelection(0, step);
                else if (e.key === 'ArrowLeft') this.nudgeSelection(-step, 0);
                else if (e.key === 'ArrowRight') this.nudgeSelection(step, 0);
            }
            return;
        }

        // User-bound INPUT_SWITCH & BUTTON hotkeys (active only in root module)
        if (!e.altKey && k.length === 1 && this.activeModuleId === this.project.rootModuleId) {
            const mod = this.getActiveModule();
            const boundSwitches = mod.components.filter(
                (c) => c.moduleId === 'INPUT_SWITCH' && c.props?.hotkey && c.props.hotkey.toLowerCase() === k
            );
            const boundButtons = mod.components.filter(
                (c) => c.moduleId === 'BUTTON' && c.props?.hotkey && c.props.hotkey.toLowerCase() === k
            );
            if (boundSwitches.length > 0 || boundButtons.length > 0) {
                e.preventDefault();
                if (!e.repeat) {
                    for (const sw of boundSwitches) this._toggleSwitchComponent(sw);
                    for (const btn of boundButtons) this._setButtonPressed(btn, true);
                    this._emitUi();
                }
                return;
            }
        }

        if (this.projectLocked) {
            if (k === 'escape' && this.openMemoryCompId) {
                this.closeMemoryDrawer();
            }
            return;
        }

        if (k === 'v') this.setTool('select');
        else if (k === 'h') this.setTool('hand');
        else if (k === 'w') this.setTool('wire');
        else if (k === 'r') this.rotateAction();
        else if (k === 'x') this.flipAction('x');
        else if (k === 'y') this.flipAction('y');
        else if (k === 'escape') {
            this.setTool('select');
            this.clearSelection();
            this._emitUi();
        } else if (k === 'delete' || k === 'backspace') {
            this.deleteSelection();
        } else {
            const prim = Object.values(PRIMITIVES).find((p) => p.shortcut === k);
            if (prim) this.setTool('place', prim.id);
        }
    },

    _handleKeyUp(e) {
        if (e.code === 'Space') {
            this._spaceDown = false;
            return;
        }
        const k = e.key.toLowerCase();
        if (k.length === 1 && this.activeModuleId === this.project.rootModuleId) {
            const mod = this.getActiveModule();
            if (!mod) return;
            for (const btn of mod.components) {
                if (btn.moduleId === 'BUTTON' && btn.props?.hotkey && btn.props.hotkey.toLowerCase() === k) {
                    this._setButtonPressed(btn, false);
                }
            }
        }
    },
};
