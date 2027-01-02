<script setup>
import { ref } from 'vue';
import SimPopovers from './SimPopovers.vue';
import ViewPopovers from './ViewPopovers.vue';

defineProps({
    openPopover: { type: String, default: null },
    popoverPos: { type: Object, required: true },
    ui: { type: Object, required: true },
    hasClock: { type: Boolean, default: false },
    uiScaleSetting: { type: [String, Number], default: 'auto' },
    effectiveUiScale: { type: Number, default: 1 },
});

const emit = defineEmits(['update:uiScale']);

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
    />
    <ViewPopovers
        ref="viewRef"
        :open-popover="openPopover"
        :popover-pos="popoverPos"
        :ui="ui"
        :ui-scale-setting="uiScaleSetting"
        :effective-ui-scale="effectiveUiScale"
        @update:ui-scale="(v) => emit('update:uiScale', v)"
    />
</template>

<style>
.label-popover {
    position: fixed;
    z-index: 95;
    padding: 0.625rem;
    background: #0f172a;
    border: 1px solid #475569;
    border-radius: 0.5rem;
    box-shadow: 0 0.875rem 2.125rem rgba(2, 6, 23, 0.78);
    display: flex;
    flex-direction: column;
    gap: 0.625rem;
}
.pop-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
}
.pop-title {
    font-size: 0.6875rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.5px;
    color: #e2e8f0;
}
.pop-reset {
    background: transparent;
    border: none;
    color: var(--accent);
    font-size: 0.6875rem;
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
    gap: 0.3125rem;
    transition: opacity 0.14s ease;
}
.pop-section.is-disabled {
    opacity: 0.45;
}
.pop-lbl {
    font-size: 0.65625rem;
    color: var(--muted);
}
.pop-auto-btn {
    width: 100%;
    height: 1.5rem;
    font-size: 0.6875rem;
}
.anchor-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 0.1875rem;
}
.anchor-cell {
    height: 1.5rem;
    padding: 0;
    font-size: 0.75rem;
    font-weight: 700;
}
.pop-duo {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.25rem;
}
.pop-duo .btn,
.pop-quad .btn {
    height: 1.5rem;
    padding: 0 0.25rem;
    font-size: 0.6875rem;
}
.pop-quad {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 0.1875rem;
}
.pop-stepper {
    display: flex;
    align-items: center;
    height: 1.625rem;
    background: #162032;
    border: 1px solid var(--border);
    border-radius: 0.3125rem;
    overflow: hidden;
}
.pop-step-btn {
    width: 1.75rem;
    height: 100%;
    background: #1e293b;
    border: none;
    color: var(--text);
    font-size: 0.875rem;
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
    font-size: 0.71875rem;
    color: var(--text);
}
.pop-note {
    font-size: 0.65625rem;
    line-height: 1.35;
    color: var(--muted);
}
.pop-mode-banner {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    padding: 0.3125rem 0.4375rem;
    border-radius: 0.3125rem;
    background: rgba(56, 189, 248, 0.08);
    border: 1px solid rgba(56, 189, 248, 0.25);
    font-size: 0.6875rem;
    color: var(--muted);
}
.delay-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
}
.delay-dir {
    font-family: 'JetBrains Mono', monospace;
    font-size: 0.65625rem;
    color: #cbd5e1;
    white-space: nowrap;
}
.pop-stepper.compact {
    width: 7.75rem;
    height: 1.5rem;
    flex-shrink: 0;
}
.pop-stepper.compact .pop-step-btn {
    width: 1.5rem;
    font-size: 0.8125rem;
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
    font-size: 0.6875rem;
    padding: 0 0.125rem;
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
    gap: 0.1875rem;
}
.pop-tri .btn {
    height: 1.5rem;
    padding: 0 0.25rem;
    font-size: 0.65625rem;
}
.pop-mode-tag {
    font-family: 'JetBrains Mono', monospace;
    font-size: 0.59375rem;
    font-weight: 700;
    padding: 1px 0.3125rem;
    border-radius: 0.25rem;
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
    gap: 0.25rem;
}
.pop-free-input {
    flex: 1;
    min-width: 0;
    height: 1.625rem;
    background: #162032;
    border: 1px solid var(--border);
    border-radius: 0.3125rem;
    color: var(--text);
    font-family: 'JetBrains Mono', monospace;
    font-size: 0.75rem;
    padding: 0 0.4375rem;
    outline: none;
}
.pop-free-input:focus {
    border-color: var(--accent);
}
.pop-unit-select {
    width: 4.25rem;
    height: 1.625rem;
    background: #1e293b;
    border: 1px solid var(--border);
    border-radius: 0.3125rem;
    color: var(--text);
    font-family: 'JetBrains Mono', monospace;
    font-size: 0.6875rem;
    padding: 0 0.25rem;
    cursor: pointer;
    outline: none;
}
.pop-unit-select:focus {
    border-color: var(--accent);
}
.slider-row {
    display: flex;
    flex-direction: column;
    gap: 0.125rem;
    margin-top: 0.125rem;
}
.pop-free-input:disabled,
.pop-unit-select:disabled {
    color: var(--muted);
    cursor: not-allowed;
}
.pop-slider {
    width: 100%;
    height: 1.125rem;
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
    font-size: 0.59375rem;
    color: var(--muted);
}
.pop-telemetry {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    padding: 0.375rem 0.5rem;
    border-radius: 0.375rem;
    background: rgba(30, 41, 59, 0.72);
    border: 1px solid rgba(71, 85, 105, 0.65);
}
.tele-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.375rem;
    font-size: 0.65625rem;
    color: var(--muted);
}
.tele-row strong {
    font-family: 'JetBrains Mono', monospace;
    font-size: 0.65625rem;
    color: #e2e8f0;
    font-weight: 600;
}
.tele-warn {
    font-size: 0.625rem;
    line-height: 1.3;
    color: #fde68a;
    background: rgba(245, 158, 11, 0.14);
    border: 1px solid rgba(245, 158, 11, 0.4);
    border-radius: 0.25rem;
    padding: 0.1875rem 0.375rem;
}</style>
