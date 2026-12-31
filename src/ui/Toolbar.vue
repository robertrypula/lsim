<script setup>
import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue';
import { useScrollFade } from './use-scroll-fade.js';
import { getHotkeyOverride, formatHotkeyOverrideTitle } from './hotkey-helpers.js';
import { APP_VERSION } from '../version.js';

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
    'setClockHz',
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

const STEP_MODES = [
    {
        id: 'delta',
        short: '1 Δ',
        isClock: false,
        label: 'Delta Cycle',
        desc: 'Advance 1 gate / diode delta',
        needsClock: false,
    },
    {
        id: 'half-clock',
        short: '0.5',
        isClock: true,
        label: 'Half Clock',
        desc: 'Toggle clock once (1 edge)',
        needsClock: true,
    },
    {
        id: 'full-clock',
        short: '1',
        isClock: true,
        label: 'Full Clock',
        desc: 'Toggle clock twice (full cycle)',
        needsClock: true,
    },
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

const MODULE_LABEL_ANCHORS = [
    { id: 'top-left', glyph: '↖', title: 'Top-Left' },
    { id: 'top', glyph: '↑', title: 'Top' },
    { id: 'top-right', glyph: '↗', title: 'Top-Right' },
    { id: 'left', glyph: '←', title: 'Left' },
    { id: 'center', glyph: '•', title: 'Center' },
    { id: 'right', glyph: '→', title: 'Right' },
    { id: 'bottom-left', glyph: '↙', title: 'Bottom-Left' },
    { id: 'bottom', glyph: '↓', title: 'Bottom' },
    { id: 'bottom-right', glyph: '↘', title: 'Bottom-Right' },
];

const COMP_LABEL_SIDES = [
    { id: 'top', label: 'Top' },
    { id: 'bottom', label: 'Bottom' },
    { id: 'left', label: 'Left' },
    { id: 'right', label: 'Right' },
];

const XRAY_DEPTH_PRESETS = [
    { value: 1, label: '1' },
    { value: 2, label: '2' },
    { value: 3, label: '3' },
    { value: 4, label: '4' },
    { value: 6, label: '6' },
    { value: 8, label: '8' },
    { value: 12, label: '12' },
    { value: 16, label: '16' },
];

const stepMenuOpen = ref(false);
const openPopover = ref(null); // 'xrayModules' | 'modLabels' | 'compLabels' | null
const popoverPos = ref({ top: 0, left: 0 });
const xrayModSplitRef = ref(null);
const modLabelSplitRef = ref(null);
const compLabelSplitRef = ref(null);
const popoverElRef = ref(null);
const pulseSimTarget = ref('');
let pulseTimer = null;

const hasClock = computed(() => (props.ui.clockCount || 0) > 0);

const effectiveStepMode = computed(() => {
    const requested = STEP_MODES.find((m) => m.id === props.stepMode) || STEP_MODES[0];
    if (requested.needsClock && !hasClock.value) {
        return STEP_MODES[0];
    }
    return requested;
});

const clockPillLabel = computed(() => {
    const hz = props.ui.clockHz;
    if (hz === 0) return 'Manual';
    if (hz === -1) return 'MAX';
    if (hz >= 1000) return `${hz / 1000} kHz`;
    return `${hz} Hz`;
});

const clockPillLive = computed(() => props.ui.running && props.ui.clockHz !== 0);

const deltaPillLabel = computed(() => {
    const rate = props.ui.simRate;
    if (rate >= 5000000) return 'MAX Δ/s';
    if (rate >= 1000) return `${Math.round(rate / 1000)}k Δ/s`;
    return `${rate} Δ/s`;
});

const deltaPillSlow = computed(() => props.ui.simRate <= 60);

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

function executeStep() {
    stepMenuOpen.value = false;
    const mode = effectiveStepMode.value.id;
    if (mode === 'half-clock') emit('stepHalfClock');
    else if (mode === 'full-clock') emit('stepFullClock');
    else emit('stepDelta');
}

function chooseStepMode(modeId) {
    const target = STEP_MODES.find((m) => m.id === modeId);
    if (!target || (target.needsClock && !hasClock.value)) return;
    emit('update:stepMode', modeId);
    stepMenuOpen.value = false;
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
    stepMenuOpen.value = false;
    const anchorEl =
        kind === 'xrayModules'
            ? xrayModSplitRef.value
            : kind === 'modLabels'
                ? modLabelSplitRef.value
                : compLabelSplitRef.value;
    if (!anchorEl) return;
    const rect = anchorEl.getBoundingClientRect();
    const popW = kind === 'xrayModules' ? 238 : kind === 'modLabels' ? 234 : 226;
    const left = Math.max(8, Math.min(window.innerWidth - popW - 8, rect.left));
    popoverPos.value = { top: Math.round(rect.bottom + 5), left: Math.round(left) };
    openPopover.value = kind;
}

function stepXrayDepth(delta) {
    const cur = props.ui.xrayMaxDepth || 0;
    if (cur === 0) {
        emit('setXrayMaxDepth', delta < 0 ? 16 : 1);
        return;
    }
    const next = cur + delta;
    if (next < 1) {
        emit('setXrayMaxDepth', 1);
    } else if (next > 64) {
        emit('setXrayMaxDepth', 0);
    } else {
        emit('setXrayMaxDepth', next);
    }
}

function stepGlobalModLabelSize(delta) {
    const next = Math.max(0.5, Math.min(16, Math.round((props.ui.moduleLabelSize + delta) * 4) / 4));
    emit('setModuleLabelSize', next);
}

function stepGlobalCompLabelSize(delta) {
    const next = Math.max(0.5, Math.min(16, Math.round((props.ui.compLabelSize + delta) * 4) / 4));
    emit('setCompLabelSize', next);
}

function closePopovers() {
    openPopover.value = null;
}

function handleDocPointerDown(e) {
    if (stepMenuOpen.value && stepSplitRef.value && !stepSplitRef.value.contains(e.target)) {
        stepMenuOpen.value = false;
    }
    if (openPopover.value) {
        const inXray = xrayModSplitRef.value?.contains(e.target);
        const inMod = modLabelSplitRef.value?.contains(e.target);
        const inComp = compLabelSplitRef.value?.contains(e.target);
        const inPop = popoverElRef.value?.contains(e.target);
        if (!inXray && !inMod && !inComp && !inPop) {
            openPopover.value = null;
        }
    }
}

function handleDocKeyDown(e) {
    if (e.key === 'Escape') {
        if (stepMenuOpen.value) stepMenuOpen.value = false;
        if (openPopover.value) openPopover.value = null;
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
                    <kbd
                        :class="{ overridden: !!getHotkeyOverride(ui, 'v') }"
                        :title="formatHotkeyOverrideTitle(ui, 'v', 'Shortcut V')"
                        @click.stop.prevent="getHotkeyOverride(ui, 'v') && emit('focusHotkey', 'v')"
                    >V</kbd>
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
                    <kbd
                        :class="{ overridden: !!getHotkeyOverride(ui, 'w') }"
                        :title="formatHotkeyOverrideTitle(ui, 'w', 'Shortcut W')"
                        @click.stop.prevent="getHotkeyOverride(ui, 'w') && emit('focusHotkey', 'w')"
                    >W</kbd>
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

                <!-- Unified Step Split-Button (Delta / Half Clock / Full Clock) -->
                <div ref="stepSplitRef" class="step-split">
                    <button
                        class="btn rbtn step-main"
                        :title="`${effectiveStepMode.label} — ${effectiveStepMode.desc}`"
                        @click="executeStep"
                    >
                        <svg class="step-icon" viewBox="0 0 14 14" width="12" height="12" fill="currentColor" aria-hidden="true">
                            <rect x="1.5" y="2.5" width="2" height="9" rx="0.6" />
                            <polygon points="5.2,2.5 12.5,7 5.2,11.5" />
                        </svg>
                        <span class="step-val">
                            <span>{{ effectiveStepMode.short }}</span>
                            <svg
                                v-if="effectiveStepMode.isClock"
                                class="clk-wave-icon"
                                viewBox="0 0 16 12"
                                width="14"
                                height="10"
                                fill="none"
                                stroke="currentColor"
                                stroke-width="1.55"
                                stroke-linecap="round"
                                stroke-linejoin="round"
                                aria-hidden="true"
                            >
                                <polyline points="1,9 4,9 4,3 8.5,3 8.5,9 12.5,9 12.5,3 15,3" />
                            </svg>
                        </span>
                    </button>
                    <button
                        class="btn rbtn step-caret"
                        :class="{ active: stepMenuOpen }"
                        title="Choose step granularity (Delta, Half Clock, Full Clock)"
                        aria-label="Choose step granularity"
                        @click.stop="stepMenuOpen = !stepMenuOpen"
                    >
                        ▾
                    </button>

                    <div v-if="stepMenuOpen" class="step-menu" role="menu">
                        <button
                            v-for="m in STEP_MODES"
                            :key="m.id"
                            class="step-menu-item"
                            :class="{ selected: effectiveStepMode.id === m.id }"
                            :disabled="m.needsClock && !hasClock"
                            role="menuitemradio"
                            :aria-checked="effectiveStepMode.id === m.id"
                            @click="chooseStepMode(m.id)"
                        >
                            <span class="step-check">{{ effectiveStepMode.id === m.id ? '✓' : '' }}</span>
                            <span class="step-item-main">
                                <span class="step-item-title">
                                    <span>{{ m.label }}</span>
                                    <span class="step-item-code">
                                        <span>{{ m.short }}</span>
                                        <svg
                                            v-if="m.isClock"
                                            class="clk-wave-icon"
                                            viewBox="0 0 16 12"
                                            width="12"
                                            height="9"
                                            fill="none"
                                            stroke="currentColor"
                                            stroke-width="1.55"
                                            stroke-linecap="round"
                                            stroke-linejoin="round"
                                            aria-hidden="true"
                                        >
                                            <polyline points="1,9 4,9 4,3 8.5,3 8.5,9 12.5,9 12.5,3 15,3" />
                                        </svg>
                                    </span>
                                </span>
                                <span class="step-item-desc">
                                    {{ m.needsClock && !hasClock ? 'Requires a Clock Source component' : m.desc }}
                                </span>
                            </span>
                        </button>
                    </div>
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
                            class="pill sim-pill"
                            :class="deltaPillSlow ? 'sim-slow' : 'sim-idle'"
                            title="Propagation speed — click to adjust in Sim tab"
                            @click="jumpToSimControl('speed')"
                        >
                            <span>{{ deltaPillLabel }}</span>
                        </button>
                        <button
                            v-if="hasClock"
                            class="pill sim-pill"
                            :class="clockPillLive ? 'sim-live' : 'sim-idle'"
                            title="Clock frequency — click to adjust in Sim tab"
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
                            <label class="inline-field" title="Target clock frequency (interleaved high-speed up to MAX)">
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
                            <label class="inline-field" title="Propagation speed (use 0.5-5 Δ/s for slow-motion wave stepping)">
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

        <Teleport to="body">
            <div
                v-if="openPopover === 'xrayModules'"
                ref="popoverElRef"
                class="label-popover"
                :style="{ top: `${popoverPos.top}px`, left: `${popoverPos.left}px`, width: '238px' }"
            >
                <div class="pop-head">
                    <span class="pop-title">Module X-Ray</span>
                    <button
                        v-if="ui.xrayMaxDepth !== 0 || !ui.xrayAutoLod"
                        class="pop-reset"
                        @click="
                            emit('setXrayMaxDepth', 0);
                            if (!ui.xrayAutoLod) emit('toggleXrayAutoLod');
                        "
                    >
                        Reset
                    </button>
                </div>

                <div class="pop-section">
                    <span class="pop-lbl">Max Nesting Depth</span>
                    <button
                        class="btn pop-auto-btn"
                        :class="{ active: ui.xrayMaxDepth === 0 }"
                        title="Draw all nested X-Ray levels (guarded by frustum culling & LOD)"
                        @click="emit('setXrayMaxDepth', 0)"
                    >
                        All Levels (Unlimited)
                    </button>
                    <div class="pop-quad">
                        <button
                            v-for="d in XRAY_DEPTH_PRESETS"
                            :key="d.value"
                            class="btn"
                            :class="{ active: ui.xrayMaxDepth === d.value }"
                            @click="emit('setXrayMaxDepth', d.value)"
                        >
                            {{ d.label }}
                        </button>
                    </div>
                    <div class="pop-stepper">
                        <button
                            class="pop-step-btn"
                            :disabled="ui.xrayMaxDepth === 1"
                            title="Decrease max depth"
                            @click="stepXrayDepth(-1)"
                        >
                            −
                        </button>
                        <span class="pop-step-val">
                            {{ ui.xrayMaxDepth === 0 ? 'All' : `${ui.xrayMaxDepth} level${ui.xrayMaxDepth === 1 ? '' : 's'}` }}
                        </span>
                        <button
                            class="pop-step-btn"
                            :disabled="ui.xrayMaxDepth === 0"
                            title="Increase max depth"
                            @click="stepXrayDepth(1)"
                        >
                            +
                        </button>
                    </div>
                </div>

                <div class="pop-section">
                    <span class="pop-lbl">Screen-Space Detail</span>
                    <button
                        class="btn pop-auto-btn"
                        :class="{ active: ui.xrayAutoLod }"
                        title="Skip sub-pixel X-Ray interiors and simplify tiny zoomed-out gates for smooth 60 FPS"
                        @click="emit('toggleXrayAutoLod')"
                    >
                        Auto LOD: {{ ui.xrayAutoLod ? 'On' : 'Off' }}
                    </button>
                    <span class="pop-note">
                        Frustum culling is always on. Auto LOD simplifies tiny zoomed-out modules &amp; gates.
                    </span>
                </div>
            </div>

            <div
                v-if="openPopover === 'modLabels'"
                ref="popoverElRef"
                class="label-popover"
                :style="{ top: `${popoverPos.top}px`, left: `${popoverPos.left}px`, width: '234px' }"
            >
                <div class="pop-head">
                    <span class="pop-title">Module Labels</span>
                    <button
                        v-if="ui.moduleLabelPos !== 'auto' || ui.moduleLabelPlacement !== 'inside' || ui.moduleLabelSize !== 1.5"
                        class="pop-reset"
                        @click="
                            emit('setModuleLabelPos', 'auto');
                            emit('setModuleLabelPlacement', 'inside');
                            emit('setModuleLabelSize', 1.5);
                        "
                    >
                        Reset
                    </button>
                </div>

                <div class="pop-section">
                    <span class="pop-lbl">Position</span>
                    <button
                        class="btn pop-auto-btn"
                        :class="{ active: ui.moduleLabelPos === 'auto' }"
                        title="Center when closed, Top when X-Rayed"
                        @click="emit('setModuleLabelPos', 'auto')"
                    >
                        Auto (Center / Top in X-Ray)
                    </button>
                    <div class="anchor-grid">
                        <button
                            v-for="a in MODULE_LABEL_ANCHORS"
                            :key="a.id"
                            class="btn anchor-cell"
                            :class="{ active: ui.moduleLabelPos === a.id }"
                            :title="a.title"
                            @click="emit('setModuleLabelPos', a.id)"
                        >
                            {{ a.glyph }}
                        </button>
                    </div>
                </div>

                <div class="pop-section">
                    <span class="pop-lbl">Edge / Corner Placement</span>
                    <div class="pop-duo">
                        <button
                            class="btn"
                            :disabled="ui.moduleLabelPos === 'center'"
                            :class="{ active: ui.moduleLabelPlacement === 'inside' }"
                            @click="emit('setModuleLabelPlacement', 'inside')"
                        >
                            Inside
                        </button>
                        <button
                            class="btn"
                            :disabled="ui.moduleLabelPos === 'center'"
                            :class="{ active: ui.moduleLabelPlacement === 'outside' }"
                            @click="emit('setModuleLabelPlacement', 'outside')"
                        >
                            Outside
                        </button>
                    </div>
                </div>

                <div class="pop-section">
                    <span class="pop-lbl">Font Size (grid units)</span>
                    <div class="pop-stepper">
                        <button class="pop-step-btn" :disabled="ui.moduleLabelSize <= 0.5" @click="stepGlobalModLabelSize(-0.25)">−</button>
                        <span class="pop-step-val">{{ ui.moduleLabelSize }}</span>
                        <button class="pop-step-btn" :disabled="ui.moduleLabelSize >= 16" @click="stepGlobalModLabelSize(0.25)">+</button>
                    </div>
                </div>
            </div>

            <div
                v-if="openPopover === 'compLabels'"
                ref="popoverElRef"
                class="label-popover"
                :style="{ top: `${popoverPos.top}px`, left: `${popoverPos.left}px`, width: '226px' }"
            >
                <div class="pop-head">
                    <span class="pop-title">Component Labels</span>
                    <button
                        v-if="ui.compLabelSide !== 'top' || ui.compLabelSize !== 1.5"
                        class="pop-reset"
                        @click="
                            emit('setCompLabelSide', 'top');
                            emit('setCompLabelSize', 1.5);
                        "
                    >
                        Reset
                    </button>
                </div>

                <div class="pop-section">
                    <span class="pop-lbl">Default Side</span>
                    <div class="pop-quad">
                        <button
                            v-for="s in COMP_LABEL_SIDES"
                            :key="s.id"
                            class="btn"
                            :class="{ active: ui.compLabelSide === s.id }"
                            @click="emit('setCompLabelSide', s.id)"
                        >
                            {{ s.label }}
                        </button>
                    </div>
                </div>

                <div class="pop-section">
                    <span class="pop-lbl">Font Size (grid units)</span>
                    <div class="pop-stepper">
                        <button class="pop-step-btn" :disabled="ui.compLabelSize <= 0.5" @click="stepGlobalCompLabelSize(-0.25)">−</button>
                        <span class="pop-step-val">{{ ui.compLabelSize }}</span>
                        <button class="pop-step-btn" :disabled="ui.compLabelSize >= 16" @click="stepGlobalCompLabelSize(0.25)">+</button>
                    </div>
                </div>
            </div>
        </Teleport>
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

/* Unified Step Split-Button */
.step-split {
    position: relative;
    display: inline-flex;
    align-items: stretch;
}
.step-main {
    border-top-right-radius: 0;
    border-bottom-right-radius: 0;
    width: 72px;
    padding: 0 6px;
    gap: 5px;
    font-weight: 500;
    font-variant-numeric: tabular-nums;
}
.step-val {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    line-height: 1;
}
.clk-wave-icon {
    flex-shrink: 0;
    display: block;
}
.step-main:hover {
    position: relative;
    z-index: 1;
}
.step-icon {
    color: #22c55e;
    flex-shrink: 0;
}
.step-caret {
    border-top-left-radius: 0;
    border-bottom-left-radius: 0;
    margin-left: -1px;
    width: 20px;
    padding: 0;
    font-size: 11px;
    color: var(--muted);
}
.step-caret:hover,
.step-caret.active {
    position: relative;
    z-index: 2;
}
.step-menu {
    position: absolute;
    top: calc(100% + 5px);
    right: 0;
    min-width: 226px;
    padding: 4px;
    background: #0f172a;
    border: 1px solid #475569;
    border-radius: 7px;
    box-shadow: 0 12px 28px rgba(2, 6, 23, 0.72);
    display: flex;
    flex-direction: column;
    gap: 2px;
    z-index: 80;
}
.step-menu-item {
    background: transparent;
    border: 1px solid transparent;
    border-radius: 5px;
    padding: 6px 8px;
    display: flex;
    align-items: flex-start;
    gap: 7px;
    text-align: left;
    cursor: pointer;
    color: var(--text);
    transition: background 0.12s, border-color 0.12s;
}
.step-menu-item:hover:not(:disabled) {
    background: #1e293b;
    border-color: #334155;
}
.step-menu-item.selected {
    background: rgba(56, 189, 248, 0.14);
    border-color: rgba(56, 189, 248, 0.5);
}
.step-menu-item.selected:hover:not(:disabled) {
    background: rgba(56, 189, 248, 0.24);
    border-color: rgba(125, 211, 252, 0.75);
}
.step-menu-item:disabled {
    opacity: 0.45;
    cursor: not-allowed;
}
.step-check {
    width: 12px;
    color: var(--accent);
    font-weight: 700;
    font-size: 12px;
    line-height: 1.2;
    flex-shrink: 0;
}
.step-item-main {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
}
.step-item-title {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    font-size: 12px;
    font-weight: 600;
}
.step-item-code {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-family: 'JetBrains Mono', monospace;
    font-size: 10px;
    color: #94a3b8;
    background: rgba(30, 41, 59, 0.9);
    border: 1px solid var(--border);
    border-radius: 3px;
    padding: 2px 5px;
    line-height: 1;
}
.step-item-desc {
    font-size: 10.5px;
    color: var(--muted);
    line-height: 1.25;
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
.tb-select.pulse-ring {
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
</style>

<style>
.label-popover {
    position: fixed;
    z-index: 95;
    padding: 10px;
    background: #0f172a;
    border: 1px solid #475569;
    border-radius: 8px;
    box-shadow: 0 14px 34px rgba(2, 6, 23, 0.78);
    display: flex;
    flex-direction: column;
    gap: 10px;
}
.pop-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
}
.pop-title {
    font-size: 11px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.5px;
    color: #e2e8f0;
}
.pop-reset {
    background: transparent;
    border: none;
    color: var(--accent);
    font-size: 11px;
    cursor: pointer;
    padding: 0;
}
.pop-reset:hover {
    text-decoration: underline;
}
.pop-section {
    display: flex;
    flex-direction: column;
    gap: 5px;
}
.pop-lbl {
    font-size: 10.5px;
    color: var(--muted);
}
.pop-auto-btn {
    width: 100%;
    height: 24px;
    font-size: 11px;
}
.anchor-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 3px;
}
.anchor-cell {
    height: 24px;
    padding: 0;
    font-size: 12px;
    font-weight: 700;
}
.pop-duo {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 4px;
}
.pop-duo .btn,
.pop-quad .btn {
    height: 24px;
    padding: 0 4px;
    font-size: 11px;
}
.pop-quad {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 3px;
}
.pop-stepper {
    display: flex;
    align-items: center;
    height: 26px;
    background: #162032;
    border: 1px solid var(--border);
    border-radius: 5px;
    overflow: hidden;
}
.pop-step-btn {
    width: 28px;
    height: 100%;
    background: #1e293b;
    border: none;
    color: var(--text);
    font-size: 14px;
    font-weight: 700;
    cursor: pointer;
}
.pop-step-btn:hover:not(:disabled) {
    background: #334155;
}
.pop-step-btn:disabled {
    opacity: 0.35;
    cursor: not-allowed;
}
.pop-step-val {
    flex: 1;
    text-align: center;
    font-family: 'JetBrains Mono', monospace;
    font-size: 11.5px;
    color: var(--text);
}
.pop-note {
    font-size: 10.5px;
    line-height: 1.35;
    color: var(--muted);
}
</style>
