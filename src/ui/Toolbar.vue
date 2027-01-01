<script setup>
import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue';
import { useScrollFade } from './use-scroll-fade.js';
import { getHotkeyOverride, formatHotkeyOverrideTitle } from './hotkey-helpers.js';
import { APP_VERSION } from '../version.js';
import { DEFAULT_TIMING } from '../core/engine.js';
import StepSplitButton from './StepSplitButton.vue';
import ToolbarPopovers from './ToolbarPopovers.vue';

const props = defineProps({
    ui: { type: Object, required: true },
    activeTab: { type: String, default: 'build' },
    stepMode: { type: String, default: 'delta' },
    ribbonCollapsed: { type: Boolean, default: false },
    showSidebar: { type: Boolean, default: true },
    showInspector: { type: Boolean, default: true },
});

const emit = defineEmits([
    'update:activeTab',
    'update:stepMode',
    'toggleRibbon',
    'toggleSidebar',
    'toggleInspector',
    'setTool',
    'setBusLanes',
    'setBusPitch',
    'setGridSnap',
    'cleanWires',
    'toggleRun',
    'stepDelta',
    'stepHalfClock',
    'stepFullClock',
    'setSimRate',
    'setTimedSpeed',
    'setClockHz',
    'setTimedClockHz',
    'setSimTimingMode',
    'setGlobalDelay',
    'applyTimingPreset',
    'resetStates',
    'toggleShowInternals',
    'setXrayMaxDepth',
    'toggleXrayAutoLod',
    'toggleShowModuleLabels',
    'setModuleLabelPos',
    'setModuleLabelPlacement',
    'setModuleLabelSize',
    'toggleShowCompLabels',
    'setCompLabelSide',
    'setCompLabelSize',
    'toggleShowModuleBg',
    'toggleShowGateInternals',
    'toggleShowGateBg',
    'toggleShowGateSymbols',
    'toggleShowSwitchInternals',
    'toggleShowInputBg',
    'toggleShowScaleTags',
    'setTransistorFx',
    'undo',
    'redo',
    'newCircuit',
    'resetDemo',
    'exportJson',
    'importJson',
    'focusHotkey',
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

const PITCH_PRESETS = [
    { value: 1, label: '1' },
    { value: 2, label: '2' },
    { value: 4, label: '4' },
];

const GRID_SNAP_PRESETS = [
    { value: 1, label: '1' },
    { value: 2, label: '2' },
    { value: 4, label: '4' },
    { value: 8, label: '8' },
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

const TIMED_SPEED_PRESETS = [
    { value: 10, label: '10 ns/s (Ultra Slow)' },
    { value: 25, label: '25 ns/s (Slow)' },
    { value: 50, label: '50 ns/s (Wave)' },
    { value: 100, label: '100 ns/s (Wave)' },
    { value: 250, label: '250 ns/s (Wave)' },
    { value: 500, label: '500 ns/s' },
    { value: 1000, label: '1 us/s' },
    { value: 10000, label: '10 us/s' },
    { value: 1000000, label: '1 ms/s' },
    { value: -1, label: 'MAX (Instant)' },
];

const TIMED_CLOCK_PRESETS = [
    { value: 0, label: 'Manual' },
    { value: 100000, label: '100 kHz (5 us)' },
    { value: 250000, label: '250 kHz (2 us)' },
    { value: 500000, label: '500 kHz (1 us)' },
    { value: 1000000, label: '1 MHz (500 ns)' },
    { value: 2000000, label: '2 MHz (250 ns)' },
    { value: 5000000, label: '5 MHz (100 ns)' },
    { value: 10000000, label: '10 MHz (50 ns)' },
    { value: 25000000, label: '25 MHz (20 ns)' },
    { value: -1, label: 'MAX (Settle)' },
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
const stepSplitRef = ref(null);
const tabFade = useScrollFade(tabRowRef, 'x');
const stripFade = useScrollFade(stripRef, 'x');
const fileInput = ref(null);


const openPopover = ref(null); // 'timing' | 'xrayModules' | 'modLabels' | 'compLabels' | null
const popoverPos = ref({ top: 0, left: 0 });
const timingSplitRef = ref(null);
const xrayModSplitRef = ref(null);
const modLabelSplitRef = ref(null);
const compLabelSplitRef = ref(null);
const popoversRef = ref(null);
const pulseSimTarget = ref('');
let pulseTimer = null;

const hasClock = computed(() => (props.ui.clockCount || 0) > 0);
const hasCustomDelays = computed(() =>
    props.ui.npnDelayHL !== DEFAULT_TIMING.npnDelayHL ||
    props.ui.npnDelayLH !== DEFAULT_TIMING.npnDelayLH ||
    props.ui.diodeDelayHL !== DEFAULT_TIMING.diodeDelayHL ||
    props.ui.diodeDelayLH !== DEFAULT_TIMING.diodeDelayLH
);


const clockPillLabel = computed(() => {
    const hz = props.ui.simTimingMode === 'timed' ? props.ui.timedClockHz : props.ui.clockHz;
    if (hz === 0) return 'Manual';
    if (hz === -1) return 'MAX';
    if (hz >= 1000000) return `${hz / 1000000} MHz`;
    if (hz >= 1000) return `${hz / 1000} kHz`;
    return `${hz} Hz`;
});

const clockPillLive = computed(() => {
    const hz = props.ui.simTimingMode === 'timed' ? props.ui.timedClockHz : props.ui.clockHz;
    return props.ui.running && hz !== 0;
});

const deltaPillLabel = computed(() => {
    if (props.ui.simTimingMode === 'timed') {
        const ts = props.ui.timedSpeed;
        if (ts <= 0) return 'MAX ns/s';
        if (ts >= 1000000) return `${Math.round(ts / 1000000)} ms/s`;
        if (ts >= 1000) return `${Math.round(ts / 1000)} us/s`;
        return `${ts} ns/s`;
    }
    const rate = props.ui.simRate;
    if (rate >= 5000000) return 'MAX Δ/s';
    if (rate >= 1000) return `${Math.round(rate / 1000)}k Δ/s`;
    return `${rate} Δ/s`;
});

const deltaPillSlow = computed(() =>
    props.ui.simTimingMode === 'timed'
        ? props.ui.timedSpeed > 0
        : props.ui.simRate <= 60
);

watch(
    () => props.activeTab,
    () => {
        openPopover.value = null;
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


function jumpToSimControl(target) {
    emit('update:activeTab', 'sim');
    if (props.ribbonCollapsed) {
        emit('toggleRibbon');
    }
    if (pulseTimer) clearTimeout(pulseTimer);
    pulseSimTarget.value = '';
    nextTick(() => {
        pulseSimTarget.value = target;
        pulseTimer = setTimeout(() => {
            pulseSimTarget.value = '';
            pulseTimer = null;
        }, 1200);
    });
}

function toggleLabelPopover(kind) {
    if (openPopover.value === kind) {
        openPopover.value = null;
        return;
    }
    stepSplitRef.value?.close();
    const anchorEl =
        kind === 'timing'
            ? timingSplitRef.value
            : kind === 'xrayModules'
                ? xrayModSplitRef.value
                : kind === 'modLabels'
                    ? modLabelSplitRef.value
                    : compLabelSplitRef.value;
    if (!anchorEl) return;
    const rect = anchorEl.getBoundingClientRect();
    const popW =
        kind === 'timing'
            ? 264
            : kind === 'xrayModules'
                ? 238
                : kind === 'modLabels'
                    ? 234
                    : 226;
    const left = Math.max(8, Math.min(window.innerWidth - popW - 8, rect.left));
    popoverPos.value = { top: Math.round(rect.bottom + 5), left: Math.round(left) };
    openPopover.value = kind;
}


function closePopovers() {
    openPopover.value = null;
}

function handleDocPointerDown(e) {
    if (openPopover.value) {
        const inTiming = timingSplitRef.value?.contains(e.target);
        const inXray = xrayModSplitRef.value?.contains(e.target);
        const inMod = modLabelSplitRef.value?.contains(e.target);
        const inComp = compLabelSplitRef.value?.contains(e.target);
        const inPop = popoversRef.value?.containsTarget(e.target);
        if (!inTiming && !inXray && !inMod && !inComp && !inPop) {
            openPopover.value = null;
        }
    }
}

function handleDocKeyDown(e) {
    if (e.key === 'Escape' && openPopover.value) {
        openPopover.value = null;
    }
}

onMounted(() => {
    window.addEventListener('pointerdown', handleDocPointerDown);
    window.addEventListener('keydown', handleDocKeyDown);
    window.addEventListener('resize', closePopovers);
});

onBeforeUnmount(() => {
    window.removeEventListener('pointerdown', handleDocPointerDown);
    window.removeEventListener('keydown', handleDocKeyDown);
    window.removeEventListener('resize', closePopovers);
    if (pulseTimer) clearTimeout(pulseTimer);
});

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
                <div class="deck-group">
                    <button
                        class="btn rbtn tool-btn"
                        :class="{ active: ui.tool === 'select' }"
                        title="Select / Box-Select / Drag / Toggle Switch (V)"
                        aria-label="Select tool"
                        @click="emit('setTool', 'select')"
                    >
                        <svg class="tool-icon" viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true">
                            <rect x="2" y="2.5" width="12" height="11" rx="1.4" stroke-dasharray="2.6 1.8" />
                        </svg>
                        <span class="tool-label">Select</span>
                        <kbd
                            :class="{ overridden: !!getHotkeyOverride(ui, 'v') }"
                            :title="formatHotkeyOverrideTitle(ui, 'v', 'Shortcut V')"
                            @click.stop.prevent="getHotkeyOverride(ui, 'v') && emit('focusHotkey', 'v')"
                        >V</kbd>
                    </button>
                    <button
                        class="btn rbtn tool-btn"
                        :class="{ active: ui.tool === 'hand' }"
                        title="Pan Canvas & Tap Switches / Buttons (H)"
                        aria-label="Hand pan tool"
                        @click="emit('setTool', 'hand')"
                    >
                        <svg class="tool-icon" viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                            <path d="M5.5 8.5V3.6a.9.9 0 0 1 1.8 0V7" />
                            <path d="M7.3 7V2.6a.9.9 0 0 1 1.8 0V7" />
                            <path d="M9.1 7V3.4a.9.9 0 0 1 1.8 0V7.5" />
                            <path d="M10.9 7.5V5a.9.9 0 0 1 1.8 0v4.4a4.2 4.2 0 0 1-4.2 4.2H7.4a3.6 3.6 0 0 1-3.1-1.8L2.9 9.2a.95.95 0 0 1 1.5-1.1l1.1 1" />
                        </svg>
                        <span class="tool-label">Hand</span>
                        <kbd
                            :class="{ overridden: !!getHotkeyOverride(ui, 'h') }"
                            :title="formatHotkeyOverrideTitle(ui, 'h', 'Shortcut H')"
                            @click.stop.prevent="getHotkeyOverride(ui, 'h') && emit('focusHotkey', 'h')"
                        >H</kbd>
                    </button>
                    <button
                        class="btn rbtn tool-btn"
                        :class="{ active: ui.tool === 'wire' }"
                        title="Draw Wires or Parallel Buses (W, press R to flip corner)"
                        aria-label="Wire tool"
                        @click="emit('setTool', 'wire')"
                    >
                        <svg class="tool-icon" viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true">
                            <line x1="3.2" y1="12.8" x2="12.8" y2="3.2" />
                            <circle cx="3.2" cy="12.8" r="1.9" fill="currentColor" stroke="none" />
                            <circle cx="12.8" cy="3.2" r="1.9" fill="currentColor" stroke="none" />
                        </svg>
                        <span class="tool-label">Wire</span>
                        <kbd
                            :class="{ overridden: !!getHotkeyOverride(ui, 'w') }"
                            :title="formatHotkeyOverrideTitle(ui, 'w', 'Shortcut W')"
                            @click.stop.prevent="getHotkeyOverride(ui, 'w') && emit('focusHotkey', 'w')"
                        >W</kbd>
                    </button>
                </div>

                <div class="mini-sep"></div>

                <div class="deck-group">
                    <button
                        class="btn rbtn run-btn"
                        :class="ui.running ? 'is-running' : 'primary'"
                        :title="ui.running ? 'Pause simulation' : 'Run simulation'"
                        :aria-label="ui.running ? 'Pause simulation' : 'Run simulation'"
                        @click="emit('toggleRun')"
                    >
                        <span class="play-glyph">{{ ui.running ? '❚❚' : '▶' }}</span>
                        <span class="run-label">{{ ui.running ? 'Pause' : 'Run' }}</span>
                    </button>

                    <StepSplitButton
                        ref="stepSplitRef"
                        :step-mode="stepMode"
                        :has-clock="hasClock"
                        @update:step-mode="(m) => emit('update:stepMode', m)"
                        @step-delta="emit('stepDelta')"
                        @step-half-clock="emit('stepHalfClock')"
                        @step-full-clock="emit('stepFullClock')"
                        @menu-opened="closePopovers"
                    />
                </div>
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
                        <button
                            v-if="ui.simTimingMode === 'timed'"
                            class="pill sim-pill sim-timed"
                            :title="`Timed propagation active (NPN ${ui.npnDelayHL}/${ui.npnDelayLH} ns, Diode ${ui.diodeDelayHL}/${ui.diodeDelayLH} ns) - click to adjust`"
                            @click="jumpToSimControl('timing')"
                        >
                            <span>TIMED</span>
                        </button>
                        <button
                            class="pill sim-pill"
                            :class="deltaPillSlow ? 'sim-slow' : 'sim-idle'"
                            title="Propagation speed - click to adjust in Sim tab"
                            @click="jumpToSimControl('speed')"
                        >
                            <span>{{ deltaPillLabel }}</span>
                        </button>
                        <button
                            v-if="hasClock"
                            class="pill sim-pill"
                            :class="clockPillLive ? 'sim-live' : 'sim-idle'"
                            title="Clock frequency - click to adjust in Sim tab"
                            @click="jumpToSimControl('freq')"
                        >
                            <svg
                                class="clk-wave-icon"
                                viewBox="0 0 16 12"
                                width="13"
                                height="10"
                                fill="none"
                                stroke="currentColor"
                                stroke-width="1.6"
                                stroke-linecap="round"
                                stroke-linejoin="round"
                                aria-hidden="true"
                            >
                                <polyline points="1,9 4,9 4,3 8.5,3 8.5,9 12.5,9 12.5,3 15,3" />
                            </svg>
                            <span>{{ clockPillLabel }}</span>
                        </button>
                        <span v-if="ui.stats.isOscillating" class="pill warn" title="Circuit has not stabilized">
                            OSCILLATING
                        </span>
                        <span v-else-if="ui.stats.isPropagating" class="pill info" title="Wave propagating in slow motion">
                            WAVE
                        </span>
                        <span v-if="ui.ercErrors.length > 0" class="pill err" title="Illegal DTL wiring clamped to LOW">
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
                <div ref="stripRef" class="ribbon-strip no-scrollbar" @scroll="closePopovers">
                    <!-- FILE TAB -->
                    <template v-if="activeTab === 'file'">
                        <div class="rgroup">
                            <span class="rgroup-lbl">Project</span>
                            <button class="btn rbtn" title="Start a blank circuit (Ctrl+Z to undo)" @click="emit('newCircuit')">
                                New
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
                            <label class="inline-field" title="Parallel bus lanes drawn per drag">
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
                            <label
                                class="inline-field"
                                :class="{ dimmed: ui.busLanes <= 1 }"
                                title="Spacing between parallel bus lanes (grid units)"
                            >
                                <span>Pitch</span>
                                <select
                                    class="tb-select"
                                    :disabled="ui.busLanes <= 1"
                                    :value="ui.busPitch"
                                    @change="emit('setBusPitch', Number($event.target.value))"
                                >
                                    <option v-for="p in PITCH_PRESETS" :key="p.value" :value="p.value">
                                        {{ p.label }}
                                    </option>
                                </select>
                            </label>
                        </div>

                        <div class="sep"></div>

                        <div class="rgroup">
                            <span class="rgroup-lbl">Grid</span>
                            <label class="inline-field" title="Grid snap for placement, drag, wires, arrows, and duplicate (hold Alt for 1)">
                                <span>Snap</span>
                                <select
                                    class="tb-select"
                                    :value="ui.gridSnap"
                                    @change="emit('setGridSnap', Number($event.target.value))"
                                >
                                    <option v-for="g in GRID_SNAP_PRESETS" :key="g.value" :value="g.value">
                                        {{ g.label }}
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
                            <label
                                v-if="ui.simTimingMode === 'timed'"
                                class="inline-field"
                                title="Simulated clock frequency tied to simTime (half-period shown in parentheses; scales smoothly with Speed ns/s)"
                            >
                                <span>Freq</span>
                                <select
                                    class="tb-select"
                                    :class="{ 'pulse-ring': pulseSimTarget === 'freq' }"
                                    :value="ui.timedClockHz"
                                    @change="emit('setTimedClockHz', Number($event.target.value))"
                                >
                                    <option v-for="c in TIMED_CLOCK_PRESETS" :key="c.value" :value="c.value">
                                        {{ c.label }}
                                    </option>
                                </select>
                            </label>
                            <label
                                v-else
                                class="inline-field"
                                title="Target clock frequency (interleaved high-speed up to MAX)"
                            >
                                <span>Freq</span>
                                <select
                                    class="tb-select"
                                    :class="{ 'pulse-ring': pulseSimTarget === 'freq' }"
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
                            <label
                                v-if="ui.simTimingMode === 'timed'"
                                class="inline-field"
                                title="Timed propagation speed in ns/s (use 10-250 ns/s to watch asymmetric delays animate smoothly)"
                            >
                                <span>Speed</span>
                                <select
                                    class="tb-select"
                                    :class="{ 'pulse-ring': pulseSimTarget === 'speed' }"
                                    :value="ui.timedSpeed"
                                    @change="emit('setTimedSpeed', Number($event.target.value))"
                                >
                                    <option v-for="p in TIMED_SPEED_PRESETS" :key="p.value" :value="p.value">
                                        {{ p.label }}
                                    </option>
                                </select>
                            </label>
                            <label
                                v-else
                                class="inline-field"
                                title="Propagation speed (use 0.5-5 Δ/s for slow-motion wave stepping)"
                            >
                                <span>Speed</span>
                                <select
                                    class="tb-select"
                                    :class="{ 'pulse-ring': pulseSimTarget === 'speed' }"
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
                            <span class="rgroup-lbl">Timing</span>
                            <div
                                ref="timingSplitRef"
                                class="split-pair"
                                :class="{ 'pulse-ring': pulseSimTarget === 'timing' }"
                            >
                                <button
                                    class="btn rbtn pair-left"
                                    :class="{ active: ui.simTimingMode === 'delta' }"
                                    title="Fast unit-delta mode (zero overhead, max simulation speed)"
                                    @click="emit('setSimTimingMode', 'delta')"
                                >
                                    Fast
                                </button>
                                <button
                                    class="btn rbtn pair-mid"
                                    :class="{ active: ui.simTimingMode === 'timed' }"
                                    :title="`Timed propagation mode (NPN ${ui.npnDelayHL}/${ui.npnDelayLH} ns, Diode ${ui.diodeDelayHL}/${ui.diodeDelayLH} ns)`"
                                    @click="emit('setSimTimingMode', 'timed')"
                                >
                                    Timed
                                </button>
                                <button
                                    class="btn rbtn pair-caret"
                                    :class="{
                                        active: openPopover === 'timing',
                                        'has-cap': ui.simTimingMode === 'timed' && hasCustomDelays,
                                    }"
                                    title="Configure global NPN & Diode HIGH -> LOW / LOW -> HIGH propagation delays"
                                    aria-label="Propagation delay settings"
                                    @click.stop="toggleLabelPopover('timing')"
                                >
                                    ▾
                                </button>
                            </div>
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
                            <span class="rgroup-lbl">X-Ray</span>
                            <div ref="xrayModSplitRef" class="split-pair">
                                <button
                                    class="btn rbtn pair-left"
                                    :class="{ active: ui.showInternals }"
                                    title="Show internal DTL schematics inside submodules (overridable per module)"
                                    @click="emit('toggleShowInternals')"
                                >
                                    Modules
                                </button>
                                <button
                                    class="btn rbtn pair-mid"
                                    :class="{ active: ui.showInternals && ui.showModuleBg }"
                                    :disabled="!ui.showInternals"
                                    title="Background fill inside X-Rayed submodules (active when Modules X-Ray is on)"
                                    @click="emit('toggleShowModuleBg')"
                                >
                                    BG
                                </button>
                                <button
                                    class="btn rbtn pair-caret"
                                    :class="{
                                        active: openPopover === 'xrayModules',
                                        'has-cap': ui.xrayMaxDepth > 0 || !ui.xrayAutoLod,
                                    }"
                                    :title="`Module X-Ray depth (${ui.xrayMaxDepth === 0 ? 'All' : ui.xrayMaxDepth}) & Auto LOD (${ui.xrayAutoLod ? 'On' : 'Off'})`"
                                    aria-label="Module X-Ray depth and LOD settings"
                                    @click.stop="toggleLabelPopover('xrayModules')"
                                >
                                    ▾
                                </button>
                            </div>

                            <div class="split-pair">
                                <button
                                    class="btn rbtn pair-left"
                                    :class="{ active: ui.showGateInternals }"
                                    title="Show internal discrete DTL diodes & NPNs inside built-in logic gates (overridable per gate)"
                                    @click="emit('toggleShowGateInternals')"
                                >
                                    Gates
                                </button>
                                <button
                                    class="btn rbtn pair-right"
                                    :class="{ active: ui.showGateInternals && ui.showGateBg }"
                                    :disabled="!ui.showGateInternals"
                                    title="Background fill inside X-Rayed logic gates (active when Gates X-Ray is on)"
                                    @click="emit('toggleShowGateBg')"
                                >
                                    BG
                                </button>
                            </div>

                            <div class="split-pair">
                                <button
                                    class="btn rbtn pair-left"
                                    :class="{ active: ui.showSwitchInternals }"
                                    title="Show internal schematics inside switches, push buttons, and clocks (overridable per input)"
                                    @click="emit('toggleShowSwitchInternals')"
                                >
                                    Inputs
                                </button>
                                <button
                                    class="btn rbtn pair-right"
                                    :class="{ active: ui.showSwitchInternals && ui.showInputBg }"
                                    :disabled="!ui.showSwitchInternals"
                                    title="Background fill inside X-Rayed inputs (active when Inputs X-Ray is on)"
                                    @click="emit('toggleShowInputBg')"
                                >
                                    BG
                                </button>
                            </div>
                        </div>

                        <div class="sep"></div>

                        <div class="rgroup">
                            <span class="rgroup-lbl">Labels</span>
                            <div ref="modLabelSplitRef" class="split-pair">
                                <button
                                    class="btn rbtn pair-left"
                                    :class="{ active: ui.showModuleLabels }"
                                    title="Toggle module labels globally (overridable per module)"
                                    @click="emit('toggleShowModuleLabels')"
                                >
                                    Modules
                                </button>
                                <button
                                    class="btn rbtn pair-caret"
                                    :class="{ active: openPopover === 'modLabels' }"
                                    title="Module label position, placement, and font size"
                                    aria-label="Module label settings"
                                    @click.stop="toggleLabelPopover('modLabels')"
                                >
                                    ▾
                                </button>
                            </div>

                            <div ref="compLabelSplitRef" class="split-pair">
                                <button
                                    class="btn rbtn pair-left"
                                    :class="{ active: ui.showCompLabels }"
                                    title="Toggle component labels globally (switches, LEDs, displays, ports, memory)"
                                    @click="emit('toggleShowCompLabels')"
                                >
                                    Components
                                </button>
                                <button
                                    class="btn rbtn pair-caret"
                                    :class="{ active: openPopover === 'compLabels' }"
                                    title="Component label side and font size"
                                    aria-label="Component label settings"
                                    @click.stop="toggleLabelPopover('compLabels')"
                                >
                                    ▾
                                </button>
                            </div>
                        </div>

                        <div class="sep"></div>

                        <div class="rgroup">
                            <span class="rgroup-lbl">Display</span>
                            <button
                                class="btn rbtn"
                                :class="{ active: ui.showGateSymbols }"
                                title="Render built-in logic gates using IEEE Std 91/91a-1991 distinctive shapes instead of boxes (overridable per gate)"
                                @click="emit('toggleShowGateSymbols')"
                            >
                                Gate Symbols
                            </button>
                            <button
                                class="btn rbtn"
                                :class="{ active: ui.showScaleTags }"
                                title="Show corner scale badge on resized modules (overridable per module)"
                                @click="emit('toggleShowScaleTags')"
                            >
                                Scale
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

        <ToolbarPopovers
            ref="popoversRef"
            :open-popover="openPopover"
            :popover-pos="popoverPos"
            :ui="ui"
            @set-xray-max-depth="(d) => emit('setXrayMaxDepth', d)"
            @toggle-xray-auto-lod="emit('toggleXrayAutoLod')"
            @set-module-label-pos="(p) => emit('setModuleLabelPos', p)"
            @set-module-label-placement="(p) => emit('setModuleLabelPlacement', p)"
            @set-module-label-size="(v) => emit('setModuleLabelSize', v)"
            @set-comp-label-side="(s) => emit('setCompLabelSide', s)"
            @set-comp-label-size="(v) => emit('setCompLabelSize', v)"
            @set-sim-timing-mode="(m) => emit('setSimTimingMode', m)"
            @set-global-delay="(p) => emit('setGlobalDelay', p)"
            @apply-timing-preset="(p) => emit('applyTimingPreset', p)"
        />
    </header>
</template>

<style scoped>
.ribbon-shell {
    background: var(--panel);
    border-bottom: 1px solid var(--border);
    flex-shrink: 0;
    display: flex;
    align-items: stretch;
    position: relative;
    z-index: 30;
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
.deck-group {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    flex-shrink: 0;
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

.clk-wave-icon {
    flex-shrink: 0;
    display: block;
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
.rtab.active:hover {
    background: var(--panel);
    color: #ffffff;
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
    width: 74px;
    font-weight: 600;
}
.run-btn.is-running {
    background: rgba(34, 197, 94, 0.16);
    border-color: rgba(34, 197, 94, 0.55);
    color: #bbf7d0;
}
.run-btn.is-running:hover:not(:disabled) {
    background: rgba(34, 197, 94, 0.26);
    border-color: rgba(74, 222, 128, 0.78);
    color: #dcfce7;
}
.play-glyph {
    font-size: 9px;
    line-height: 1;
    display: inline-flex;
    align-items: center;
}
.sep {
    width: 1px;
    height: 24px;
    background: #475569;
    margin: 0 5px;
    flex-shrink: 0;
}
.split-pair {
    display: inline-flex;
    align-items: stretch;
    flex-shrink: 0;
}
.pair-left {
    border-top-right-radius: 0;
    border-bottom-right-radius: 0;
}
.pair-left.active {
    position: relative;
    z-index: 1;
}
.pair-mid {
    border-radius: 0;
    margin-left: -1px;
    padding: 0 6px;
    font-size: 11px;
}
.pair-right,
.pair-caret {
    border-top-left-radius: 0;
    border-bottom-left-radius: 0;
    margin-left: -1px;
}
.pair-right {
    padding: 0 6px;
    font-size: 11px;
}
.pair-caret {
    width: 20px;
    padding: 0;
    font-size: 11px;
    color: var(--muted);
}
.pair-caret.has-cap:not(.active) {
    color: var(--accent);
}
.pair-mid.active,
.pair-right.active,
.pair-caret.active {
    position: relative;
    z-index: 2;
}
.pair-left:hover:not(:disabled),
.pair-mid:hover:not(:disabled),
.pair-right:hover:not(:disabled),
.pair-caret:hover:not(:disabled) {
    position: relative;
    z-index: 3;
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
.inline-field.dimmed {
    opacity: 0.45;
}
.tb-select:disabled {
    cursor: not-allowed;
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
@keyframes clockFreqPulse {
    0% {
        box-shadow: 0 0 0 0 rgba(56, 189, 248, 0.85);
        border-color: var(--accent);
    }
    55% {
        box-shadow: 0 0 0 5px rgba(56, 189, 248, 0.22);
        border-color: var(--accent);
    }
    100% {
        box-shadow: 0 0 0 0 rgba(56, 189, 248, 0);
        border-color: var(--border);
    }
}
.tb-select.pulse-ring,
.split-pair.pulse-ring {
    border-radius: 5px;
    animation: clockFreqPulse 1.15s ease-out;
}
.btn.warn {
    border-color: rgba(245, 158, 11, 0.7);
    background: rgba(245, 158, 11, 0.14);
    color: #fde68a;
}
.btn.warn:hover:not(:disabled) {
    border-color: #fbbf24;
    background: rgba(245, 158, 11, 0.26);
    color: #fef3c7;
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
.sim-pill {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    height: 20px;
    line-height: 1;
    cursor: pointer;
    transition: background 0.12s, border-color 0.12s, color 0.12s;
}
.delta-glyph {
    font-size: 10.5px;
    line-height: 1;
}
.sim-pill.sim-live {
    background: rgba(34, 197, 94, 0.16);
    border: 1px solid rgba(34, 197, 94, 0.55);
    color: #bbf7d0;
}
.sim-pill.sim-live:hover {
    background: rgba(34, 197, 94, 0.26);
}
.sim-pill.sim-slow {
    background: rgba(56, 189, 248, 0.16);
    border: 1px solid rgba(56, 189, 248, 0.55);
    color: #bae6fd;
}
.sim-pill.sim-slow:hover {
    background: rgba(56, 189, 248, 0.25);
}
.sim-pill.sim-timed {
    background: rgba(168, 85, 247, 0.18);
    border: 1px solid rgba(192, 132, 252, 0.55);
    color: #e9d5ff;
}
.sim-pill.sim-timed:hover {
    background: rgba(168, 85, 247, 0.28);
    border-color: #d8b4fe;
}
.sim-pill.sim-idle {
    background: rgba(148, 163, 184, 0.12);
    border: 1px solid rgba(148, 163, 184, 0.35);
    color: var(--muted);
}
.sim-pill.sim-idle:hover {
    border-color: var(--accent);
    color: #e2e8f0;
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

@media (max-width: 960px) {
    .tool-label,
    .tool-btn kbd,
    .version-pill {
        display: none;
    }
    .tool-btn {
        width: 28px;
        padding: 0;
    }
    .deck-top,
    .deck-bottom {
        padding: 0 8px;
    }
}

@media (max-width: 768px) {
    .rgroup-lbl,
    .run-label {
        display: none;
    }
    .run-btn {
        width: 30px;
        padding: 0;
    }
    .tab-row,
    .ribbon-strip {
        padding: 0 8px;
    }
}

@media (max-width: 640px) {
    .ribbon-shell {
        flex-direction: column;
    }
    .pinned-deck {
        width: 100%;
        border-right: none;
        border-bottom: 1px solid rgba(56, 189, 248, 0.22);
    }
    .deck-top {
        height: 32px;
    }
    .deck-bottom {
        height: 36px;
        justify-content: space-between;
    }
    .deck-bottom .mini-sep {
        display: none;
    }
    .tab-row-wrap {
        height: 32px;
    }
    .ribbon-strip-wrap {
        height: 38px;
    }
    .rtab {
        padding: 0 9px;
    }
}
</style>
