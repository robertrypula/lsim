<script setup>
import { computed } from 'vue';
import TriToggle from './TriToggle.vue';

const props = defineProps({
    ui: { type: Object, required: true },
});

const emit = defineEmits(['updateComp']);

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

const PLACEMENT_MODES = [
    { value: 'inherit', label: 'Inherit' },
    { value: 'inside', label: 'Inside' },
    { value: 'outside', label: 'Outside' },
];

const hasExternalLabelSide = computed(() => {
    const c = props.ui.selectedComponent;
    if (!c || !c.isPrimitive) return false;
    return ['INPUT_SWITCH', 'BUTTON', 'CLOCK', 'LED_PROBE', 'SEVEN_SEG', 'BUS_DISPLAY', 'PORT'].includes(c.moduleId);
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

function stepLabelSize(delta) {
    const next = Math.max(0.5, Math.min(16, Math.round((effectiveLabelSize.value + delta) * 4) / 4));
    emit('updateComp', { labelSize: next });
}
</script>

<template>
    <div class="field">
        <label>{{ ui.selectedComponent.isPrimitive ? 'Label' : 'Custom Label' }}</label>
        <input
            class="input"
            :placeholder="ui.selectedComponent.isPrimitive ? '' : (ui.selectedModuleDef?.name || 'Module Name')"
            :value="ui.selectedComponent.props?.label || ''"
            @input="emit('updateComp', { props: { label: $event.target.value } })"
        />
    </div>

    <TriToggle
        label="Label Display"
        :model-value="ui.selectedComponent.labelMode || 'inherit'"
        @update:model-value="(v) => emit('updateComp', { labelMode: v })"
    />

    <!-- Primitive external Label Side (with Inherit) -->
    <div v-if="hasExternalLabelSide" class="field">
        <div class="dim-head">
            <label>Label Side</label>
            <button
                v-if="isLabelSideOverridden"
                class="link-btn"
                @click="emit('updateComp', { labelSide: 'inherit' })"
            >
                Inherit
            </button>
            <span v-else class="tiny-hint">global</span>
        </div>
        <div class="scale-grid-4">
            <button
                v-for="s in LABEL_SIDES"
                :key="s.value"
                class="btn"
                :class="{
                    active: effectiveLabelSide === s.value && isLabelSideOverridden,
                    inherited: effectiveLabelSide === s.value && !isLabelSideOverridden,
                }"
                @click="emit('updateComp', { labelSide: s.value })"
            >
                {{ s.label }}
            </button>
        </div>
    </div>

    <!-- Module 9-point Label Position + Inside/Outside Placement -->
    <template v-if="!ui.selectedComponent.isPrimitive">
        <div class="field">
            <div class="dim-head">
                <label>Label Position</label>
                <button
                    v-if="isModuleLabelPosOverridden"
                    class="link-btn"
                    @click="emit('updateComp', { labelPos: 'inherit' })"
                >
                    Inherit
                </button>
                <span v-else class="tiny-hint">global</span>
            </div>
            <button
                class="btn full auto-pos-btn"
                :class="{
                    active: effectiveModuleLabelPos === 'auto' && isModuleLabelPosOverridden,
                    inherited: effectiveModuleLabelPos === 'auto' && !isModuleLabelPosOverridden,
                }"
                @click="emit('updateComp', { labelPos: 'auto' })"
            >
                Auto (Center / Top in X-Ray)
            </button>
            <div class="anchor-grid-insp">
                <button
                    v-for="a in MODULE_LABEL_ANCHORS"
                    :key="a.id"
                    class="btn anchor-btn-insp"
                    :class="{
                        active: effectiveModuleLabelPos === a.id && isModuleLabelPosOverridden,
                        inherited: effectiveModuleLabelPos === a.id && !isModuleLabelPosOverridden,
                    }"
                    :title="a.title"
                    @click="emit('updateComp', { labelPos: a.id })"
                >
                    {{ a.glyph }}
                </button>
            </div>
        </div>

        <TriToggle
            label="Label Placement"
            :options="PLACEMENT_MODES"
            :disabled="effectiveModuleLabelPos === 'center'"
            :model-value="ui.selectedComponent.labelPlacement || 'inherit'"
            @update:model-value="(v) => emit('updateComp', { labelPlacement: v })"
        />
    </template>

    <!-- Label Font Size (grid units, with Inherit) -->
    <div class="field">
        <div class="dim-head">
            <label>Label Size</label>
            <button
                v-if="isLabelSizeOverridden"
                class="link-btn"
                @click="emit('updateComp', { labelSize: null })"
            >
                Inherit
            </button>
            <span v-else class="tiny-hint">global</span>
        </div>
        <div class="stepper">
            <button class="step-btn" :disabled="effectiveLabelSize <= 0.5" @click="stepLabelSize(-0.25)">−</button>
            <span class="step-val">{{ effectiveLabelSize }}</span>
            <button class="step-btn" :disabled="effectiveLabelSize >= 16" @click="stepLabelSize(0.25)">+</button>
        </div>
    </div>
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
.dim-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
}
.link-btn {
    background: transparent;
    border: none;
    color: var(--accent);
    font-size: 10px;
    cursor: pointer;
    padding: 0;
}
.link-btn:hover {
    text-decoration: underline;
}
.tiny-hint {
    font-size: 10px;
    color: var(--muted);
}
.scale-grid-4 {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 4px;
}
.scale-grid-4 .btn {
    justify-content: center;
    padding: 4px 4px;
    font-size: 11px;
}
.btn.full {
    width: 100%;
    justify-content: center;
}
.btn.inherited {
    background: rgba(148, 163, 184, 0.14);
    border-color: rgba(148, 163, 184, 0.5);
    color: #e2e8f0;
}
.btn.inherited:hover:not(:disabled) {
    background: rgba(148, 163, 184, 0.24);
    border-color: rgba(148, 163, 184, 0.78);
    color: #f8fafc;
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
