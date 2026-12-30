<script setup>
import { ref } from 'vue';
import { useScrollFade } from './use-scroll-fade.js';
import { APP_VERSION } from '../version.js';

defineProps({
    ui: { type: Object, required: true },
    zoomPercent: { type: Number, default: 100 },
});

const emit = defineEmits([
    'setTool',
    'setBusLanes',
    'toggleRun',
    'stepDelta',
    'tickClocks',
    'setSimRate',
    'setArrowStep',
    'setClockHz',
    'toggleShowInternals',
    'toggleShowModuleLabels',
    'toggleShowModuleBg',
    'toggleShowSwitchInternals',
    'setTransistorFx',
    'cleanWires',
    'undo',
    'redo',
    'zoomIn',
    'zoomOut',
    'resetView',
    'fitView',
    'newCircuit',
    'resetDemo',
    'exportJson',
    'importJson',
]);

const LANE_PRESETS = [
    { value: 1, label: '1 wire' },
    { value: 4, label: '4-bit bus' },
    { value: 5, label: '5-bit bus' },
    { value: 8, label: '8-bit bus' },
];

const ARROW_PRESETS = [
    { value: 1, label: '1 (8px)' },
    { value: 2, label: '2 (16px)' },
    { value: 4, label: '4 (32px)' },
    { value: 8, label: '8 (64px)' },
];

const SPEED_PRESETS = [
    { value: 0.5, label: '0.5 Δ/s (Ultra Slow)' },
    { value: 1, label: '1 Δ/s (Slow)' },
    { value: 2, label: '2 Δ/s (Slow)' },
    { value: 5, label: '5 Δ/s (Wave)' },
    { value: 15, label: '15 Δ/s' },
    { value: 60, label: '60 Δ/s' },
    { value: 1000, label: '1k Δ/s' },
    { value: 100000, label: '100k Δ/s (Fast)' },
    { value: 5000000, label: 'MAX Δ/s' },
];

const CLOCK_PRESETS = [
    { value: 0, label: 'Manual' },
    { value: 0.5, label: '0.5 Hz' },
    { value: 1, label: '1 Hz' },
    { value: 2, label: '2 Hz' },
    { value: 5, label: '5 Hz' },
    { value: 10, label: '10 Hz' },
    { value: 60, label: '60 Hz' },
    { value: 1000, label: '1 kHz' },
    { value: 10000, label: '10 kHz' },
    { value: 50000, label: '50 kHz' },
    { value: 100000, label: '100 kHz' },
    { value: -1, label: 'MAX (Uncapped)' },
];

const toolbarRef = ref(null);
const { fadeStart, fadeEnd } = useScrollFade(toolbarRef, 'x');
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
    <header class="toolbar-shell">
        <div
            ref="toolbarRef"
            class="toolbar no-scrollbar"
            :class="{ 'fade-x-left': fadeStart, 'fade-x-right': fadeEnd }"
        >
            <div class="group">
                <a
                    class="brand"
                    href="https://lsim.pl"
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Visit lsim.pl"
                >
                    lsim<span class="brand-tld">.pl</span>
                </a>
                <span class="version-pill" :title="`lsim v${APP_VERSION}`">v{{ APP_VERSION }}</span>
                <a
                    class="github-link"
                    href="https://github.com/robertrypula/lsim"
                    target="_blank"
                    rel="noopener noreferrer"
                    title="GitHub Repository (robertrypula/lsim)"
                    aria-label="GitHub Repository"
                >
                    <svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden="true">
                        <path
                            d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8Z"
                        />
                    </svg>
                </a>
                <button
                    class="btn"
                    :class="{ active: ui.tool === 'select' }"
                    title="Select / Box-Select / Drag / Toggle Switch (V)"
                    @click="emit('setTool', 'select')"
                >
                    Select (V)
                </button>
                <button
                    class="btn"
                    :class="{ active: ui.tool === 'wire' }"
                    title="Draw Wires or Parallel Buses (W, press R to flip corner)"
                    @click="emit('setTool', 'wire')"
                >
                    Wire (W)
                </button>
                <select
                    class="tb-select"
                    title="Parallel bus lanes drawn per drag (8px spacing)"
                    :value="ui.busLanes"
                    @change="emit('setBusLanes', Number($event.target.value))"
                >
                    <option v-for="l in LANE_PRESETS" :key="l.value" :value="l.value">
                        {{ l.label }}
                    </option>
                </select>
                <label class="inline-field" title="Grid step for Arrow keys and Ctrl+D duplicate">
                    <span>Step</span>
                    <select
                        class="tb-select"
                        :value="ui.arrowStep"
                        @change="emit('setArrowStep', Number($event.target.value))"
                    >
                        <option v-for="a in ARROW_PRESETS" :key="a.value" :value="a.value">
                            {{ a.label }}
                        </option>
                    </select>
                </label>
                <button
                    class="btn"
                    :class="{ warn: ui.wireIssuesCount > 0 }"
                    :title="ui.wireIssuesCount > 0
                        ? `Merge ${ui.wireOverlapsCount} overlap(s) and ${ui.wireSplitsCount} redundant inline split(s)`
                        : 'Merge overlapping or fragmented straight wires'"
                    @click="emit('cleanWires')"
                >
                    Clean Wires<span v-if="ui.wireIssuesCount > 0" class="count-tag">{{ ui.wireIssuesCount }}</span>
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
                <label class="inline-field" title="Propagation speed (use 0.5-5 Δ/s for slow-motion wave stepping)">
                    <span>Speed</span>
                    <select
                        class="tb-select"
                        :value="ui.simRate"
                        @change="emit('setSimRate', Number($event.target.value))"
                    >
                        <option v-for="p in SPEED_PRESETS" :key="p.value" :value="p.value">
                            {{ p.label }}
                        </option>
                    </select>
                </label>
                <label class="inline-field" title="Target clock frequency (interleaved high-speed up to MAX)">
                    <span>CLK</span>
                    <select
                        class="tb-select"
                        :value="ui.clockHz"
                        @change="emit('setClockHz', Number($event.target.value))"
                    >
                        <option v-for="c in CLOCK_PRESETS" :key="c.value" :value="c.value">
                            {{ c.label }}
                        </option>
                    </select>
                </label>
            </div>

            <div class="sep"></div>

            <div class="group">
                <button
                    class="btn"
                    :class="{ active: ui.showInternals }"
                    title="Global X-Ray Internals toggle (can be overridden per module instance)"
                    @click="emit('toggleShowInternals')"
                >
                    X-Ray
                </button>
                <button
                    class="btn"
                    :class="{ active: ui.showModuleBg }"
                    title="Toggle dark background fill inside X-Rayed submodule boxes"
                    @click="emit('toggleShowModuleBg')"
                >
                    Box BG
                </button>
                <button
                    class="btn"
                    :class="{ active: ui.showSwitchInternals }"
                    title="Show internal pull-up resistor & switch-to-GND schematic inside switches and push buttons"
                    @click="emit('toggleShowSwitchInternals')"
                >
                    SW X-Ray
                </button>
                <button
                    class="btn"
                    :class="{ active: ui.showModuleLabels }"
                    title="Toggle labels on switches, buttons, LEDs, bus displays, and modules"
                    @click="emit('toggleShowModuleLabels')"
                >
                    Labels
                </button>
                <label class="inline-field" title="Diode & transistor conduction visual style (UI-only, zero simulation overhead)">
                    <span>FX</span>
                    <select
                        class="tb-select"
                        :value="ui.transistorFx"
                        @change="emit('setTransistorFx', $event.target.value)"
                    >
                        <option value="off">Minimal</option>
                        <option value="conduction">Conduction</option>
                        <option value="pulse">Switch Pulse</option>
                    </select>
                </label>
                <span v-if="ui.stats.isOscillating" class="pill warn" title="Circuit has not stabilized">
                    OSCILLATING
                </span>
                <span v-else-if="ui.stats.isPropagating" class="pill info" title="Wave propagating in slow motion">
                    WAVE
                </span>
                <span v-if="ui.ercErrors.length > 0" class="pill err" title="Illegal DTL wiring clamped to 0">
                    ERC: {{ ui.ercErrors.length }}
                </span>
            </div>

            <div class="sep"></div>

            <div class="group">
                <div class="zoom-group">
                    <button class="btn zoom-btn" title="Zoom Out" @click="emit('zoomOut')">−</button>
                    <button
                        class="btn zoom-val"
                        title="Reset zoom to 100%"
                        @click="emit('resetView')"
                    >
                        {{ zoomPercent }}%
                    </button>
                    <button class="btn zoom-btn" title="Zoom In" @click="emit('zoomIn')">+</button>
                </div>
                <button class="btn" title="Fit circuit in viewport" @click="emit('fitView')">Fit</button>
            </div>

            <div class="sep"></div>

            <div class="group">
                <button class="btn" :disabled="!ui.canUndo" title="Undo (Ctrl+Z)" @click="emit('undo')">Undo</button>
                <button class="btn" :disabled="!ui.canRedo" title="Redo (Ctrl+Y)" @click="emit('redo')">Redo</button>
                <button class="btn" @click="emit('exportJson')">Export</button>
                <button class="btn" @click="triggerImport">Import</button>
                <button class="btn" title="Start a blank circuit (Ctrl+Z to undo)" @click="emit('newCircuit')">New</button>
                <button class="btn danger" title="Restore starter NAND2 demo" @click="emit('resetDemo')">Demo</button>
                <input ref="fileInput" type="file" accept=".json" style="display: none" @change="handleFile" />
            </div>
        </div>
    </header>
</template>

<style scoped>
.toolbar-shell {
    height: 44px;
    background: var(--panel);
    border-bottom: 1px solid var(--border);
    flex-shrink: 0;
    overflow: hidden;
}
.toolbar {
    height: 100%;
    display: flex;
    align-items: center;
    gap: 7px;
    padding: 0 10px;
    overflow-x: auto;
    overflow-y: hidden;
}
.brand {
    font-family: 'Space Grotesk', 'JetBrains Mono', Inter, sans-serif;
    font-weight: 700;
    font-size: 17px;
    color: #f8fafc;
    text-decoration: none;
    letter-spacing: -0.3px;
    margin-right: 2px;
    padding: 2px 4px;
    border-radius: 5px;
    transition: color 0.14s, background 0.14s;
}
.brand-tld {
    color: var(--accent);
}
.brand:hover {
    color: #ffffff;
    background: rgba(56, 189, 248, 0.12);
}
.version-pill {
    font-family: 'JetBrains Mono', monospace;
    font-size: 10px;
    font-weight: 700;
    color: var(--muted);
    background: rgba(148, 163, 184, 0.1);
    border: 1px solid var(--border);
    border-radius: 4px;
    padding: 2px 5px;
}
.github-link {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 26px;
    height: 26px;
    border-radius: 5px;
    color: var(--muted);
    text-decoration: none;
    margin-right: 4px;
    transition: color 0.14s, background 0.14s;
}
.github-link:hover {
    color: #f8fafc;
    background: rgba(56, 189, 248, 0.14);
}
.group {
    display: flex;
    align-items: center;
    gap: 5px;
    flex-shrink: 0;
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
.tb-select {
    background: #0f172a;
    border: 1px solid var(--border);
    border-radius: 4px;
    padding: 3px 5px;
    cursor: pointer;
}
.tb-select:focus {
    outline: none;
    border-color: var(--accent);
}
.btn.warn {
    border-color: rgba(245, 158, 11, 0.7);
    background: rgba(245, 158, 11, 0.14);
    color: #fde68a;
}
.count-tag {
    background: rgba(245, 158, 11, 0.35);
    color: #fef3c7;
    font-family: monospace;
    font-size: 10px;
    padding: 0 4px;
    border-radius: 3px;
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
.pill.info {
    background: rgba(56, 189, 248, 0.16);
    border: 1px solid rgba(56, 189, 248, 0.6);
    color: #bae6fd;
}
.pill.err {
    background: rgba(239, 68, 68, 0.18);
    border: 1px solid rgba(239, 68, 68, 0.65);
    color: #fca5a5;
}
.zoom-group {
    display: inline-flex;
    align-items: center;
    gap: 2px;
}
.zoom-btn {
    padding: 5px 7px;
    font-weight: 700;
}
.zoom-val {
    font-family: monospace;
    min-width: 50px;
    justify-content: center;
    padding: 5px 6px;
}
</style>
