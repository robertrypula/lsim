<script setup>
import { computed, inject } from 'vue';
import { DISPLAY_COLOR_LIST, MIN_PRIM_SCALE, MAX_PRIM_SCALE, normalizePrimScale } from '../core/model.js';
import { DEFAULT_TIMING, clampDelayNs, stepDelayNs } from '../core/engine.js';
import { formatScaleMultiplier } from '../core/geometry.js';
import InheritField from './InheritField.vue';

const props = defineProps({
    ui: { type: Object, required: true },
});

const controller = inject('controller');

const PIN_SIDES = [
    { value: 'left', label: 'Left' },
    { value: 'right', label: 'Right' },
    { value: 'top', label: 'Top' },
    { value: 'bottom', label: 'Bottom' },
];

const SHOW_HIDE_OPTIONS = [
    { value: 'show', label: 'Show' },
    { value: 'hide', label: 'Hide' },
];

const FX_MODES = [
    { value: 'off', label: 'Minimal' },
    { value: 'conduction', label: 'Conduction' },
    { value: 'pulse', label: 'Pulse' },
];

const HOTKEY_PLACEMENTS = [
    { value: 'outside', label: 'Outside' },
    { value: 'inside', label: 'Inside' },
];

const HOTKEY_SIDES = [
    { value: 'top', label: 'Top' },
    { value: 'bottom', label: 'Bottom' },
    { value: 'left', label: 'Left' },
    { value: 'right', label: 'Right' },
];

const HOTKEY_CORNERS = [
    { value: 'top-left', label: '↖ TL' },
    { value: 'top-right', label: '↗ TR' },
    { value: 'bottom-left', label: '↙ BL' },
    { value: 'bottom-right', label: '↘ BR' },
];

const ADDR_BITS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const DATA_BITS = [1, 2, 3, 4, 5, 6, 7, 8, 12, 16, 20, 24, 32, 40, 48, 64];
const RESERVED_KEYS = new Set(['v', 'h', 'w', 'r', 'x', 'y', 'p', 't', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0']);

const hotkeyOverridesTool = computed(() => {
    const k = props.ui.selectedComponent?.props?.hotkey?.toLowerCase();
    return !!k && RESERVED_KEYS.has(k);
});

const isHotkeyModeOverridden = computed(() => {
    const m = props.ui.selectedComponent?.hotkeyMode;
    return m === 'show' || m === 'hide';
});

const effectiveHotkeyMode = computed(() => {
    const m = props.ui.selectedComponent?.hotkeyMode;
    if (m === 'show' || m === 'hide') return m;
    return props.ui.showHotkeys ? 'show' : 'hide';
});

const isHotkeyPlacementOverridden = computed(() => {
    const p = props.ui.selectedComponent?.hotkeyPlacement;
    return p === 'outside' || p === 'inside';
});

const effectiveHotkeyPlacement = computed(() => {
    const p = props.ui.selectedComponent?.hotkeyPlacement;
    if (p === 'outside' || p === 'inside') return p;
    return props.ui.hotkeyPlacement === 'inside' ? 'inside' : 'outside';
});

const isHotkeySideOverridden = computed(() => {
    const s = props.ui.selectedComponent?.hotkeySide;
    return !!s && s !== 'inherit';
});

const effectiveHotkeySide = computed(() => {
    const c = props.ui.selectedComponent;
    const raw = (c?.hotkeySide && c.hotkeySide !== 'inherit')
        ? c.hotkeySide
        : (props.ui.hotkeySide || 'auto');
    if (raw === 'auto') return 'auto';
    if (effectiveHotkeyPlacement.value === 'inside') {
        if (['top-left', 'top-right', 'bottom-left', 'bottom-right'].includes(raw)) return raw;
        if (raw === 'right') return 'top-right';
        if (raw === 'bottom') return 'bottom-left';
        return 'top-left';
    }
    if (['top', 'bottom', 'left', 'right'].includes(raw)) return raw;
    if (raw === 'top-right' || raw === 'bottom-right') return 'right';
    return 'left';
});

function toggleHotkeyModeInherit() {
    controller.updateSelectedComponent({ hotkeyMode: isHotkeyModeOverridden.value ? 'inherit' : effectiveHotkeyMode.value });
}

function toggleHotkeyPlacementInherit() {
    controller.updateSelectedComponent({ hotkeyPlacement: isHotkeyPlacementOverridden.value ? 'inherit' : effectiveHotkeyPlacement.value });
}

function toggleHotkeySideInherit() {
    controller.updateSelectedComponent({ hotkeySide: isHotkeySideOverridden.value ? 'inherit' : effectiveHotkeySide.value });
}

const isPinSpacedPrim = computed(() => {
    const id = props.ui.selectedComponent?.moduleId;
    return ['SEVEN_SEG', 'BUS_DISPLAY', 'ROM', 'RAM'].includes(id);
});

const isBoxResizablePrim = computed(() => {
    const c = props.ui.selectedComponent;
    if (!c || c.isFreeEndpoint) return false;
    return ['DIODE', 'INVERTER', 'SEVEN_SEG', 'BUS_DISPLAY', 'ROM', 'RAM', 'INPUT_SWITCH', 'BUTTON', 'CLOCK'].includes(c.moduleId);
});

const isCenteredSymPrim = computed(() => {
    const id = props.ui.selectedComponent?.moduleId;
    return id === 'DIODE' || id === 'INVERTER';
});

const isXRayInputPrim = computed(() => {
    const id = props.ui.selectedComponent?.moduleId;
    return id === 'INPUT_SWITCH' || id === 'BUTTON' || id === 'CLOCK';
});

const effectiveSelectedXRay = computed(() => {
    const c = props.ui.selectedComponent;
    if (!c || !isXRayInputPrim.value) return false;
    if (c.xrayMode === 'show') return true;
    if (c.xrayMode === 'hide') return false;
    return !!props.ui.showSwitchInternals;
});

const isXRayOverridden = computed(() => {
    const m = props.ui.selectedComponent?.xrayMode;
    return m === 'show' || m === 'hide';
});

const effectiveXRayToggle = computed(() => {
    const c = props.ui.selectedComponent;
    if (!c) return 'hide';
    if (c.xrayMode === 'show' || c.xrayMode === 'hide') return c.xrayMode;
    return props.ui.showSwitchInternals ? 'show' : 'hide';
});

const isBgOverridden = computed(() => {
    const m = props.ui.selectedComponent?.bgMode;
    return m === 'show' || m === 'hide';
});

const effectiveBgToggle = computed(() => {
    const c = props.ui.selectedComponent;
    if (!c) return 'show';
    if (c.bgMode === 'show' || c.bgMode === 'hide') return c.bgMode;
    return props.ui.showInputBg ? 'show' : 'hide';
});

const isFxOverridden = computed(() => {
    const m = props.ui.selectedComponent?.fxMode;
    return m === 'off' || m === 'conduction' || m === 'pulse';
});

const effectiveFxMode = computed(() => {
    const m = props.ui.selectedComponent?.fxMode;
    if (m === 'off' || m === 'conduction' || m === 'pulse') return m;
    return props.ui.transistorFx || 'pulse';
});

const isDelayHLOverridden = computed(() => {
    const v = props.ui.selectedComponent?.delayHL;
    return v !== null && v !== undefined && Number.isFinite(Number(v));
});

const isDelayLHOverridden = computed(() => {
    const v = props.ui.selectedComponent?.delayLH;
    return v !== null && v !== undefined && Number.isFinite(Number(v));
});

const effectiveDelayHL = computed(() => {
    const c = props.ui.selectedComponent;
    if (!c) return 0;
    if (isDelayHLOverridden.value) return Number(c.delayHL);
    return c.moduleId === 'DIODE'
        ? (props.ui.diodeDelayHL ?? DEFAULT_TIMING.diodeDelayHL)
        : (props.ui.npnDelayHL ?? DEFAULT_TIMING.npnDelayHL);
});

const effectiveDelayLH = computed(() => {
    const c = props.ui.selectedComponent;
    if (!c) return 0;
    if (isDelayLHOverridden.value) return Number(c.delayLH);
    return c.moduleId === 'DIODE'
        ? (props.ui.diodeDelayLH ?? DEFAULT_TIMING.diodeDelayLH)
        : (props.ui.npnDelayLH ?? DEFAULT_TIMING.npnDelayLH);
});

const selectedPrimScale = computed(() => {
    const c = props.ui.selectedComponent;
    if (!c) return 1;
    return normalizePrimScale(c.layoutSize?.scale ?? c.props?.scale ?? 1);
});

const selectedTextSizeUnits = computed(() => {
    const v = Number(props.ui.selectedComponent?.props?.textSize);
    return Number.isFinite(v) && v > 0 ? v : 2;
});

function toggleXRayInherit() {
    controller.updateSelectedComponent({ xrayMode: isXRayOverridden.value ? 'inherit' : effectiveXRayToggle.value });
}

function toggleBgInherit() {
    controller.updateSelectedComponent({ bgMode: isBgOverridden.value ? 'inherit' : effectiveBgToggle.value });
}

function toggleFxInherit() {
    controller.updateSelectedComponent({ fxMode: isFxOverridden.value ? 'inherit' : effectiveFxMode.value });
}

function toggleDelayHLInherit() {
    controller.updateSelectedComponent({ delayHL: isDelayHLOverridden.value ? null : effectiveDelayHL.value });
}

function toggleDelayLHInherit() {
    controller.updateSelectedComponent({ delayLH: isDelayLHOverridden.value ? null : effectiveDelayLH.value });
}

function stepCompDelay(field, dir) {
    const cur = field === 'delayHL' ? effectiveDelayHL.value : effectiveDelayLH.value;
    controller.updateSelectedComponent({ [field]: stepDelayNs(cur, dir) });
}

function commitCompDelay(field, raw) {
    const n = Number(raw);
    if (!Number.isFinite(n)) return;
    controller.updateSelectedComponent({ [field]: clampDelayNs(n, 0) });
}

function stepPitch(delta) {
    const c = props.ui.selectedComponent;
    if (!c) return;
    const cur = c.layoutSize?.pinPitch ?? c.props?.pinPitch ?? (c.moduleId === 'BUS_DISPLAY' ? 1 : 2);
    const next = Math.max(1, Math.min(32, cur + delta));
    controller.updateSelectedComponent({ props: { pinPitch: next } });
}

function stepPrimScale(dir) {
    const cur = selectedPrimScale.value;
    const next = normalizePrimScale(dir > 0 ? cur * 2 : cur / 2);
    controller.updateSelectedComponent({ props: { scale: next, customWidth: 0, customHeight: 0 } });
}

function stepTextSize(deltaUnits) {
    const next = Math.max(0.5, Math.min(64, Math.round((selectedTextSizeUnits.value + deltaUnits) * 2) / 2));
    controller.updateSelectedComponent({ props: { textSize: next } });
}

function stepLead(delta) {
    const c = props.ui.selectedComponent;
    if (!c) return;
    const cur = c.layoutSize?.lead ?? c.props?.lead ?? 1;
    const next = Math.max(0, Math.min(64, cur + delta));
    controller.updateSelectedComponent({ props: { lead: next } });
}

function stepLedRadius(delta) {
    const c = props.ui.selectedComponent;
    if (!c) return;
    const cur = c.layoutSize?.radiusUnits ?? c.props?.radius ?? 1.5;
    const next = Math.max(0.5, Math.min(64, Math.round((cur + delta) * 2) / 2));
    controller.updateSelectedComponent({ props: { radius: next } });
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
    controller.updateSelectedComponent({ props: { [key]: next } });
}

function resetDims() {
    controller.updateSelectedComponent({ props: { customWidth: 0, customHeight: 0, scale: 1 } });
}
</script>

<template>
    <!-- TEXT note fields -->
    <template v-if="ui.selectedComponent.moduleId === 'TEXT'">
        <div class="field">
            <label>Text</label>
            <input
                class="input"
                :value="ui.selectedComponent.props?.text || ''"
                @input="controller.updateSelectedComponent({ props: { text: $event.target.value } })"
            />
        </div>
        <div class="field">
            <div class="dim-head">
                <label>Text Size</label>
                <button
                    v-if="selectedTextSizeUnits !== 2"
                    class="link-btn"
                    @click="controller.updateSelectedComponent({ props: { textSize: 2 } })"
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

    <!-- DIODE & INVERTER power-of-2 scale (0.25x..64x) -->
    <div v-if="['DIODE', 'INVERTER'].includes(ui.selectedComponent.moduleId)" class="field">
        <div class="dim-head">
            <label>{{ ui.selectedComponent.isFreeEndpoint ? 'Symbol Scale' : 'Scale' }}</label>
            <button
                v-if="selectedPrimScale !== 1 || ui.selectedComponent.layoutSize?.isCustomBox"
                class="link-btn"
                @click="controller.updateSelectedComponent({ props: { scale: 1, customWidth: 0, customHeight: 0 } })"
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
                @input="controller.updateSelectedComponent({ props: { hotkey: $event.target.value } })"
            />
            <button
                v-if="ui.selectedComponent.props?.hotkey && !ui.isSubmoduleView"
                class="btn"
                @click="controller.updateSelectedComponent({ props: { hotkey: '' } })"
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

    <template v-if="['INPUT_SWITCH', 'BUTTON'].includes(ui.selectedComponent.moduleId) && ui.selectedComponent.props?.hotkey">
        <InheritField
            label="Hotkey Badge"
            :inherited="!isHotkeyModeOverridden"
            @toggle="toggleHotkeyModeInherit"
        >
            <div class="duo-grid">
                <button
                    v-for="opt in SHOW_HIDE_OPTIONS"
                    :key="opt.value"
                    class="btn"
                    :class="{ active: effectiveHotkeyMode === opt.value }"
                    @click="controller.updateSelectedComponent({ hotkeyMode: opt.value })"
                >
                    {{ opt.label }}
                </button>
            </div>
        </InheritField>

        <InheritField
            v-if="effectiveHotkeyMode === 'show'"
            label="Hotkey Placement"
            :inherited="!isHotkeyPlacementOverridden"
            @toggle="toggleHotkeyPlacementInherit"
        >
            <div class="duo-grid">
                <button
                    v-for="opt in HOTKEY_PLACEMENTS"
                    :key="opt.value"
                    class="btn"
                    :class="{ active: effectiveHotkeyPlacement === opt.value }"
                    @click="controller.updateSelectedComponent({ hotkeyPlacement: opt.value })"
                >
                    {{ opt.label }}
                </button>
            </div>
        </InheritField>

        <InheritField
            v-if="effectiveHotkeyMode === 'show'"
            :label="effectiveHotkeyPlacement === 'inside' ? 'Hotkey Corner' : 'Hotkey Side'"
            :inherited="!isHotkeySideOverridden"
            @toggle="toggleHotkeySideInherit"
        >
            <button
                class="btn full hotkey-auto-btn"
                :class="{ active: effectiveHotkeySide === 'auto' }"
                @click="controller.updateSelectedComponent({ hotkeySide: 'auto' })"
            >
                Auto
            </button>
            <div v-if="effectiveHotkeyPlacement === 'inside'" class="duo-grid">
                <button
                    v-for="c in HOTKEY_CORNERS"
                    :key="c.value"
                    class="btn"
                    :class="{ active: effectiveHotkeySide === c.value }"
                    @click="controller.updateSelectedComponent({ hotkeySide: c.value })"
                >
                    {{ c.label }}
                </button>
            </div>
            <div v-else class="scale-grid-4">
                <button
                    v-for="s in HOTKEY_SIDES"
                    :key="s.value"
                    class="btn"
                    :class="{ active: effectiveHotkeySide === s.value }"
                    @click="controller.updateSelectedComponent({ hotkeySide: s.value })"
                >
                    {{ s.label }}
                </button>
            </div>
        </InheritField>
    </template>

    <!-- Push Button polarity -->
    <div v-if="ui.selectedComponent.moduleId === 'BUTTON'" class="field">
        <label>Momentary Output</label>
        <select
            class="select"
            :value="ui.selectedComponent.props?.activeHigh !== false ? 'high' : 'low'"
            @change="controller.updateSelectedComponent({ props: { activeHigh: $event.target.value === 'high' } })"
        >
            <option value="high">Pulse HIGH (rests LOW)</option>
            <option value="low">Pulse LOW (rests HIGH / Active-LOW)</option>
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
                @click="controller.updateSelectedComponent({ props: { color: c.id } })"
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
                @click="controller.updateSelectedComponent({ props: { radius: 1.5 } })"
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
                @change="controller.updateSelectedComponent({ props: { bits: Number($event.target.value) } })"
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
                @change="controller.updateSelectedComponent({ props: { format: $event.target.value } })"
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
                @click="controller.updateSelectedComponent({ props: { pinSide: s.value } })"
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
                    @change="controller.updateSelectedComponent({ props: { addrBits: Number($event.target.value) } })"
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
                    @change="controller.updateSelectedComponent({ props: { dataBits: Number($event.target.value) } })"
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
                @change="controller.updateSelectedComponent({ props: { trigger: $event.target.value } })"
            >
                <option value="rising">Rising Edge (CLK + WE)</option>
                <option value="level">Level Triggered (WE)</option>
            </select>
        </div>

        <button class="btn primary full" @click="controller.openMemoryDrawer(ui.selectedComponent.id)">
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

    <!-- Input X-Ray & BG (INPUT_SWITCH, BUTTON, CLOCK) -->
    <template v-if="isXRayInputPrim">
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
    </template>

    <!-- Propagation Delays & Activity (DIODE, INVERTER) -->
    <template v-if="isCenteredSymPrim">
        <div class="panel-group-sep"></div>
        <InheritField
            label="Delay HIGH -> LOW (ns)"
            :inherited="!isDelayHLOverridden"
            :disabled="ui.simTimingMode !== 'timed'"
            @toggle="toggleDelayHLInherit"
        >
            <div class="stepper">
                <button class="step-btn" :disabled="ui.simTimingMode !== 'timed' || effectiveDelayHL <= 0" @click="stepCompDelay('delayHL', -1)">−</button>
                <input
                    class="step-num-input"
                    type="number"
                    inputmode="numeric"
                    min="0"
                    max="10000"
                    :disabled="ui.simTimingMode !== 'timed'"
                    :value="effectiveDelayHL"
                    @change="commitCompDelay('delayHL', $event.target.value)"
                />
                <button class="step-btn" :disabled="ui.simTimingMode !== 'timed' || effectiveDelayHL >= 10000" @click="stepCompDelay('delayHL', 1)">+</button>
            </div>
        </InheritField>

        <InheritField
            label="Delay LOW -> HIGH (ns)"
            :inherited="!isDelayLHOverridden"
            :disabled="ui.simTimingMode !== 'timed'"
            @toggle="toggleDelayLHInherit"
        >
            <div class="stepper">
                <button class="step-btn" :disabled="ui.simTimingMode !== 'timed' || effectiveDelayLH <= 0" @click="stepCompDelay('delayLH', -1)">−</button>
                <input
                    class="step-num-input"
                    type="number"
                    inputmode="numeric"
                    min="0"
                    max="10000"
                    :disabled="ui.simTimingMode !== 'timed'"
                    :value="effectiveDelayLH"
                    @change="commitCompDelay('delayLH', $event.target.value)"
                />
                <button class="step-btn" :disabled="ui.simTimingMode !== 'timed' || effectiveDelayLH >= 10000" @click="stepCompDelay('delayLH', 1)">+</button>
            </div>
        </InheritField>

        <div v-if="ui.simTimingMode !== 'timed'" class="timing-hint-row">
            <span class="tiny-hint">Delays apply in Timed mode.</span>
            <button class="link-btn" @click="controller.setSimTimingMode('timed')">Enable Timed</button>
        </div>

        <InheritField
            label="Activity"
            :inherited="!isFxOverridden"
            @toggle="toggleFxInherit"
        >
            <div class="tri-grid">
                <button
                    v-for="m in FX_MODES"
                    :key="m.value"
                    class="btn"
                    :class="{ active: effectiveFxMode === m.value }"
                    @click="controller.updateSelectedComponent({ fxMode: m.value })"
                >
                    {{ m.label }}
                </button>
            </div>
        </InheritField>
    </template>

    <div v-if="ui.selectedComponent.moduleId === 'DIODE'" class="tiny-hint">
        Drag blue pin handles to angle freely, or click-drag when placing a diode.
    </div>
</template>

<style scoped>
.field {
    display: flex;
    flex-direction: column;
    gap: 0.1875rem;
}
.field-row {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.375rem;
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
    cursor: pointer;
    font-size: 0.6875rem;
    padding: 0;
}
.link-btn:hover {
    text-decoration: underline;
}
.color-swatches {
    display: grid;
    grid-template-columns: repeat(6, 1fr);
    gap: 0.3125rem;
}
.swatch-btn {
    background: #0f172a;
    border: 1px solid var(--border);
    border-radius: 0.3125rem;
    height: 1.625rem;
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
    width: 0.8125rem;
    height: 0.8125rem;
    border-radius: 999px;
    box-shadow: 0 0 0 1px rgba(15, 23, 42, 0.7);
}
.dim-steppers {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.5rem;
}
.dim-item {
    display: flex;
    align-items: center;
    gap: 0.3125rem;
}
.dim-lbl {
    font-size: 0.6875rem;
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
.custom-tag {
    font-size: 0.59375rem;
    color: var(--muted);
    margin-left: 0.25rem;
    font-family: Inter, sans-serif;
}
.step-val {
    flex: 1;
    text-align: center;
    font-family: monospace;
    font-size: 0.6875rem;
}
.step-num-input {
    flex: 1;
    min-width: 0;
    width: 100%;
    height: 1.5rem;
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
.step-num-input:disabled {
    color: var(--muted);
    cursor: not-allowed;
}
.step-num-input::-webkit-inner-spin-button,
.step-num-input::-webkit-outer-spin-button {
    -webkit-appearance: none;
    margin: 0;
}
.timing-hint-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.375rem;
}
.hotkey-row {
    display: flex;
    gap: 0.375rem;
}
.hotkey-input {
    text-transform: uppercase;
    font-family: monospace;
    font-weight: 700;
    text-align: center;
    width: 4rem;
}
.hotkey-auto-btn {
    height: 1.5rem;
    font-size: 0.6875rem;
    padding: 0 0.375rem;
}
.tiny-warn {
    font-size: 0.625rem;
    color: #fbbf24;
}
.tiny-hint {
    font-size: 0.625rem;
    color: var(--muted);
}
.duo-grid {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 0.25rem;
}
.tri-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 0.25rem;
}
.scale-grid-4 {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 0.25rem;
}
.duo-grid .btn,
.tri-grid .btn,
.scale-grid-4 .btn {
    justify-content: center;
    padding: 0.25rem 0.25rem;
    font-size: 0.6875rem;
}
.btn.full {
    width: 100%;
    justify-content: center;
}
.panel-group-sep {
    height: 1px;
    background: rgba(51, 65, 85, 0.55);
    margin: 1px 0;
}</style>
