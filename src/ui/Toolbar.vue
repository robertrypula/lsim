<script setup>
import { ref } from 'vue';

defineProps({
    ui: { type: Object, required: true },
});

const emit = defineEmits([
    'setTool',
    'toggleRun',
    'stepDelta',
    'tickClocks',
    'setDeltasPerFrame',
    'setClockHz',
    'toggleShowInternals',
    'undo',
    'redo',
    'resetView',
    'resetDemo',
    'exportJson',
    'importJson',
]);

const fileInput = ref(null);

function triggerImport() {
    fileInput.value?.click();
}

function handleFile(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => emit('importJson', String(reader.result || ''));
    reader.readAsText(file);
    e.target.value = '';
}
</script>

<template>
    <header class="toolbar">
        <div class="group">
            <span class="brand">DTL Sim</span>
            <button
                class="btn"
                :class="{ active: ui.tool === 'select' }"
                title="Select / Drag / Toggle Switch (V)"
                @click="emit('setTool', 'select')"
            >
                Select (V)
            </button>
            <button
                class="btn"
                :class="{ active: ui.tool === 'wire' }"
                title="Draw Wires with Auto T-Split (W)"
                @click="emit('setTool', 'wire')"
            >
                Wire (W)
            </button>
        </div>

        <div class="sep"></div>

        <div class="group">
            <button class="btn primary" @click="emit('toggleRun')">
                {{ ui.running ? 'Pause' : 'Run' }}
            </button>
            <button class="btn" title="Advance one delta-cycle" @click="emit('stepDelta')">
                Step Δ
            </button>
            <button class="btn" title="Toggle all CLOCK elements" @click="emit('tickClocks')">
                Tick CLK
            </button>
            <label class="inline-field" title="Max delta-cycles per animation frame">
                <span>Δ/f</span>
                <input
                    type="number"
                    min="1"
                    max="5000"
                    class="mini-input"
                    :value="ui.deltasPerFrame"
                    @change="emit('setDeltasPerFrame', $event.target.value)"
                />
            </label>
            <label class="inline-field" title="Auto clock frequency (0 = manual)">
                <span>CLK Hz</span>
                <input
                    type="number"
                    min="0"
                    max="60"
                    step="0.5"
                    class="mini-input"
                    :value="ui.clockHz"
                    @change="emit('setClockHz', $event.target.value)"
                />
            </label>
        </div>

        <div class="sep"></div>

        <div class="group">
            <button
                class="btn"
                :class="{ active: ui.showInternals }"
                title="Recursively show live submodule internals inside module boxes"
                @click="emit('toggleShowInternals')"
            >
                X-Ray Internals
            </button>
            <span v-if="ui.stats.isOscillating" class="pill warn" title="Circuit has not stabilized">
                OSCILLATING
            </span>
            <span v-if="ui.ercErrors.length > 0" class="pill err" title="Illegal DTL wiring clamped to 0">
                ERC: {{ ui.ercErrors.length }}
            </span>
        </div>

        <div class="sep"></div>

        <div class="group">
            <button class="btn" :disabled="!ui.canUndo" title="Undo (Ctrl+Z)" @click="emit('undo')">Undo</button>
            <button class="btn" :disabled="!ui.canRedo" title="Redo (Ctrl+Y)" @click="emit('redo')">Redo</button>
            <button class="btn" @click="emit('resetView')">Reset View</button>
            <button class="btn" @click="emit('exportJson')">Export</button>
            <button class="btn" @click="triggerImport">Import</button>
            <button class="btn danger" title="Restore starter NAND2 demo" @click="emit('resetDemo')">Reset Demo</button>
            <input ref="fileInput" type="file" accept=".json" style="display: none" @change="handleFile" />
        </div>
    </header>
</template>

<style scoped>
.toolbar {
    height: 44px;
    background: var(--panel);
    border-bottom: 1px solid var(--border);
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 0 10px;
    overflow-x: auto;
}
.brand {
    font-weight: 700;
    color: var(--accent);
    margin-right: 4px;
    letter-spacing: 0.3px;
}
.group {
    display: flex;
    align-items: center;
    gap: 6px;
}
.sep {
    width: 1px;
    height: 22px;
    background: var(--border);
    flex-shrink: 0;
}
.inline-field {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    color: var(--muted);
    font-size: 11px;
}
.mini-input {
    width: 54px;
    background: #0f172a;
    border: 1px solid var(--border);
    border-radius: 4px;
    padding: 3px 5px;
    text-align: right;
}
.pill {
    font-size: 10px;
    font-weight: 700;
    font-family: monospace;
    padding: 3px 7px;
    border-radius: 999px;
    letter-spacing: 0.4px;
}
.pill.warn {
    background: rgba(245, 158, 11, 0.18);
    border: 1px solid rgba(245, 158, 11, 0.6);
    color: #fde68a;
}
.pill.err {
    background: rgba(239, 68, 68, 0.18);
    border: 1px solid rgba(239, 68, 68, 0.65);
    color: #fca5a5;
}
</style>
