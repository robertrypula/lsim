<script setup>
import { computed, inject } from 'vue';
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
    if (!c) return props.ui.compLabelSide || 'top';
    if (c.labelSide && c.labelSide !== 'inherit') return c.labelSide;
    return props.ui.compLabelSide || 'top';
});

const isModuleLabelPosOverridden = computed(() => {
    const p = props.ui.selectedComponent?.labelPos;
    return !!p && p !== 'inherit';
});

const effectiveModuleLabelPos = computed(() => {
    const c = props.ui.selectedComponent;
    if (!c) return props.ui.moduleLabelPos || 'auto';
    if (c.labelPos && c.labelPos !== 'inherit') return c.labelPos;
    return props.ui.moduleLabelPos || 'auto';
});

const isLabelPlacementOverridden = computed(() => {
    const p = props.ui.selectedComponent?.labelPlacement;
    return p === 'inside' || p === 'outside';
});

const effectiveLabelPlacement = computed(() => {
    const c = props.ui.selectedComponent;
    if (!c) return props.ui.moduleLabelPlacement || 'inside';
    if (c.labelPlacement === 'inside' || c.labelPlacement === 'outside') return c.labelPlacement;
    return props.ui.moduleLabelPlacement || 'inside';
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

function toggleLabelPosInherit() {
    controller.updateSelectedComponent({ labelPos: isModuleLabelPosOverridden.value ? 'inherit' : effectiveModuleLabelPos.value });
}

function toggleLabelPlacementInherit() {
    controller.updateSelectedComponent({ labelPlacement: isLabelPlacementOverridden.value ? 'inherit' : effectiveLabelPlacement.value });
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

    <!-- Module 9-point Label Position + Inside/Outside Placement -->
    <template v-if="!ui.selectedComponent.isPrimitive">
        <InheritField
            label="Label Position"
            :inherited="!isModuleLabelPosOverridden"
            @toggle="toggleLabelPosInherit"
        >
            <button
                class="btn full auto-pos-btn"
                :class="{ active: effectiveModuleLabelPos === 'auto' }"
                @click="controller.updateSelectedComponent({ labelPos: 'auto' })"
            >
                Auto (Center / Top in X-Ray)
            </button>
            <div class="anchor-grid-insp">
                <button
                    v-for="a in MODULE_LABEL_ANCHORS"
                    :key="a.id"
                    class="btn anchor-btn-insp"
                    :class="{ active: effectiveModuleLabelPos === a.id }"
                    :title="a.title"
                    @click="controller.updateSelectedComponent({ labelPos: a.id })"
                >
                    {{ a.glyph }}
                </button>
            </div>
        </InheritField>

        <InheritField
            label="Label Placement"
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
                    @click="controller.updateSelectedComponent({ labelPlacement: opt.value })"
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
    gap: 4px;
}
.field label {
    font-size: 11px;
    color: var(--muted);
}
.duo-grid {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 4px;
}
.scale-grid-4 {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 4px;
}
.duo-grid .btn,
.scale-grid-4 .btn {
    justify-content: center;
    padding: 4px 4px;
    font-size: 11px;
}
.btn.full {
    width: 100%;
    justify-content: center;
}
.auto-pos-btn {
    height: 24px;
    font-size: 11px;
    padding: 0 6px;
}
.anchor-grid-insp {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 3px;
}
.anchor-btn-insp {
    height: 23px;
    padding: 0;
    font-size: 12px;
    font-weight: 700;
}
.stepper {
    flex: 1;
    display: flex;
    align-items: center;
    background: #0f172a;
    border: 1px solid var(--border);
    border-radius: 5px;
    overflow: hidden;
}
.step-btn {
    background: #1e293b;
    border: none;
    width: 22px;
    height: 24px;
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
    font-size: 11px;
}
</style>
