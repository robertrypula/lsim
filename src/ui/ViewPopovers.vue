<script setup>
import { ref, computed, inject } from 'vue';
import {
    UI_SCALE_PRESETS,
    MIN_UI_SCALE,
    MAX_UI_SCALE,
    computeAutoUiScale,
    clampUiScale,
    formatUiScalePercent,
} from './ui-scale.js';

const props = defineProps({
    openPopover: { type: String, default: null },
    popoverPos: { type: Object, required: true },
    ui: { type: Object, required: true },
    uiScaleSetting: { type: [String, Number], default: 'auto' },
    effectiveUiScale: { type: Number, default: 1 },
});

const emit = defineEmits(['update:uiScale']);
const controller = inject('controller');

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

const HOTKEY_CORNERS = [
    { id: 'top-left', label: '↖ Top-Left' },
    { id: 'top-right', label: '↗ Top-Right' },
    { id: 'bottom-left', label: '↙ Bot-Left' },
    { id: 'bottom-right', label: '↘ Bot-Right' },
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
const modLabelTab = ref('box'); // 'box' | 'xray'

const activeModLabelPos = computed(() =>
    modLabelTab.value === 'xray' ? props.ui.moduleLabelPosXray : props.ui.moduleLabelPosBox
);

const activeModLabelPlacement = computed(() =>
    modLabelTab.value === 'xray' ? props.ui.moduleLabelPlacementXray : props.ui.moduleLabelPlacementBox
);

const isModLabelsModified = computed(() =>
    props.ui.moduleLabelPosBox !== 'center' ||
    props.ui.moduleLabelPlacementBox !== 'inside' ||
    props.ui.moduleLabelPosXray !== 'top' ||
    props.ui.moduleLabelPlacementXray !== 'outside' ||
    props.ui.moduleLabelSize !== 1.5
);

const effectiveGlobalHotkeySide = computed(() => {
    const raw = props.ui.hotkeySide || 'auto';
    if (raw === 'auto') return 'auto';
    if (props.ui.hotkeyPlacement === 'inside') {
        if (['top-left', 'top-right', 'bottom-left', 'bottom-right'].includes(raw)) return raw;
        if (raw === 'right') return 'top-right';
        if (raw === 'bottom') return 'bottom-left';
        return 'top-left';
    }
    if (['top', 'bottom', 'left', 'right'].includes(raw)) return raw;
    if (raw === 'top-right' || raw === 'bottom-right') return 'right';
    return 'left';
});

function setActiveModLabelPos(pos) {
    if (modLabelTab.value === 'xray') controller.setModuleLabelPosXray(pos);
    else controller.setModuleLabelPosBox(pos);
}

function setActiveModLabelPlacement(placement) {
    if (modLabelTab.value === 'xray') controller.setModuleLabelPlacementXray(placement);
    else controller.setModuleLabelPlacementBox(placement);
}

function resetModuleLabels() {
    controller.setModuleLabelPosBox('center');
    controller.setModuleLabelPlacementBox('inside');
    controller.setModuleLabelPosXray('top');
    controller.setModuleLabelPlacementXray('outside');
    controller.setModuleLabelSize(1.5);
}

function stepXrayDepth(delta) {
    const cur = props.ui.xrayMaxDepth || 0;
    if (cur === 0) {
        controller.setXrayMaxDepth(delta < 0 ? 16 : 1);
        return;
    }
    const next = cur + delta;
    if (next < 1) {
        controller.setXrayMaxDepth(1);
    } else if (next > 64) {
        controller.setXrayMaxDepth(0);
    } else {
        controller.setXrayMaxDepth(next);
    }
}

function stepGlobalModLabelSize(delta) {
    const next = Math.max(0.5, Math.min(16, Math.round((props.ui.moduleLabelSize + delta) * 4) / 4));
    controller.setModuleLabelSize(next);
}

function stepUiScale(delta) {
    const next = clampUiScale((props.effectiveUiScale || 1) + delta);
    emit('update:uiScale', next);
}

function stepGlobalCompLabelSize(delta) {
    const next = Math.max(0.5, Math.min(16, Math.round((props.ui.compLabelSize + delta) * 4) / 4));
    controller.setCompLabelSize(next);
}

function containsTarget(target) {
    return !!popoverElRef.value?.contains(target);
}

defineExpose({ containsTarget });
</script>

<template>
    <Teleport to="body">
        <div
            v-if="openPopover === 'xrayModules'"
            ref="popoverElRef"
            class="label-popover"
            :style="{ top: `${popoverPos.top}px`, left: `${popoverPos.left}px`, width: '14.875rem' }"
        >
            <div class="pop-head">
                <span class="pop-title">Module X-Ray</span>
                <button
                    v-if="ui.xrayMaxDepth !== 0 || !ui.xrayAutoLod"
                    class="pop-reset"
                    @click="
                        controller.setXrayMaxDepth(0);
                        if (!ui.xrayAutoLod) controller.toggleXrayAutoLod();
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
                    @click="controller.setXrayMaxDepth(0)"
                >
                    All Levels (Unlimited)
                </button>
                <div class="pop-quad">
                    <button
                        v-for="d in XRAY_DEPTH_PRESETS"
                        :key="d.value"
                        class="btn"
                        :class="{ active: ui.xrayMaxDepth === d.value }"
                        @click="controller.setXrayMaxDepth(d.value)"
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
                    @click="controller.toggleXrayAutoLod()"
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
            :style="{ top: `${popoverPos.top}px`, left: `${popoverPos.left}px`, width: '15.25rem' }"
        >
            <div class="pop-head">
                <span class="pop-title">Module Labels</span>
                <button
                    v-if="isModLabelsModified"
                    class="pop-reset"
                    @click="resetModuleLabels"
                >
                    Reset
                </button>
            </div>

            <div class="pop-section">
                <span class="pop-lbl">Display Mode Profile</span>
                <div class="pop-duo">
                    <button
                        class="btn"
                        :class="{ active: modLabelTab === 'box' }"
                        title="Configure label layout when modules are drawn as solid boxes"
                        @click="modLabelTab = 'box'"
                    >
                        Box
                    </button>
                    <button
                        class="btn"
                        :class="{ active: modLabelTab === 'xray' }"
                        title="Configure label layout when modules are X-Rayed or shown as symbols"
                        @click="modLabelTab = 'xray'"
                    >
                        X-Ray / Symbol
                    </button>
                </div>
            </div>

            <div class="pop-section">
                <span class="pop-lbl">{{ modLabelTab === 'xray' ? 'X-Ray / Symbol Position' : 'Box Position' }}</span>
                <div class="anchor-grid">
                    <button
                        v-for="a in MODULE_LABEL_ANCHORS"
                        :key="a.id"
                        class="btn anchor-cell"
                        :class="{ active: activeModLabelPos === a.id }"
                        :title="a.title"
                        @click="setActiveModLabelPos(a.id)"
                    >
                        {{ a.glyph }}
                    </button>
                </div>
            </div>

            <div class="pop-section">
                <span class="pop-lbl">{{ modLabelTab === 'xray' ? 'X-Ray / Symbol Placement' : 'Box Placement' }}</span>
                <div class="pop-duo">
                    <button
                        class="btn"
                        :disabled="activeModLabelPos === 'center'"
                        :class="{ active: activeModLabelPlacement === 'inside' }"
                        @click="setActiveModLabelPlacement('inside')"
                    >
                        Inside
                    </button>
                    <button
                        class="btn"
                        :disabled="activeModLabelPos === 'center'"
                        :class="{ active: activeModLabelPlacement === 'outside' }"
                        @click="setActiveModLabelPlacement('outside')"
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
            :style="{ top: `${popoverPos.top}px`, left: `${popoverPos.left}px`, width: '14.75rem' }"
        >
            <div class="pop-head">
                <span class="pop-title">Component Labels</span>
                <button
                    v-if="ui.compLabelSide !== 'auto' || ui.compLabelSize !== 1.5"
                    class="pop-reset"
                    @click="
                        controller.setCompLabelSide('auto');
                        controller.setCompLabelSize(1.5);
                    "
                >
                    Reset
                </button>
            </div>

            <div class="pop-section">
                <span class="pop-lbl">Default Side</span>
                <button
                    class="btn pop-auto-btn"
                    :class="{ active: ui.compLabelSide === 'auto' }"
                    title="Inputs on Left, LEDs on Right (away from pin lead), Displays & Ports on Top"
                    @click="controller.setCompLabelSide('auto')"
                >
                    Auto (Left Inputs / Right LEDs)
                </button>
                <div class="pop-quad">
                    <button
                        v-for="s in COMP_LABEL_SIDES"
                        :key="s.id"
                        class="btn"
                        :class="{ active: ui.compLabelSide === s.id }"
                        @click="controller.setCompLabelSide(s.id)"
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

        <div
            v-else-if="openPopover === 'hotkeyBadges'"
            ref="popoverElRef"
            class="label-popover"
            :style="{ top: `${popoverPos.top}px`, left: `${popoverPos.left}px`, width: '14.75rem' }"
        >
            <div class="pop-head">
                <span class="pop-title">Hotkey Badges</span>
                <button
                    v-if="ui.hotkeyPlacement !== 'outside' || ui.hotkeySide !== 'auto'"
                    class="pop-reset"
                    @click="
                        controller.setHotkeyPlacement('outside');
                        controller.setHotkeySide('auto');
                    "
                >
                    Reset
                </button>
            </div>

            <div class="pop-section">
                <span class="pop-lbl">Badge Placement</span>
                <div class="pop-duo">
                    <button
                        class="btn"
                        :class="{ active: ui.hotkeyPlacement === 'outside' }"
                        title="Prominent keycap next to the switch/button body"
                        @click="controller.setHotkeyPlacement('outside')"
                    >
                        Outside
                    </button>
                    <button
                        class="btn"
                        :class="{ active: ui.hotkeyPlacement === 'inside' }"
                        title="Compact corner keycap tucked inside the body (zero neighbor overlap)"
                        @click="controller.setHotkeyPlacement('inside')"
                    >
                        Inside
                    </button>
                </div>
            </div>

            <div class="pop-section">
                <span class="pop-lbl">{{ ui.hotkeyPlacement === 'inside' ? 'Corner Position' : 'Side Position' }}</span>
                <button
                    class="btn pop-auto-btn"
                    :class="{ active: effectiveGlobalHotkeySide === 'auto' }"
                    title="Automatically place away from the pin lead"
                    @click="controller.setHotkeySide('auto')"
                >
                    Auto (Away from pin)
                </button>
                <div v-if="ui.hotkeyPlacement === 'inside'" class="pop-duo">
                    <button
                        v-for="c in HOTKEY_CORNERS"
                        :key="c.id"
                        class="btn"
                        :class="{ active: effectiveGlobalHotkeySide === c.id }"
                        @click="controller.setHotkeySide(c.id)"
                    >
                        {{ c.label }}
                    </button>
                </div>
                <div v-else class="pop-quad">
                    <button
                        v-for="s in COMP_LABEL_SIDES"
                        :key="s.id"
                        class="btn"
                        :class="{ active: effectiveGlobalHotkeySide === s.id }"
                        @click="controller.setHotkeySide(s.id)"
                    >
                        {{ s.label }}
                    </button>
                </div>
                <span class="pop-note">
                    Toggle Hotkeys off in the ribbon once bindings are memorized, or override per switch in the Inspector.
                </span>
            </div>
        </div>
        <div
            v-else-if="openPopover === 'uiScale'"
            ref="popoverElRef"
            class="label-popover"
            :style="{ top: `${popoverPos.top}px`, left: `${popoverPos.left}px`, width: '15.125rem' }"
        >
            <div class="pop-head">
                <span class="pop-title">UI Scale</span>
                <button
                    v-if="uiScaleSetting !== 'auto'"
                    class="pop-reset"
                    @click="emit('update:uiScale', 'auto')"
                >
                    Reset
                </button>
            </div>

            <div class="pop-section">
                <span class="pop-lbl">Interface Scaling (Non-Canvas)</span>
                <button
                    class="btn pop-auto-btn"
                    :class="{ active: uiScaleSetting === 'auto' }"
                    title="Automatically adapt to viewport width and display pixel density"
                    @click="emit('update:uiScale', 'auto')"
                >
                    Auto ({{ formatUiScalePercent(computeAutoUiScale()) }})
                </button>
                <div class="pop-quad">
                    <button
                        v-for="s in UI_SCALE_PRESETS"
                        :key="s"
                        class="btn"
                        :class="{ active: uiScaleSetting !== 'auto' && Math.abs(effectiveUiScale - s) < 0.005 }"
                        @click="emit('update:uiScale', s)"
                    >
                        {{ formatUiScalePercent(s) }}
                    </button>
                </div>
                <div class="pop-stepper">
                    <button
                        class="pop-step-btn"
                        :disabled="effectiveUiScale <= MIN_UI_SCALE"
                        title="Decrease UI scale by 5%"
                        @click="stepUiScale(-0.05)"
                    >
                        −
                    </button>
                    <span class="pop-step-val">{{ formatUiScalePercent(effectiveUiScale) }}</span>
                    <button
                        class="pop-step-btn"
                        :disabled="effectiveUiScale >= MAX_UI_SCALE"
                        title="Increase UI scale by 5%"
                        @click="stepUiScale(0.05)"
                    >
                        +
                    </button>
                </div>
                <span class="pop-note">
                    Scales menus, sidebars &amp; icons only. Schematic canvas stays at 1:1.
                </span>
            </div>
        </div>
    </Teleport>
</template>
