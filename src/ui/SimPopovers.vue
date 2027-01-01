<script setup>
import { ref, computed, watch } from 'vue';
import { DEFAULT_TIMING, clampDelayNs } from '../core/engine.js';
import {
    FREQ_UNITS,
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
    'setClockHz',
    'setTimedClockHz',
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

const popoverElRef = ref(null);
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

// --- Clock & Timed Playback Speed Popover State ---
const activeClockHz = computed(() =>
    isTimedMode.value ? props.ui.timedClockHz : props.ui.clockHz
);
const isClockMax = computed(() => activeClockHz.value < 0);
const isSpeedMax = computed(() => props.ui.timedSpeed <= 0);

const clockInputRef = ref(null);
const speedInputRef = ref(null);
const clockInputVal = ref(2);
const clockInputUnit = ref('Hz');
const lastFixedFastClock = ref(2);
const lastFixedTimedClock = ref(1000000);

const speedInputVal = ref(250);
const speedInputUnit = ref('ns/s');
const lastFixedTimedSpeed = ref(250);

function syncClockInputsFromUi() {
    const hz = activeClockHz.value;
    if (hz > 0) {
        if (isTimedMode.value) lastFixedTimedClock.value = hz;
        else lastFixedFastClock.value = hz;
        const d = decomposeUnitValue(hz, FREQ_UNITS);
        clockInputVal.value = d.value;
        clockInputUnit.value = d.unit;
    } else {
        const fallback = isTimedMode.value ? lastFixedTimedClock.value : lastFixedFastClock.value;
        const d = decomposeUnitValue(fallback, FREQ_UNITS);
        clockInputVal.value = d.value;
        clockInputUnit.value = d.unit;
    }
}

function syncSpeedInputsFromUi() {
    const ts = props.ui.timedSpeed;
    const val = ts > 0 ? ts : lastFixedTimedSpeed.value;
    if (ts > 0) lastFixedTimedSpeed.value = ts;
    const d = decomposeUnitValue(val, TIMED_SPEED_UNITS);
    speedInputVal.value = d.value;
    speedInputUnit.value = d.unit;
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
    [() => props.openPopover, () => props.ui.simTimingMode, () => props.ui.timedSpeed],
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

function toggleClockMax(enableMax) {
    if (enableMax) {
        emitClockValue(-1);
    } else {
        const fallback = isTimedMode.value ? lastFixedTimedClock.value : lastFixedFastClock.value;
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
        : (isTimedMode.value ? lastFixedTimedClock.value : lastFixedFastClock.value);
    const clamped = Math.max(Math.pow(10, clockLogMin.value), Math.min(Math.pow(10, clockLogMax.value), hz));
    return Math.log10(clamped);
});

function onClockSliderInput(raw) {
    emitClockValue(snapLogValue(raw));
}

function toggleSpeedMax(enableMax) {
    emit('setTimedSpeed', enableMax ? -1 : lastFixedTimedSpeed.value);
}

function commitSpeedInput() {
    const num = Number(speedInputVal.value);
    if (!Number.isFinite(num) || num <= 0) {
        syncSpeedInputsFromUi();
        return;
    }
    const unitObj = TIMED_SPEED_UNITS.find((u) => u.id === speedInputUnit.value) || TIMED_SPEED_UNITS[0];
    emit('setTimedSpeed', num * unitObj.mult);
}

const speedLogMin = 0; // 1 ns/s
const speedLogMax = 9; // 1 s/s (1:1 real-time)
const speedLogVal = computed(() => {
    const cur = props.ui.timedSpeed > 0 ? props.ui.timedSpeed : lastFixedTimedSpeed.value;
    const clamped = Math.max(1, Math.min(1e9, cur));
    return Math.log10(clamped);
});

function onSpeedSliderInput(raw) {
    emit('setTimedSpeed', snapLogValue(raw));
}

// Passive Timed-mode telemetry (half-period, on-screen visual rate, and DTL cutoff warning)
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

function containsTarget(target) {
    return !!popoverElRef.value?.contains(target);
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

            <div class="pop-duo">
                <button
                    class="btn"
                    :class="{ active: !isClockMax }"
                    title="Run clock at the set frequency below"
                    @click="toggleClockMax(false)"
                >
                    Fixed
                </button>
                <button
                    class="btn"
                    :class="{ active: isClockMax }"
                    :title="isTimedMode ? 'Settle each half-edge then toggle as fast as CPU permits' : 'Uncapped clock frequency'"
                    @click="toggleClockMax(true)"
                >
                    MAX
                </button>
            </div>

            <div class="pop-section" :class="{ 'is-disabled': isClockMax }">
                <div class="unit-input-row">
                    <input
                        ref="clockInputRef"
                        v-model.number="clockInputVal"
                        class="pop-free-input"
                        type="number"
                        inputmode="decimal"
                        step="any"
                        min="0.001"
                        :disabled="isClockMax"
                        aria-label="Clock frequency value"
                        @change="commitClockInput"
                        @keyup.enter="commitClockInput"
                    />
                    <select
                        v-model="clockInputUnit"
                        class="pop-unit-select"
                        :disabled="isClockMax"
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
                        :disabled="isClockMax"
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

            <div class="pop-section" :class="{ 'is-disabled': isClockMax }">
                <span class="pop-lbl">Presets</span>
                <div class="pop-tri">
                    <button
                        v-for="c in (isTimedMode ? TIMED_CLOCK_CHIPS : FAST_CLOCK_CHIPS)"
                        :key="c.value"
                        class="btn"
                        :disabled="isClockMax"
                        :class="{ active: !isClockMax && Math.abs(activeClockHz - c.value) < c.value * 0.001 }"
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
            </div>
        </div>

        <div
            v-else-if="openPopover === 'speed' && isTimedMode"
            ref="popoverElRef"
            class="label-popover"
            :style="{ top: `${popoverPos.top}px`, left: `${popoverPos.left}px`, width: '274px' }"
        >
            <div class="pop-head">
                <span class="pop-title">Playback Speed</span>
                <span class="pop-mode-tag timed">Timed (ns)</span>
            </div>

            <div class="pop-duo">
                <button
                    class="btn"
                    :class="{ active: !isSpeedMax }"
                    title="Advance simulated time smoothly at the set rate below"
                    @click="toggleSpeedMax(false)"
                >
                    Fixed
                </button>
                <button
                    class="btn"
                    :class="{ active: isSpeedMax }"
                    title="Instant event jumping (max CPU speed)"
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
                        min="0.1"
                        :disabled="isSpeedMax"
                        aria-label="Timed playback speed value"
                        @change="commitSpeedInput"
                        @keyup.enter="commitSpeedInput"
                    />
                    <select
                        v-model="speedInputUnit"
                        class="pop-unit-select"
                        :disabled="isSpeedMax"
                        aria-label="Timed playback speed unit"
                        @change="commitSpeedInput"
                    >
                        <option
                            v-for="u in TIMED_SPEED_UNITS"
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
                        <span>1 ns/s</span>
                        <span>10 us/s</span>
                        <span>1 s/s (1:1)</span>
                    </div>
                </div>
            </div>

            <div class="pop-section" :class="{ 'is-disabled': isSpeedMax }">
                <span class="pop-lbl">Presets</span>
                <div class="pop-tri">
                    <button
                        v-for="p in TIMED_SPEED_CHIPS"
                        :key="p.value"
                        class="btn"
                        :disabled="isSpeedMax"
                        :class="{
                            active: !isSpeedMax && Math.abs(ui.timedSpeed - p.value) < p.value * 0.001,
                        }"
                        @click="emit('setTimedSpeed', p.value)"
                    >
                        {{ p.label }}
                    </button>
                </div>
            </div>

            <div v-if="hasClock && timedClockTelemetry" class="pop-telemetry">
                <div class="tele-row">
                    <span>Clock on-screen</span>
                    <strong>{{ timedClockTelemetry.visualText }}</strong>
                </div>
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
    </Teleport>
</template>
