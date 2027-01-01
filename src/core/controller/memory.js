import {
    clampDataBits,
    formatWord,
    loHiToBigInt,
    bigIntToLoHi,
    parseHexDump,
} from '../memory-format.js';

export const memoryMethods = {
    openMemoryDrawer(compId) {
        this.openMemoryCompId = compId;
        this._emitUi();
        this._emitMemorySnapshot();
    },

    closeMemoryDrawer() {
        this.openMemoryCompId = null;
        this._emitUi();
    },

    getMemorySnapshot() {
        if (!this.openMemoryCompId) return null;
        const mod = this.getActiveModule();
        const comp = mod?.components.find((c) => c.id === this.openMemoryCompId);
        if (!comp || (comp.moduleId !== 'ROM' && comp.moduleId !== 'RAM')) return null;

        const rootView = this.compilation?.instanceViews.get('root');
        const state = rootView?.compToBehavioralState?.get(comp.id);
        const addrBits = Number(comp.props?.addrBits) || (comp.moduleId === 'ROM' ? 8 : 5);
        const dataBits = clampDataBits(comp.props?.dataBits ?? 5);
        const size = 1 << addrBits;

        const words = new Array(size);
        const heat = new Array(size);

        if (state?.memLo) {
            for (let i = 0; i < size; i++) {
                words[i] = loHiToBigInt(state.memLo[i], state.memHi[i]);
                heat[i] = state.heat ? state.heat[i] : 0;
            }
        } else {
            const raw = comp.props?.data || [];
            for (let i = 0; i < size; i++) {
                words[i] = raw[i] ?? 0n;
                heat[i] = 0;
            }
        }

        return {
            compId: comp.id,
            kind: comp.moduleId,
            label: comp.props?.label || comp.moduleId,
            addrBits,
            dataBits,
            trigger: comp.props?.trigger || 'rising',
            activeAddr: state ? state.lastAddr : 0,
            words,
            heat,
        };
    },

    _decayOpenMemoryHeat() {
        if (!this.openMemoryCompId || !this.running) return;
        const rootView = this.compilation?.instanceViews.get('root');
        const state = rootView?.compToBehavioralState?.get(this.openMemoryCompId);
        if (!state?.heat) return;
        const heat = state.heat;
        for (let i = 0; i < heat.length; i++) {
            const h = heat[i];
            if (h > 0) {
                const next = Math.floor(h * 0.86);
                heat[i] = next < 6 ? 0 : next;
            }
        }
        if (state.lastAddr >= 0 && state.lastAddr < heat.length) {
            heat[state.lastAddr] = 255;
        }
    },

    clearMemoryTrail(compId) {
        const rootView = this.compilation?.instanceViews.get('root');
        const state = rootView?.compToBehavioralState?.get(compId);
        if (state?.heat) {
            state.heat.fill(0);
            if (state.lastAddr >= 0 && state.lastAddr < state.heat.length) {
                state.heat[state.lastAddr] = 255;
            }
            this._emitMemorySnapshot();
        }
    },

    _emitMemorySnapshot() {
        if (this.onMemoryTick) {
            this.onMemoryTick(this.getMemorySnapshot());
        }
    },

    editMemoryWord(compId, addr, value) {
        if (this.projectLocked) return;
        const mod = this.getActiveModule();
        const comp = mod?.components.find((c) => c.id === compId);
        if (!comp || (comp.moduleId !== 'ROM' && comp.moduleId !== 'RAM')) return;

        const addrBits = Number(comp.props?.addrBits) || (comp.moduleId === 'ROM' ? 8 : 5);
        const dataBits = clampDataBits(comp.props?.dataBits ?? 5);
        const size = 1 << addrBits;
        if (addr < 0 || addr >= size) return;

        const hexVal = formatWord(value, dataBits, 'hex');
        const { lo, hi } = bigIntToLoHi(value, dataBits);

        if (!Array.isArray(comp.props.data) || comp.props.data.length < size) {
            const zeroHex = formatWord(0n, dataBits, 'hex');
            const nextData = new Array(size).fill(zeroHex);
            const old = comp.props.data || [];
            for (let i = 0; i < Math.min(size, old.length); i++) {
                nextData[i] = formatWord(old[i], dataBits, 'hex');
            }
            comp.props.data = nextData;
        }
        comp.props.data[addr] = hexVal;

        const rootView = this.compilation?.instanceViews.get('root');
        const state = rootView?.compToBehavioralState?.get(comp.id);
        const bIdx = rootView?.compToBehavioralIdx?.get(comp.id);
        if (state?.memLo) {
            state.memLo[addr] = lo;
            state.memHi[addr] = hi;
        }
        if (bIdx !== undefined) {
            this.compilation.engine.triggerBehavioralNode(bIdx);
            if (!this.running) this.compilation.engine.propagate(256);
        }

        this._markRenderDirty();
        this._saveProject();
        this._emitMemorySnapshot();
    },

    importMemoryHex(compId, hexText) {
        if (this.projectLocked) return 0;
        const mod = this.getActiveModule();
        const comp = mod?.components.find((c) => c.id === compId);
        if (!comp || (comp.moduleId !== 'ROM' && comp.moduleId !== 'RAM')) return 0;

        const addrBits = Number(comp.props?.addrBits) || (comp.moduleId === 'ROM' ? 8 : 5);
        const dataBits = clampDataBits(comp.props?.dataBits ?? 5);
        const size = 1 << addrBits;

        this._pushUndo(this._snapshot());
        const { data, writtenCount } = parseHexDump(hexText, size, dataBits);
        comp.props.data = data;

        const rootView = this.compilation?.instanceViews.get('root');
        const state = rootView?.compToBehavioralState?.get(comp.id);
        const bIdx = rootView?.compToBehavioralIdx?.get(comp.id);
        if (state?.memLo) {
            for (let i = 0; i < size; i++) {
                const { lo, hi } = bigIntToLoHi(data[i], dataBits);
                state.memLo[i] = lo;
                state.memHi[i] = hi;
            }
        }
        if (bIdx !== undefined) {
            this.compilation.engine.triggerBehavioralNode(bIdx);
            if (!this.running) this.compilation.engine.propagate(256);
        }

        this._markRenderDirty();
        this._saveProject();
        this.statusMessage = `Loaded ${writtenCount} word(s) into ${comp.props?.label || comp.moduleId}.`;
        this._emitUi();
        this._emitMemorySnapshot();
        return writtenCount;
    },

    clearMemory(compId) {
        if (this.projectLocked) return;
        const mod = this.getActiveModule();
        const comp = mod?.components.find((c) => c.id === compId);
        if (!comp || (comp.moduleId !== 'ROM' && comp.moduleId !== 'RAM')) return;

        const addrBits = Number(comp.props?.addrBits) || (comp.moduleId === 'ROM' ? 8 : 5);
        const dataBits = clampDataBits(comp.props?.dataBits ?? 5);
        const size = 1 << addrBits;
        this._pushUndo(this._snapshot());
        comp.props.data = new Array(size).fill(formatWord(0n, dataBits, 'hex'));

        const rootView = this.compilation?.instanceViews.get('root');
        const state = rootView?.compToBehavioralState?.get(comp.id);
        const bIdx = rootView?.compToBehavioralIdx?.get(comp.id);
        if (state?.memLo) {
            state.memLo.fill(0);
            state.memHi.fill(0);
        }
        if (bIdx !== undefined) {
            this.compilation.engine.triggerBehavioralNode(bIdx);
            if (!this.running) this.compilation.engine.propagate(256);
        }

        this._markRenderDirty();
        this._saveProject();
        this._emitMemorySnapshot();
    },
};
