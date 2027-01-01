import { PRIMITIVES, isPrimitive, nextId, createEmptyModule } from '../model.js';
import { resolveModuleDef, wouldCreateCycle, clampModuleScaleShift } from '../geometry.js';
import { STANDARD_MODULES, EMULATORS } from '../../ics/index.js';
import { deepClone } from '../clone.js';

export const moduleMethods = {
    openModule(moduleId) {
        if (!resolveModuleDef(this.project, moduleId, STANDARD_MODULES)) return;
        this.activeModuleId = moduleId;
        this.clearSelection();
        this.openMemoryCompId = null;
        this.wireDraft = null;
        this.diodeDraft = null;
        this.marquee = null;
        this.ghost = null;
        this.snapPreview = null;
        this._pasteBump = 0;
        this.statusMessage = '';
        this.standalonePortStates.clear();
        this.transistorTracker.clear();
        if (this.tool === 'place' && this.placeModuleId && !isPrimitive(this.placeModuleId)) {
            if (wouldCreateCycle(this.project, moduleId, this.placeModuleId, STANDARD_MODULES)) {
                this.tool = 'select';
                this.placeModuleId = null;
            }
        }
        this.recompile({ warmRestart: false });
    },

    forkStandardModule(stdModuleId) {
        if (this.projectLocked) return null;
        const src = STANDARD_MODULES[stdModuleId];
        if (!src) return null;
        this._pushUndo(this._snapshot());
        const cloned = deepClone(src);
        cloned.id = nextId('mod');
        cloned.isStandard = false;
        cloned.isGate = false;
        cloned.gateSymbol = '';
        cloned.name = `${src.name}_Custom`;
        this.project.modules[cloned.id] = cloned;
        this.activeModuleId = cloned.id;
        this.clearSelection();
        this.statusMessage = `Forked ${src.name} into My Modules as ${cloned.name}.`;
        this.recompile({ warmRestart: false });
        return cloned.id;
    },

    createModule(name, defaultScaleShift = 0, emulatorId = '', autoPorts = true) {
        if (this.projectLocked) return null;
        this._pushUndo(this._snapshot());
        const mod = createEmptyModule(name.trim() || 'MODULE', { defaultScaleShift: clampModuleScaleShift(defaultScaleShift), emulatorId });
        if (autoPorts && emulatorId && EMULATORS[emulatorId]) {
            this._populateEmulatorPorts(mod, EMULATORS[emulatorId]);
        }
        this.project.modules[mod.id] = mod;
        this.activeModuleId = mod.id;
        this.clearSelection();
        this.openMemoryCompId = null;
        this.recompile({ warmRestart: false });
        return mod.id;
    },

    generateEmulatorPorts(moduleId) {
        if (this.projectLocked) return;
        const mod = this.project.modules[moduleId];
        if (!mod || !mod.emulatorId || !EMULATORS[mod.emulatorId]) return;
        this._pushUndo(this._snapshot());
        this._populateEmulatorPorts(mod, EMULATORS[mod.emulatorId]);
        this.recompile();
    },

    _populateEmulatorPorts(mod, emu) {
        const existingLabels = new Set(
            mod.components
                .filter((c) => c.moduleId === 'PORT')
                .map((c) => c.props?.label)
        );
        // 4-unit spacing at 1x packs to 2-unit at 1/2x and 1-unit (8px) bus pitch at 1/4x
        const width = 24;
        let inY = 4;
        for (const label of emu.inPorts) {
            if (!existingLabels.has(label)) {
                mod.components.push({
                    id: nextId('c'),
                    moduleId: 'PORT',
                    x: 0,
                    y: inY,
                    rotation: 0,
                    props: { portId: nextId('port'), label },
                });
            }
            inY += 4;
        }
        let outY = 4;
        for (const label of emu.outPorts) {
            if (!existingLabels.has(label)) {
                mod.components.push({
                    id: nextId('c'),
                    moduleId: 'PORT',
                    x: width,
                    y: outY,
                    rotation: 0,
                    props: { portId: nextId('port'), label },
                });
            }
            outY += 4;
        }
    },

    updateModuleMeta(moduleId, { name, defaultScaleShift, emulatorId }) {
        if (this.projectLocked) return;
        const mod = this.project.modules[moduleId];
        if (!mod) return;
        this._pushUndo(this._snapshot());
        if (name !== undefined && name.trim()) mod.name = name.trim();
        if (defaultScaleShift !== undefined) mod.defaultScaleShift = clampModuleScaleShift(defaultScaleShift);
        if (emulatorId !== undefined) mod.emulatorId = emulatorId;
        this.recompile();
    },

    getModuleUsage(moduleId) {
        let count = 0;
        const usedBy = [];
        for (const mod of Object.values(this.project.modules)) {
            let localCount = 0;
            for (const c of mod.components) {
                if (c.moduleId === moduleId) localCount++;
            }
            if (localCount > 0) {
                count += localCount;
                usedBy.push({ id: mod.id, name: mod.name, count: localCount });
            }
        }
        return { count, usedBy };
    },

    deleteModule(moduleId, { force = false } = {}) {
        if (this.projectLocked) return false;
        if (moduleId === this.project.rootModuleId) return false;
        const target = this.project.modules[moduleId];
        if (!target) return false;

        const usage = this.getModuleUsage(moduleId);
        if (usage.count > 0 && !force) {
            const where = usage.usedBy.map((u) => `${u.name} (${u.count})`).join(', ');
            this.statusMessage = `Cannot delete "${target.name}" - used ${usage.count} time(s) in ${where}.`;
            this._emitUi();
            return false;
        }

        this._pushUndo(this._snapshot());
        delete this.project.modules[moduleId];
        for (const mod of Object.values(this.project.modules)) {
            mod.components = mod.components.filter((c) => c.moduleId !== moduleId);
        }
        if (this.activeModuleId === moduleId) {
            this.activeModuleId = this.project.rootModuleId;
        }
        if (this.tool === 'place' && this.placeModuleId === moduleId) {
            this.tool = 'select';
            this.placeModuleId = null;
            this.ghost = null;
        }
        this.clearSelection();
        this.statusMessage = usage.count > 0
            ? `Deleted "${target.name}" and removed ${usage.count} placed instance(s) (Ctrl+Z to undo).`
            : `Deleted module "${target.name}" (Ctrl+Z to undo).`;
        this.recompile({ warmRestart: false });
        return true;
    },

    _createInstance(moduleId, x, y, rotation, flipX = this.placeFlipX, flipY = this.placeFlipY) {
        if (isPrimitive(moduleId)) {
            const prim = PRIMITIVES[moduleId];
            return {
                id: nextId('c'),
                moduleId,
                x,
                y,
                rotation,
                flipX: !!flipX,
                flipY: !!flipY,
                props: prim.defaultProps ? prim.defaultProps() : {},
            };
        }
        const mod = resolveModuleDef(this.project, moduleId, STANDARD_MODULES);
        const hasInternalLogic = mod?.components.some((c) => c.moduleId !== 'PORT');
        const defaultEmu = mod?.isStandard
            ? !!mod.defaultEmulated
            : !!(mod?.emulatorId && !hasInternalLogic);
        return {
            id: nextId('m'),
            moduleId,
            x,
            y,
            rotation,
            flipX: !!flipX,
            flipY: !!flipY,
            scaleShift: mod?.defaultScaleShift ?? 0,
            useEmulation: defaultEmu,
            xrayMode: 'inherit',
            labelMode: 'inherit',
            props: { label: '' },
        };
    },
};
