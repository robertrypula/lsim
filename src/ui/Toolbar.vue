<script setup>
import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount, inject } from 'vue';
import { useScrollFade } from './use-scroll-fade.js';
import { getHotkeyOverride, formatHotkeyOverrideTitle } from './hotkey-helpers.js';
import { APP_VERSION } from '../version.js';
import { DEFAULT_TIMING } from '../core/engine.js';
import { formatClockFreq, formatTimedSpeed } from './sim-format.js';
import StepSplitButton from './StepSplitButton.vue';
import ToolbarPopovers from './ToolbarPopovers.vue';

const props = defineProps({
    ui: { type: Object, required: true },
    stats: { type: Object, default: null },
    activeTab: { type: String, default: 'build' },
    stepMode: { type: String, default: 'delta' },
    ribbonCollapsed: { type: Boolean, default: false },
});

const emit = defineEmits([
    'update:activeTab',
    'toggleRibbon',
    'exportJson',
    'importJson',
]);

const controller = inject('controller');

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

const AFTER_PLACE_OPTIONS = [
    { value: 'keep', label: 'Keep', title: 'Stay in Place mode to stamp multiple components' },
    { value: 'select', label: 'Select', title: 'Switch to Select tool immediately after placing a component' },
    { value: 'hand', label: 'Hand', title: 'Switch to Hand pan tool immediately after placing a component' },
];

const tabRowRef = ref(null);
const stripRef = ref(null);
const lockedScrollRef = ref(null);
const stepSplitRef = ref(null);
const collapsedStepRef = ref(null);
const tabFade = useScrollFade(tabRowRef, 'x');
const stripFade = useScrollFade(stripRef, 'x');
const lockedFade = useScrollFade(lockedScrollRef, 'x');
const fileInput = ref(null);

const openPopover = ref(null); // 'clock' | 'speed' | 'timing' | 'xrayModules' | 'modLabels' | 'compLabels' | null
const popoverPos = ref({ top: 0, left: 0 });
const clockBtnRef = ref(null);
const speedBtnRef = ref(null);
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
    return formatClockFreq(hz);
});

const clockPillLive = computed(() => props.ui.running);

const timedSpeedPillLabel = computed(() => {
    const ts = props.ui.timedSpeed;
    return ts <= 0 ? 'MAX' : formatTimedSpeed(ts);
});

watch(
    () => props.ui.projectLocked,
    (locked) => {
        if (locked) {
            openPopover.value = null;
            stepSplitRef.value?.close();
            collapsedStepRef.value?.close();
            nextTick(() => lockedFade.update());
        } else {
            stepSplitRef.value?.close();
        }
    }
);

watch(
    () => props.ui.simTimingMode,
    (mode) => {
        if (mode !== 'timed' && openPopover.value === 'speed') {
            openPopover.value = null;
        }
    }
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
    const anchorMap = {
        clock: clockBtnRef.value,
        speed: speedBtnRef.value,
        timing: timingSplitRef.value,
        xrayModules: xrayModSplitRef.value,
        modLabels: modLabelSplitRef.value,
        compLabels: compLabelSplitRef.value,
    };
    const widthMap = {
        clock: 274,
        speed: 274,
        timing: 264,
        xrayModules: 238,
        modLabels: 234,
        compLabels: 226,
    };
    const anchorEl = anchorMap[kind];
    if (!anchorEl) return;
    const rect = anchorEl.getBoundingClientRect();
    const popW = widthMap[kind] || 240;
    const left = Math.max(8, Math.min(window.innerWidth - popW - 8, rect.left));
    popoverPos.value = { top: Math.round(rect.bottom + 5), left: Math.round(left) };
    openPopover.value = kind;
}


let lastViewportWidth = typeof window !== 'undefined' ? window.innerWidth : 0;

function closePopovers() {
    openPopover.value = null;
}

function handleWindowResize() {
    const nextWidth = window.innerWidth;
    if (nextWidth === lastViewportWidth) return;
    lastViewportWidth = nextWidth;
    if (openPopover.value && popoversRef.value?.containsTarget(document.activeElement)) {
        return;
    }
    openPopover.value = null;
}

function handleDocPointerDown(e) {
    if (openPopover.value) {
        const inClock = clockBtnRef.value?.contains(e.target);
        const inSpeed = speedBtnRef.value?.contains(e.target);
        const inTiming = timingSplitRef.value?.contains(e.target);
        const inXray = xrayModSplitRef.value?.contains(e.target);
        const inMod = modLabelSplitRef.value?.contains(e.target);
        const inComp = compLabelSplitRef.value?.contains(e.target);
        const inPop = popoversRef.value?.containsTarget(e.target);
        if (!inClock && !inSpeed && !inTiming && !inXray && !inMod && !inComp && !inPop) {
            openPopover.value = null;
            if (e.target?.closest?.('.canvas-wrap')) {
                e.stopPropagation();
                e.preventDefault();
            }
        }
    }
}

function handleDocKeyDown(e) {
    if (e.key === 'Escape' && openPopover.value) {
        openPopover.value = null;
    }
}

onMounted(() => {
    window.addEventListener('pointerdown', handleDocPointerDown, true);
    window.addEventListener('keydown', handleDocKeyDown);
    window.addEventListener('resize', handleWindowResize);
});

onBeforeUnmount(() => {
    window.removeEventListener('pointerdown', handleDocPointerDown, true);
    window.removeEventListener('keydown', handleDocKeyDown);
    window.removeEventListener('resize', handleWindowResize);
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
    <!-- Minimal Interactive Play / Locked Bar (Sticky Left | Scrollable Middle | Sticky Right) -->
    <header v-if="ui.projectLocked" class="locked-bar">
        <div class="locked-left">
            <a
                class="brand"
                href="https://lsim.pl"
                target="_blank"
                rel="noopener noreferrer"
                title="Visit lsim.pl"
            >
                lsim<span class="brand-tld">.pl</span>
            </a>
            <span class="version-pill locked-version" :title="`lsim v${APP_VERSION}`">v{{ APP_VERSION }}</span>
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

        <div
            class="locked-scroll-wrap scroll-wrap-x"
            :class="{ 'fade-x-left': lockedFade.fadeStart.value, 'fade-x-right': lockedFade.fadeEnd.value }"
        >
            <button
                v-if="lockedFade.fadeStart.value"
                class="scroll-arrow left"
                title="Scroll left"
                aria-label="Scroll left"
                @click="lockedFade.scrollBy(-140)"
            >
                ‹
            </button>
            <div ref="lockedScrollRef" class="locked-scroll no-scrollbar" @scroll="stepSplitRef?.close()">
                <div class="group locked-sim-group">
                    <button
                        class="btn rbtn run-btn"
                        :class="ui.running ? 'is-running' : 'primary'"
                        :title="ui.running ? 'Pause simulation' : 'Run simulation'"
                        :aria-label="ui.running ? 'Pause simulation' : 'Run simulation'"
                        @click="controller.toggleRun()"
                    >
                        <span class="play-glyph">{{ ui.running ? '❚❚' : '▶' }}</span>
                        <span class="run-label">{{ ui.running ? 'Pause' : 'Run' }}</span>
                    </button>

                    <StepSplitButton
                        ref="stepSplitRef"
                        :step-mode="stepMode"
                        :has-clock="hasClock"
                        @update:step-mode="(m) => controller.setStepMode(m)"
                        @step-delta="controller.stepDelta()"
                        @step-half-clock="controller.stepHalfClock()"
                        @step-full-clock="controller.stepFullClock()"
                    />

                    <button
                        class="btn rbtn reset-btn"
                        title="Power-cycle circuit: reset flip-flops, RAM, and runtime states (keeps wiring & ROM)"
                        @click="controller.resetSimulationStates()"
                    >
                        <svg class="btn-icon" viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                            <path d="M3 8a5 5 0 1 0 1.4-3.5L3 6" />
                            <path d="M3 2.8V6h3.2" />
                        </svg>
                        <span>Reset</span>
                    </button>

                    <button
                        class="btn rbtn"
                        :class="{ active: ui.showInternals || ui.showFlipFlopInternals || ui.showGateInternals }"
                        title="Toggle X-Ray view to inspect module, flip-flop, and logic gate internals live"
                        @click="controller.toggleLockedXRay()"
                    >
                        X-Ray
                    </button>
                </div>

                <div class="spacer"></div>

                <span
                    v-if="hasClock"
                    class="pill sim-pill static-pill"
                    :class="clockPillLive ? 'sim-live' : 'sim-idle'"
                    title="Clock frequency"
                >
                    <svg class="clk-wave-icon" viewBox="0 0 16 12" width="13" height="10" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        <polyline points="1,9 4,9 4,3 8.5,3 8.5,9 12.5,9 12.5,3 15,3" />
                    </svg>
                    <span>{{ clockPillLabel }}</span>
                </span>
            </div>
            <button
                v-if="lockedFade.fadeEnd.value"
                class="scroll-arrow right"
                title="Scroll right"
                aria-label="Scroll right"
                @click="lockedFade.scrollBy(140)"
            >
                ›
            </button>
        </div>

        <div v-if="!ui.embedMode" class="locked-right">
            <button
                class="btn rbtn lock-toggle-btn is-locked"
                title="Unlock project to return to full schematic editor"
                @click="controller.setProjectLocked(false)"
            >
                <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <rect x="3" y="7" width="10" height="7" rx="1.5" />
                    <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" />
                </svg>
                <span>Unlock</span>
            </button>
        </div>
    </header>

    <header v-else class="ribbon-shell" :class="{ collapsed: ribbonCollapsed }">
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
                        @click="controller.undo()"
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
                        @click="controller.redo()"
                    >
                        <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
                            <path d="M12 6.5H5.5a3.5 3.5 0 1 0 0 7H8" />
                            <path d="M9.5 4L12 6.5L9.5 9" />
                        </svg>
                    </button>
                    <template v-if="ribbonCollapsed">
                        <span class="top-mini-sep" aria-hidden="true"></span>
                        <button
                            class="btn history-btn collapsed-run-btn"
                            :class="ui.running ? 'is-running' : 'primary'"
                            :title="ui.running ? 'Pause simulation' : 'Run simulation'"
                            :aria-label="ui.running ? 'Pause simulation' : 'Run simulation'"
                            @click="controller.toggleRun()"
                        >
                            <span class="collapsed-play-glyph">{{ ui.running ? '❚❚' : '▶' }}</span>
                        </button>
                        <StepSplitButton
                            ref="collapsedStepRef"
                            compact
                            :step-mode="stepMode"
                            :has-clock="hasClock"
                            @update:step-mode="(m) => controller.setStepMode(m)"
                            @step-delta="controller.stepDelta()"
                            @step-half-clock="controller.stepHalfClock()"
                            @step-full-clock="controller.stepFullClock()"
                            @menu-opened="openPopover = null"
                        />
                    </template>
                </div>
            </div>

            <div v-if="!ribbonCollapsed" class="deck-bottom">
                <div class="deck-group">
                    <button
                        class="btn rbtn tool-btn"
                        :class="{ active: ui.tool === 'select' }"
                        title="Select / Box-Select / Drag / Toggle Switch (V)"
                        aria-label="Select tool"
                        @click="controller.setTool('select')"
                    >
                        <svg class="tool-icon" viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true">
                            <rect x="2" y="2.5" width="12" height="11" rx="1.4" stroke-dasharray="2.6 1.8" />
                        </svg>
                        <span class="tool-label">Select</span>
                        <kbd
                            :class="{ overridden: !!getHotkeyOverride(ui, 'v') }"
                            :title="formatHotkeyOverrideTitle(ui, 'v', 'Shortcut V')"
                            @click.stop.prevent="getHotkeyOverride(ui, 'v') && controller.focusHotkeyOverride('v')"
                        >V</kbd>
                    </button>
                    <button
                        class="btn rbtn tool-btn"
                        :class="{ active: ui.tool === 'hand' }"
                        title="Pan Canvas & Tap Switches / Buttons (H)"
                        aria-label="Hand pan tool"
                        @click="controller.setTool('hand')"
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
                            @click.stop.prevent="getHotkeyOverride(ui, 'h') && controller.focusHotkeyOverride('h')"
                        >H</kbd>
                    </button>
                    <button
                        class="btn rbtn tool-btn"
                        :class="{ active: ui.tool === 'wire' }"
                        title="Draw Wires or Parallel Buses (W, press R to flip corner)"
                        aria-label="Wire tool"
                        @click="controller.setTool('wire')"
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
                            @click.stop.prevent="getHotkeyOverride(ui, 'w') && controller.focusHotkeyOverride('w')"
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
                        @click="controller.toggleRun()"
                    >
                        <span class="play-glyph">{{ ui.running ? '❚❚' : '▶' }}</span>
                        <span class="run-label">{{ ui.running ? 'Pause' : 'Run' }}</span>
                    </button>

                    <StepSplitButton
                        ref="stepSplitRef"
                        :step-mode="stepMode"
                        :has-clock="hasClock"
                        @update:step-mode="(m) => controller.setStepMode(m)"
                        @step-delta="controller.stepDelta()"
                        @step-half-clock="controller.stepHalfClock()"
                        @step-full-clock="controller.stepFullClock()"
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
                        <span v-if="ui.ercErrors.length > 0" class="pill err" title="Illegal DTL wiring clamped to LOW">
                            ERC: {{ ui.ercErrors.length }}
                        </span>
                        <span v-if="stats?.isOscillating" class="pill warn" title="Circuit has not stabilized">
                            OSCILLATING
                        </span>

                        <div
                            v-if="(stats?.isOscillating || ui.ercErrors.length > 0) && (ui.simTimingMode === 'timed' || hasClock)"
                            class="status-sep"
                            aria-hidden="true"
                        ></div>

                        <div v-if="ui.simTimingMode === 'timed'" class="timed-pill-pair">
                            <button
                                class="pill sim-pill sim-timed pair-pill-left"
                                :title="`Timed propagation active (NPN ${ui.npnDelayHL}/${ui.npnDelayLH} ns, Diode ${ui.diodeDelayHL}/${ui.diodeDelayLH} ns) - click to adjust`"
                                @click="jumpToSimControl('timing')"
                            >
                                <svg
                                    class="pill-icon"
                                    viewBox="0 0 16 16"
                                    width="10"
                                    height="10"
                                    fill="none"
                                    stroke="currentColor"
                                    stroke-width="1.8"
                                    stroke-linecap="round"
                                    stroke-linejoin="round"
                                    aria-hidden="true"
                                >
                                    <circle cx="8" cy="9" r="5" />
                                    <path d="M8 6.5V9l1.8 1.2" />
                                    <path d="M6.2 2h3.6" />
                                </svg>
                                <span>TIMED</span>
                            </button>
                            <button
                                class="pill sim-pill pair-pill-right"
                                :class="ui.timedSpeed > 0 ? 'sim-slow' : 'sim-idle'"
                                title="Timed playback speed - click to adjust in Sim tab"
                                @click="jumpToSimControl('speed')"
                            >
                                <span>{{ timedSpeedPillLabel }}</span>
                            </button>
                        </div>

                        <div
                            v-if="ui.simTimingMode === 'timed' && hasClock"
                            class="status-sep"
                            aria-hidden="true"
                        ></div>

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

                        <div
                            v-if="ui.simTimingMode === 'timed' || hasClock || stats?.isOscillating || ui.ercErrors.length > 0"
                            class="status-sep"
                            aria-hidden="true"
                        ></div>

                        <button
                            class="btn lock-toggle-btn"
                            title="Lock project in minimal interactive mode (pan, click inputs, inspect internals without accidental edits)"
                            aria-label="Lock project"
                            @click="controller.setProjectLocked(true)"
                        >
                            <svg viewBox="0 0 16 16" width="11.5" height="11.5" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                                <rect x="3" y="7" width="10" height="7" rx="1.5" />
                                <path d="M5.5 7V5a2.5 2.5 0 0 1 4.8-1" />
                            </svg>
                            <span class="lock-label">Lock</span>
                        </button>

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
                            <button class="btn rbtn" title="Start a blank circuit (Ctrl+Z to undo)" @click="controller.newBlankProject()">
                                New
                            </button>
                            <button class="btn rbtn danger" title="Restore starter NAND2 demo" @click="controller.resetDemoProject()">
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
                                    @change="controller.setBusLanes(Number($event.target.value))"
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
                                    @change="controller.setBusPitch(Number($event.target.value))"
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
                                    @change="controller.setGridSnap(Number($event.target.value))"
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
                                @click="controller.cleanActiveWires()"
                            >
                                <span>Clean Wires</span>
                                <span v-if="ui.wireIssuesCount > 0" class="count-tag">{{ ui.wireIssuesCount }}</span>
                            </button>
                        </div>

                        <div class="sep"></div>

                        <div class="rgroup">
                            <span class="rgroup-lbl">After Place</span>
                            <div class="split-pair">
                                <button
                                    v-for="(opt, idx) in AFTER_PLACE_OPTIONS"
                                    :key="opt.value"
                                    class="btn rbtn"
                                    :class="[
                                        idx === 0 ? 'pair-left' : idx === AFTER_PLACE_OPTIONS.length - 1 ? 'pair-right' : 'pair-mid',
                                        { active: ui.afterPlaceTool === opt.value },
                                    ]"
                                    :title="opt.title"
                                    @click="controller.setAfterPlaceTool(opt.value)"
                                >
                                    {{ opt.label }}
                                </button>
                            </div>
                        </div>
                    </template>

                    <!-- SIM TAB -->
                    <template v-else-if="activeTab === 'sim'">
                        <div class="rgroup">
                            <span class="rgroup-lbl">Engine</span>
                            <div
                                ref="timingSplitRef"
                                class="split-pair engine-split"
                                :class="{
                                    'pulse-ring': pulseSimTarget === 'timing',
                                    'is-timed': ui.simTimingMode === 'timed',
                                }"
                            >
                                <button
                                    class="btn rbtn pair-left engine-btn engine-fast"
                                    :class="{ active: ui.simTimingMode === 'delta' }"
                                    title="Fast engine - zero-delay unit-delta settling for max CPU speed"
                                    @click="controller.setSimTimingMode('delta')"
                                >
                                    <svg
                                        class="engine-icon"
                                        viewBox="0 0 16 16"
                                        width="12"
                                        height="12"
                                        fill="currentColor"
                                        aria-hidden="true"
                                    >
                                        <path d="M9.4 1.2L3.2 8.8h4.2L6.6 14.8l6.2-7.6H8.6l.8-6Z" />
                                    </svg>
                                    <span>Fast</span>
                                </button>
                                <button
                                    class="btn rbtn pair-mid engine-btn engine-timed"
                                    :class="{ active: ui.simTimingMode === 'timed' }"
                                    :title="`Timed engine - asymmetric nanosecond delays (NPN ${ui.npnDelayHL}/${ui.npnDelayLH} ns, Diode ${ui.diodeDelayHL}/${ui.diodeDelayLH} ns)`"
                                    @click="controller.setSimTimingMode('timed')"
                                >
                                    <svg
                                        class="engine-icon"
                                        viewBox="0 0 16 16"
                                        width="12"
                                        height="12"
                                        fill="none"
                                        stroke="currentColor"
                                        stroke-width="1.65"
                                        stroke-linecap="round"
                                        stroke-linejoin="round"
                                        aria-hidden="true"
                                    >
                                        <circle cx="8" cy="9" r="5" />
                                        <path d="M8 6.4V9l2 1.2" />
                                        <path d="M6 2h4" />
                                        <path d="M8 2v2" />
                                    </svg>
                                    <span>Timed</span>
                                </button>
                                <button
                                    class="btn rbtn pair-caret engine-caret"
                                    :class="{
                                        active: openPopover === 'timing',
                                        'has-cap': ui.simTimingMode === 'timed' && hasCustomDelays,
                                        'timed-tint': ui.simTimingMode === 'timed',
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
                            <span class="rgroup-lbl">Clock</span>
                            <button
                                ref="clockBtnRef"
                                class="btn rbtn sim-pop-btn"
                                :class="{
                                    active: openPopover === 'clock',
                                    'pulse-ring': pulseSimTarget === 'freq',
                                }"
                                :title="ui.simTimingMode === 'timed'
                                    ? 'Configure simulated clock frequency (Hz / kHz / MHz or MAX)'
                                    : 'Configure clock frequency (Hz / kHz / MHz or MAX)'"
                                @click.stop="toggleLabelPopover('clock')"
                            >
                                <span class="sim-pop-key">Freq</span>
                                <span class="sim-pop-val">{{ clockPillLabel }}</span>
                                <span class="sim-pop-caret">▾</span>
                            </button>
                        </div>

                        <template v-if="ui.simTimingMode === 'timed'">
                            <div class="sep"></div>

                            <div class="rgroup">
                                <span class="rgroup-lbl">Playback</span>
                                <button
                                    ref="speedBtnRef"
                                    class="btn rbtn sim-pop-btn"
                                    :class="{
                                        active: openPopover === 'speed',
                                        'pulse-ring': pulseSimTarget === 'speed',
                                    }"
                                    title="Configure Timed playback speed (ns/s, us/s, ms/s, s/s, or MAX)"
                                    @click.stop="toggleLabelPopover('speed')"
                                >
                                    <span class="sim-pop-key">Speed</span>
                                    <span class="sim-pop-val">{{ timedSpeedPillLabel }}</span>
                                    <span class="sim-pop-caret">▾</span>
                                </button>
                            </div>
                        </template>

                        <div class="sep"></div>

                        <div class="rgroup">
                            <span class="rgroup-lbl">State</span>
                            <button
                                class="btn rbtn reset-btn"
                                title="Power-cycle circuit: reset flip-flops, RAM, and runtime states (keeps wiring & ROM)"
                                @click="controller.resetSimulationStates()"
                            >
                                <svg class="btn-icon" viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                                    <path d="M3 8a5 5 0 1 0 1.4-3.5L3 6" />
                                    <path d="M3 2.8V6h3.2" />
                                </svg>
                                <span>Reset</span>
                            </button>
                        </div>
                    </template>

                    <!-- VIEW TAB (Target-first display controls ordered bottom-up: Gates -> Bistables -> Modules -> Inputs) -->
                    <template v-else-if="activeTab === 'view'">
                        <div class="rgroup">
                            <span class="rgroup-lbl">Gates</span>
                            <div class="split-pair">
                                <button
                                    class="btn rbtn pair-left"
                                    :class="{ active: !ui.showGateInternals && ui.showGateSymbols }"
                                    title="Render built-in logic gates as standard gate symbols (overridable per gate)"
                                    @click="controller.setGateDisplayMode('symbol')"
                                >
                                    Symbol
                                </button>
                                <button
                                    class="btn rbtn pair-mid"
                                    :class="{ active: !ui.showGateInternals && !ui.showGateSymbols }"
                                    title="Render built-in logic gates as standard module boxes (overridable per gate)"
                                    @click="controller.setGateDisplayMode('box')"
                                >
                                    Box
                                </button>
                                <button
                                    class="btn rbtn pair-mid"
                                    :class="{ active: ui.showGateInternals }"
                                    title="X-Ray built-in logic gates to inspect their discrete DTL diodes & NPNs (overridable per gate)"
                                    @click="controller.setGateDisplayMode('xray')"
                                >
                                    X-Ray
                                </button>
                                <button
                                    class="btn rbtn pair-right"
                                    :class="{ active: ui.showGateInternals && ui.showGateBg }"
                                    :disabled="!ui.showGateInternals"
                                    title="Background fill inside X-Rayed logic gates (active when Gates X-Ray is on)"
                                    @click="controller.toggleShowGateBg()"
                                >
                                    BG
                                </button>
                            </div>
                        </div>

                        <div class="sep"></div>

                        <div class="rgroup">
                            <span class="rgroup-lbl">Bistables</span>
                            <div class="split-pair">
                                <button
                                    class="btn rbtn pair-left"
                                    :class="{ active: !ui.showFlipFlopInternals && ui.showFlipFlopSymbols }"
                                    title="Render built-in bistables (latches & flip-flops) as standard schematic symbols (overridable per instance)"
                                    @click="controller.setFlipFlopDisplayMode('symbol')"
                                >
                                    Symbol
                                </button>
                                <button
                                    class="btn rbtn pair-mid"
                                    :class="{ active: !ui.showFlipFlopInternals && !ui.showFlipFlopSymbols }"
                                    title="Render built-in bistables (latches & flip-flops) as standard module boxes (overridable per instance)"
                                    @click="controller.setFlipFlopDisplayMode('box')"
                                >
                                    Box
                                </button>
                                <button
                                    class="btn rbtn pair-mid"
                                    :class="{ active: ui.showFlipFlopInternals }"
                                    title="X-Ray built-in bistables (latches & flip-flops) to inspect their internal gate schematics (overridable per instance)"
                                    @click="controller.setFlipFlopDisplayMode('xray')"
                                >
                                    X-Ray
                                </button>
                                <button
                                    class="btn rbtn pair-right"
                                    :class="{ active: ui.showFlipFlopInternals && ui.showFlipFlopBg }"
                                    :disabled="!ui.showFlipFlopInternals"
                                    title="Background fill inside X-Rayed bistables (active when Bistables X-Ray is on)"
                                    @click="controller.toggleShowFlipFlopBg()"
                                >
                                    BG
                                </button>
                            </div>
                        </div>

                        <div class="sep"></div>

                        <div class="rgroup">
                            <span class="rgroup-lbl">Modules</span>
                            <div ref="xrayModSplitRef" class="split-pair">
                                <button
                                    class="btn rbtn pair-left"
                                    :class="{ active: !ui.showInternals }"
                                    title="Render custom modules & Standard ICs as clean boxes (overridable per module)"
                                    @click="controller.setModuleDisplayMode('box')"
                                >
                                    Box
                                </button>
                                <button
                                    class="btn rbtn pair-mid"
                                    :class="{ active: ui.showInternals }"
                                    title="X-Ray custom modules & Standard ICs to inspect internals live (overridable per module)"
                                    @click="controller.setModuleDisplayMode('xray')"
                                >
                                    X-Ray
                                </button>
                                <button
                                    class="btn rbtn pair-mid"
                                    :class="{ active: ui.showInternals && ui.showModuleBg }"
                                    :disabled="!ui.showInternals"
                                    title="Background fill inside X-Rayed modules (active when Modules X-Ray is on)"
                                    @click="controller.toggleShowModuleBg()"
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
                        </div>

                        <div class="sep"></div>

                        <div class="rgroup">
                            <span class="rgroup-lbl">Inputs</span>
                            <div class="split-pair">
                                <button
                                    class="btn rbtn pair-left"
                                    :class="{ active: !ui.showSwitchInternals }"
                                    title="Render switches, push buttons, and clocks as compact interactive controls (overridable per input)"
                                    @click="controller.setInputDisplayMode('symbol')"
                                >
                                    Symbol
                                </button>
                                <button
                                    class="btn rbtn pair-mid"
                                    :class="{ active: ui.showSwitchInternals }"
                                    title="X-Ray switches, push buttons, and clocks to inspect their pull-up & ground schematic (overridable per input)"
                                    @click="controller.setInputDisplayMode('xray')"
                                >
                                    X-Ray
                                </button>
                                <button
                                    class="btn rbtn pair-right"
                                    :class="{ active: ui.showSwitchInternals && ui.showInputBg }"
                                    :disabled="!ui.showSwitchInternals"
                                    title="Background fill inside X-Rayed inputs (active when Inputs X-Ray is on)"
                                    @click="controller.toggleShowInputBg()"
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
                                    @click="controller.toggleShowModuleLabels()"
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
                                    @click="controller.toggleShowCompLabels()"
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

                            <button
                                class="btn rbtn"
                                :class="{ active: ui.showScaleTags }"
                                title="Show corner scale badge on resized modules (overridable per module)"
                                @click="controller.toggleShowScaleTags()"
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
                                @change="controller.setTransistorFx($event.target.value)"
                            >
                                <option value="off">Minimal</option>
                                <option value="conduction">Conduction</option>
                                <option value="pulse">Switch Pulse</option>
                            </select>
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
            :has-clock="hasClock"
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
.top-mini-sep {
    width: 1px;
    height: 14px;
    background: rgba(71, 85, 105, 0.72);
    margin: 0 2px;
}
.collapsed-run-btn.primary {
    background: rgba(56, 189, 248, 0.22);
    border-color: rgba(56, 189, 248, 0.65);
    color: #e0f2fe;
}
.collapsed-run-btn.is-running {
    background: rgba(245, 158, 11, 0.2);
    border-color: rgba(245, 158, 11, 0.62);
    color: #fde68a;
}
.collapsed-play-glyph {
    font-size: 9px;
    line-height: 1;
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
.sim-pop-btn {
    gap: 5px;
    padding: 0 7px;
}
.sim-pop-key {
    font-size: 11px;
    color: var(--muted);
}
.sim-pop-val {
    font-family: 'JetBrains Mono', monospace;
    font-size: 11px;
    font-weight: 600;
    color: var(--text);
}
.sim-pop-caret {
    font-size: 10px;
    color: var(--muted);
}
.tb-select.pulse-ring,
.sim-pop-btn.pulse-ring,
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
    white-space: nowrap;
    flex-shrink: 0;
}
.status-sep {
    width: 1px;
    height: 14px;
    background: rgba(71, 85, 105, 0.72);
    margin: 0 2px;
    flex-shrink: 0;
}
.timed-pill-pair {
    display: inline-flex;
    align-items: center;
}
.pair-pill-left {
    border-top-right-radius: 0;
    border-bottom-right-radius: 0;
}
.pair-pill-right {
    border-top-left-radius: 0;
    border-bottom-left-radius: 0;
    margin-left: -1px;
}
.pill-icon {
    flex-shrink: 0;
    display: block;
}
.engine-btn {
    gap: 4px;
}
.engine-icon {
    flex-shrink: 0;
    opacity: 0.72;
}
.engine-btn.active .engine-icon {
    opacity: 1;
}
.engine-fast.active {
    background: rgba(56, 189, 248, 0.2);
    border-color: rgba(56, 189, 248, 0.72);
    color: #e0f2fe;
}
.engine-fast.active .engine-icon {
    color: #38bdf8;
}
.engine-timed.active {
    background: rgba(168, 85, 247, 0.22);
    border-color: rgba(192, 132, 252, 0.78);
    color: #f3e8ff;
}
.engine-timed.active:hover:not(:disabled) {
    background: rgba(168, 85, 247, 0.3);
    border-color: #d8b4fe;
}
.engine-timed.active .engine-icon {
    color: #d8b4fe;
}
.engine-caret.timed-tint:not(.active) {
    border-color: rgba(192, 132, 252, 0.45);
    color: #d8b4fe;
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
.pill.err {
    background: rgba(239, 68, 68, 0.18);
    border: 1px solid rgba(239, 68, 68, 0.65);
    color: #fca5a5;
}

@media (max-width: 960px) {
    .tool-label,
    .tool-btn kbd {
        display: none;
    }
    .version-pill {
        font-size: 9.5px;
        padding: 1px 4px;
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
    .run-label {
        display: none;
    }
    .rgroup-lbl {
        font-size: 9.5px;
        letter-spacing: 0.3px;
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
    .github-link {
        width: 26px;
        height: 26px;
        color: #cbd5e1;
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
/* Minimal Interactive Locked Header Bar (Sticky Left | Scrollable Middle | Sticky Right) */
.locked-bar {
    height: 38px;
    background: #10192b;
    border-bottom: 1px solid rgba(56, 189, 248, 0.25);
    display: flex;
    align-items: stretch;
    flex-shrink: 0;
    position: relative;
    z-index: 30;
    overflow: hidden;
}
.locked-left {
    display: flex;
    align-items: center;
    gap: 5px;
    padding: 0 10px;
    flex-shrink: 0;
    background: #0d1626;
    border-right: 1px solid rgba(56, 189, 248, 0.22);
}
.locked-scroll-wrap {
    flex: 1;
    min-width: 0;
    height: 100%;
    overflow: hidden;
}
.locked-scroll {
    height: 100%;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 0 10px;
    overflow-x: auto;
    overflow-y: hidden;
}
.locked-right {
    display: flex;
    align-items: center;
    padding: 0 10px;
    flex-shrink: 0;
    background: #0d1626;
    border-left: 1px solid rgba(51, 65, 85, 0.75);
}
.reset-btn {
    gap: 5px;
}
.btn-icon {
    flex-shrink: 0;
    display: block;
}
.locked-sim-group {
    gap: 5px;
}
.static-pill {
    cursor: default;
}
.lock-toggle-btn {
    height: 22px;
    padding: 0 7px;
    gap: 4px;
    font-size: 11px;
    color: var(--muted);
}
.lock-toggle-btn:hover {
    color: var(--text);
}
.lock-toggle-btn.is-locked {
    height: 26px;
    padding: 0 9px;
    background: rgba(245, 158, 11, 0.16);
    border-color: rgba(245, 158, 11, 0.55);
    color: #fde68a;
    font-weight: 600;
}
.lock-toggle-btn.is-locked:hover {
    background: rgba(245, 158, 11, 0.26);
    border-color: #fbbf24;
    color: #fef3c7;
}

@media (max-width: 768px) {
    .lock-label {
        display: none;
    }
    .locked-left,
    .locked-right {
        padding: 0 7px;
    }
    .locked-scroll {
        padding: 0 8px;
        gap: 6px;
    }
}
@media (max-width: 640px) {
    .locked-version {
        display: none;
    }
}
</style>
