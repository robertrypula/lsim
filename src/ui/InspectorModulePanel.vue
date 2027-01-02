<script setup>
import { computed, inject } from 'vue';
import {
    MIN_MODULE_SCALE_SHIFT,
    MAX_MODULE_SCALE_SHIFT,
    clampModuleScaleShift,
    moduleScaleFromShift,
    formatScaleMultiplier,
} from '../core/geometry.js';
import InheritField from './InheritField.vue';

const props = defineProps({
    ui: { type: Object, required: true },
});

const controller = inject('controller');

const SHOW_HIDE_OPTIONS = [
    { value: 'show', label: 'Show' },
    { value: 'hide', label: 'Hide' },
];

const GATE_STYLE_OPTIONS = [
    { value: 'symbol', label: 'Symbol' },
    { value: 'box', label: 'Box' },
];

const isSelectedGate = computed(() =>
    !props.ui.selectedComponent?.isPrimitive && !!props.ui.selectedModuleDef?.isGate
);

const isSelectedFlipFlop = computed(() =>
    !props.ui.selectedComponent?.isPrimitive && !!props.ui.selectedModuleDef?.isFlipFlop
);

const hasSchematicSymbol = computed(() => isSelectedGate.value || isSelectedFlipFlop.value);

const selectedModuleShift = computed(() => {
    const c = props.ui.selectedComponent;
    if (!c || c.isPrimitive) return 0;
    return clampModuleScaleShift(c.scaleShift ?? props.ui.selectedModuleDef?.defaultScaleShift ?? 0);
});

const selectedModuleScaleLabel = computed(() =>
    formatScaleMultiplier(moduleScaleFromShift(selectedModuleShift.value))
);

const globalXRayFlag = computed(() =>
    isSelectedGate.value
        ? !!props.ui.showGateInternals
        : isSelectedFlipFlop.value
            ? !!props.ui.showFlipFlopInternals
            : !!props.ui.showInternals
);

const globalBgFlag = computed(() =>
    isSelectedGate.value
        ? !!props.ui.showGateBg
        : isSelectedFlipFlop.value
            ? !!props.ui.showFlipFlopBg
            : !!props.ui.showModuleBg
);

const globalSymbolsFlag = computed(() =>
    isSelectedGate.value
        ? !!props.ui.showGateSymbols
        : isSelectedFlipFlop.value
            ? !!props.ui.showFlipFlopSymbols
            : false
);

const effectiveSelectedXRay = computed(() => {
    const c = props.ui.selectedComponent;
    if (!c || c.isPrimitive) return false;
    if (c.useEmulation && props.ui.selectedModuleDef?.emulatorId) return false;
    if (c.xrayMode === 'show') return true;
    if (c.xrayMode === 'hide') return false;
    return globalXRayFlag.value;
});

const isXRayOverridden = computed(() => {
    const m = props.ui.selectedComponent?.xrayMode;
    return m === 'show' || m === 'hide';
});

const effectiveXRayToggle = computed(() => {
    const c = props.ui.selectedComponent;
    if (!c) return 'hide';
    if (c.xrayMode === 'show' || c.xrayMode === 'hide') return c.xrayMode;
    return globalXRayFlag.value ? 'show' : 'hide';
});

const isBgOverridden = computed(() => {
    const m = props.ui.selectedComponent?.bgMode;
    return m === 'show' || m === 'hide';
});

const effectiveBgToggle = computed(() => {
    const c = props.ui.selectedComponent;
    if (!c) return 'show';
    if (c.bgMode === 'show' || c.bgMode === 'hide') return c.bgMode;
    return globalBgFlag.value ? 'show' : 'hide';
});

const isSymbolModeOverridden = computed(() => {
    const m = props.ui.selectedComponent?.symbolMode;
    return m === 'symbol' || m === 'box';
});

const effectiveSymbolModeToggle = computed(() => {
    const m = props.ui.selectedComponent?.symbolMode;
    if (m === 'symbol' || m === 'box') return m;
    return globalSymbolsFlag.value ? 'symbol' : 'box';
});

const isScaleTagOverridden = computed(() => {
    const m = props.ui.selectedComponent?.scaleTagMode;
    return m === 'show' || m === 'hide';
});

const effectiveScaleTagToggle = computed(() => {
    const c = props.ui.selectedComponent;
    if (!c) return 'show';
    if (c.scaleTagMode === 'show' || c.scaleTagMode === 'hide') return c.scaleTagMode;
    return props.ui.showScaleTags ? 'show' : 'hide';
});

function toggleSymbolModeInherit() {
    controller.updateSelectedComponent({ symbolMode: isSymbolModeOverridden.value ? 'inherit' : effectiveSymbolModeToggle.value });
}

function toggleXRayInherit() {
    controller.updateSelectedComponent({ xrayMode: isXRayOverridden.value ? 'inherit' : effectiveXRayToggle.value });
}

function toggleBgInherit() {
    controller.updateSelectedComponent({ bgMode: isBgOverridden.value ? 'inherit' : effectiveBgToggle.value });
}

function toggleScaleTagInherit() {
    controller.updateSelectedComponent({ scaleTagMode: isScaleTagOverridden.value ? 'inherit' : effectiveScaleTagToggle.value });
}

function stepModuleScale(dir) {
    // dir = +1 doubles scale (shift - 1), dir = -1 halves scale (shift + 1)
    const nextShift = clampModuleScaleShift(selectedModuleShift.value - dir);
    controller.updateSelectedComponent({ scaleShift: nextShift });
}
</script>

<template>
    <div class="field">
        <div class="dim-head">
            <label>Scale</label>
            <button
                v-if="selectedModuleShift !== 0"
                class="link-btn"
                @click="controller.updateSelectedComponent({ scaleShift: 0 })"
            >
                Reset 1x
            </button>
        </div>
        <div class="stepper">
            <button
                class="step-btn"
                :disabled="selectedModuleShift >= MAX_MODULE_SCALE_SHIFT"
                title="Halve module scale"
                @click="stepModuleScale(-1)"
            >
                −
            </button>
            <span class="step-val">{{ selectedModuleScaleLabel }}</span>
            <button
                class="step-btn"
                :disabled="selectedModuleShift <= MIN_MODULE_SCALE_SHIFT"
                title="Double module scale"
                @click="stepModuleScale(1)"
            >
                +
            </button>
        </div>
    </div>

    <div class="panel-group-sep"></div>

    <InheritField
        label="X-Ray"
        :inherited="!isXRayOverridden"
        @toggle="toggleXRayInherit"
    >
        <div class="duo-grid">
            <button
                v-for="opt in SHOW_HIDE_OPTIONS"
                :key="opt.value"
                class="btn"
                :class="{ active: effectiveXRayToggle === opt.value }"
                @click="controller.updateSelectedComponent({ xrayMode: opt.value })"
            >
                {{ opt.label }}
            </button>
        </div>
    </InheritField>

    <InheritField
        label="X-Ray BG"
        :inherited="!isBgOverridden"
        :disabled="!effectiveSelectedXRay"
        @toggle="toggleBgInherit"
    >
        <div class="duo-grid">
            <button
                v-for="opt in SHOW_HIDE_OPTIONS"
                :key="opt.value"
                class="btn"
                :disabled="!effectiveSelectedXRay"
                :class="{ active: effectiveBgToggle === opt.value }"
                @click="controller.updateSelectedComponent({ bgMode: opt.value })"
            >
                {{ opt.label }}
            </button>
        </div>
    </InheritField>

    <InheritField
        v-if="hasSchematicSymbol"
        label="Symbol Style"
        :inherited="!isSymbolModeOverridden"
        :disabled="effectiveSelectedXRay"
        @toggle="toggleSymbolModeInherit"
    >
        <div
            class="duo-grid"
            :title="effectiveSelectedXRay ? 'Symbol Style applies when X-Ray is hidden' : 'Render as schematic symbol or standard module box'"
        >
            <button
                v-for="opt in GATE_STYLE_OPTIONS"
                :key="opt.value"
                class="btn"
                :disabled="effectiveSelectedXRay"
                :class="{ active: effectiveSymbolModeToggle === opt.value }"
                @click="controller.updateSelectedComponent({ symbolMode: opt.value })"
            >
                {{ opt.label }}
            </button>
        </div>
    </InheritField>

    <InheritField
        label="Scale Tag"
        :inherited="!isScaleTagOverridden"
        @toggle="toggleScaleTagInherit"
    >
        <div class="duo-grid">
            <button
                v-for="opt in SHOW_HIDE_OPTIONS"
                :key="opt.value"
                class="btn"
                :class="{ active: effectiveScaleTagToggle === opt.value }"
                @click="controller.updateSelectedComponent({ scaleTagMode: opt.value })"
            >
                {{ opt.label }}
            </button>
        </div>
    </InheritField>

    <div
        v-if="ui.selectedModuleDef?.emulatorId"
        class="emu-callout"
        :class="{ active: !!ui.selectedComponent.useEmulation }"
    >
        <label class="checkbox-row">
            <input
                type="checkbox"
                class="emu-checkbox"
                :checked="!!ui.selectedComponent.useEmulation"
                @change="controller.updateSelectedComponent({ useEmulation: $event.target.checked })"
            />
            <span>Use Fast Emulator ({{ ui.selectedModuleDef.emulatorId }})</span>
        </label>
        <span v-if="ui.selectedComponent.useEmulation" class="emu-hint">
            Behavioral shortcut active - uncheck to simulate discrete DTL gates &amp; live X-Ray.
        </span>
    </div>
</template>

<style scoped>
.field {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
}
.field > label, .dim-head > label {
    font-size: 0.6875rem;
    color: var(--muted);
}
.dim-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
}
.link-btn {
    background: transparent;
    border: none;
    color: var(--accent);
    font-size: 0.6875rem;
    cursor: pointer;
    padding: 0;
}
.link-btn:hover {
    text-decoration: underline;
}
.stepper {
    display: flex;
    align-items: center;
    height: 1.625rem;
    background: #0f172a;
    border: 1px solid var(--border);
    border-radius: 0.3125rem;
    overflow: hidden;
}
.step-btn {
    width: 1.625rem;
    height: 100%;
    background: #1e293b;
    border: none;
    color: var(--text);
    font-size: 0.875rem;
    cursor: pointer;
}
.step-btn:hover:not(:disabled) {
    background: #334155;
}
.step-btn:disabled {
    opacity: 0.35;
    cursor: not-allowed;
}
.step-val {
    flex: 1;
    text-align: center;
    font-family: monospace;
    font-size: 0.75rem;
}
.duo-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.25rem;
}
.duo-grid .btn {
    padding: 0.25rem 0.125rem;
    font-size: 0.6875rem;
}
.panel-group-sep {
    height: 1px;
    background: rgba(51, 65, 85, 0.55);
    margin: 1px 0;
}
.emu-callout {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    margin-top: 0.125rem;
    padding: 0.4375rem 0.5rem;
    border-radius: 0.375rem;
    background: rgba(167, 139, 250, 0.08);
    border: 1px solid rgba(167, 139, 250, 0.34);
    transition: background 0.14s, border-color 0.14s;
}
.emu-callout.active {
    background: rgba(167, 139, 250, 0.15);
    border-color: rgba(196, 181, 253, 0.62);
}
.checkbox-row {
    display: flex;
    align-items: center;
    gap: 0.4375rem;
    font-size: 0.71875rem;
    font-weight: 600;
    color: #c4b5fd !important;
    cursor: pointer;
}
.emu-checkbox {
    accent-color: #a78bfa;
    width: 0.875rem;
    height: 0.875rem;
    margin: 0;
    flex-shrink: 0;
    cursor: pointer;
}
.emu-hint {
    font-size: 0.65625rem;
    line-height: 1.35;
    color: #ddd6fe;
    opacity: 0.82;
}</style>
