<script setup>
import { ref, computed, inject } from 'vue';
import { useScrollFade } from './use-scroll-fade.js';
import { getHotkeyOverride, formatHotkeyOverrideTitle } from './hotkey-helpers.js';
import { isNetlifyDeploy } from './deploy-env.js';
import LabelSettingsFields from './LabelSettingsFields.vue';
import InspectorPrimitivePanel from './InspectorPrimitivePanel.vue';
import InspectorModulePanel from './InspectorModulePanel.vue';
import EngineStatsDock from './EngineStatsDock.vue';

const props = defineProps({
    ui: { type: Object, required: true },
    stats: { type: Object, default: null },
    cursor: { type: Object, required: true },
    width: { type: Number, default: 266 },
    mobile: { type: Boolean, default: false },
});

const emit = defineEmits(['close']);
const controller = inject('controller');

const netlifyDeploy = isNetlifyDeploy();
const scrollRef = ref(null);
const { fadeStart, fadeEnd } = useScrollFade(scrollRef, 'y');

const hasLabelField = computed(() => {
    const c = props.ui.selectedComponent;
    if (!c) return false;
    if (!c.isPrimitive) return true;
    return ['INPUT_SWITCH', 'BUTTON', 'CLOCK', 'LED_PROBE', 'SEVEN_SEG', 'BUS_DISPLAY', 'ROM', 'RAM', 'PORT'].includes(c.moduleId);
});

const isBoxResizablePrim = computed(() => {
    const c = props.ui.selectedComponent;
    if (!c || c.isFreeEndpoint) return false;
    return ['DIODE', 'INVERTER', 'SEVEN_SEG', 'BUS_DISPLAY', 'ROM', 'RAM', 'INPUT_SWITCH', 'BUTTON', 'CLOCK'].includes(c.moduleId);
});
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
                <div class="inspector-head-right">
                    <span class="cursor-pill" :title="`Grid coordinates under cursor (snap: ${ui.gridSnap}, hold Alt for 1)`">
                        {{ cursor.inside ? `X:${cursor.x} Y:${cursor.y}` : `Snap ${ui.gridSnap}` }}
                    </span>
                    <button
                        v-if="mobile"
                        class="drawer-close-btn"
                        title="Close inspector"
                        aria-label="Close inspector"
                        @click="emit('close')"
                    >
                        ×
                    </button>
                </div>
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
                    <div v-if="!ui.selectedComponent.isPrimitive && ui.selectedModuleDef">
                        <span>Used</span>
                        <code>{{ ui.selectedModuleDef.usageCount ?? 0 }}×</code>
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


                <div v-if="hasLabelField" class="insp-section">
                    <LabelSettingsFields :ui="ui" />
                </div>

                <div class="insp-section">
                    <InspectorPrimitivePanel
                        v-if="ui.selectedComponent.isPrimitive"
                        :ui="ui"
                    />
                    <InspectorModulePanel
                        v-else
                        :ui="ui"
                    />
                </div>

                <div class="actions">
                    <button class="btn" title="Rotate 90° clockwise (R)" @click="controller.rotateAction()">
                        <span>Rotate</span>
                        <kbd
                            :class="{ overridden: !!getHotkeyOverride(ui, 'r') }"
                            :title="formatHotkeyOverrideTitle(ui, 'r', 'Shortcut R')"
                            @click.stop.prevent="getHotkeyOverride(ui, 'r') && controller.focusHotkeyOverride('r')"
                        >R</kbd>
                    </button>
                    <button
                        class="btn"
                        :class="{ active: !!ui.selectedComponent.flipX }"
                        title="Mirror horizontally (X)"
                        @click="controller.flipAction('x')"
                    >
                        <span>Flip X</span>
                        <kbd
                            :class="{ overridden: !!getHotkeyOverride(ui, 'x') }"
                            :title="formatHotkeyOverrideTitle(ui, 'x', 'Shortcut X')"
                            @click.stop.prevent="getHotkeyOverride(ui, 'x') && controller.focusHotkeyOverride('x')"
                        >X</kbd>
                    </button>
                    <button
                        class="btn"
                        :class="{ active: !!ui.selectedComponent.flipY }"
                        title="Mirror vertically (Y)"
                        @click="controller.flipAction('y')"
                    >
                        <span>Flip Y</span>
                        <kbd
                            :class="{ overridden: !!getHotkeyOverride(ui, 'y') }"
                            :title="formatHotkeyOverrideTitle(ui, 'y', 'Shortcut Y')"
                            @click.stop.prevent="getHotkeyOverride(ui, 'y') && controller.focusHotkeyOverride('y')"
                        >Y</kbd>
                    </button>
                    <button
                        v-if="ui.selectedComponent.moduleId === 'DIODE'"
                        class="btn"
                        title="Swap Cathode (in) and Anode (out) polarity"
                        @click="controller.reverseSelectedDiode()"
                    >
                        Swap Polarity
                    </button>
                    <button class="btn" title="Duplicate (Ctrl+D)" @click="controller.duplicateSelection({ atCursor: false })">Duplicate</button>
                    <button
                        v-if="!ui.selectedComponent.isPrimitive"
                        class="btn"
                        @click="controller.openModule(ui.selectedComponent.moduleId)"
                    >
                        {{ ui.selectedModuleDef?.isStandard ? 'View Internals' : 'Edit Internals' }}
                    </button>
                    <button
                        v-if="!ui.selectedComponent.isPrimitive && ui.selectedModuleDef?.isStandard"
                        class="btn"
                        title="Copy into My Modules to edit"
                        @click="controller.forkStandardModule(ui.selectedComponent.moduleId)"
                    >
                        Fork
                    </button>
                    <button class="btn danger" @click="controller.deleteSelection()">Delete</button>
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
                    <button class="btn" title="Duplicate (Ctrl+D)" @click="controller.duplicateSelection({ atCursor: false })">Duplicate</button>
                    <button class="btn danger" @click="controller.deleteSelection()">Delete</button>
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
                    <button v-if="ui.selectionSummary.components > 0" class="btn" @click="controller.rotateAction()">
                        <span>Rotate</span>
                        <kbd
                            :class="{ overridden: !!getHotkeyOverride(ui, 'r') }"
                            :title="formatHotkeyOverrideTitle(ui, 'r', 'Shortcut R')"
                            @click.stop.prevent="getHotkeyOverride(ui, 'r') && controller.focusHotkeyOverride('r')"
                        >R</kbd>
                    </button>
                    <button v-if="ui.selectionSummary.components > 0" class="btn" title="Mirror horizontally (X)" @click="controller.flipAction('x')">
                        <span>Flip X</span>
                        <kbd
                            :class="{ overridden: !!getHotkeyOverride(ui, 'x') }"
                            :title="formatHotkeyOverrideTitle(ui, 'x', 'Shortcut X')"
                            @click.stop.prevent="getHotkeyOverride(ui, 'x') && controller.focusHotkeyOverride('x')"
                        >X</kbd>
                    </button>
                    <button v-if="ui.selectionSummary.components > 0" class="btn" title="Mirror vertically (Y)" @click="controller.flipAction('y')">
                        <span>Flip Y</span>
                        <kbd
                            :class="{ overridden: !!getHotkeyOverride(ui, 'y') }"
                            :title="formatHotkeyOverrideTitle(ui, 'y', 'Shortcut Y')"
                            @click.stop.prevent="getHotkeyOverride(ui, 'y') && controller.focusHotkeyOverride('y')"
                        >Y</kbd>
                    </button>
                    <button
                        v-if="ui.selectionSummary.components > 0 || ui.selectionSummary.wires > 0"
                        class="btn"
                        title="Duplicate (Ctrl+D)"
                        @click="controller.duplicateSelection({ atCursor: false })"
                    >
                        Duplicate
                    </button>
                    <button class="btn danger" @click="controller.deleteSelection()">Delete All</button>
                </div>
            </div>

            <div v-else class="empty">
                Select components, wires, or drag a box across bus endpoints. Double-click any <strong>ROM</strong> or <strong>RAM</strong> to open its live memory viewer.
            </div>


            </div>
        </div>

        <EngineStatsDock v-if="stats" :stats="stats" :netlify-deploy="netlifyDeploy" />
    </aside>
</template>

<style scoped>
.inspector-shell {
    background: var(--panel-alt);
    border-left: 1px solid var(--border);
    flex-shrink: 0;
    min-height: 0;
    max-width: 100%;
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
    padding: 0.625rem 0.625rem 0.875rem;
    display: flex;
    flex-direction: column;
    gap: 0.625rem;
    overflow-y: auto;
}
.inspector-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.375rem;
}
.inspector-head-right {
    display: inline-flex;
    align-items: center;
    gap: 0.375rem;
}
.drawer-close-btn {
    width: 1.5rem;
    height: 1.5rem;
    padding: 0;
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 0.3125rem;
    color: var(--muted);
    font-size: 1rem;
    line-height: 1;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
}
.drawer-close-btn:hover {
    color: var(--text);
    border-color: #475569;
    background: #253349;
}
.cursor-pill {
    font-family: monospace;
    font-size: 0.6875rem;
    color: var(--accent);
    background: rgba(56, 189, 248, 0.12);
    border: 1px solid rgba(56, 189, 248, 0.35);
    border-radius: 0.25rem;
    padding: 1px 0.375rem;
}
.section-title {
    font-size: 0.6875rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.6px;
    color: var(--muted);
}
.card {
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 0.375rem;
    padding: 0.625rem;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
}
.comp-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
}
.coords {
    font-family: monospace;
    font-size: 0.6875rem;
    color: var(--muted);
}
.meta-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.375rem;
    background: #0f172a;
    border: 1px solid var(--border);
    border-radius: 0.25rem;
    padding: 0.3125rem 0.4375rem;
    font-size: 0.6875rem;
}
.meta-grid span {
    color: var(--muted);
    margin-right: 0.25rem;
}
.meta-grid code {
    color: var(--text);
    font-family: monospace;
}
.pins-list {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem;
    align-items: center;
    font-size: 0.625rem;
}
.pins-label {
    color: var(--muted);
}
.pin-chip {
    font-family: monospace;
    background: #0f172a;
    border: 1px solid var(--border);
    border-radius: 0.1875rem;
    padding: 1px 0.25rem;
    color: #cbd5e1;
}
.insp-section {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    padding-top: 0.5rem;
    border-top: 1px solid rgba(51, 65, 85, 0.6);
}
.actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.3125rem;
    padding-top: 0.5rem;
    border-top: 1px solid rgba(51, 65, 85, 0.6);
}
.hint, .empty {
    font-size: 0.75rem;
    color: var(--muted);
    line-height: 1.45;
}</style>
