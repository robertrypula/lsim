<script setup>
import { ref, computed, watch } from 'vue';
import { EMULATORS, listEmulators } from '../ics/index.js';
import {
    MIN_MODULE_SCALE_SHIFT,
    MAX_MODULE_SCALE_SHIFT,
    clampModuleScaleShift,
    moduleScaleFromShift,
    formatScaleMultiplier,
} from '../core/geometry.js';

const props = defineProps({
    open: Boolean,
    mode: { type: String, default: 'create' }, // 'create' | 'edit'
    moduleData: { type: Object, default: null },
});

const emit = defineEmits(['close', 'save', 'delete', 'generatePorts']);

const emulators = listEmulators();
const name = ref('');
const defaultScaleShift = ref(0);
const emulatorId = ref('');
const autoPorts = ref(true);
const confirmDeleteInUse = ref(false);

const selectedEmulator = computed(() => (emulatorId.value ? EMULATORS[emulatorId.value] : null));
const usageCount = computed(() => props.moduleData?.usageCount || 0);
const usedByList = computed(() => props.moduleData?.usedBy || []);
const scaleMultiplier = computed(() => moduleScaleFromShift(defaultScaleShift.value));
const scaleLabel = computed(() => formatScaleMultiplier(scaleMultiplier.value));
const scaleDescription = computed(() => {
    const s = defaultScaleShift.value;
    if (s === 0) return 'Same size as internals';
    if (s > 0) return `${1 << s}x smaller than internals`;
    return `${1 << -s}x larger than internals`;
});

watch(
    [() => props.open, () => props.moduleData?.id, () => props.mode],
    () => {
        if (!props.open) return;
        confirmDeleteInUse.value = false;
        if (props.mode === 'edit' && props.moduleData) {
            name.value = props.moduleData.name;
            defaultScaleShift.value = clampModuleScaleShift(props.moduleData.defaultScaleShift ?? 0);
            emulatorId.value = props.moduleData.emulatorId || '';
        } else {
            name.value = 'SUB_MOD';
            defaultScaleShift.value = 0;
            emulatorId.value = '';
            autoPorts.value = true;
        }
    },
    { immediate: true }
);

function stepDefaultScale(dir) {
    // dir = +1 doubles scale (shift - 1), dir = -1 halves scale (shift + 1)
    defaultScaleShift.value = clampModuleScaleShift(defaultScaleShift.value - dir);
}

function submit() {
    emit('save', {
        id: props.moduleData?.id,
        name: name.value,
        defaultScaleShift: clampModuleScaleShift(defaultScaleShift.value),
        emulatorId: emulatorId.value,
        autoPorts: autoPorts.value,
    });
}

function requestDelete() {
    if (!props.moduleData?.id) return;
    if (usageCount.value > 0 && !confirmDeleteInUse.value) {
        confirmDeleteInUse.value = true;
        return;
    }
    emit('delete', { id: props.moduleData.id, force: true });
}
</script>

<template>
    <div v-if="open" class="backdrop" @click.self="emit('close')">
        <div class="modal">
            <h3>{{ mode === 'edit' ? 'Module Settings' : 'Create New Module' }}</h3>

            <div class="field">
                <label>Module Name</label>
                <input v-model="name" class="input" placeholder="e.g. DFF, ALU_5BIT, ROM_256" @keyup.enter="submit" />
            </div>

            <div class="field">
                <div class="field-head">
                    <label>Default Placement Scale</label>
                    <button
                        v-if="defaultScaleShift !== 0"
                        type="button"
                        class="link-btn"
                        @click="defaultScaleShift = 0"
                    >
                        Reset 1x
                    </button>
                </div>
                <div class="stepper">
                    <button
                        type="button"
                        class="step-btn"
                        :disabled="defaultScaleShift >= MAX_MODULE_SCALE_SHIFT"
                        title="Halve placement scale"
                        @click="stepDefaultScale(-1)"
                    >
                        −
                    </button>
                    <span class="step-val">
                        <strong>{{ scaleLabel }}</strong>
                        <span class="step-desc">{{ scaleDescription }}</span>
                    </span>
                    <button
                        type="button"
                        class="step-btn"
                        :disabled="defaultScaleShift <= MIN_MODULE_SCALE_SHIFT"
                        title="Double placement scale"
                        @click="stepDefaultScale(1)"
                    >
                        +
                    </button>
                </div>
            </div>

            <div class="field">
                <label>Optional Fast Behavioral Emulator (src/ics/*/*.js)</label>
                <select v-model="emulatorId" class="select">
                    <option value="">None (Gate-level flattening only)</option>
                    <option v-for="e in emulators" :key="e.id" :value="e.id">
                        {{ e.name }} ({{ e.id }})
                    </option>
                </select>
            </div>

            <div v-if="selectedEmulator" class="emu-info">
                <div><strong>Port mapping (by exact PORT label):</strong></div>
                <div><code>IN:</code> {{ selectedEmulator.inPorts.join(', ') }}</div>
                <div><code>OUT:</code> {{ selectedEmulator.outPorts.join(', ') }}</div>

                <label v-if="mode === 'create'" class="checkbox-row">
                    <input v-model="autoPorts" type="checkbox" />
                    <span>Auto-generate these PORT components on creation</span>
                </label>

                <button
                    v-else
                    type="button"
                    class="btn"
                    @click="emit('generatePorts', { id: moduleData.id, emulatorId })"
                >
                    Generate Missing Emulator Ports
                </button>
            </div>

            <!-- Usage summary in Edit mode -->
            <div v-if="mode === 'edit' && moduleData && !moduleData.isRoot" class="usage-box" :class="{ 'in-use': usageCount > 0 }">
                <div class="usage-head">
                    <strong>Usage</strong>
                    <span class="usage-pill">
                        {{ usageCount === 0 ? 'Unused' : `${usageCount} instance${usageCount === 1 ? '' : 's'}` }}
                    </span>
                </div>
                <div v-if="usageCount > 0" class="usage-where">
                    Placed in:
                    <span v-for="(u, idx) in usedByList" :key="u.id">
                        <code>{{ u.name }}</code> ({{ u.count }}){{ idx < usedByList.length - 1 ? ', ' : '' }}
                    </span>
                </div>
                <div v-else class="usage-where">
                    Not currently placed in any schematic - safe to delete.
                </div>
            </div>

            <!-- Inline confirmation warning before deleting an in-use module -->
            <div v-if="confirmDeleteInUse && usageCount > 0" class="delete-warn">
                <div class="delete-warn-text">
                    <strong>Module is in use!</strong> Deleting <code>{{ moduleData?.name }}</code> will also remove
                    <strong>{{ usageCount }}</strong> placed instance{{ usageCount === 1 ? '' : 's' }} from your circuit (Ctrl+Z to undo).
                </div>
                <div class="delete-warn-actions">
                    <button type="button" class="btn" @click="confirmDeleteInUse = false">Keep Module</button>
                    <button type="button" class="btn danger" @click="requestDelete">
                        Delete &amp; Remove {{ usageCount }} Instance{{ usageCount === 1 ? '' : 's' }}
                    </button>
                </div>
            </div>

            <div class="modal-actions">
                <button
                    v-if="mode === 'edit' && moduleData && !moduleData.isRoot && !confirmDeleteInUse"
                    type="button"
                    class="btn danger"
                    @click="requestDelete"
                >
                    Delete Module
                </button>
                <div class="spacer"></div>
                <button type="button" class="btn" @click="emit('close')">Cancel</button>
                <button type="button" class="btn primary" @click="submit">
                    {{ mode === 'edit' ? 'Save Changes' : 'Create Module' }}
                </button>
            </div>
        </div>
    </div>
</template>

<style scoped>
.backdrop {
    position: fixed;
    inset: 0;
    background: rgba(2, 6, 23, 0.72);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 50;
}
.modal {
    width: 420px;
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 16px;
    display: flex;
    flex-direction: column;
    gap: 12px;
    box-shadow: 0 20px 50px rgba(0, 0, 0, 0.5);
}
.modal h3 {
    margin: 0 0 4px;
    font-size: 15px;
}
.field {
    display: flex;
    flex-direction: column;
    gap: 4px;
}
.field-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
}
.field label {
    font-size: 11px;
    color: var(--muted);
}
.link-btn {
    background: transparent;
    border: none;
    color: var(--accent);
    font-size: 11px;
    cursor: pointer;
    padding: 0;
}
.link-btn:hover {
    text-decoration: underline;
}
.stepper {
    display: flex;
    align-items: center;
    background: #0f172a;
    border: 1px solid var(--border);
    border-radius: 5px;
    overflow: hidden;
    height: 30px;
}
.step-btn {
    width: 30px;
    height: 100%;
    background: #1e293b;
    border: none;
    color: var(--text);
    font-size: 14px;
    font-weight: 700;
    cursor: pointer;
    flex-shrink: 0;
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
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    font-size: 12px;
    padding: 0 8px;
}
.step-val strong {
    font-family: 'JetBrains Mono', monospace;
    color: var(--text);
}
.step-desc {
    font-size: 11px;
    color: var(--muted);
}
.emu-info {
    background: #0f172a;
    border: 1px solid var(--border);
    border-radius: 6px;
    padding: 8px 10px;
    font-size: 11px;
    color: var(--muted);
    display: flex;
    flex-direction: column;
    gap: 5px;
}
.emu-info code {
    color: #c4b5fd;
}
.checkbox-row {
    display: flex;
    align-items: center;
    gap: 6px;
    color: var(--text);
    margin-top: 3px;
    cursor: pointer;
}
.usage-box {
    background: #0f172a;
    border: 1px solid var(--border);
    border-radius: 6px;
    padding: 8px 10px;
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: 11px;
    color: var(--muted);
}
.usage-box.in-use {
    border-color: rgba(56, 189, 248, 0.38);
}
.usage-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    color: var(--text);
}
.usage-pill {
    font-family: 'JetBrains Mono', monospace;
    font-size: 10.5px;
    padding: 1px 6px;
    border-radius: 999px;
    background: rgba(148, 163, 184, 0.14);
    color: #cbd5e1;
}
.usage-box.in-use .usage-pill {
    background: rgba(56, 189, 248, 0.16);
    color: #bae6fd;
}
.usage-where {
    line-height: 1.4;
}
.usage-where code {
    color: #e2e8f0;
    font-family: 'JetBrains Mono', monospace;
}
.delete-warn {
    background: rgba(239, 68, 68, 0.12);
    border: 1px solid rgba(239, 68, 68, 0.52);
    border-radius: 6px;
    padding: 9px 10px;
    display: flex;
    flex-direction: column;
    gap: 8px;
}
.delete-warn-text {
    font-size: 11.5px;
    line-height: 1.4;
    color: #fecaca;
}
.delete-warn-text code {
    color: #fff;
    font-family: 'JetBrains Mono', monospace;
}
.delete-warn-actions {
    display: flex;
    justify-content: flex-end;
    gap: 6px;
}
.modal-actions {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: 6px;
}
.spacer {
    flex: 1;
}
</style>
