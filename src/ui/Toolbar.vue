<script setup>
import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount, inject } from 'vue';
import { useScrollFade } from './use-scroll-fade.js';
import { getHotkeyOverride, formatHotkeyOverrideTitle } from './hotkey-helpers.js';
import { DEFAULT_TIMING } from '../core/engine.js';
import { formatClockFreq, formatTimedSpeed } from './sim-format.js';
import { getRootUiScale } from './ui-scale.js';
import BrandLinks from './BrandLinks.vue';
import LockedHeaderBar from './LockedHeaderBar.vue';
import RibbonTabsStrip from './RibbonTabsStrip.vue';
import StepSplitButton from './StepSplitButton.vue';
import ToolbarPopovers from './ToolbarPopovers.vue';

const props = defineProps({
    ui: { type: Object, required: true },
    stats: { type: Object, default: null },
    activeTab: { type: String, default: 'build' },
    stepMode: { type: String, default: 'delta' },
    ribbonCollapsed: { type: Boolean, default: false },
    uiScaleSetting: { type: [String, Number], default: 'auto' },
    effectiveUiScale: { type: Number, default: 1 },
});

const emit = defineEmits([
    'update:activeTab',
    'toggleRibbon',
    'update:uiScale',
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

const POPOVER_WIDTHS = {
    clock: 274,
    speed: 274,
    timing: 264,
    xrayModules: 238,
    modLabels: 244,
    compLabels: 236,
    hotkeyBadges: 236,
    uiScale: 242,
};

const tabRowRef = ref(null);
const stepSplitRef = ref(null);
const collapsedStepRef = ref(null);
const ribbonStripRef = ref(null);
const popoversRef = ref(null);
const fileInput = ref(null);

const tabFade = useScrollFade(tabRowRef, 'x');

const openPopover = ref(null); // 'clock' | 'speed' | 'timing' | 'xrayModules' | 'modLabels' | 'compLabels' | null
const popoverPos = ref({ top: 0, left: 0 });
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
    collapsedStepRef.value?.close();
    const anchorEl = ribbonStripRef.value?.getAnchorEl(kind);
    if (!anchorEl) return;
    const rect = anchorEl.getBoundingClientRect();
    const popW = Math.round((POPOVER_WIDTHS[kind] || 240) * getRootUiScale());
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
    if (!openPopover.value) return;
    const inAnchor = ribbonStripRef.value?.containsAnchorTarget(e.target);
    const inPop = popoversRef.value?.containsTarget(e.target);
    if (!inAnchor && !inPop) {
        openPopover.value = null;
        if (e.target?.closest?.('.canvas-wrap')) {
            e.stopPropagation();
            e.preventDefault();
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
    <LockedHeaderBar
        v-if="ui.projectLocked"
        :ui="ui"
        :step-mode="stepMode"
        :has-clock="hasClock"
        :clock-pill-label="clockPillLabel"
        :clock-pill-live="clockPillLive"
    />

    <header v-else class="ribbon-shell" :class="{ collapsed: ribbonCollapsed }">
        <!-- Left Column: Always-Pinned Control Deck -->
        <div class="pinned-deck">
            <div class="deck-top">
                <BrandLinks />

                <div class="group history-group">
                    <button
                        class="btn history-btn"
                        :disabled="!ui.canUndo"
                        title="Undo (Ctrl+Z)"
                        aria-label="Undo"
                        @click="controller.undo()"
                    >
                        <svg viewBox="0 0 16 16" style="width: 0.8125rem; height: 0.8125rem" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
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
                        <svg viewBox="0 0 16 16" style="width: 0.8125rem; height: 0.8125rem" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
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
                            @menu-opened="closePopovers"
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
                        <svg class="tool-icon" viewBox="0 0 16 16" style="width: 0.875rem; height: 0.875rem" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true">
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
                        <svg class="tool-icon" viewBox="0 0 16 16" style="width: 0.875rem; height: 0.875rem" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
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
                        <svg class="tool-icon" viewBox="0 0 16 16" style="width: 0.875rem; height: 0.875rem" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true">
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
            <div class="tab-bar-shell">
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
                                        viewBox="0 0 16 16" style="width: 0.625rem; height: 0.625rem"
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
                                    viewBox="0 0 16 12" style="width: 0.8125rem; height: 0.625rem"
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
                                <svg viewBox="0 0 16 16" style="width: 0.75rem; height: 0.75rem" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                                    <rect x="3" y="7" width="10" height="7" rx="1.5" />
                                    <path d="M5.5 7V5a2.5 2.5 0 0 1 4.8-1" />
                                </svg>
                                <span class="lock-label">Lock</span>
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

                <button
                    class="top-panel-toggle"
                    :class="{ active: !ribbonCollapsed }"
                    :title="ribbonCollapsed ? 'Expand top Ribbon strip' : 'Collapse top Ribbon strip'"
                    aria-label="Toggle top Ribbon strip"
                    @click="emit('toggleRibbon')"
                >
                    <svg viewBox="0 0 16 16" style="width: 0.875rem; height: 0.875rem" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true">
                        <rect x="1.5" y="2.5" width="13" height="11" rx="1.5" />
                        <line x1="1.5" y1="6" x2="14.5" y2="6" />
                    </svg>
                </button>
            </div>

            <RibbonTabsStrip
                v-if="!ribbonCollapsed"
                ref="ribbonStripRef"
                :ui="ui"
                :active-tab="activeTab"
                :open-popover="openPopover"
                :pulse-sim-target="pulseSimTarget"
                :has-custom-delays="hasCustomDelays"
                :clock-pill-label="clockPillLabel"
                :timed-speed-pill-label="timedSpeedPillLabel"
                :ui-scale-setting="uiScaleSetting"
                :effective-ui-scale="effectiveUiScale"
                @toggle-popover="toggleLabelPopover"
                @export-json="emit('exportJson')"
                @trigger-import="triggerImport"
                @strip-scroll="closePopovers"
            />
        </div>

        <input ref="fileInput" type="file" accept=".json" style="display: none" @change="handleFile" />

        <ToolbarPopovers
            ref="popoversRef"
            :open-popover="openPopover"
            :popover-pos="popoverPos"
            :ui="ui"
            :has-clock="hasClock"
            :ui-scale-setting="uiScaleSetting"
            :effective-ui-scale="effectiveUiScale"
            @update:ui-scale="(v) => emit('update:uiScale', v)"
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
    height: 2.125rem;
    padding: 0 0.625rem;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.625rem;
    background: #10192b;
    box-shadow: inset 0 -1px 0 rgba(51, 65, 85, 0.6);
}
.ribbon-shell.collapsed .deck-top {
    box-shadow: none;
}
.deck-bottom {
    height: 2.5rem;
    padding: 0 0.625rem;
    display: flex;
    align-items: center;
    gap: 0.3125rem;
}
.deck-group {
    display: inline-flex;
    align-items: center;
    gap: 0.3125rem;
    flex-shrink: 0;
}
.history-group {
    gap: 0.1875rem;
}
.history-btn {
    width: 1.5rem;
    height: 1.375rem;
    padding: 0;
    background: rgba(30, 41, 59, 0.85);
}
.top-mini-sep {
    width: 1px;
    height: 0.875rem;
    background: rgba(71, 85, 105, 0.72);
    margin: 0 0.125rem;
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
    font-size: 0.5625rem;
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
.tab-bar-shell {
    height: 2.125rem;
    background: #111a2e;
    box-shadow: inset 0 -1px 0 var(--border);
    display: flex;
    align-items: stretch;
    overflow: hidden;
}
.ribbon-shell.collapsed .tab-bar-shell {
    box-shadow: none;
}
.tab-row-wrap {
    flex: 1;
    min-width: 0;
    height: 100%;
    overflow: hidden;
}
.tab-row {
    height: 100%;
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0 0.625rem;
    overflow-x: auto;
    overflow-y: hidden;
}
.ribbon-tabs {
    height: 100%;
    display: flex;
    align-items: flex-end;
    gap: 0.125rem;
    flex-shrink: 0;
}
.rtab {
    height: 1.75rem;
    padding: 0 0.8125rem;
    background: transparent;
    border: 1px solid transparent;
    border-bottom: none;
    border-radius: 0.3125rem 0.3125rem 0 0;
    color: var(--muted);
    font-size: 0.75rem;
    font-weight: 600;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: 0.3125rem;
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
    box-shadow: inset 0 0.125rem 0 var(--accent);
    height: 1.8125rem;
    z-index: 2;
}
.rtab.active:hover {
    background: var(--panel);
    color: #ffffff;
}
.tab-badge {
    font-family: monospace;
    font-size: 0.5625rem;
    font-weight: 700;
    padding: 1px 0.25rem;
    border-radius: 999px;
    background: rgba(245, 158, 11, 0.25);
    border: 1px solid rgba(245, 158, 11, 0.65);
    color: #fde68a;
    line-height: 1.1;
}
.spacer {
    flex: 1;
    min-width: 0.5rem;
}
.group {
    display: flex;
    align-items: center;
    gap: 0.3125rem;
    flex-shrink: 0;
}
.top-panel-toggle {
    width: 2.1875rem;
    padding: 0;
    background: rgba(2, 6, 23, 0.24);
    border: none;
    border-left: 1px solid rgba(51, 65, 85, 0.72);
    border-radius: 0;
    color: #64748b;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    transition: color 0.12s, background 0.12s;
}
.top-panel-toggle svg {
    display: block;
}
.top-panel-toggle:hover {
    color: var(--text);
    background: rgba(148, 163, 184, 0.1);
}
.top-panel-toggle.active {
    color: var(--accent);
}
.top-panel-toggle.active:hover {
    color: #7dd3fc;
    background: rgba(56, 189, 248, 0.14);
}
.rbtn {
    height: 1.625rem;
    padding: 0 0.5rem;
    font-size: 0.75rem;
}
.run-btn {
    width: 4.625rem;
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
    font-size: 0.5625rem;
    line-height: 1;
    display: inline-flex;
    align-items: center;
}
.mini-sep {
    width: 1px;
    height: 1rem;
    background: rgba(51, 65, 85, 0.85);
    margin: 0 0.125rem;
    flex-shrink: 0;
}
.pill {
    font-size: 0.625rem;
    font-weight: 700;
    font-family: monospace;
    padding: 0.125rem 0.4375rem;
    border-radius: 999px;
    letter-spacing: 0.4px;
    white-space: nowrap;
    flex-shrink: 0;
}
.status-sep {
    width: 1px;
    height: 0.875rem;
    background: rgba(71, 85, 105, 0.72);
    margin: 0 0.125rem;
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
.sim-pill {
    display: inline-flex;
    align-items: center;
    gap: 0.3125rem;
    height: 1.25rem;
    line-height: 1;
    cursor: pointer;
    transition: background 0.12s, border-color 0.12s, color 0.12s;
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
.lock-toggle-btn {
    height: 1.375rem;
    padding: 0 0.4375rem;
    gap: 0.25rem;
    font-size: 0.6875rem;
    color: var(--muted);
}
.lock-toggle-btn:hover {
    color: var(--text);
}

@media (max-width: 960px) {
    .tool-label,
    .tool-btn kbd {
        display: none;
    }
    .tool-btn {
        width: 1.75rem;
        padding: 0;
    }
    .deck-top,
    .deck-bottom {
        padding: 0 0.5rem;
    }
}

@media (max-width: 768px) {
    .run-label,
    .lock-label {
        display: none;
    }
    .run-btn {
        width: 1.875rem;
        padding: 0;
    }
    .tab-row {
        padding: 0 0.5rem;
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
        height: 2rem;
    }
    .deck-bottom {
        height: 2.25rem;
        justify-content: space-between;
    }
    .deck-bottom .mini-sep {
        display: none;
    }
    .tab-bar-shell {
        height: 2rem;
    }
    .top-panel-toggle {
        width: 2.0625rem;
    }
    .rtab {
        padding: 0 0.5625rem;
    }
}</style>
