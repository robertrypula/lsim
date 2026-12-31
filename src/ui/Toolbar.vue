<script setup>
import { ref, watch, nextTick } from 'vue';
import { useScrollFade } from './use-scroll-fade.js';
import { APP_VERSION } from '../version.js';

const props = defineProps({
    ui: { type: Object, required: true },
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
    'newCircuit',
    'resetDemo',
    'exportJson',
    'importJson',
]);

const RIBBON_TABS = [
    { id: 'file', label: 'File' },
    { id: 'build', label: 'Build' },
    { id: 'sim', label: 'Sim' },
    { id: 'view', label: 'View' },
];

const LANE_PRESETS = [
    { value: 1, label: '1 wire' },
    { value: 2, label: '2-bit bus' },
    { value: 3, label: '3-bit bus' },
    { value: 4, label: '4-bit bus' },
    { value: 5, label: '5-bit bus' },
    { value: 6, label: '6-bit bus' },
    { value: 7, label: '7-bit bus' },
    { value: 8, label: '8-bit bus' },
    { value: 10, label: '10-bit bus' },
    { value: 12, label: '12-bit bus' },
    { value: 16, label: '16-bit bus' },
    { value: 24, label: '24-bit bus' },
    { value: 32, label: '32-bit bus' },
];

const ARROW_PRESETS = [
    { value: 1, label: '1u (8px)' },
    { value: 2, label: '2u (16px)' },
    { value: 4, label: '4u (32px)' },
    { value: 8, label: '8u (64px)' },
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

const tabRowRef = ref(null);
const stripRef = ref(null);
const tabFade = useScrollFade(tabRowRef, 'x');
const stripFade = useScrollFade(stripRef, 'x');
const fileInput = ref(null);

watch(
    () => props.activeTab,
    () => {
        nextTick(() => {
            if (stripRef.value) stripRef.value.scrollLeft = 0;
            stripFade.update();
        });
    }
);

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
    <header class="ribbon-shell" :class="{ collapsed: ribbonCollapsed }">
        <!-- Left Column: Always-Pinned Control Deck -->
        <div class="pinned-deck">
            <div class="deck-top">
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

                <div class="group history-group">
                    <button
                        class="btn history-btn"
                        :disabled="!ui.canUndo"
                        title="Undo (Ctrl+Z)"
                        aria-label="Undo"
                        @click="emit('undo')"
                    >
                        <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
                            <path d="M4 6.5H10.5a3.5 3.5 0 1 1 0 7H8" />
                            <path d="M6.5 4L4 6.5L6.5 9" />
                        </svg>
                    </button>
                    <button
                        class="btn history-btn"
                        :disabled="!ui.canRedo"
                        title="Redo (Ctrl+Y)"
                        aria-label="Redo"
                        @click="emit('redo')"
                    >
                        <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
                            <path d="M12 6.5H5.5a3.5 3.5 0 1 0 0 7H8" />
                            <path d="M9.5 4L12 6.5L9.5 9" />
                        </svg>
                    </button>
                </div>
            </div>

            <div v-if="!ribbonCollapsed" class="deck-bottom">
                <button
                    class="btn rbtn"
                    :class="{ active: ui.tool === 'select' }"
                    title="Select / Box-Select / Drag / Toggle Switch (V)"
                    @click="emit('setTool', 'select')"
                >
                    <svg class="tool-icon" viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true">
                        <rect x="2" y="2.5" width="12" height="11" rx="1.4" stroke-dasharray="2.6 1.8" />
                    </svg>
                    <span>Select</span>
                    <kbd>V</kbd>
                </button>
                <button
                    class="btn rbtn"
                    :class="{ active: ui.tool === 'wire' }"
                    title="Draw Wires or Parallel Buses (W, press R to flip corner)"
                    @click="emit('setTool', 'wire')"
                >
                    <svg class="tool-icon" viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true">
                        <line x1="3.2" y1="12.8" x2="12.8" y2="3.2" />
                        <circle cx="3.2" cy="12.8" r="1.9" fill="currentColor" stroke="none" />
                        <circle cx="12.8" cy="3.2" r="1.9" fill="currentColor" stroke="none" />
                    </svg>
                    <span>Wire</span>
                    <kbd>W</kbd>
                </button>

                <div class="mini-sep"></div>

                <button
                    class="btn rbtn run-btn"
                    :class="ui.running ? 'is-running' : 'primary'"
                    :title="ui.running ? 'Pause simulation' : 'Run simulation'"
                    @click="emit('toggleRun')"
                >
                    <span class="play-glyph">{{ ui.running ? '❚❚' : '▶' }}</span>
                    <span>{{ ui.running ? 'Pause' : 'Run' }}</span>
                </button>
                <button class="btn rbtn" title="Advance one delta-cycle" @click="emit('stepDelta')">
                    Step Δ
                </button>
                <button class="btn rbtn" title="Toggle all CLOCK elements (manual clock edge)" @click="emit('tickClocks')">
                    Tick CLK
                </button>
            </div>
        </div>

        <!-- Right Column: Tab Bar Directly Flush Above Its Own Tab Content -->
        <div class="ribbon-area">
            <div
                class="tab-row-wrap scroll-wrap-x"
                :class="{ 'fade-x-left': tabFade.fadeStart.value, 'fade-x-right': tabFade.fadeEnd.value }"
            >
                <button
                    v-if="tabFade.fadeStart.value"
                    class="scroll-arrow left"
                    title="Scroll left"
                    aria-label="Scroll left"
                    @click="tabFade.scrollBy(-160)"
                >
                    ‹
                </button>
                <div ref="tabRowRef" class="tab-row no-scrollbar">
                    <nav class="ribbon-tabs" aria-label="Ribbon Tabs">
                        <button
                            v-for="tab in RIBBON_TABS"
                            :key="tab.id"
                            class="rtab"
                            :class="{ active: !ribbonCollapsed && activeTab === tab.id }"
                            @click="selectTab(tab.id)"
                        >
                            <span>{{ tab.label }}</span>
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

                    <div class="group status-bar">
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
                            class="btn collapse-btn"
                            :title="ribbonCollapsed ? 'Expand Ribbon strip' : 'Collapse Ribbon strip'"
                            @click="emit('toggleRibbon')"
                        >
                            {{ ribbonCollapsed ? '▾' : '▴' }}
                        </button>
                    </div>
                </div>
                <button
                    v-if="tabFade.fadeEnd.value"
                    class="scroll-arrow right"
                    title="Scroll right"
                    aria-label="Scroll right"
                    @click="tabFade.scrollBy(160)"
                >
                    ›
                </button>
            </div>

            <div
                v-if="!ribbonCollapsed"
                class="strip-wrap scroll-wrap-x"
                :class="{ 'fade-x-left': stripFade.fadeStart.value, 'fade-x-right': stripFade.fadeEnd.value }"
            >
                <button
                    v-if="stripFade.fadeStart.value"
                    class="scroll-arrow left"
                    title="Scroll left"
                    aria-label="Scroll left"
                    @click="stripFade.scrollBy(-160)"
                >
                    ‹
                </button>
                <div ref="stripRef" class="ribbon-strip no-scrollbar">
                    <!-- FILE TAB -->
                    <template v-if="activeTab === 'file'">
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
                            <button class="btn rbtn" title="Export circuit as .lsim.json" @click="emit('exportJson')">
                                Export
                            </button>
                            <button class="btn rbtn" title="Import circuit from .json" @click="triggerImport">
                                Import
                            </button>
                        </div>
                    </template>

                    <!-- BUILD TAB -->
                    <template v-else-if="activeTab === 'build'">
                        <div class="rgroup">
                            <span class="rgroup-lbl">Wire</span>
                            <label class="inline-field" title="Parallel bus lanes drawn per drag (8px spacing)">
                                <span>Width</span>
                                <select
                                    class="tb-select"
                                    :value="ui.busLanes"
                                    @change="emit('setBusLanes', Number($event.target.value))"
                                >
                                    <option v-for="l in LANE_PRESETS" :key="l.value" :value="l.value">
                                        {{ l.label }}
                                    </option>
                                </select>
                            </label>
                        </div>

                        <div class="sep"></div>

                        <div class="rgroup">
                            <span class="rgroup-lbl">Move</span>
                            <label class="inline-field" title="Distance moved by Arrow keys and Ctrl+D duplicate">
                                <span>Arrow Step</span>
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
                            <span class="rgroup-lbl">Hygiene</span>
                            <button
                                class="btn rbtn"
                                :class="{ warn: ui.wireIssuesCount > 0 }"
                                :disabled="ui.isReadOnlyView"
                                :title="ui.wireIssuesCount > 0
                                    ? `Merge ${ui.wireOverlapsCount} overlap(s) and ${ui.wireSplitsCount} redundant inline split(s)`
                                    : 'Merge overlapping or fragmented straight wires'"
                                @click="emit('cleanWires')"
                            >
                                <span>Clean Wires</span>
                                <span v-if="ui.wireIssuesCount > 0" class="count-tag">{{ ui.wireIssuesCount }}</span>
                            </button>
                        </div>
                    </template>

                    <!-- SIM TAB -->
                    <template v-else-if="activeTab === 'sim'">
                        <div class="rgroup">
                            <span class="rgroup-lbl">Clock</span>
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
                        </div>

                        <div class="sep"></div>

                        <div class="rgroup">
                            <span class="rgroup-lbl">Activity</span>
                            <select
                                class="tb-select"
                                title="Diode & transistor switching visual animation style (UI-only, zero simulation overhead)"
                                :value="ui.transistorFx"
                                @change="emit('setTransistorFx', $event.target.value)"
                            >
                                <option value="off">Minimal</option>
                                <option value="conduction">Conduction</option>
                                <option value="pulse">Switch Pulse</option>
                            </select>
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
                </div>
                <button
                    v-if="stripFade.fadeEnd.value"
                    class="scroll-arrow right"
                    title="Scroll right"
                    aria-label="Scroll right"
                    @click="stripFade.scrollBy(160)"
                >
                    ›
                </button>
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
    align-items: stretch;
}

/* Left Fixed Column: Pinned Control Deck */
.pinned-deck {
    flex-shrink: 0;
    display: flex;
    flex-direction: column;
    background: #141f35;
    border-right: 1px solid rgba(56, 189, 248, 0.25);
}
.deck-top {
    height: 34px;
    padding: 0 10px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    background: #10192b;
    border-bottom: 1px solid rgba(51, 65, 85, 0.6);
}
.ribbon-shell.collapsed .deck-top {
    border-bottom: none;
}
.deck-bottom {
    height: 40px;
    padding: 0 10px;
    display: flex;
    align-items: center;
    gap: 5px;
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
.history-group {
    gap: 3px;
}
.history-btn {
    width: 24px;
    height: 22px;
    padding: 0;
    background: rgba(30, 41, 59, 0.85);
}
.tool-icon {
    flex-shrink: 0;
    color: #94a3b8;
}
.btn.active .tool-icon {
    color: var(--accent);
}

/* Right Column: Aligned Tab Header + Tab Content Strip */
.ribbon-area {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
}
.tab-row-wrap {
    height: 34px;
    background: #111a2e;
    border-bottom: 1px solid var(--border);
    overflow: hidden;
}
.ribbon-shell.collapsed .tab-row-wrap {
    border-bottom: none;
}
.tab-row {
    height: 100%;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 0 10px;
    overflow-x: auto;
    overflow-y: hidden;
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
    padding: 0 13px;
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
    position: relative;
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
    margin-bottom: -1px;
    height: 29px;
    z-index: 2;
}
.tab-badge {
    font-family: monospace;
    font-size: 9px;
    font-weight: 700;
    padding: 1px 4px;
    border-radius: 999px;
    background: rgba(245, 158, 11, 0.25);
    border: 1px solid rgba(245, 158, 11, 0.65);
    color: #fde68a;
    line-height: 1.1;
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
.collapse-btn {
    height: 22px;
    padding: 0 7px;
    font-size: 11px;
    color: var(--muted);
}
.strip-wrap {
    height: 40px;
    background: var(--panel);
    overflow: hidden;
}
.ribbon-strip {
    height: 100%;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 0 12px;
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
    height: 26px;
    padding: 0 8px;
    font-size: 12px;
}
.run-btn {
    min-width: 72px;
    font-weight: 600;
}
.run-btn.is-running {
    background: rgba(34, 197, 94, 0.16);
    border-color: rgba(34, 197, 94, 0.55);
    color: #bbf7d0;
}
.run-btn.is-running:hover {
    background: rgba(34, 197, 94, 0.25);
}
.play-glyph {
    font-size: 9px;
    line-height: 1;
    display: inline-flex;
    align-items: center;
}
.sep {
    width: 1px;
    height: 20px;
    background: var(--border);
    flex-shrink: 0;
}
.mini-sep {
    width: 1px;
    height: 16px;
    background: rgba(51, 65, 85, 0.85);
    margin: 0 2px;
    flex-shrink: 0;
}
.inline-field {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    color: var(--muted);
    font-size: 11px;
}
.tb-select {
    height: 26px;
    background: #0f172a;
    border: 1px solid var(--border);
    border-radius: 4px;
    padding: 0 6px;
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
    padding: 1px 4px;
    border-radius: 3px;
    line-height: 1;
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
</style>
