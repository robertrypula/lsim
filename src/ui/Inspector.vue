<script setup>
defineProps({
    ui: { type: Object, required: true },
});

const emit = defineEmits(['updateComp', 'rotate', 'delete', 'openModule']);

const SCALE_OPTIONS = [
    { shift: 0, label: '1x (Native)' },
    { shift: 1, label: '1/2x' },
    { shift: 2, label: '1/4x' },
    { shift: 3, label: '1/8x' },
];
</script>

<template>
    <aside class="inspector">
        <div class="section-title">Inspector</div>

        <div v-if="ui.selectedComponent" class="card">
            <div class="comp-header">
                <strong>
                    {{ ui.selectedComponent.isPrimitive ? ui.selectedComponent.moduleId : ui.selectedModuleDef?.name }}
                </strong>
                <span class="coords">({{ ui.selectedComponent.x }}, {{ ui.selectedComponent.y }})</span>
            </div>

            <div
                v-if="['INPUT_SWITCH', 'CLOCK', 'LED_PROBE', 'PORT'].includes(ui.selectedComponent.moduleId) || !ui.selectedComponent.isPrimitive"
                class="field"
            >
                <label>Label</label>
                <input
                    class="input"
                    :value="ui.selectedComponent.props?.label || ''"
                    @input="emit('updateComp', { props: { label: $event.target.value } })"
                />
            </div>

            <div v-if="ui.selectedComponent.moduleId === 'PORT'" class="field">
                <label>Port Direction</label>
                <select
                    class="select"
                    :value="ui.selectedComponent.props?.dir || 'inout'"
                    @change="emit('updateComp', { props: { dir: $event.target.value } })"
                >
                    <option value="in">Input (in)</option>
                    <option value="out">Output (out)</option>
                    <option value="inout">Bidirectional / Wired-AND (inout)</option>
                </select>
            </div>

            <div v-if="!ui.selectedComponent.isPrimitive" class="field">
                <label>Power-of-2 Scale</label>
                <div class="scale-grid">
                    <button
                        v-for="opt in SCALE_OPTIONS"
                        :key="opt.shift"
                        class="btn"
                        :class="{ active: (ui.selectedComponent.scaleShift ?? 0) === opt.shift }"
                        @click="emit('updateComp', { scaleShift: opt.shift })"
                    >
                        {{ opt.label }}
                    </button>
                </div>
            </div>

            <div v-if="!ui.selectedComponent.isPrimitive && ui.selectedModuleDef?.emulatorId" class="field">
                <label class="checkbox-row">
                    <input
                        type="checkbox"
                        :checked="!!ui.selectedComponent.useEmulation"
                        @change="emit('updateComp', { useEmulation: $event.target.checked })"
                    />
                    <span>Use Fast Emulator ({{ ui.selectedModuleDef.emulatorId }})</span>
                </label>
            </div>

            <div class="actions">
                <button class="btn" @click="emit('rotate')">Rotate 90° (R)</button>
                <button
                    v-if="!ui.selectedComponent.isPrimitive"
                    class="btn"
                    @click="emit('openModule', ui.selectedComponent.moduleId)"
                >
                    Edit Internals
                </button>
                <button class="btn danger" @click="emit('delete')">Delete</button>
            </div>
        </div>

        <div v-else-if="ui.selection?.type === 'wire'" class="card">
            <div class="comp-header"><strong>Wire Segment</strong></div>
            <div class="hint">Drag either blue endpoint to adjust, or press Delete to remove.</div>
            <div class="actions">
                <button class="btn danger" @click="emit('delete')">Delete Wire</button>
            </div>
        </div>

        <div v-else class="empty">
            Select any component or wire to inspect properties.
        </div>

        <div v-if="ui.ercErrors.length > 0" class="erc-box">
            <div class="erc-title">ERC Errors ({{ ui.ercErrors.length }}) — Clamped to 0</div>
            <div v-for="(err, idx) in ui.ercErrors" :key="idx" class="erc-item">
                <span class="erc-scope">[{{ err.scope }}]</span> {{ err.message }}
            </div>
        </div>

        <div class="stats-box">
            <div class="section-title">Engine Stats</div>
            <div class="stat-row"><span>Flat Wires</span><strong>{{ ui.stats.wires }}</strong></div>
            <div class="stat-row"><span>Diodes / Inv</span><strong>{{ ui.stats.primitives }}</strong></div>
            <div class="stat-row"><span>Emulated ICs</span><strong>{{ ui.stats.behavioral }}</strong></div>
            <div class="stat-row">
                <span>State</span>
                <strong :class="ui.stats.isOscillating ? 'text-warn' : 'text-ok'">
                    {{ ui.stats.isOscillating ? 'OSCILLATING' : 'STABLE' }}
                </strong>
            </div>
            <div class="stat-row"><span>Last Settle</span><strong>{{ ui.stats.lastSettleDeltas }} Δ</strong></div>
            <div class="stat-row"><span>Delta / sec</span><strong>{{ ui.stats.deltasPerSec }}</strong></div>
        </div>
    </aside>
</template>

<style scoped>
.inspector {
    width: 248px;
    background: var(--panel-alt);
    border-left: 1px solid var(--border);
    padding: 10px;
    display: flex;
    flex-direction: column;
    gap: 12px;
    flex-shrink: 0;
    overflow-y: auto;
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
    gap: 10px;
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
.field {
    display: flex;
    flex-direction: column;
    gap: 4px;
}
.field > label {
    font-size: 11px;
    color: var(--muted);
}
.scale-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 4px;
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
    gap: 6px;
    padding-top: 4px;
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
    max-height: 220px;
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
.stats-box {
    margin-top: auto;
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 6px;
    padding: 10px;
    display: flex;
    flex-direction: column;
    gap: 5px;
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
.text-ok {
    color: #4ade80 !important;
}
</style>
