<script setup>
import { ref, computed, watch } from 'vue';
import { DISPLAY_COLOR_LIST, MIN_PRIM_SCALE, MAX_PRIM_SCALE, normalizePrimScale } from '../core/model.js';
import {
    MIN_MODULE_SCALE_SHIFT,
    MAX_MODULE_SCALE_SHIFT,
    clampModuleScaleShift,
    moduleScaleFromShift,
    formatScaleMultiplier,
} from '../core/geometry.js';
import { useScrollFade } from './use-scroll-fade.js';
import { getHotkeyOverride, formatHotkeyOverrideTitle } from './hotkey-helpers.js';
import { isNetlifyDeploy } from './deploy-env.js';

const props = defineProps({
    ui: { type: Object, required: true },
    cursor: { type: Object, required: true },
    width: { type: Number, default: 266 },
});

const emit = defineEmits(['updateComp', 'rotate', 'flip', 'reverseDiode', 'duplicate', 'delete', 'openModule', 'openMemory', 'forkStandard', 'focusHotkey']);

const INSPECTOR_STATE_KEY = 'lsim_inspector_state_v1';
const netlifyDeploy = isNetlifyDeploy();

function loadStatsCollapsed() {
    try {
        const raw = localStorage.getItem(INSPECTOR_STATE_KEY);
        if (raw) return !!JSON.parse(raw).statsCollapsed;
    } catch {
        // Ignore storage read errors
    }
    return false;
}

const statsCollapsed = ref(loadStatsCollapsed());
watch(statsCollapsed, (val) => {
    try {
        localStorage.setItem(INSPECTOR_STATE_KEY, JSON.stringify({ statsCollapsed: !!val }));
    } catch {
        // Ignore storage quota errors
    }
});

const compactSpeedLabel = computed(() => {
    const n = props.ui.stats?.deltasPerSec || 0;
    if (n >= 1000000) return `${(n / 1000000).toFixed(1)}M Δ/s`;
    if (n >= 1000) return `${Math.round(n / 1000)}k Δ/s`;
    return `${n} Δ/s`;
});

const scrollRef = ref(null);
const { fadeStart, fadeEnd } = useScrollFade(scrollRef, 'y');

const OVERRIDE_MODES = [
    { value: 'inherit', label: 'Inherit' },
    { value: 'show', label: 'Show' },
    { value: 'hide', label: 'Hide' },
];

const PIN_SIDES = [
    { value: 'left', label: 'Left' },
    { value: 'right', label: 'Right' },
    { value: 'top', label: 'Top' },
    { value: 'bottom', label: 'Bottom' },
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

const PLACEMENT_MODES = [
    { value: 'inherit', label: 'Inherit' },
    { value: 'inside', label: 'Inside' },
    { value: 'outside', label: 'Outside' },
];

const FX_OVERRIDE_MODES = [
    { value: 'inherit', label: 'Inherit' },
    { value: 'off', label: 'Minimal' },
    { value: 'conduction', label: 'Cond.' },
    { value: 'pulse', label: 'Pulse' },
];

function stepPitch(delta) {
    const c = props.ui.selectedComponent;
    if (!c) return;
    const cur = c.layoutSize?.pinPitch ?? c.props?.pinPitch ?? (c.moduleId === 'BUS_DISPLAY' ? 1 : 2);
    const next = Math.max(1, Math.min(32, cur + delta));
    emit('updateComp', { props: { pinPitch: next } });
}

const ADDR_BITS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const DATA_BITS = [1, 2, 3, 4, 5, 6, 7, 8, 12, 16, 20, 24, 32, 40, 48, 64];
const RESERVED_KEYS = new Set(['v', 'w', 'r', 'x', 'y', 'p', 't', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0']);

const hotkeyOverridesTool = computed(() => {
    const k = props.ui.selectedComponent?.props?.hotkey?.toLowerCase();
    return !!k && RESERVED_KEYS.has(k);
});

const isPinSpacedPrim = computed(() => {
    const id = props.ui.selectedComponent?.moduleId;
    return ['SEVEN_SEG', 'BUS_DISPLAY', 'ROM', 'RAM'].includes(id);
});

const isBoxResizablePrim = computed(() => {
    const c = props.ui.selectedComponent;
    if (!c) return false;
    if (c.isFreeEndpoint) return false;
    return ['DIODE', 'INVERTER', 'SEVEN_SEG', 'BUS_DISPLAY', 'ROM', 'RAM', 'INPUT_SWITCH', 'BUTTON', 'CLOCK'].includes(c.moduleId);
});

const isCenteredSymPrim = computed(() => {
    const id = props.ui.selectedComponent?.moduleId;
    return id === 'DIODE' || id === 'INVERTER';
});

const hasLabelField = computed(() => {
    const c = props.ui.selectedComponent;
    if (!c) return false;
    if (!c.isPrimitive) return true;
    return ['INPUT_SWITCH', 'BUTTON', 'CLOCK', 'LED_PROBE', 'SEVEN_SEG', 'BUS_DISPLAY', 'ROM', 'RAM', 'PORT'].includes(c.moduleId);
});

const hasExternalLabelSide = computed(() => {
    const c = props.ui.selectedComponent;
    if (!c || !c.isPrimitive) return false;
    return ['INPUT_SWITCH', 'BUTTON', 'CLOCK', 'LED_PROBE', 'SEVEN_SEG', 'BUS_DISPLAY', 'PORT'].includes(c.moduleId);
});

const isXRayInputPrim = computed(() => {
    const id = props.ui.selectedComponent?.moduleId;
    return id === 'INPUT_SWITCH' || id === 'BUTTON' || id === 'CLOCK';
});

const effectiveSelectedXRay = computed(() => {
    const c = props.ui.selectedComponent;
    if (!c) return false;
    if (!c.isPrimitive) {
        if (c.useEmulation && props.ui.selectedModuleDef?.emulatorId) return false;
        if (c.xrayMode === 'show') return true;
        if (c.xrayMode === 'hide') return false;
        return !!props.ui.showInternals;
    }
    if (isXRayInputPrim.value) {
        if (c.xrayMode === 'show') return true;
        if (c.xrayMode === 'hide') return false;
        return !!props.ui.showSwitchInternals;
    }
    return false;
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

const selectedPrimScale = computed(() => {
    const c = props.ui.selectedComponent;
    if (!c) return 1;
    return normalizePrimScale(c.layoutSize?.scale ?? c.props?.scale ?? 1);
});

const selectedModuleShift = computed(() => {
    const c = props.ui.selectedComponent;
    if (!c || c.isPrimitive) return 0;
    return clampModuleScaleShift(c.scaleShift ?? props.ui.selectedModuleDef?.defaultScaleShift ?? 0);
});

const selectedModuleScaleLabel = computed(() =>
    formatScaleMultiplier(moduleScaleFromShift(selectedModuleShift.value))
);

const selectedTextSizeUnits = computed(() => {
    const v = Number(props.ui.selectedComponent?.props?.textSize);
    return Number.isFinite(v) && v > 0 ? v : 2;
});

function stepLabelSize(delta) {
    const next = Math.max(0.5, Math.min(16, Math.round((effectiveLabelSize.value + delta) * 4) / 4));
    emit('updateComp', { labelSize: next });
}

function stepPrimScale(dir) {
    const cur = selectedPrimScale.value;
    const next = normalizePrimScale(dir > 0 ? cur * 2 : cur / 2);
    emit('updateComp', { props: { scale: next, customWidth: 0, customHeight: 0 } });
}

function stepModuleScale(dir) {
    // dir = +1 doubles scale (shift - 1), dir = -1 halves scale (shift + 1)
    const nextShift = clampModuleScaleShift(selectedModuleShift.value - dir);
    emit('updateComp', { scaleShift: nextShift });
}

function stepTextSize(deltaUnits) {
    const next = Math.max(0.5, Math.min(64, Math.round((selectedTextSizeUnits.value + deltaUnits) * 2) / 2));
    emit('updateComp', { props: { textSize: next } });
}

function stepLead(delta) {
    const c = props.ui.selectedComponent;
    if (!c) return;
    const cur = c.layoutSize?.lead ?? c.props?.lead ?? 1;
    const next = Math.max(0, Math.min(64, cur + delta));
    emit('updateComp', { props: { lead: next } });
}

function stepLedRadius(delta) {
    const c = props.ui.selectedComponent;
    if (!c) return;
    const cur = c.layoutSize?.radiusUnits ?? c.props?.radius ?? 1.5;
    const next = Math.max(0.5, Math.min(64, Math.round((cur + delta) * 2) / 2));
    emit('updateComp', { props: { radius: next } });
}

function stepDim(axis, delta) {
    const c = props.ui.selectedComponent;
    if (!c?.layoutSize) return;
    const isSym = c.moduleId === 'DIODE' || c.moduleId === 'INVERTER';
    const step = (axis === 'w' && isSym) ? delta * 2 : delta;
    const key = axis === 'w' ? 'customWidth' : 'customHeight';
    const cur = axis === 'w' ? c.layoutSize.width : c.layoutSize.height;
    const min = axis === 'w' ? c.layoutSize.minW : c.layoutSize.minH;
    const next = Math.max(min, Math.min(512, cur + step));
    emit('updateComp', { props: { [key]: next } });
}

function resetDims() {
    emit('updateComp', { props: { customWidth: 0, customHeight: 0, scale: 1 } });
}

function formatHz(hz) {
    if (hz >= 1000000) return `${(hz / 1000000).toFixed(2)} MHz`;
    if (hz >= 1000) return `${(hz / 1000).toFixed(1)} kHz`;
    return `${hz} Hz`;
}
</script>

<template>
    <aside class="inspector-shell" :style="{ width: `${width}px` }">
        <div
            class="inspector-scroll-wrap scroll-wrap-y"
            :class="{ 'fade-y-top': fadeStart, 'fade-y-bottom': fadeEnd }"
        >
            <div ref="scrollRef" class="inspector">
            <div class="inspector-head">
                <span class="section-title">Inspector</span>
                <span class="cursor-pill" :title="`Grid coordinates under cursor (snap: ${ui.gridSnap}, hold Alt for 1)`">
                    {{ cursor.inside ? `X:${cursor.x} Y:${cursor.y}` : `Snap ${ui.gridSnap}` }}
                </span>
            </div>

            <div v-if="ui.selectedComponent" class="card">
                <div class="comp-header">
                    <strong>
                        {{ ui.selectedComponent.isPrimitive ? ui.selectedComponent.moduleId : ui.selectedModuleDef?.name }}
                    </strong>
                    <span class="coords">({{ ui.selectedComponent.x }}, {{ ui.selectedComponent.y }})</span>
                </div>

                <div v-if="ui.selectedComponent.isFreeEndpoint && ui.selectedComponent.diodeSpan" class="meta-grid">
                    <div><span>Len</span><code>{{ ui.selectedComponent.diodeSpan.length }}</code></div>
                    <div><span>Angle</span><code>{{ ui.selectedComponent.diodeSpan.angleDeg }}°</code></div>
                </div>
                <div v-else class="meta-grid">
                    <div><span>Origin</span><code>({{ ui.selectedComponent.x }}, {{ ui.selectedComponent.y }})</code></div>
                    <div v-if="ui.selectedModuleSize">
                        <span>Size</span>
                        <code>{{ ui.selectedModuleSize.width }}×{{ ui.selectedModuleSize.height }}</code>
                    </div>
                    <div v-else-if="ui.selectedComponent.layoutSize && isBoxResizablePrim">
                        <span>Size</span>
                        <code>{{ ui.selectedComponent.layoutSize.width }}×{{ ui.selectedComponent.layoutSize.height }}</code>
                    </div>
                    <div v-else>
                        <span>Rot</span>
                        <code>{{ ui.selectedComponent.rotation * 90 }}°</code>
                    </div>
                </div>

                <div v-if="ui.selectedComponent.worldPins?.length && ui.selectedComponent.worldPins.length <= 10" class="pins-list">
                    <span class="pins-label">Pins:</span>
                    <span v-for="(p, idx) in ui.selectedComponent.worldPins" :key="idx" class="pin-chip">
                        {{ p.name }}({{ p.x }},{{ p.y }})
                    </span>
                </div>

                <!-- TEXT note fields -->
                <template v-if="ui.selectedComponent.moduleId === 'TEXT'">
                    <div class="field">
                        <label>Text</label>
                        <input
                            class="input"
                            :value="ui.selectedComponent.props?.text || ''"
                            @input="emit('updateComp', { props: { text: $event.target.value } })"
                        />
                    </div>
                    <div class="field">
                        <div class="dim-head">
                            <label>Text Size</label>
                            <button
                                v-if="selectedTextSizeUnits !== 2"
                                class="link-btn"
                                @click="emit('updateComp', { props: { textSize: 2 } })"
                            >
                                Reset
                            </button>
                        </div>
                        <div class="stepper">
                            <button class="step-btn" :disabled="selectedTextSizeUnits <= 0.5" @click="stepTextSize(-0.5)">−</button>
                            <span class="step-val">{{ selectedTextSizeUnits }}</span>
                            <button class="step-btn" :disabled="selectedTextSizeUnits >= 64" @click="stepTextSize(0.5)">+</button>
                        </div>
                    </div>
                </template>

                <!-- Label field, placement & font size -->
                <template v-if="hasLabelField">
                    <div class="field">
                        <label>{{ ui.selectedComponent.isPrimitive ? 'Label' : 'Custom Label' }}</label>
                        <input
                            class="input"
                            :placeholder="ui.selectedComponent.isPrimitive ? '' : (ui.selectedModuleDef?.name || 'Module Name')"
                            :value="ui.selectedComponent.props?.label || ''"
                            @input="emit('updateComp', { props: { label: $event.target.value } })"
                        />
                    </div>

                    <div class="field">
                        <label>Label Display</label>
                        <div class="tri-grid">
                            <button
                                v-for="m in OVERRIDE_MODES"
                                :key="m.value"
                                class="btn"
                                :class="{ active: (ui.selectedComponent.labelMode || 'inherit') === m.value }"
                                @click="emit('updateComp', { labelMode: m.value })"
                            >
                                {{ m.label }}
                            </button>
                        </div>
                    </div>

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

                        <div class="field">
                            <label>Label Placement</label>
                            <div class="tri-grid">
                                <button
                                    v-for="m in PLACEMENT_MODES"
                                    :key="m.value"
                                    class="btn"
                                    :disabled="effectiveModuleLabelPos === 'center'"
                                    :class="{ active: (ui.selectedComponent.labelPlacement || 'inherit') === m.value }"
                                    @click="emit('updateComp', { labelPlacement: m.value })"
                                >
                                    {{ m.label }}
                                </button>
                            </div>
                        </div>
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

                <!-- DIODE & INVERTER power-of-2 scale (0.25x..64x) -->
                <div v-if="['DIODE', 'INVERTER'].includes(ui.selectedComponent.moduleId)" class="field">
                    <div class="dim-head">
                        <label>{{ ui.selectedComponent.isFreeEndpoint ? 'Symbol Scale' : 'Scale' }}</label>
                        <button
                            v-if="selectedPrimScale !== 1 || ui.selectedComponent.layoutSize?.isCustomBox"
                            class="link-btn"
                            @click="emit('updateComp', { props: { scale: 1, customWidth: 0, customHeight: 0 } })"
                        >
                            Reset 1x
                        </button>
                    </div>
                    <div class="stepper">
                        <button
                            class="step-btn"
                            :disabled="selectedPrimScale <= MIN_PRIM_SCALE && !ui.selectedComponent.layoutSize?.isCustomBox"
                            title="Halve scale"
                            @click="stepPrimScale(-1)"
                        >
                            −
                        </button>
                        <span class="step-val">
                            {{ formatScaleMultiplier(selectedPrimScale) }}
                            <span v-if="ui.selectedComponent.layoutSize?.isCustomBox" class="custom-tag">custom W×H</span>
                        </span>
                        <button
                            class="step-btn"
                            :disabled="selectedPrimScale >= MAX_PRIM_SCALE && !ui.selectedComponent.layoutSize?.isCustomBox"
                            title="Double scale"
                            @click="stepPrimScale(1)"
                        >
                            +
                        </button>
                    </div>
                </div>

                <!-- Switch / Button / Clock / LED lead distance stepper -->
                <div v-if="['INPUT_SWITCH', 'BUTTON', 'CLOCK', 'LED_PROBE'].includes(ui.selectedComponent.moduleId)" class="field">
                    <div class="dim-head">
                        <label>Pin Lead</label>
                        <span class="tiny-hint">0 = flush</span>
                    </div>
                    <div class="stepper">
                        <button class="step-btn" :disabled="(ui.selectedComponent.layoutSize?.lead ?? 1) <= 0" @click="stepLead(-1)">−</button>
                        <span class="step-val">{{ ui.selectedComponent.layoutSize?.lead ?? 1 }}</span>
                        <button class="step-btn" :disabled="(ui.selectedComponent.layoutSize?.lead ?? 1) >= 64" @click="stepLead(1)">+</button>
                    </div>
                </div>

                <!-- Switch & Button Hotkey (root module only) -->
                <div v-if="['INPUT_SWITCH', 'BUTTON'].includes(ui.selectedComponent.moduleId)" class="field">
                    <label>{{ ui.selectedComponent.moduleId === 'BUTTON' ? 'Hold Hotkey' : 'Toggle Hotkey' }}</label>
                    <div class="hotkey-row">
                        <input
                            class="input hotkey-input"
                            maxlength="1"
                            placeholder="Key"
                            :disabled="ui.isSubmoduleView"
                            :value="(ui.selectedComponent.props?.hotkey || '').toUpperCase()"
                            @input="emit('updateComp', { props: { hotkey: $event.target.value } })"
                        />
                        <button
                            v-if="ui.selectedComponent.props?.hotkey && !ui.isSubmoduleView"
                            class="btn"
                            @click="emit('updateComp', { props: { hotkey: '' } })"
                        >
                            Clear
                        </button>
                    </div>
                    <span v-if="ui.isSubmoduleView" class="tiny-hint">
                        Hotkeys are active only in main (root).
                    </span>
                    <span v-else-if="hotkeyOverridesTool" class="tiny-warn">
                        Overrides built-in shortcut.
                    </span>
                </div>

                <!-- Push Button polarity -->
                <div v-if="ui.selectedComponent.moduleId === 'BUTTON'" class="field">
                    <label>Momentary Output</label>
                    <select
                        class="select"
                        :value="ui.selectedComponent.props?.activeHigh !== false ? 'high' : 'low'"
                        @change="emit('updateComp', { props: { activeHigh: $event.target.value === 'high' } })"
                    >
                        <option value="high">Pulse 1 (rests at 0)</option>
                        <option value="low">Pulse 0 (rests at 1 / Active-Low)</option>
                    </select>
                </div>

                <!-- Display color swatches (LED, 7-Segment, Bus Display) -->
                <div
                    v-if="['LED_PROBE', 'SEVEN_SEG', 'BUS_DISPLAY'].includes(ui.selectedComponent.moduleId)"
                    class="field"
                >
                    <label>Display Color</label>
                    <div class="color-swatches">
                        <button
                            v-for="c in DISPLAY_COLOR_LIST"
                            :key="c.id"
                            class="swatch-btn"
                            :class="{ active: (ui.selectedComponent.props?.color || 'green') === c.id }"
                            :title="c.label"
                            @click="emit('updateComp', { props: { color: c.id } })"
                        >
                            <span class="swatch-dot" :style="{ background: c.on }"></span>
                        </button>
                    </div>
                </div>

                <!-- LED_PROBE continuous radius stepper -->
                <div v-if="ui.selectedComponent.moduleId === 'LED_PROBE'" class="field">
                    <div class="dim-head">
                        <label>LED Radius</label>
                        <button
                            v-if="(ui.selectedComponent.layoutSize?.radiusUnits ?? 1.5) !== 1.5"
                            class="link-btn"
                            @click="emit('updateComp', { props: { radius: 1.5 } })"
                        >
                            Reset
                        </button>
                    </div>
                    <div class="stepper">
                        <button class="step-btn" :disabled="(ui.selectedComponent.layoutSize?.radiusUnits ?? 1.5) <= 0.5" @click="stepLedRadius(-0.5)">−</button>
                        <span class="step-val">
                            {{ ui.selectedComponent.layoutSize?.radiusUnits ?? 1.5 }}
                            (Ø {{ (ui.selectedComponent.layoutSize?.radiusUnits ?? 1.5) * 2 }})
                        </span>
                        <button class="step-btn" :disabled="(ui.selectedComponent.layoutSize?.radiusUnits ?? 1.5) >= 64" @click="stepLedRadius(0.5)">+</button>
                    </div>
                </div>

                <!-- BUS_DISPLAY width & format -->
                <div v-if="ui.selectedComponent.moduleId === 'BUS_DISPLAY'" class="field-row">
                    <div class="field">
                        <label>Bus Bits</label>
                        <select
                            class="select"
                            :value="ui.selectedComponent.props?.bits || 5"
                            @change="emit('updateComp', { props: { bits: Number($event.target.value) } })"
                        >
                            <option :value="4">4-bit</option>
                            <option :value="5">5-bit</option>
                            <option :value="8">8-bit</option>
                            <option :value="12">12-bit</option>
                            <option :value="16">16-bit</option>
                        </select>
                    </div>
                    <div class="field">
                        <label>Format</label>
                        <select
                            class="select"
                            :value="ui.selectedComponent.props?.format || 'hex'"
                            @change="emit('updateComp', { props: { format: $event.target.value } })"
                        >
                            <option value="hex">HEX</option>
                            <option value="dec">DEC</option>
                            <option value="bin">BIN</option>
                        </select>
                    </div>
                </div>

                <!-- Pin Side selector for SEVEN_SEG & BUS_DISPLAY -->
                <div v-if="['SEVEN_SEG', 'BUS_DISPLAY'].includes(ui.selectedComponent.moduleId)" class="field">
                    <label>Pin Side</label>
                    <div class="scale-grid-4">
                        <button
                            v-for="s in PIN_SIDES"
                            :key="s.value"
                            class="btn"
                            :class="{ active: (ui.selectedComponent.props?.pinSide || 'left') === s.value }"
                            @click="emit('updateComp', { props: { pinSide: s.value } })"
                        >
                            {{ s.label }}
                        </button>
                    </div>
                </div>

                <!-- ROM / RAM config -->
                <template v-if="['ROM', 'RAM'].includes(ui.selectedComponent.moduleId)">
                    <div class="field-row">
                        <div class="field">
                            <label>Addr Bits</label>
                            <select
                                class="select"
                                :value="ui.selectedComponent.props?.addrBits || (ui.selectedComponent.moduleId === 'ROM' ? 8 : 5)"
                                @change="emit('updateComp', { props: { addrBits: Number($event.target.value) } })"
                            >
                                <option v-for="b in ADDR_BITS" :key="b" :value="b">
                                    {{ b }} ({{ 1 << b }}w)
                                </option>
                            </select>
                        </div>
                        <div class="field">
                            <label>Data Bits</label>
                            <select
                                class="select"
                                :value="ui.selectedComponent.props?.dataBits || 5"
                                @change="emit('updateComp', { props: { dataBits: Number($event.target.value) } })"
                            >
                                <option v-for="b in DATA_BITS" :key="b" :value="b">
                                    {{ b }}-bit
                                </option>
                            </select>
                        </div>
                    </div>

                    <div v-if="ui.selectedComponent.moduleId === 'RAM'" class="field">
                        <label>Write Trigger</label>
                        <select
                            class="select"
                            :value="ui.selectedComponent.props?.trigger || 'rising'"
                            @change="emit('updateComp', { props: { trigger: $event.target.value } })"
                        >
                            <option value="rising">Rising Edge (CLK + WE)</option>
                            <option value="level">Level Triggered (WE)</option>
                        </select>
                    </div>

                    <button class="btn primary full" @click="emit('openMemory', ui.selectedComponent.id)">
                        Open Live Memory View
                    </button>
                </template>

                <!-- Pin Pitch stepper for multi-pin boxes -->
                <div v-if="isPinSpacedPrim" class="field">
                    <label>Pin Pitch</label>
                    <div class="stepper">
                        <button class="step-btn" :disabled="(ui.selectedComponent.layoutSize?.pinPitch ?? 2) <= 1" @click="stepPitch(-1)">−</button>
                        <span class="step-val">{{ ui.selectedComponent.layoutSize?.pinPitch ?? 2 }}</span>
                        <button class="step-btn" :disabled="(ui.selectedComponent.layoutSize?.pinPitch ?? 2) >= 32" @click="stepPitch(1)">+</button>
                    </div>
                </div>

                <!-- Box Size (W × H) steppers for SEVEN_SEG, BUS_DISPLAY, ROM, RAM, SWITCH, BUTTON, CLOCK -->
                <div v-if="isBoxResizablePrim && ui.selectedComponent.layoutSize" class="field">
                    <div class="dim-head">
                        <label>Box Size</label>
                        <button
                            v-if="ui.selectedComponent.props?.customWidth || ui.selectedComponent.props?.customHeight || (isCenteredSymPrim && (ui.selectedComponent.layoutSize?.scale ?? 1) !== 1)"
                            class="link-btn"
                            @click="resetDims"
                        >
                            Auto
                        </button>
                    </div>
                    <div class="dim-steppers">
                        <div class="dim-item">
                            <span class="dim-lbl">W</span>
                            <div class="stepper">
                                <button class="step-btn" @click="stepDim('w', -1)">−</button>
                                <span class="step-val">{{ ui.selectedComponent.layoutSize.width }}</span>
                                <button class="step-btn" @click="stepDim('w', 1)">+</button>
                            </div>
                        </div>
                        <div class="dim-item">
                            <span class="dim-lbl">H</span>
                            <div class="stepper">
                                <button class="step-btn" @click="stepDim('h', -1)">−</button>
                                <span class="step-val">{{ ui.selectedComponent.layoutSize.height }}</span>
                                <button class="step-btn" @click="stepDim('h', 1)">+</button>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- User Module Instance Controls -->
                <template v-if="!ui.selectedComponent.isPrimitive">
                    <div class="field">
                        <div class="dim-head">
                            <label>Scale</label>
                            <button
                                v-if="selectedModuleShift !== 0"
                                class="link-btn"
                                @click="emit('updateComp', { scaleShift: 0 })"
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

                    <div class="field">
                        <label>X-Ray Override</label>
                        <div class="tri-grid">
                            <button
                                v-for="m in OVERRIDE_MODES"
                                :key="m.value"
                                class="btn"
                                :class="{ active: (ui.selectedComponent.xrayMode || 'inherit') === m.value }"
                                @click="emit('updateComp', { xrayMode: m.value })"
                            >
                                {{ m.label }}
                            </button>
                        </div>
                    </div>

                    <div class="field">
                        <label>X-Ray BG Override</label>
                        <div class="tri-grid">
                            <button
                                v-for="m in OVERRIDE_MODES"
                                :key="m.value"
                                class="btn"
                                :disabled="!effectiveSelectedXRay"
                                :class="{ active: (ui.selectedComponent.bgMode || 'inherit') === m.value }"
                                @click="emit('updateComp', { bgMode: m.value })"
                            >
                                {{ m.label }}
                            </button>
                        </div>
                    </div>

                    <div class="field">
                        <label>Scale Tag Override</label>
                        <div class="tri-grid">
                            <button
                                v-for="m in OVERRIDE_MODES"
                                :key="m.value"
                                class="btn"
                                :class="{ active: (ui.selectedComponent.scaleTagMode || 'inherit') === m.value }"
                                @click="emit('updateComp', { scaleTagMode: m.value })"
                            >
                                {{ m.label }}
                            </button>
                        </div>
                    </div>

                    <div v-if="ui.selectedModuleDef?.emulatorId" class="field">
                        <label class="checkbox-row">
                            <input
                                type="checkbox"
                                :checked="!!ui.selectedComponent.useEmulation"
                                @change="emit('updateComp', { useEmulation: $event.target.checked })"
                            />
                            <span>Use Fast Emulator ({{ ui.selectedModuleDef.emulatorId }})</span>
                        </label>
                        <span v-if="ui.selectedComponent.useEmulation" class="tiny-hint">
                            Uncheck to simulate discrete DTL gates &amp; enable live X-Ray.
                        </span>
                    </div>
                </template>

                <!-- Input X-Ray & BG Overrides (INPUT_SWITCH, BUTTON, CLOCK) -->
                <template v-if="isXRayInputPrim">
                    <div class="field">
                        <label>X-Ray Override</label>
                        <div class="tri-grid">
                            <button
                                v-for="m in OVERRIDE_MODES"
                                :key="m.value"
                                class="btn"
                                :class="{ active: (ui.selectedComponent.xrayMode || 'inherit') === m.value }"
                                @click="emit('updateComp', { xrayMode: m.value })"
                            >
                                {{ m.label }}
                            </button>
                        </div>
                    </div>

                    <div class="field">
                        <label>X-Ray BG Override</label>
                        <div class="tri-grid">
                            <button
                                v-for="m in OVERRIDE_MODES"
                                :key="m.value"
                                class="btn"
                                :disabled="!effectiveSelectedXRay"
                                :class="{ active: (ui.selectedComponent.bgMode || 'inherit') === m.value }"
                                @click="emit('updateComp', { bgMode: m.value })"
                            >
                                {{ m.label }}
                            </button>
                        </div>
                    </div>
                </template>

                <!-- Activity Override (DIODE, INVERTER) -->
                <div v-if="isCenteredSymPrim" class="field">
                    <label>Activity Override</label>
                    <div class="scale-grid-4">
                        <button
                            v-for="m in FX_OVERRIDE_MODES"
                            :key="m.value"
                            class="btn"
                            :class="{ active: (ui.selectedComponent.fxMode || 'inherit') === m.value }"
                            @click="emit('updateComp', { fxMode: m.value })"
                        >
                            {{ m.label }}
                        </button>
                    </div>
                </div>

                <div v-if="ui.selectedComponent.moduleId === 'DIODE'" class="tiny-hint">
                    Drag blue pin handles to angle freely, or click-drag when placing a diode.
                </div>

                <div class="actions">
                    <button class="btn" title="Rotate 90° clockwise (R)" @click="emit('rotate')">
                        <span>Rotate</span>
                        <kbd
                            :class="{ overridden: !!getHotkeyOverride(ui, 'r') }"
                            :title="formatHotkeyOverrideTitle(ui, 'r', 'Shortcut R')"
                            @click.stop.prevent="getHotkeyOverride(ui, 'r') && emit('focusHotkey', 'r')"
                        >R</kbd>
                    </button>
                    <button
                        class="btn"
                        :class="{ active: !!ui.selectedComponent.flipX }"
                        title="Mirror horizontally (X)"
                        @click="emit('flip', 'x')"
                    >
                        <span>Flip X</span>
                        <kbd
                            :class="{ overridden: !!getHotkeyOverride(ui, 'x') }"
                            :title="formatHotkeyOverrideTitle(ui, 'x', 'Shortcut X')"
                            @click.stop.prevent="getHotkeyOverride(ui, 'x') && emit('focusHotkey', 'x')"
                        >X</kbd>
                    </button>
                    <button
                        class="btn"
                        :class="{ active: !!ui.selectedComponent.flipY }"
                        title="Mirror vertically (Y)"
                        @click="emit('flip', 'y')"
                    >
                        <span>Flip Y</span>
                        <kbd
                            :class="{ overridden: !!getHotkeyOverride(ui, 'y') }"
                            :title="formatHotkeyOverrideTitle(ui, 'y', 'Shortcut Y')"
                            @click.stop.prevent="getHotkeyOverride(ui, 'y') && emit('focusHotkey', 'y')"
                        >Y</kbd>
                    </button>
                    <button
                        v-if="ui.selectedComponent.moduleId === 'DIODE'"
                        class="btn"
                        title="Swap Cathode (in) and Anode (out) polarity"
                        @click="emit('reverseDiode')"
                    >
                        Swap Polarity
                    </button>
                    <button class="btn" title="Duplicate (Ctrl+D)" @click="emit('duplicate')">Duplicate</button>
                    <button
                        v-if="!ui.selectedComponent.isPrimitive"
                        class="btn"
                        @click="emit('openModule', ui.selectedComponent.moduleId)"
                    >
                        {{ ui.selectedModuleDef?.isStandard ? 'View Internals' : 'Edit Internals' }}
                    </button>
                    <button
                        v-if="!ui.selectedComponent.isPrimitive && ui.selectedModuleDef?.isStandard"
                        class="btn"
                        title="Copy into My Modules to edit"
                        @click="emit('forkStandard', ui.selectedComponent.moduleId)"
                    >
                        Fork
                    </button>
                    <button class="btn danger" @click="emit('delete')">Delete</button>
                </div>
            </div>

            <div v-else-if="ui.selectedWire" class="card">
                <div class="comp-header">
                    <strong>Wire Segment</strong>
                    <span class="coords">L={{ ui.selectedWire.length }}</span>
                </div>
                <div class="meta-grid">
                    <div><span>Start</span><code>({{ ui.selectedWire.x1 }}, {{ ui.selectedWire.y1 }})</code></div>
                    <div><span>End</span><code>({{ ui.selectedWire.x2 }}, {{ ui.selectedWire.y2 }})</code></div>
                </div>
                <div class="hint">
                    Drag blue endpoints or nudge with <strong>Arrows</strong> (snap {{ ui.gridSnap }}, hold <strong>Alt</strong> for 1).
                </div>
                <div class="actions">
                    <button class="btn" title="Duplicate (Ctrl+D)" @click="emit('duplicate')">Duplicate</button>
                    <button class="btn danger" @click="emit('delete')">Delete</button>
                </div>
            </div>

            <div v-else-if="ui.selectionSummary.total > 0" class="card">
                <div class="comp-header"><strong>Selection</strong></div>
                <div v-if="ui.selectionSummary.bounds" class="meta-grid">
                    <div>
                        <span>From</span>
                        <code>({{ ui.selectionSummary.bounds.minX }}, {{ ui.selectionSummary.bounds.minY }})</code>
                    </div>
                    <div>
                        <span>Span</span>
                        <code>{{ ui.selectionSummary.bounds.width }}×{{ ui.selectionSummary.bounds.height }}</code>
                    </div>
                </div>
                <div class="hint">
                    <span v-if="ui.selectionSummary.components">{{ ui.selectionSummary.components }} component(s)<br /></span>
                    <span v-if="ui.selectionSummary.wires">{{ ui.selectionSummary.wires }} wire(s)<br /></span>
                    <span v-if="ui.selectionSummary.compEnds">{{ ui.selectionSummary.compEnds }} diode endpoint(s)<br /></span>
                    <span v-if="ui.selectionSummary.wireEnds">{{ ui.selectionSummary.wireEnds }} wire endpoint(s)<br /></span>
                    Drag or use <strong>Arrow keys</strong> (snap {{ ui.gridSnap }}, hold <strong>Alt</strong> for 1) to move / stretch.
                </div>
                <div class="actions">
                    <button v-if="ui.selectionSummary.components > 0" class="btn" @click="emit('rotate')">
                        <span>Rotate</span>
                        <kbd
                            :class="{ overridden: !!getHotkeyOverride(ui, 'r') }"
                            :title="formatHotkeyOverrideTitle(ui, 'r', 'Shortcut R')"
                            @click.stop.prevent="getHotkeyOverride(ui, 'r') && emit('focusHotkey', 'r')"
                        >R</kbd>
                    </button>
                    <button v-if="ui.selectionSummary.components > 0" class="btn" title="Mirror horizontally (X)" @click="emit('flip', 'x')">
                        <span>Flip X</span>
                        <kbd
                            :class="{ overridden: !!getHotkeyOverride(ui, 'x') }"
                            :title="formatHotkeyOverrideTitle(ui, 'x', 'Shortcut X')"
                            @click.stop.prevent="getHotkeyOverride(ui, 'x') && emit('focusHotkey', 'x')"
                        >X</kbd>
                    </button>
                    <button v-if="ui.selectionSummary.components > 0" class="btn" title="Mirror vertically (Y)" @click="emit('flip', 'y')">
                        <span>Flip Y</span>
                        <kbd
                            :class="{ overridden: !!getHotkeyOverride(ui, 'y') }"
                            :title="formatHotkeyOverrideTitle(ui, 'y', 'Shortcut Y')"
                            @click.stop.prevent="getHotkeyOverride(ui, 'y') && emit('focusHotkey', 'y')"
                        >Y</kbd>
                    </button>
                    <button
                        v-if="ui.selectionSummary.components > 0 || ui.selectionSummary.wires > 0"
                        class="btn"
                        title="Duplicate (Ctrl+D)"
                        @click="emit('duplicate')"
                    >
                        Duplicate
                    </button>
                    <button class="btn danger" @click="emit('delete')">Delete All</button>
                </div>
            </div>

            <div v-else class="empty">
                Select components, wires, or drag a box across bus endpoints. Double-click any <strong>ROM</strong> or <strong>RAM</strong> to open its live memory viewer.
            </div>

            <div v-if="ui.ercErrors.length > 0" class="erc-box">
                <div class="erc-title">ERC Errors ({{ ui.ercErrors.length }}) — Clamped to 0</div>
                <div v-for="(err, idx) in ui.ercErrors" :key="idx" class="erc-item">
                    <span class="erc-scope">[{{ err.scope }}]</span> {{ err.message }}
                </div>
            </div>

            </div>
        </div>

        <div class="stats-dock" :class="{ 'netlify-pad': netlifyDeploy, collapsed: statsCollapsed }">
            <button
                class="stats-toggle"
                :aria-expanded="!statsCollapsed"
                :title="statsCollapsed ? 'Expand Engine Stats' : 'Collapse Engine Stats'"
                @click="statsCollapsed = !statsCollapsed"
            >
                <span class="stats-head-left">
                    <span class="chevron">{{ statsCollapsed ? '▸' : '▾' }}</span>
                    <span class="section-title">Engine Stats</span>
                </span>
                <span v-if="statsCollapsed" class="stats-summary">
                    <span
                        class="stats-state-dot"
                        :class="ui.stats.isOscillating ? 'dot-warn' : ui.stats.isPropagating ? 'dot-info' : 'dot-ok'"
                    ></span>
                    <span class="stats-summary-val">{{ compactSpeedLabel }}</span>
                </span>
            </button>

            <div v-if="!statsCollapsed" class="stats-body">
                <div class="stat-row"><span>Wires</span><strong>{{ ui.stats.wires }}</strong></div>
                <div class="stat-row"><span>Diodes</span><strong>{{ ui.stats.diodes }}</strong></div>
                <div class="stat-row"><span>Inverters</span><strong>{{ ui.stats.inverters }}</strong></div>
                <div class="stat-row"><span>ROMs</span><strong>{{ ui.stats.roms }}</strong></div>
                <div class="stat-row"><span>RAMs</span><strong>{{ ui.stats.rams }}</strong></div>
                <div class="stat-row"><span>Emulated ICs</span><strong>{{ ui.stats.emulated }}</strong></div>
                <div class="stat-row">
                    <span>State</span>
                    <strong
                        :class="ui.stats.isOscillating ? 'text-warn' : ui.stats.isPropagating ? 'text-info' : 'text-ok'"
                    >
                        {{ ui.stats.isOscillating ? 'OSCILLATING' : ui.stats.isPropagating ? 'PROPAGATING' : 'STABLE' }}
                    </strong>
                </div>
                <div class="stat-row"><span>Actual Clock</span><strong>{{ formatHz(ui.stats.clockActualHz) }}</strong></div>
                <div class="stat-row"><span>Last Settle</span><strong>{{ ui.stats.lastSettleDeltas }} Δ</strong></div>
                <div class="stat-row"><span>Speed</span><strong>{{ ui.stats.deltasPerSec.toLocaleString() }} Δ/s</strong></div>
            </div>
        </div>
    </aside>
</template>

<style scoped>
.inspector-shell {
    background: var(--panel-alt);
    border-left: 1px solid var(--border);
    flex-shrink: 0;
    min-height: 0;
    display: flex;
    flex-direction: column;
    overflow: hidden;
}
.inspector-scroll-wrap {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    overflow: hidden;
}
.inspector {
    flex: 1;
    min-height: 0;
    padding: 10px 10px 14px;
    display: flex;
    flex-direction: column;
    gap: 10px;
    overflow-y: auto;
}
.inspector-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
}
.cursor-pill {
    font-family: monospace;
    font-size: 11px;
    color: var(--accent);
    background: rgba(56, 189, 248, 0.12);
    border: 1px solid rgba(56, 189, 248, 0.35);
    border-radius: 4px;
    padding: 1px 6px;
}
.section-title {
    font-size: 11px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.6px;
    color: var(--muted);
}
.card {
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 6px;
    padding: 10px;
    display: flex;
    flex-direction: column;
    gap: 8px;
}
.comp-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
}
.coords {
    font-family: monospace;
    font-size: 11px;
    color: var(--muted);
}
.meta-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 6px;
    background: #0f172a;
    border: 1px solid var(--border);
    border-radius: 4px;
    padding: 5px 7px;
    font-size: 11px;
}
.meta-grid span {
    color: var(--muted);
    margin-right: 4px;
}
.meta-grid code {
    color: var(--text);
    font-family: monospace;
}
.pins-list {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    align-items: center;
    font-size: 10px;
}
.pins-label {
    color: var(--muted);
}
.pin-chip {
    font-family: monospace;
    background: #0f172a;
    border: 1px solid var(--border);
    border-radius: 3px;
    padding: 1px 4px;
    color: #cbd5e1;
}
.field {
    display: flex;
    flex-direction: column;
    gap: 3px;
}
.field-row {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 6px;
}
.field > label, .dim-head > label {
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
    cursor: pointer;
    font-size: 11px;
    padding: 0;
}
.link-btn:hover {
    text-decoration: underline;
}
.color-swatches {
    display: grid;
    grid-template-columns: repeat(6, 1fr);
    gap: 5px;
}
.swatch-btn {
    background: #0f172a;
    border: 1px solid var(--border);
    border-radius: 5px;
    height: 26px;
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    padding: 0;
}
.swatch-btn:hover {
    border-color: #64748b;
}
.swatch-btn.active {
    border-color: var(--accent);
    background: var(--accent-dim);
}
.swatch-btn.active:hover {
    border-color: #7dd3fc;
    background: rgba(56, 189, 248, 0.28);
}
.swatch-dot {
    width: 13px;
    height: 13px;
    border-radius: 999px;
    box-shadow: 0 0 0 1px rgba(15, 23, 42, 0.7);
}
.dim-steppers {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
}
.dim-item {
    display: flex;
    align-items: center;
    gap: 5px;
}
.dim-lbl {
    font-size: 11px;
    font-weight: 700;
    color: var(--muted);
    flex-shrink: 0;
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
.custom-tag {
    font-size: 9.5px;
    color: var(--muted);
    margin-left: 4px;
    font-family: Inter, sans-serif;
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
.step-val {
    flex: 1;
    text-align: center;
    font-family: monospace;
    font-size: 11px;
}
.hotkey-row {
    display: flex;
    gap: 6px;
}
.hotkey-input {
    text-transform: uppercase;
    font-family: monospace;
    font-weight: 700;
    text-align: center;
    width: 64px;
}
.tiny-warn {
    font-size: 10px;
    color: #fbbf24;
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
.tri-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 4px;
}
.tri-grid .btn, .scale-grid-4 .btn {
    justify-content: center;
    padding: 4px 4px;
    font-size: 11px;
}
.btn.full {
    width: 100%;
    justify-content: center;
}
.checkbox-row {
    display: flex;
    align-items: center;
    gap: 6px;
    color: #c4b5fd !important;
    cursor: pointer;
}
.actions {
    display: flex;
    flex-wrap: wrap;
    gap: 5px;
    padding-top: 2px;
}
.hint, .empty {
    font-size: 12px;
    color: var(--muted);
    line-height: 1.45;
}
.erc-box {
    background: rgba(239, 68, 68, 0.1);
    border: 1px solid rgba(239, 68, 68, 0.45);
    border-radius: 6px;
    padding: 8px 10px;
    display: flex;
    flex-direction: column;
    gap: 6px;
    max-height: 190px;
    overflow-y: auto;
}
.erc-title {
    font-size: 11px;
    font-weight: 700;
    color: #fca5a5;
    text-transform: uppercase;
    letter-spacing: 0.4px;
}
.erc-item {
    font-size: 11px;
    line-height: 1.4;
    color: #fecaca;
}
.erc-scope {
    font-family: monospace;
    color: #f87171;
    font-weight: 700;
}
.stats-dock {
    flex-shrink: 0;
    background: #131c2e;
    border-top: 1px solid var(--border);
    display: flex;
    flex-direction: column;
}
.stats-dock.netlify-pad {
    padding-bottom: 54px;
}
.stats-toggle {
    width: 100%;
    height: 30px;
    padding: 0 10px;
    background: transparent;
    border: none;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    cursor: pointer;
    color: var(--muted);
    transition: background 0.12s, color 0.12s;
}
.stats-toggle:hover {
    background: rgba(30, 41, 59, 0.65);
    color: var(--text);
}
.stats-head-left {
    display: inline-flex;
    align-items: center;
    gap: 6px;
}
.chevron {
    font-size: 10px;
    width: 10px;
    text-align: center;
    color: #64748b;
}
.stats-summary {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-family: 'JetBrains Mono', monospace;
    font-size: 10.5px;
    color: var(--text);
}
.stats-state-dot {
    width: 7px;
    height: 7px;
    border-radius: 999px;
    flex-shrink: 0;
}
.dot-ok {
    background: #4ade80;
    box-shadow: 0 0 6px rgba(74, 222, 128, 0.55);
}
.dot-info {
    background: #38bdf8;
    box-shadow: 0 0 6px rgba(56, 189, 248, 0.55);
}
.dot-warn {
    background: #fbbf24;
    box-shadow: 0 0 6px rgba(251, 191, 36, 0.55);
}
.stats-body {
    padding: 2px 10px 9px;
    display: flex;
    flex-direction: column;
    gap: 4px;
}
.stat-row {
    display: flex;
    justify-content: space-between;
    font-size: 12px;
    color: var(--muted);
}
.stat-row strong {
    color: var(--text);
    font-family: monospace;
}
.text-warn {
    color: #fbbf24 !important;
}
.text-info {
    color: #38bdf8 !important;
}
.text-ok {
    color: #4ade80 !important;
}
</style>
