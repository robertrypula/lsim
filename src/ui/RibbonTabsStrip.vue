<script setup>
import { ref, watch, nextTick, inject } from 'vue';
import { useScrollFade } from './use-scroll-fade.js';
import { formatUiScalePercent } from './ui-scale.js';

const props = defineProps({
    ui: { type: Object, required: true },
    activeTab: { type: String, default: 'build' },
    openPopover: { type: String, default: null },
    pulseSimTarget: { type: String, default: '' },
    hasCustomDelays: { type: Boolean, default: false },
    clockPillLabel: { type: String, default: '' },
    timedSpeedPillLabel: { type: String, default: '' },
    uiScaleSetting: { type: [String, Number], default: 'auto' },
    effectiveUiScale: { type: Number, default: 1 },
});

const emit = defineEmits([
    'togglePopover',
    'exportJson',
    'triggerImport',
    'stripScroll',
]);

const controller = inject('controller');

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

const stripRef = ref(null);
const stripFade = useScrollFade(stripRef, 'x');

const clockBtnRef = ref(null);
const speedBtnRef = ref(null);
const timingSplitRef = ref(null);
const xrayModSplitRef = ref(null);
const modLabelSplitRef = ref(null);
const compLabelSplitRef = ref(null);
const hotkeySplitRef = ref(null);
const uiScaleBtnRef = ref(null);

watch(
    () => props.activeTab,
    () => {
        nextTick(() => {
            if (stripRef.value) stripRef.value.scrollLeft = 0;
            stripFade.update();
        });
    }
);

function getAnchorEl(kind) {
    const map = {
        clock: clockBtnRef.value,
        speed: speedBtnRef.value,
        timing: timingSplitRef.value,
        xrayModules: xrayModSplitRef.value,
        modLabels: modLabelSplitRef.value,
        compLabels: compLabelSplitRef.value,
        hotkeyBadges: hotkeySplitRef.value,
        uiScale: uiScaleBtnRef.value,
    };
    return map[kind] || null;
}

function containsAnchorTarget(target) {
    if (!target) return false;
    return !!(
        clockBtnRef.value?.contains(target) ||
        speedBtnRef.value?.contains(target) ||
        timingSplitRef.value?.contains(target) ||
        xrayModSplitRef.value?.contains(target) ||
        modLabelSplitRef.value?.contains(target) ||
        compLabelSplitRef.value?.contains(target) ||
        hotkeySplitRef.value?.contains(target) ||
        uiScaleBtnRef.value?.contains(target)
    );
}

defineExpose({ getAnchorEl, containsAnchorTarget });
</script>

<template>
    <div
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
        <div ref="stripRef" class="ribbon-strip no-scrollbar" @scroll="emit('stripScroll')">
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
                    <button class="btn rbtn" title="Import circuit from .json" @click="emit('triggerImport')">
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
                                viewBox="0 0 16 16" style="width: 0.75rem; height: 0.75rem"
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
                                viewBox="0 0 16 16" style="width: 0.75rem; height: 0.75rem"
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
                            @click.stop="emit('togglePopover', 'timing')"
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
                        title="Configure clock frequency (Hz / kHz / MHz or MAX)"
                        @click.stop="emit('togglePopover', 'clock')"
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
                            @click.stop="emit('togglePopover', 'speed')"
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
                        <svg class="btn-icon" viewBox="0 0 16 16" style="width: 0.75rem; height: 0.75rem" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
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
                            @click.stop="emit('togglePopover', 'xrayModules')"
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
                            @click.stop="emit('togglePopover', 'modLabels')"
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
                            @click.stop="emit('togglePopover', 'compLabels')"
                        >
                            ▾
                        </button>
                    </div>

                    <div ref="hotkeySplitRef" class="split-pair">
                        <button
                            class="btn rbtn pair-left"
                            :class="{ active: ui.showHotkeys }"
                            title="Toggle switch and button hotkey badges globally (overridable per component)"
                            @click="controller.toggleShowHotkeys()"
                        >
                            Hotkeys
                        </button>
                        <button
                            class="btn rbtn pair-caret"
                            :class="{ active: openPopover === 'hotkeyBadges' }"
                            title="Hotkey badge placement (Outside / Inside) and position"
                            aria-label="Hotkey badge settings"
                            @click.stop="emit('togglePopover', 'hotkeyBadges')"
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

                <div class="sep"></div>

                <div class="rgroup">
                    <span class="rgroup-lbl">Interface</span>
                    <button
                        ref="uiScaleBtnRef"
                        class="btn rbtn"
                        :class="{ active: openPopover === 'uiScale' || uiScaleSetting !== 'auto' }"
                        :title="`Interface scale: ${uiScaleSetting === 'auto' ? `Auto (${formatUiScalePercent(effectiveUiScale)})` : formatUiScalePercent(effectiveUiScale)} (menus & panels only; canvas stays 1:1)`"
                        @click.stop="emit('togglePopover', 'uiScale')"
                    >
                        <span>UI {{ uiScaleSetting === 'auto' ? `Auto (${formatUiScalePercent(effectiveUiScale)})` : formatUiScalePercent(effectiveUiScale) }}</span>
                        <span class="caret-sm">▾</span>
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
</template>

<style scoped>
.strip-wrap {
    height: 2.5rem;
    background: var(--panel);
    overflow: hidden;
}
.ribbon-strip {
    height: 100%;
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0 0.75rem;
    overflow-x: auto;
    overflow-y: hidden;
}
.rgroup {
    display: flex;
    align-items: center;
    gap: 0.3125rem;
    flex-shrink: 0;
}
.rgroup-lbl {
    font-size: 0.625rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.5px;
    color: #64748b;
    margin-right: 0.125rem;
    white-space: nowrap;
}
.rbtn {
    height: 1.625rem;
    padding: 0 0.5rem;
    font-size: 0.75rem;
}
.reset-btn {
    gap: 0.3125rem;
}
.btn-icon {
    flex-shrink: 0;
    display: block;
}
.sep {
    width: 1px;
    height: 1.5rem;
    background: #475569;
    margin: 0 0.3125rem;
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
    padding: 0 0.375rem;
    font-size: 0.6875rem;
}
.pair-right,
.pair-caret {
    border-top-left-radius: 0;
    border-bottom-left-radius: 0;
    margin-left: -1px;
}
.pair-right {
    padding: 0 0.375rem;
    font-size: 0.6875rem;
}
.pair-caret {
    width: 1.25rem;
    padding: 0;
    font-size: 0.6875rem;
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
.inline-field {
    display: inline-flex;
    align-items: center;
    gap: 0.3125rem;
    color: var(--muted);
    font-size: 0.6875rem;
}
.inline-field.dimmed {
    opacity: 0.45;
}
.tb-select {
    height: 1.625rem;
    background: #0f172a;
    border: 1px solid var(--border);
    border-radius: 0.25rem;
    padding: 0 0.375rem;
    cursor: pointer;
}
.tb-select:disabled {
    cursor: not-allowed;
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
        box-shadow: 0 0 0 0.3125rem rgba(56, 189, 248, 0.22);
        border-color: var(--accent);
    }
    100% {
        box-shadow: 0 0 0 0 rgba(56, 189, 248, 0);
        border-color: var(--border);
    }
}
.sim-pop-btn {
    gap: 0.3125rem;
    padding: 0 0.4375rem;
}
.sim-pop-key {
    font-size: 0.6875rem;
    color: var(--muted);
}
.sim-pop-val {
    font-family: 'JetBrains Mono', monospace;
    font-size: 0.6875rem;
    font-weight: 600;
    color: var(--text);
}
.sim-pop-caret {
    font-size: 0.625rem;
    color: var(--muted);
}
.sim-pop-btn.pulse-ring,
.split-pair.pulse-ring {
    border-radius: 0.3125rem;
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
    font-size: 0.625rem;
    padding: 1px 0.25rem;
    border-radius: 0.1875rem;
    line-height: 1;
}
.engine-btn {
    gap: 0.25rem;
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

@media (max-width: 768px) {
    .rgroup-lbl {
        font-size: 0.59375rem;
        letter-spacing: 0.3px;
    }
    .ribbon-strip {
        padding: 0 0.5rem;
    }
}

@media (max-width: 640px) {
    .strip-wrap {
        height: 2.375rem;
    }
}</style>
