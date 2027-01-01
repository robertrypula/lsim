<script setup>
import { ref, computed } from 'vue';
import { DEFAULT_TIMING, clampDelayNs } from '../core/engine.js';

const props = defineProps({
    openPopover: { type: String, default: null },
    popoverPos: { type: Object, required: true },
    ui: { type: Object, required: true },
});

const emit = defineEmits([
    'setXrayMaxDepth',
    'toggleXrayAutoLod',
    'setModuleLabelPos',
    'setModuleLabelPlacement',
    'setModuleLabelSize',
    'setCompLabelSide',
    'setCompLabelSize',
    'setSimTimingMode',
    'setGlobalDelay',
    'applyTimingPreset',
]);

const TIMING_PRESETS = [
    {
        id: 'dtl',
        label: 'DTL Typical',
        title: 'Realistic discrete BC337 + 4.7k pull-up (NPN 20/80 ns, Diode 5/15 ns)',
        npnDelayHL: 20,
        npnDelayLH: 80,
        diodeDelayHL: 5,
        diodeDelayLH: 15,
    },
    {
        id: 'sym',
        label: 'Symmetric',
        title: 'Equal 10 ns rise and fall delays for both NPN and Diode',
        npnDelayHL: 10,
        npnDelayLH: 10,
        diodeDelayHL: 10,
        diodeDelayLH: 10,
    },
    {
        id: 'slow-rise',
        label: 'Slow Rise',
        title: 'Heavy RC pull-up skew (NPN 10/120 ns, Diode 5/30 ns)',
        npnDelayHL: 10,
        npnDelayLH: 120,
        diodeDelayHL: 5,
        diodeDelayLH: 30,
    },
];

const isTimedMode = computed(() => props.ui.simTimingMode === 'timed');

const hasCustomDelays = computed(() =>
    props.ui.npnDelayHL !== DEFAULT_TIMING.npnDelayHL ||
    props.ui.npnDelayLH !== DEFAULT_TIMING.npnDelayLH ||
    props.ui.diodeDelayHL !== DEFAULT_TIMING.diodeDelayHL ||
    props.ui.diodeDelayLH !== DEFAULT_TIMING.diodeDelayLH
);

function delayStepSize(cur, dir) {
    if (dir > 0) {
        if (cur < 10) return 1;
        if (cur < 100) return 5;
        if (cur < 500) return 25;
        return 100;
    }
    if (cur <= 10) return 1;
    if (cur <= 100) return 5;
    if (cur <= 500) return 25;
    return 100;
}

function stepDelay(key, dir) {
    const cur = Number(props.ui[key]) || 0;
    const step = delayStepSize(cur, dir);
    emit('setGlobalDelay', { key, value: clampDelayNs(cur + dir * step, cur) });
}

function commitDelayInput(key, raw) {
    const n = Number(raw);
    if (!Number.isFinite(n)) return;
    emit('setGlobalDelay', { key, value: clampDelayNs(n, DEFAULT_TIMING[key]) });
}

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

const popoverElRef = ref(null);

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

function containsTarget(target) {
    return !!popoverElRef.value?.contains(target);
}

defineExpose({ containsTarget });
</script>

<template>
    <Teleport to="body">
        <div
            v-if="openPopover === 'timing'"
            ref="popoverElRef"
            class="label-popover"
            :style="{ top: `${popoverPos.top}px`, left: `${popoverPos.left}px`, width: '264px' }"
        >
            <div class="pop-head">
                <span class="pop-title">Propagation Delays (ns)</span>
                <button
                    v-if="hasCustomDelays"
                    class="pop-reset"
                    :disabled="!isTimedMode"
                    @click="emit('applyTimingPreset', TIMING_PRESETS[0])"
                >
                    Reset
                </button>
            </div>

            <div v-if="!isTimedMode" class="pop-mode-banner">
                <span>Currently in Fast (Δ) mode.</span>
                <button class="pop-reset" @click="emit('setSimTimingMode', 'timed')">Enable Timed</button>
            </div>

            <div class="pop-section" :class="{ 'is-disabled': !isTimedMode }">
                <span class="pop-lbl">NPN Inverter</span>
                <div class="delay-row">
                    <span class="delay-dir">HIGH -&gt; LOW</span>
                    <div class="pop-stepper compact">
                        <button class="pop-step-btn" :disabled="!isTimedMode || ui.npnDelayHL <= 0" @click="stepDelay('npnDelayHL', -1)">−</button>
                        <input
                            class="pop-num-input"
                            type="number"
                            min="0"
                            max="10000"
                            :disabled="!isTimedMode"
                            :value="ui.npnDelayHL"
                            @change="commitDelayInput('npnDelayHL', $event.target.value)"
                        />
                        <button class="pop-step-btn" :disabled="!isTimedMode || ui.npnDelayHL >= 10000" @click="stepDelay('npnDelayHL', 1)">+</button>
                    </div>
                </div>
                <div class="delay-row">
                    <span class="delay-dir">LOW -&gt; HIGH</span>
                    <div class="pop-stepper compact">
                        <button class="pop-step-btn" :disabled="!isTimedMode || ui.npnDelayLH <= 0" @click="stepDelay('npnDelayLH', -1)">−</button>
                        <input
                            class="pop-num-input"
                            type="number"
                            min="0"
                            max="10000"
                            :disabled="!isTimedMode"
                            :value="ui.npnDelayLH"
                            @change="commitDelayInput('npnDelayLH', $event.target.value)"
                        />
                        <button class="pop-step-btn" :disabled="!isTimedMode || ui.npnDelayLH >= 10000" @click="stepDelay('npnDelayLH', 1)">+</button>
                    </div>
                </div>
            </div>

            <div class="pop-section" :class="{ 'is-disabled': !isTimedMode }">
                <span class="pop-lbl">Diode</span>
                <div class="delay-row">
                    <span class="delay-dir">HIGH -&gt; LOW</span>
                    <div class="pop-stepper compact">
                        <button class="pop-step-btn" :disabled="!isTimedMode || ui.diodeDelayHL <= 0" @click="stepDelay('diodeDelayHL', -1)">−</button>
                        <input
                            class="pop-num-input"
                            type="number"
                            min="0"
                            max="10000"
                            :disabled="!isTimedMode"
                            :value="ui.diodeDelayHL"
                            @change="commitDelayInput('diodeDelayHL', $event.target.value)"
                        />
                        <button class="pop-step-btn" :disabled="!isTimedMode || ui.diodeDelayHL >= 10000" @click="stepDelay('diodeDelayHL', 1)">+</button>
                    </div>
                </div>
                <div class="delay-row">
                    <span class="delay-dir">LOW -&gt; HIGH</span>
                    <div class="pop-stepper compact">
                        <button class="pop-step-btn" :disabled="!isTimedMode || ui.diodeDelayLH <= 0" @click="stepDelay('diodeDelayLH', -1)">−</button>
                        <input
                            class="pop-num-input"
                            type="number"
                            min="0"
                            max="10000"
                            :disabled="!isTimedMode"
                            :value="ui.diodeDelayLH"
                            @change="commitDelayInput('diodeDelayLH', $event.target.value)"
                        />
                        <button class="pop-step-btn" :disabled="!isTimedMode || ui.diodeDelayLH >= 10000" @click="stepDelay('diodeDelayLH', 1)">+</button>
                    </div>
                </div>
            </div>

            <div class="pop-section" :class="{ 'is-disabled': !isTimedMode }">
                <span class="pop-lbl">Presets</span>
                <div class="pop-tri">
                    <button
                        v-for="p in TIMING_PRESETS"
                        :key="p.id"
                        class="btn"
                        :disabled="!isTimedMode"
                        :class="{
                            active:
                                ui.npnDelayHL === p.npnDelayHL &&
                                ui.npnDelayLH === p.npnDelayLH &&
                                ui.diodeDelayHL === p.diodeDelayHL &&
                                ui.diodeDelayLH === p.diodeDelayLH,
                        }"
                        :title="p.title"
                        @click="emit('applyTimingPreset', p)"
                    >
                        {{ p.label }}
                    </button>
                </div>
                <span class="pop-note">
                    Per-component overrides available in the Inspector for any Diode or NPN Inverter.
                </span>
            </div>
        </div>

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
</template>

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
.pop-reset:hover:not(:disabled) {
    text-decoration: underline;
}
.pop-reset:disabled {
    opacity: 0.4;
    cursor: not-allowed;
}
.pop-section {
    display: flex;
    flex-direction: column;
    gap: 5px;
    transition: opacity 0.14s ease;
}
.pop-section.is-disabled {
    opacity: 0.45;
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
.pop-mode-banner {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 5px 7px;
    border-radius: 5px;
    background: rgba(56, 189, 248, 0.08);
    border: 1px solid rgba(56, 189, 248, 0.25);
    font-size: 11px;
    color: var(--muted);
}
.delay-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
}
.delay-dir {
    font-family: 'JetBrains Mono', monospace;
    font-size: 10.5px;
    color: #cbd5e1;
    white-space: nowrap;
}
.pop-stepper.compact {
    width: 124px;
    height: 24px;
    flex-shrink: 0;
}
.pop-stepper.compact .pop-step-btn {
    width: 24px;
    font-size: 13px;
}
.pop-num-input {
    flex: 1;
    min-width: 0;
    width: 100%;
    height: 100%;
    background: transparent;
    border: none;
    outline: none;
    color: var(--text);
    text-align: center;
    font-family: 'JetBrains Mono', monospace;
    font-size: 11px;
    padding: 0 2px;
    -moz-appearance: textfield;
}
.pop-num-input:disabled {
    color: var(--muted);
    cursor: not-allowed;
}
.pop-num-input::-webkit-inner-spin-button,
.pop-num-input::-webkit-outer-spin-button {
    -webkit-appearance: none;
    margin: 0;
}
.pop-tri {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 3px;
}
.pop-tri .btn {
    height: 24px;
    padding: 0 4px;
    font-size: 10.5px;
}
</style>
