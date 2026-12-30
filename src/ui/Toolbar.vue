<script setup>
import { ref, computed } from 'vue';
import { useScrollFade } from './use-scroll-fade.js';
import { APP_VERSION } from '../version.js';

const props = defineProps({
    ui: { type: Object, required: true },
    zoomPercent: { type: Number, default: 100 },
    activeTab: { type: String, default: 'build' },
    ribbonCollapsed: { type: Boolean, default: false },
    showSidebar: { type: Boolean, default: true },
    showInspector: { type: Boolean, default: true },
});

const emit = defineEmits([
    'update:activeTab',
    'toggleRibbon',
    'toggleSidebar',
    'toggleInspector',
    'setTool',
    'setBusLanes',
    'setArrowStep',
    'rotate',
    'flip',
    'copy',
    'paste',
    'duplicate',
    'delete',
    'cleanWires',
    'toggleRun',
    'stepDelta',
    'tickClocks',
    'setSimRate',
    'setClockHz',
    'resetStates',
    'toggleShowInternals',
    'toggleShowModuleLabels',
    'toggleShowModuleBg',
    'toggleShowSwitchInternals',
    'setTransistorFx',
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

const RIBBON_TABS = [
    { id: 'build', label: 'Build' },
    { id: 'sim', label: 'Sim' },
    { id: 'view', label: 'View' },
    { id: 'file', label: 'File' },
];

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

const topBarRef = ref(null);
const stripRef = ref(null);
const topFade = useScrollFade(topBarRef, 'x');
const stripFade = useScrollFade(stripRef, 'x');
const fileInput = ref(null);

const canTransform = computed(() => {
    if (props.ui.isReadOnlyView) return false;
    return props.ui.tool === 'place' || props.ui.selectionSummary.components > 0;
});

const canCopyOrDup = computed(() => {
    if (props.ui.isReadOnlyView) return false;
    return props.ui.selectionSummary.components > 0 || props.ui.selectionSummary.wires > 0;
});

const canDelete = computed(() => {
    if (props.ui.isReadOnlyView) return false;
    return props.ui.selectionSummary.total > 0;
});

function selectTab(tabId) {
    emit('update:activeTab', tabId);
    if (props.ribbonCollapsed) {
        emit('toggleRibbon');
    }
}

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
    <header class="ribbon-shell">
        <!-- Row 1: Brand + Mode Tabs + Always-Pinned Quick Access -->
        <div class="top-row-wrap">
            <div
                ref="topBarRef"
                class="top-row no-scrollbar"
                :class="{ 'fade-x-left': topFade.fadeStart.value, 'fade-x-right': topFade.fadeEnd.value }"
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
                        <svg viewBox="0 0 16 16" width="15" height="15" fill="currentColor" aria-hidden="true">
                            <path
                                d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8Z"
                            />
                        </svg>
                    </a>
                </div>

                <div class="sep"></div>

                <!-- Ribbon Mode Tabs -->
                <nav class="ribbon-tabs" aria-label="Ribbon Tabs">
                    <button
                        v-for="tab in RIBBON_TABS"
                        :key="tab.id"
                        class="rtab"
                        :class="{ active: !ribbonCollapsed && activeTab === tab.id }"
                        @click="selectTab(tab.id)"
                    >
                        {{ tab.label }}
                        <span
                            v-if="tab.id === 'build' && ui.wireIssuesCount > 0"
                            class="tab-badge"
                            :title="`${ui.wireIssuesCount} wire hygiene issue(s)`"
                        >
                            {{ ui.wireIssuesCount }}
                        </span>
                    </button>
                </nav>

                <div class="spacer"></div>

                <!-- Always-Pinned Quick Access Controls -->
                <div class="group quick-access">
                    <button
                        class="btn qa-btn"
                        :class="{ active: ui.tool === 'select' }"
                        title="Select / Box-Select / Drag / Toggle Switch (V)"
                        @click="emit('setTool', 'select')"
                    >
                        Select <kbd>V</kbd>
                    </button>
                    <button
                        class="btn qa-btn"
                        :class="{ active: ui.tool === 'wire' }"
                        title="Draw Wires or Parallel Buses (W, press R to flip corner)"
                        @click="emit('setTool', 'wire')"
                    >
                        Wire <kbd>W</kbd>
                    </button>

                    <div class="sep"></div>

                    <button
                        class="btn qa-btn primary"
                        :title="ui.running ? 'Pause simulation' : 'Run simulation'"
                        @click="emit('toggleRun')"
                    >
                        {{ ui.running ? 'Pause' : 'Run' }}
                    </button>
                    <button class="btn qa-btn" title="Advance one delta-cycle" @click="emit('stepDelta')">
                        Step Δ
                    </button>

                    <div class="sep"></div>

                    <button class="btn qa-btn" :disabled="!ui.canUndo" title="Undo (Ctrl+Z)" @click="emit('undo')">
                        Undo
                    </button>
                    <button class="btn qa-btn" :disabled="!ui.canRedo" title="Redo (Ctrl+Y)" @click="emit('redo')">
                        Redo
                    </button>

                    <span v-if="ui.stats.isOscillating" class="pill warn" title="Circuit has not stabilized">
                        OSCILLATING
                    </span>
                    <span v-else-if="ui.stats.isPropagating" class="pill info" title="Wave propagating in slow motion">
                        WAVE
                    </span>
                    <span v-if="ui.ercErrors.length > 0" class="pill err" title="Illegal DTL wiring clamped to 0">
                        ERC: {{ ui.ercErrors.length }}
                    </span>

                    <button
                        class="btn qa-btn collapse-btn"
                        :title="ribbonCollapsed ? 'Expand Ribbon strip' : 'Collapse Ribbon strip'"
                        @click="emit('toggleRibbon')"
                    >
                        {{ ribbonCollapsed ? '▾' : '▴' }}
                    </button>
                </div>
            </div>
        </div>

        <!-- Row 2: Context Ribbon Strip -->
        <div v-if="!ribbonCollapsed" class="strip-wrap">
            <div
                ref="stripRef"
                class="ribbon-strip no-scrollbar"
                :class="{ 'fade-x-left': stripFade.fadeStart.value, 'fade-x-right': stripFade.fadeEnd.value }"
            >
                <!-- BUILD TAB -->
                <template v-if="activeTab === 'build'">
                    <div class="rgroup">
                        <span class="rgroup-lbl">Wire</span>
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
                    </div>

                    <div class="sep"></div>

                    <div class="rgroup">
                        <span class="rgroup-lbl">Transform</span>
                        <button
                            class="btn rbtn"
                            :disabled="!canTransform && ui.tool !== 'wire'"
                            title="Rotate 90° clockwise / flip wire corner (R)"
                            @click="emit('rotate')"
                        >
                            Rotate <kbd>R</kbd>
                        </button>
                        <button
                            class="btn rbtn"
                            :disabled="!canTransform"
                            title="Mirror horizontally in screen space (X)"
                            @click="emit('flip', 'x')"
                        >
                            Flip X <kbd>X</kbd>
                        </button>
                        <button
                            class="btn rbtn"
                            :disabled="!canTransform"
                            title="Mirror vertically in screen space (Y)"
                            @click="emit('flip', 'y')"
                        >
                            Flip Y <kbd>Y</kbd>
                        </button>
                    </div>

                    <div class="sep"></div>

                    <div class="rgroup">
                        <span class="rgroup-lbl">Edit</span>
                        <button class="btn rbtn" :disabled="!canCopyOrDup" title="Copy selection (Ctrl+C)" @click="emit('copy')">
                            Copy
                        </button>
                        <button
                            class="btn rbtn"
                            :disabled="!ui.hasClipboard || ui.isReadOnlyView"
                            title="Paste at cursor (Ctrl+V)"
                            @click="emit('paste')"
                        >
                            Paste
                        </button>
                        <button class="btn rbtn" :disabled="!canCopyOrDup" title="Duplicate by Step (Ctrl+D)" @click="emit('duplicate')">
                            Duplicate
                        </button>
                        <button class="btn rbtn danger" :disabled="!canDelete" title="Delete selection (Del)" @click="emit('delete')">
                            Delete
                        </button>
                    </div>

                    <div class="sep"></div>

                    <div class="rgroup">
                        <button
                            class="btn rbtn"
                            :class="{ warn: ui.wireIssuesCount > 0 }"
                            :disabled="ui.isReadOnlyView"
                            :title="ui.wireIssuesCount > 0
                                ? `Merge ${ui.wireOverlapsCount} overlap(s) and ${ui.wireSplitsCount} redundant inline split(s)`
                                : 'Merge overlapping or fragmented straight wires'"
                            @click="emit('cleanWires')"
                        >
                            Clean Wires<span v-if="ui.wireIssuesCount > 0" class="count-tag">{{ ui.wireIssuesCount }}</span>
                        </button>
                    </div>
                </template>

                <!-- SIM TAB -->
                <template v-else-if="activeTab === 'sim'">
                    <div class="rgroup">
                        <span class="rgroup-lbl">Clock</span>
                        <button class="btn rbtn" title="Toggle all CLOCK elements" @click="emit('tickClocks')">
                            Tick CLK
                        </button>
                        <label class="inline-field" title="Target clock frequency (interleaved high-speed up to MAX)">
                            <span>Freq</span>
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

                    <div class="rgroup">
                        <span class="rgroup-lbl">Propagation</span>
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
                    </div>

                    <div class="sep"></div>

                    <div class="rgroup">
                        <span class="rgroup-lbl">State</span>
                        <button
                            class="btn rbtn"
                            title="Cold-reset latches, flip-flops, and RAM/emulated runtime states"
                            @click="emit('resetStates')"
                        >
                            Reset States
                        </button>
                    </div>
                </template>

                <!-- VIEW TAB -->
                <template v-else-if="activeTab === 'view'">
                    <div class="rgroup">
                        <span class="rgroup-lbl">Display</span>
                        <button
                            class="btn rbtn"
                            :class="{ active: ui.showInternals }"
                            title="Global X-Ray Internals toggle (can be overridden per module instance)"
                            @click="emit('toggleShowInternals')"
                        >
                            X-Ray
                        </button>
                        <button
                            class="btn rbtn"
                            :class="{ active: ui.showModuleBg }"
                            title="Toggle dark background fill inside X-Rayed submodule boxes"
                            @click="emit('toggleShowModuleBg')"
                        >
                            Box BG
                        </button>
                        <button
                            class="btn rbtn"
                            :class="{ active: ui.showSwitchInternals }"
                            title="Show internal pull-up resistor & switch-to-GND schematic inside switches and push buttons"
                            @click="emit('toggleShowSwitchInternals')"
                        >
                            SW X-Ray
                        </button>
                        <button
                            class="btn rbtn"
                            :class="{ active: ui.showModuleLabels }"
                            title="Toggle labels on switches, buttons, LEDs, bus displays, and modules"
                            @click="emit('toggleShowModuleLabels')"
                        >
                            Labels
                        </button>
                        <label class="inline-field" title="Diode & transistor conduction visual style (UI-only)">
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
                    </div>

                    <div class="sep"></div>

                    <div class="rgroup">
                        <span class="rgroup-lbl">Camera</span>
                        <div class="zoom-group">
                            <button class="btn rbtn zoom-btn" title="Zoom Out" @click="emit('zoomOut')">−</button>
                            <button
                                class="btn rbtn zoom-val"
                                title="Reset zoom to 100%"
                                @click="emit('resetView')"
                            >
                                {{ zoomPercent }}%
                            </button>
                            <button class="btn rbtn zoom-btn" title="Zoom In" @click="emit('zoomIn')">+</button>
                        </div>
                        <button class="btn rbtn" title="Fit circuit in viewport" @click="emit('fitView')">Fit</button>
                    </div>

                    <div class="sep"></div>

                    <div class="rgroup">
                        <span class="rgroup-lbl">Panels</span>
                        <button
                            class="btn rbtn"
                            :class="{ active: showSidebar }"
                            title="Show or hide left Components Sidebar"
                            @click="emit('toggleSidebar')"
                        >
                            Sidebar
                        </button>
                        <button
                            class="btn rbtn"
                            :class="{ active: showInspector }"
                            title="Show or hide right Inspector panel"
                            @click="emit('toggleInspector')"
                        >
                            Inspector
                        </button>
                    </div>
                </template>

                <!-- FILE TAB -->
                <template v-else-if="activeTab === 'file'">
                    <div class="rgroup">
                        <span class="rgroup-lbl">Project</span>
                        <button class="btn rbtn" title="Start a blank circuit (Ctrl+Z to undo)" @click="emit('newCircuit')">
                            New Circuit
                        </button>
                        <button class="btn rbtn danger" title="Restore starter NAND2 demo" @click="emit('resetDemo')">
                            Load Demo
                        </button>
                    </div>

                    <div class="sep"></div>

                    <div class="rgroup">
                        <span class="rgroup-lbl">JSON</span>
                        <button class="btn rbtn" @click="emit('exportJson')">Export .lsim.json</button>
                        <button class="btn rbtn" @click="triggerImport">Import .json</button>
                    </div>
                </template>
            </div>
        </div>

        <input ref="fileInput" type="file" accept=".json" style="display: none" @change="handleFile" />
    </header>
</template>

<style scoped>
.ribbon-shell {
    background: var(--panel);
    border-bottom: 1px solid var(--border);
    flex-shrink: 0;
    display: flex;
    flex-direction: column;
}
.top-row-wrap {
    height: 34px;
    background: #111a2e;
    border-bottom: 1px solid rgba(51, 65, 85, 0.7);
    overflow: hidden;
}
.top-row {
    height: 100%;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 0 10px;
    overflow-x: auto;
    overflow-y: hidden;
}
.brand {
    font-family: 'Space Grotesk', 'JetBrains Mono', Inter, sans-serif;
    font-weight: 700;
    font-size: 16px;
    color: #f8fafc;
    text-decoration: none;
    letter-spacing: -0.3px;
    padding: 1px 4px;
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
    padding: 1px 5px;
}
.github-link {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 24px;
    border-radius: 5px;
    color: var(--muted);
    text-decoration: none;
    transition: color 0.14s, background 0.14s;
}
.github-link:hover {
    color: #f8fafc;
    background: rgba(56, 189, 248, 0.14);
}
.ribbon-tabs {
    height: 100%;
    display: flex;
    align-items: flex-end;
    gap: 2px;
    flex-shrink: 0;
}
.rtab {
    height: 28px;
    padding: 0 12px;
    background: transparent;
    border: 1px solid transparent;
    border-bottom: none;
    border-radius: 5px 5px 0 0;
    color: var(--muted);
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    transition: color 0.12s, background 0.12s;
}
.rtab:hover {
    color: var(--text);
    background: rgba(148, 163, 184, 0.08);
}
.rtab.active {
    background: var(--panel);
    color: #f8fafc;
    border-color: var(--border);
    box-shadow: inset 0 2px 0 var(--accent);
}
.tab-badge {
    font-family: monospace;
    font-size: 9px;
    font-weight: 700;
    padding: 0 4px;
    border-radius: 999px;
    background: rgba(245, 158, 11, 0.25);
    border: 1px solid rgba(245, 158, 11, 0.65);
    color: #fde68a;
}
.spacer {
    flex: 1;
    min-width: 8px;
}
.group {
    display: flex;
    align-items: center;
    gap: 5px;
    flex-shrink: 0;
}
.qa-btn {
    padding: 3px 8px;
    font-size: 11px;
}
.collapse-btn {
    padding: 3px 6px;
    color: var(--muted);
}
.strip-wrap {
    height: 38px;
    background: var(--panel);
    overflow: hidden;
}
.ribbon-strip {
    height: 100%;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 0 10px;
    overflow-x: auto;
    overflow-y: hidden;
}
.rgroup {
    display: flex;
    align-items: center;
    gap: 5px;
    flex-shrink: 0;
}
.rgroup-lbl {
    font-size: 10px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.5px;
    color: #64748b;
    margin-right: 2px;
    white-space: nowrap;
}
.rbtn {
    padding: 4px 8px;
    font-size: 12px;
}
kbd {
    font-family: 'JetBrains Mono', monospace;
    font-size: 9px;
    color: var(--muted);
    background: rgba(15, 23, 42, 0.7);
    border: 1px solid rgba(71, 85, 105, 0.7);
    border-radius: 3px;
    padding: 0 3px;
    line-height: 1.3;
}
.btn.active kbd {
    color: #bae6fd;
    border-color: rgba(56, 189, 248, 0.5);
}
.sep {
    width: 1px;
    height: 20px;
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
    padding: 3px 6px;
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
    padding: 2px 7px;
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
    padding: 4px 7px;
    font-weight: 700;
}
.zoom-val {
    font-family: monospace;
    min-width: 50px;
    justify-content: center;
    padding: 4px 6px;
}
</style>
