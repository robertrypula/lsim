<script setup>
import { ref, computed, watch } from 'vue';
import { DEFAULT_TIMING, clampDelayNs } from '../core/engine.js';
import {
    FREQ_UNITS,
    DELTA_SPEED_UNITS,
    TIMED_SPEED_UNITS,
    decomposeUnitValue,
    formatCleanNumber,
    formatDurationNs,
    formatRealSeconds,
    snapLogValue,
} from './sim-format.js';

const props = defineProps({
    openPopover: { type: String, default: null },
    popoverPos: { type: Object, required: true },
    ui: { type: Object, required: true },
    hasClock: { type: Boolean, default: false },
});

const emit = defineEmits([
    'setXrayMaxDepth',
    'toggleXrayAutoLod',
    'setModuleLabelPos',
    'setModuleLabelPlacement',
    'setModuleLabelSize',
    'setCompLabelSide',
    'setCompLabelSize',
    'setClockHz',
    'setTimedClockHz',
    'setSimRate',
    'setTimedSpeed',
    'setSimTimingMode',
    'setGlobalDelay',
    'applyTimingPreset',
]);

const FAST_CLOCK_CHIPS = [
    { value: 0.1, label: '0.1 Hz' },
    { value: 1, label: '1 Hz' },
    { value: 2, label: '2 Hz' },
    { value: 10, label: '10 Hz' },
    { value: 1000, label: '1 kHz' },
    { value: 100000, label: '100 kHz' },
];

const TIMED_CLOCK_CHIPS = [
    { value: 1, label: '1 Hz' },
    { value: 32768, label: '32.768 kHz' },
    { value: 100000, label: '100 kHz' },
    { value: 1000000, label: '1 MHz' },
    { value: 5000000, label: '5 MHz' },
    { value: 10000000, label: '10 MHz' },
];

const FAST_SPEED_CHIPS = [
    { value: 0.5, label: '0.5 Δ/s' },
    { value: 2, label: '2 Δ/s' },
    { value: 15, label: '15 Δ/s' },
    { value: 60, label: '60 Δ/s' },
    { value: 1000, label: '1k Δ/s' },
    { value: 100000, label: '100k Δ/s' },
];

const TIMED_SPEED_CHIPS = [
    { value: 10, label: '10 ns/s' },
    { value: 100, label: '100 ns/s' },
    { value: 250, label: '250 ns/s' },
    { value: 1000, label: '1 us/s' },
    { value: 1000000, label: '1 ms/s' },
    { value: 1000000000, label: '1 s/s (1:1)' },
];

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

// --- Clock & Speed Popover State ---
const activeClockHz = computed(() =>
    isTimedMode.value ? props.ui.timedClockHz : props.ui.clockHz
);
const clockMode = computed(() => {
    const hz = activeClockHz.value;
    if (hz === 0) return 'manual';
    if (hz < 0) return 'max';
    return 'custom';
});

const clockInputRef = ref(null);
const speedInputRef = ref(null);
const clockInputVal = ref(2);
const clockInputUnit = ref('Hz');
const lastCustomFastClock = ref(2);
const lastCustomTimedClock = ref(1000000);

const speedInputVal = ref(100);
const speedInputUnit = ref('kΔ/s');
const lastCustomFastSpeed = ref(100000);
const lastCustomTimedSpeed = ref(250);

const isClockAuto = computed(() => clockMode.value === 'custom');

const isSpeedMax = computed(() =>
    isTimedMode.value ? props.ui.timedSpeed <= 0 : props.ui.simRate >= 5000000
);

function syncClockInputsFromUi() {
    const hz = activeClockHz.value;
    if (hz > 0) {
        if (isTimedMode.value) lastCustomTimedClock.value = hz;
        else lastCustomFastClock.value = hz;
        const d = decomposeUnitValue(hz, FREQ_UNITS);
        clockInputVal.value = d.value;
        clockInputUnit.value = d.unit;
    } else {
        const fallback = isTimedMode.value ? lastCustomTimedClock.value : lastCustomFastClock.value;
        const d = decomposeUnitValue(fallback, FREQ_UNITS);
        clockInputVal.value = d.value;
        clockInputUnit.value = d.unit;
    }
}

function syncSpeedInputsFromUi() {
    if (isTimedMode.value) {
        const ts = props.ui.timedSpeed;
        const val = ts > 0 ? ts : lastCustomTimedSpeed.value;
        if (ts > 0) lastCustomTimedSpeed.value = ts;
        const d = decomposeUnitValue(val, TIMED_SPEED_UNITS);
        speedInputVal.value = d.value;
        speedInputUnit.value = d.unit;
    } else {
        const r = props.ui.simRate;
        const val = r < 5000000 ? r : lastCustomFastSpeed.value;
        if (r < 5000000) lastCustomFastSpeed.value = r;
        const d = decomposeUnitValue(val, DELTA_SPEED_UNITS);
        speedInputVal.value = d.value;
        speedInputUnit.value = d.unit;
    }
}

watch(
    [() => props.openPopover, () => props.ui.simTimingMode, () => props.ui.clockHz, () => props.ui.timedClockHz],
    () => {
        if (clockInputRef.value && document.activeElement === clockInputRef.value) return;
        syncClockInputsFromUi();
    },
    { immediate: true }
);

watch(
    [() => props.openPopover, () => props.ui.simTimingMode, () => props.ui.simRate, () => props.ui.timedSpeed],
    () => {
        if (speedInputRef.value && document.activeElement === speedInputRef.value) return;
        syncSpeedInputsFromUi();
    },
    { immediate: true }
);

function emitClockValue(hz) {
    if (isTimedMode.value) emit('setTimedClockHz', hz);
    else emit('setClockHz', hz);
}

function setClockModeBtn(mode) {
    if (mode === 'manual') {
        emitClockValue(0);
    } else if (mode === 'max') {
        emitClockValue(-1);
    } else {
        const fallback = isTimedMode.value ? lastCustomTimedClock.value : lastCustomFastClock.value;
        emitClockValue(fallback > 0 ? fallback : (isTimedMode.value ? 1000000 : 2));
    }
}

function commitClockInput() {
    const num = Number(clockInputVal.value);
    if (!Number.isFinite(num) || num <= 0) {
        syncClockInputsFromUi();
        return;
    }
    const unitObj = FREQ_UNITS.find((u) => u.id === clockInputUnit.value) || FREQ_UNITS[0];
    emitClockValue(num * unitObj.mult);
}

const clockLogMin = computed(() => (isTimedMode.value ? -1 : -1.3)); // 0.1 Hz or 0.05 Hz
const clockLogMax = computed(() => (isTimedMode.value ? 7.7 : 5));    // 50 MHz or 100 kHz
const clockLogVal = computed(() => {
    const hz = activeClockHz.value > 0
        ? activeClockHz.value
        : (isTimedMode.value ? lastCustomTimedClock.value : lastCustomFastClock.value);
    const clamped = Math.max(Math.pow(10, clockLogMin.value), Math.min(Math.pow(10, clockLogMax.value), hz));
    return Math.log10(clamped);
});

function onClockSliderInput(raw) {
    emitClockValue(snapLogValue(raw));
}

function emitSpeedValue(val) {
    if (isTimedMode.value) emit('setTimedSpeed', val);
    else emit('setSimRate', val);
}

function toggleSpeedMax(enableMax) {
    if (enableMax) {
        emitSpeedValue(isTimedMode.value ? -1 : 5000000);
    } else {
        emitSpeedValue(isTimedMode.value ? lastCustomTimedSpeed.value : lastCustomFastSpeed.value);
    }
}

function commitSpeedInput() {
    const num = Number(speedInputVal.value);
    if (!Number.isFinite(num) || num <= 0) {
        syncSpeedInputsFromUi();
        return;
    }
    const units = isTimedMode.value ? TIMED_SPEED_UNITS : DELTA_SPEED_UNITS;
    const unitObj = units.find((u) => u.id === speedInputUnit.value) || units[0];
    emitSpeedValue(num * unitObj.mult);
}

const speedLogMin = computed(() => (isTimedMode.value ? 0 : -1));  // 1 ns/s or 0.1 Δ/s
const speedLogMax = computed(() => (isTimedMode.value ? 9 : 6));   // 1 s/s or 1M Δ/s
const speedLogVal = computed(() => {
    const cur = isTimedMode.value
        ? (props.ui.timedSpeed > 0 ? props.ui.timedSpeed : lastCustomTimedSpeed.value)
        : (props.ui.simRate < 5000000 ? props.ui.simRate : lastCustomFastSpeed.value);
    const clamped = Math.max(Math.pow(10, speedLogMin.value), Math.min(Math.pow(10, speedLogMax.value), cur));
    return Math.log10(clamped);
});

function onSpeedSliderInput(raw) {
    emitSpeedValue(snapLogValue(raw));
}

// Live Timed-mode visual readout & sync helper
const timedClockTelemetry = computed(() => {
    if (!isTimedMode.value) return null;
    const hz = props.ui.timedClockHz;
    if (hz <= 0) return null;
    const halfPeriodNs = 5e8 / hz;
    const maxNpnDelay = Math.max(Number(props.ui.npnDelayHL) || 0, Number(props.ui.npnDelayLH) || 0);
    const cutoffWarn = maxNpnDelay > 0 && halfPeriodNs < maxNpnDelay;

    const ts = props.ui.timedSpeed;
    let visualText = 'MAX (CPU-limited)';
    if (ts > 0) {
        const visualHz = (hz * ts) / 1e9;
        const edgeSec = halfPeriodNs / ts;
        if (visualHz >= 60) {
            visualText = `~${formatCleanNumber(visualHz, 0)} Hz (fast blur)`;
        } else if (visualHz >= 0.01) {
            visualText = `${formatCleanNumber(visualHz, 2)} Hz (1 edge / ${formatRealSeconds(edgeSec)})`;
        } else {
            visualText = `1 edge / ${formatRealSeconds(edgeSec)}`;
        }
    }
    return {
        halfPeriodNs,
        halfPeriodLabel: formatDurationNs(halfPeriodNs),
        visualText,
        cutoffWarn,
        maxNpnDelay,
    };
});

function syncSpeedToClock() {
    const hz = props.ui.timedClockHz;
    if (hz <= 0) return;
    // Set playback speed to 1 half-period per real second (0.5 Hz visual / 1 edge per second)
    const targetNsPerSec = Math.max(0.1, Math.min(1e10, 5e8 / hz));
    emit('setTimedSpeed', Number(targetNsPerSec.toPrecision(4)));
}

defineExpose({ containsTarget });
</script>

<template>
    <Teleport to="body">
        <div
            v-if="openPopover === 'clock'"
            ref="popoverElRef"
            class="label-popover"
            :style="{ top: `${popoverPos.top}px`, left: `${popoverPos.left}px`, width: '274px' }"
        >
            <div class="pop-head">
                <span class="pop-title">{{ isTimedMode ? 'Simulated Clock' : 'Clock Frequency' }}</span>
                <span class="pop-mode-tag" :class="{ timed: isTimedMode }">
                    {{ isTimedMode ? 'Timed (ns)' : 'Fast (Δ)' }}
                </span>
            </div>

            <div class="pop-tri">
                <button
                    class="btn"
                    :class="{ active: clockMode === 'manual' }"
                    title="Auto-clock OFF - step edges by hand via the Step button"
                    @click="setClockModeBtn('manual')"
                >
                    Manual
                </button>
                <button
                    class="btn"
                    :class="{ active: clockMode === 'custom' }"
                    title="Auto-run clock at the set frequency below"
                    @click="setClockModeBtn('custom')"
                >
                    Auto
                </button>
                <button
                    class="btn"
                    :class="{ active: clockMode === 'max' }"
                    :title="isTimedMode ? 'Settle each half-edge then toggle as fast as CPU permits' : 'Uncapped clock frequency'"
                    @click="setClockModeBtn('max')"
                >
                    MAX
                </button>
            </div>

            <div class="pop-section" :class="{ 'is-disabled': !isClockAuto }">
                <div class="unit-input-row">
                    <input
                        ref="clockInputRef"
                        v-model.number="clockInputVal"
                        class="pop-free-input"
                        type="number"
                        inputmode="decimal"
                        step="any"
                        min="0.001"
                        :disabled="!isClockAuto"
                        aria-label="Clock frequency value"
                        @change="commitClockInput"
                        @keyup.enter="commitClockInput"
                    />
                    <select
                        v-model="clockInputUnit"
                        class="pop-unit-select"
                        :disabled="!isClockAuto"
                        aria-label="Clock frequency unit"
                        @change="commitClockInput"
                    >
                        <option v-for="u in FREQ_UNITS" :key="u.id" :value="u.id">{{ u.id }}</option>
                    </select>
                </div>

                <div class="slider-row">
                    <input
                        class="pop-slider"
                        type="range"
                        :min="clockLogMin"
                        :max="clockLogMax"
                        step="0.02"
                        :disabled="!isClockAuto"
                        :value="clockLogVal"
                        @input="onClockSliderInput($event.target.value)"
                    />
                    <div class="slider-ticks">
                        <span>{{ isTimedMode ? '0.1 Hz' : '0.05 Hz' }}</span>
                        <span>{{ isTimedMode ? '100 kHz' : '1 kHz' }}</span>
                        <span>{{ isTimedMode ? '50 MHz' : '100 kHz' }}</span>
                    </div>
                </div>
            </div>

            <div class="pop-section" :class="{ 'is-disabled': !isClockAuto }">
                <span class="pop-lbl">Presets</span>
                <div class="pop-tri">
                    <button
                        v-for="c in (isTimedMode ? TIMED_CLOCK_CHIPS : FAST_CLOCK_CHIPS)"
                        :key="c.value"
                        class="btn"
                        :disabled="!isClockAuto"
                        :class="{ active: isClockAuto && Math.abs(activeClockHz - c.value) < c.value * 0.001 }"
                        @click="emitClockValue(c.value)"
                    >
                        {{ c.label }}
                    </button>
                </div>
            </div>

            <div v-if="timedClockTelemetry" class="pop-telemetry">
                <div class="tele-row">
                    <span>Half-period</span>
                    <strong>{{ timedClockTelemetry.halfPeriodLabel }}</strong>
                </div>
                <div class="tele-row">
                    <span>On-screen</span>
                    <strong>{{ timedClockTelemetry.visualText }}</strong>
                </div>
                <div v-if="timedClockTelemetry.cutoffWarn" class="tele-warn">
                    Half-period {{ timedClockTelemetry.halfPeriodLabel }} &lt; NPN {{ timedClockTelemetry.maxNpnDelay }} ns - pulses may drop.
                </div>
                <button
                    class="btn sync-helper-btn"
                    title="Set Timed playback speed so this clock toggles once per real second on screen"
                    @click="syncSpeedToClock"
                >
                    Sync speed to clock (1 edge/s)
                </button>
            </div>
        </div>

        <div
            v-else-if="openPopover === 'speed'"
            ref="popoverElRef"
            class="label-popover"
            :style="{ top: `${popoverPos.top}px`, left: `${popoverPos.left}px`, width: '274px' }"
        >
            <div class="pop-head">
                <span class="pop-title">{{ isTimedMode ? 'Playback Speed' : 'Propagation Speed' }}</span>
                <span class="pop-mode-tag" :class="{ timed: isTimedMode }">
                    {{ isTimedMode ? 'Timed (ns)' : 'Fast (Δ)' }}
                </span>
            </div>

            <div class="pop-duo">
                <button
                    class="btn"
                    :class="{ active: !isSpeedMax }"
                    @click="toggleSpeedMax(false)"
                >
                    Custom
                </button>
                <button
                    class="btn"
                    :class="{ active: isSpeedMax }"
                    :title="isTimedMode ? 'Instant event jumping (max CPU speed)' : 'Uncapped delta steps per second'"
                    @click="toggleSpeedMax(true)"
                >
                    MAX
                </button>
            </div>

            <div class="pop-section" :class="{ 'is-disabled': isSpeedMax }">
                <div class="unit-input-row">
                    <input
                        ref="speedInputRef"
                        v-model.number="speedInputVal"
                        class="pop-free-input"
                        type="number"
                        inputmode="decimal"
                        step="any"
                        min="0.05"
                        :disabled="isSpeedMax"
                        aria-label="Simulation speed value"
                        @change="commitSpeedInput"
                        @keyup.enter="commitSpeedInput"
                    />
                    <select
                        v-model="speedInputUnit"
                        class="pop-unit-select"
                        :disabled="isSpeedMax"
                        aria-label="Simulation speed unit"
                        @change="commitSpeedInput"
                    >
                        <option
                            v-for="u in (isTimedMode ? TIMED_SPEED_UNITS : DELTA_SPEED_UNITS)"
                            :key="u.id"
                            :value="u.id"
                        >
                            {{ u.id }}
                        </option>
                    </select>
                </div>

                <div class="slider-row">
                    <input
                        class="pop-slider"
                        type="range"
                        :min="speedLogMin"
                        :max="speedLogMax"
                        step="0.02"
                        :disabled="isSpeedMax"
                        :value="speedLogVal"
                        @input="onSpeedSliderInput($event.target.value)"
                    />
                    <div class="slider-ticks">
                        <span>{{ isTimedMode ? '1 ns/s' : '0.1 Δ/s' }}</span>
                        <span>{{ isTimedMode ? '10 us/s' : '1k Δ/s' }}</span>
                        <span>{{ isTimedMode ? '1 s/s (1:1)' : '1M Δ/s' }}</span>
                    </div>
                </div>
            </div>

            <div class="pop-section" :class="{ 'is-disabled': isSpeedMax }">
                <span class="pop-lbl">Presets</span>
                <div class="pop-tri">
                    <button
                        v-for="p in (isTimedMode ? TIMED_SPEED_CHIPS : FAST_SPEED_CHIPS)"
                        :key="p.value"
                        class="btn"
                        :disabled="isSpeedMax"
                        :class="{
                            active: !isSpeedMax && (isTimedMode
                                ? Math.abs(ui.timedSpeed - p.value) < p.value * 0.001
                                : Math.abs(ui.simRate - p.value) < p.value * 0.001),
                        }"
                        @click="emitSpeedValue(p.value)"
                    >
                        {{ p.label }}
                    </button>
                </div>
            </div>

            <div v-if="isTimedMode && hasClock && timedClockTelemetry" class="pop-telemetry">
                <div class="tele-row">
                    <span>Clock on-screen</span>
                    <strong>{{ timedClockTelemetry.visualText }}</strong>
                </div>
                <button
                    class="btn sync-helper-btn"
                    title="Set Timed playback speed so the active clock toggles once per real second on screen"
                    @click="syncSpeedToClock"
                >
                    Sync speed to clock (1 edge/s)
                </button>
            </div>
        </div>

        <div
            v-else-if="openPopover === 'timing'"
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
            v-else-if="openPopover === 'xrayModules'"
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
            v-else-if="openPopover === 'modLabels'"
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
            v-else-if="openPopover === 'compLabels'"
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
.pop-mode-tag {
    font-family: 'JetBrains Mono', monospace;
    font-size: 9.5px;
    font-weight: 700;
    padding: 1px 5px;
    border-radius: 4px;
    background: rgba(148, 163, 184, 0.14);
    border: 1px solid rgba(148, 163, 184, 0.32);
    color: var(--muted);
}
.pop-mode-tag.timed {
    background: rgba(168, 85, 247, 0.18);
    border-color: rgba(192, 132, 252, 0.5);
    color: #e9d5ff;
}
.unit-input-row {
    display: flex;
    align-items: stretch;
    gap: 4px;
}
.pop-free-input {
    flex: 1;
    min-width: 0;
    height: 26px;
    background: #162032;
    border: 1px solid var(--border);
    border-radius: 5px;
    color: var(--text);
    font-family: 'JetBrains Mono', monospace;
    font-size: 12px;
    padding: 0 7px;
    outline: none;
}
.pop-free-input:focus {
    border-color: var(--accent);
}
.pop-unit-select {
    width: 68px;
    height: 26px;
    background: #1e293b;
    border: 1px solid var(--border);
    border-radius: 5px;
    color: var(--text);
    font-family: 'JetBrains Mono', monospace;
    font-size: 11px;
    padding: 0 4px;
    cursor: pointer;
    outline: none;
}
.pop-unit-select:focus {
    border-color: var(--accent);
}
.slider-row {
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin-top: 2px;
}
.pop-free-input:disabled,
.pop-unit-select:disabled {
    color: var(--muted);
    cursor: not-allowed;
}
.pop-slider {
    width: 100%;
    height: 18px;
    margin: 0;
    accent-color: var(--accent);
    cursor: pointer;
}
.pop-slider:disabled {
    cursor: not-allowed;
}
.slider-ticks {
    display: flex;
    justify-content: space-between;
    font-family: 'JetBrains Mono', monospace;
    font-size: 9.5px;
    color: var(--muted);
}
.pop-telemetry {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 6px 8px;
    border-radius: 6px;
    background: rgba(30, 41, 59, 0.72);
    border: 1px solid rgba(71, 85, 105, 0.65);
}
.tele-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    font-size: 10.5px;
    color: var(--muted);
}
.tele-row strong {
    font-family: 'JetBrains Mono', monospace;
    font-size: 10.5px;
    color: #e2e8f0;
    font-weight: 600;
}
.tele-warn {
    font-size: 10px;
    line-height: 1.3;
    color: #fde68a;
    background: rgba(245, 158, 11, 0.14);
    border: 1px solid rgba(245, 158, 11, 0.4);
    border-radius: 4px;
    padding: 3px 6px;
}
.sync-helper-btn {
    width: 100%;
    height: 24px;
    margin-top: 2px;
    font-size: 10.5px;
    background: rgba(56, 189, 248, 0.12);
    border-color: rgba(56, 189, 248, 0.4);
    color: #bae6fd;
}
.sync-helper-btn:hover {
    background: rgba(56, 189, 248, 0.22);
    border-color: #7dd3fc;
    color: #f0f9ff;
}
</style>
