<script setup>
import { ref, computed, watch, inject } from 'vue';
import InheritField from './InheritField.vue';

const props = defineProps({
    ui: { type: Object, required: true },
});

const controller = inject('controller');

const SHOW_HIDE_OPTIONS = [
    { value: 'show', label: 'Show' },
    { value: 'hide', label: 'Hide' },
];

const LABEL_SIDES = [
    { value: 'top', label: 'Top' },
    { value: 'bottom', label: 'Bottom' },
    { value: 'left', label: 'Left' },
    { value: 'right', label: 'Right' },
];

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

const PLACEMENT_OPTIONS = [
    { value: 'inside', label: 'Inside' },
    { value: 'outside', label: 'Outside' },
];

const modLabelTab = ref('box'); // 'box' | 'xray'

const isSelectedVisuallyXrayOrSymbol = computed(() => {
    const c = props.ui.selectedComponent;
    const def = props.ui.selectedModuleDef;
    if (!c || c.isPrimitive || !def) return false;
    const isGate = !!def.isGate;
    const isFf = !!def.isFlipFlop;
    const globalXray = isGate
        ? !!props.ui.showGateInternals
        : isFf
            ? !!props.ui.showFlipFlopInternals
            : !!props.ui.showInternals;
    const effXray = c.xrayMode === 'show' ? true : c.xrayMode === 'hide' ? false : globalXray;
    if (effXray && !(c.useEmulation && def.emulatorId)) return true;
    if (isGate || isFf) {
        const globalSym = isGate ? !!props.ui.showGateSymbols : !!props.ui.showFlipFlopSymbols;
        const effSym = c.symbolMode === 'symbol' ? true : c.symbolMode === 'box' ? false : globalSym;
        if (effSym) return true;
    }
    return false;
});

watch(
    () => props.ui.selectedComponent?.id,
    () => {
        modLabelTab.value = isSelectedVisuallyXrayOrSymbol.value ? 'xray' : 'box';
    },
    { immediate: true }
);

const hasExternalLabelSide = computed(() => {
    const c = props.ui.selectedComponent;
    if (!c || !c.isPrimitive) return false;
    return ['INPUT_SWITCH', 'BUTTON', 'CLOCK', 'LED_PROBE', 'SEVEN_SEG', 'BUS_DISPLAY', 'PORT'].includes(c.moduleId);
});

const isLabelDisplayOverridden = computed(() => {
    const m = props.ui.selectedComponent?.labelMode;
    return m === 'show' || m === 'hide';
});

const effectiveLabelDisplay = computed(() => {
    const c = props.ui.selectedComponent;
    if (!c) return 'show';
    if (c.labelMode === 'show' || c.labelMode === 'hide') return c.labelMode;
    const globalFlag = c.isPrimitive ? props.ui.showCompLabels : props.ui.showModuleLabels;
    return globalFlag ? 'show' : 'hide';
});

const isLabelSideOverridden = computed(() => {
    const s = props.ui.selectedComponent?.labelSide;
    return !!s && s !== 'inherit';
});

const effectiveLabelSide = computed(() => {
    const c = props.ui.selectedComponent;
    if (!c) return props.ui.compLabelSide || 'auto';
    if (c.labelSide && c.labelSide !== 'inherit') return c.labelSide;
    return props.ui.compLabelSide || 'auto';
});

const isModuleLabelPosOverridden = computed(() => {
    const c = props.ui.selectedComponent;
    if (!c) return false;
    const p = modLabelTab.value === 'xray' ? c.labelPosXray : c.labelPosBox;
    if (p && p !== 'inherit') return true;
    return !!c.labelPos && c.labelPos !== 'inherit';
});

const effectiveModuleLabelPos = computed(() => {
    const c = props.ui.selectedComponent;
    const isXray = modLabelTab.value === 'xray';
    const globalVal = isXray ? (props.ui.moduleLabelPosXray || 'top') : (props.ui.moduleLabelPosBox || 'center');
    if (!c) return globalVal;
    const p = isXray ? c.labelPosXray : c.labelPosBox;
    if (p && p !== 'inherit') return p;
    if (c.labelPos && c.labelPos !== 'inherit') {
        return c.labelPos === 'auto' ? (isXray ? 'top' : 'center') : c.labelPos;
    }
    return globalVal;
});

const isLabelPlacementOverridden = computed(() => {
    const c = props.ui.selectedComponent;
    if (!c) return false;
    const p = modLabelTab.value === 'xray' ? c.labelPlacementXray : c.labelPlacementBox;
    if (p === 'inside' || p === 'outside') return true;
    return c.labelPlacement === 'inside' || c.labelPlacement === 'outside';
});

const effectiveLabelPlacement = computed(() => {
    const c = props.ui.selectedComponent;
    const isXray = modLabelTab.value === 'xray';
    const globalVal = isXray ? (props.ui.moduleLabelPlacementXray || 'outside') : (props.ui.moduleLabelPlacementBox || 'inside');
    if (!c) return globalVal;
    const p = isXray ? c.labelPlacementXray : c.labelPlacementBox;
    if (p === 'inside' || p === 'outside') return p;
    if (c.labelPlacement === 'inside' || c.labelPlacement === 'outside') return c.labelPlacement;
    return globalVal;
});

const isLabelSizeOverridden = computed(() => {
    const v = Number(props.ui.selectedComponent?.labelSize);
    return Number.isFinite(v) && v > 0;
});

const effectiveLabelSize = computed(() => {
    const c = props.ui.selectedComponent;
    if (!c) return 1.5;
    const v = Number(c.labelSize);
    if (Number.isFinite(v) && v > 0) return v;
    return c.isPrimitive ? (props.ui.compLabelSize ?? 1.5) : (props.ui.moduleLabelSize ?? 1.5);
});

function toggleLabelDisplayInherit() {
    controller.updateSelectedComponent({ labelMode: isLabelDisplayOverridden.value ? 'inherit' : effectiveLabelDisplay.value });
}

function toggleLabelSideInherit() {
    controller.updateSelectedComponent({ labelSide: isLabelSideOverridden.value ? 'inherit' : effectiveLabelSide.value });
}

function updateActiveModLabelPos(pos) {
    if (modLabelTab.value === 'xray') {
        controller.updateSelectedComponent({ labelPosXray: pos });
    } else {
        controller.updateSelectedComponent({ labelPosBox: pos });
    }
}

function toggleLabelPosInherit() {
    const next = isModuleLabelPosOverridden.value ? 'inherit' : effectiveModuleLabelPos.value;
    updateActiveModLabelPos(next);
}

function updateActiveModLabelPlacement(placement) {
    if (modLabelTab.value === 'xray') {
        controller.updateSelectedComponent({ labelPlacementXray: placement });
    } else {
        controller.updateSelectedComponent({ labelPlacementBox: placement });
    }
}

function toggleLabelPlacementInherit() {
    const next = isLabelPlacementOverridden.value ? 'inherit' : effectiveLabelPlacement.value;
    updateActiveModLabelPlacement(next);
}

function toggleLabelSizeInherit() {
    controller.updateSelectedComponent({ labelSize: isLabelSizeOverridden.value ? null : effectiveLabelSize.value });
}

function stepLabelSize(delta) {
    const next = Math.max(0.5, Math.min(16, Math.round((effectiveLabelSize.value + delta) * 4) / 4));
    controller.updateSelectedComponent({ labelSize: next });
}
</script>

<template>
    <div class="field">
        <label>{{ ui.selectedComponent.isPrimitive ? 'Label' : 'Custom Label' }}</label>
        <input
            class="input"
            :placeholder="ui.selectedComponent.isPrimitive ? '' : (ui.selectedModuleDef?.name || 'Module Name')"
            :value="ui.selectedComponent.props?.label || ''"
            @input="controller.updateSelectedComponent({ props: { label: $event.target.value } })"
        />
    </div>

    <InheritField
        label="Label Display"
        :inherited="!isLabelDisplayOverridden"
        @toggle="toggleLabelDisplayInherit"
    >
        <div class="duo-grid">
            <button
                v-for="opt in SHOW_HIDE_OPTIONS"
                :key="opt.value"
                class="btn"
                :class="{ active: effectiveLabelDisplay === opt.value }"
                @click="controller.updateSelectedComponent({ labelMode: opt.value })"
            >
                {{ opt.label }}
            </button>
        </div>
    </InheritField>

    <!-- Primitive external Label Side -->
    <InheritField
        v-if="hasExternalLabelSide"
        label="Label Side"
        :inherited="!isLabelSideOverridden"
        @toggle="toggleLabelSideInherit"
    >
        <button
            class="btn full auto-pos-btn"
            :class="{ active: effectiveLabelSide === 'auto' }"
            @click="controller.updateSelectedComponent({ labelSide: 'auto' })"
        >
            Auto
        </button>
        <div class="scale-grid-4">
            <button
                v-for="s in LABEL_SIDES"
                :key="s.value"
                class="btn"
                :class="{ active: effectiveLabelSide === s.value }"
                @click="controller.updateSelectedComponent({ labelSide: s.value })"
            >
                {{ s.label }}
            </button>
        </div>
    </InheritField>

    <!-- Module Split Box / X-Ray 9-point Label Position + Inside/Outside Placement -->
    <template v-if="!ui.selectedComponent.isPrimitive">
        <div class="field">
            <label>Label Profile</label>
            <div class="duo-grid">
                <button
                    class="btn"
                    :class="{ active: modLabelTab === 'box' }"
                    @click="modLabelTab = 'box'"
                >
                    Box
                </button>
                <button
                    class="btn"
                    :class="{ active: modLabelTab === 'xray' }"
                    @click="modLabelTab = 'xray'"
                >
                    X-Ray / Symbol
                </button>
            </div>
        </div>

        <InheritField
            :label="modLabelTab === 'xray' ? 'X-Ray Position' : 'Box Position'"
            :inherited="!isModuleLabelPosOverridden"
            @toggle="toggleLabelPosInherit"
        >
            <div class="anchor-grid-insp">
                <button
                    v-for="a in MODULE_LABEL_ANCHORS"
                    :key="a.id"
                    class="btn anchor-btn-insp"
                    :class="{ active: effectiveModuleLabelPos === a.id }"
                    :title="a.title"
                    @click="updateActiveModLabelPos(a.id)"
                >
                    {{ a.glyph }}
                </button>
            </div>
        </InheritField>

        <InheritField
            :label="modLabelTab === 'xray' ? 'X-Ray Placement' : 'Box Placement'"
            :inherited="!isLabelPlacementOverridden"
            :disabled="effectiveModuleLabelPos === 'center'"
            @toggle="toggleLabelPlacementInherit"
        >
            <div class="duo-grid">
                <button
                    v-for="opt in PLACEMENT_OPTIONS"
                    :key="opt.value"
                    class="btn"
                    :disabled="effectiveModuleLabelPos === 'center'"
                    :class="{ active: effectiveLabelPlacement === opt.value }"
                    @click="updateActiveModLabelPlacement(opt.value)"
                >
                    {{ opt.label }}
                </button>
            </div>
        </InheritField>
    </template>

    <!-- Label Font Size (grid units) -->
    <InheritField
        label="Label Size"
        :inherited="!isLabelSizeOverridden"
        @toggle="toggleLabelSizeInherit"
    >
        <div class="stepper">
            <button class="step-btn" :disabled="effectiveLabelSize <= 0.5" @click="stepLabelSize(-0.25)">−</button>
            <span class="step-val">{{ effectiveLabelSize }}</span>
            <button class="step-btn" :disabled="effectiveLabelSize >= 16" @click="stepLabelSize(0.25)">+</button>
        </div>
    </InheritField>
</template>

<style scoped>
.field {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
}
.field label {
    font-size: 0.6875rem;
    color: var(--muted);
}
.duo-grid {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 0.25rem;
}
.scale-grid-4 {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 0.25rem;
}
.duo-grid .btn,
.scale-grid-4 .btn {
    justify-content: center;
    padding: 0.25rem 0.25rem;
    font-size: 0.6875rem;
}
.btn.full {
    width: 100%;
    justify-content: center;
}
.auto-pos-btn {
    height: 1.5rem;
    font-size: 0.6875rem;
    padding: 0 0.375rem;
}
.anchor-grid-insp {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 0.1875rem;
}
.anchor-btn-insp {
    height: 1.4375rem;
    padding: 0;
    font-size: 0.75rem;
    font-weight: 700;
}
.stepper {
    flex: 1;
    display: flex;
    align-items: center;
    background: #0f172a;
    border: 1px solid var(--border);
    border-radius: 0.3125rem;
    overflow: hidden;
}
.step-btn {
    background: #1e293b;
    border: none;
    width: 1.375rem;
    height: 1.5rem;
    cursor: pointer;
    font-weight: 700;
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
    font-size: 0.6875rem;
}</style>
