<script setup>
import { ref } from 'vue';
import SimPopovers from './SimPopovers.vue';
import ViewPopovers from './ViewPopovers.vue';

defineProps({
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
    'setTimedSpeed',
    'setSimTimingMode',
    'setGlobalDelay',
    'applyTimingPreset',
]);

const simRef = ref(null);
const viewRef = ref(null);

function containsTarget(target) {
    return !!(simRef.value?.containsTarget(target) || viewRef.value?.containsTarget(target));
}

defineExpose({ containsTarget });
</script>

<template>
    <SimPopovers
        ref="simRef"
        :open-popover="openPopover"
        :popover-pos="popoverPos"
        :ui="ui"
        :has-clock="hasClock"
        @set-clock-hz="(v) => emit('setClockHz', v)"
        @set-timed-clock-hz="(v) => emit('setTimedClockHz', v)"
        @set-timed-speed="(v) => emit('setTimedSpeed', v)"
        @set-sim-timing-mode="(m) => emit('setSimTimingMode', m)"
        @set-global-delay="(p) => emit('setGlobalDelay', p)"
        @apply-timing-preset="(p) => emit('applyTimingPreset', p)"
    />
    <ViewPopovers
        ref="viewRef"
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
    />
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
</style>
