<script setup>
import { ref, computed, watch } from 'vue';
import { EMULATORS, listEmulators } from '../emulators/index.js';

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

const selectedEmulator = computed(() => (emulatorId.value ? EMULATORS[emulatorId.value] : null));

watch(
    () => [props.open, props.moduleData, props.mode],
    () => {
        if (!props.open) return;
        if (props.mode === 'edit' && props.moduleData) {
            name.value = props.moduleData.name;
            defaultScaleShift.value = props.moduleData.defaultScaleShift ?? 0;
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

function submit() {
    emit('save', {
        id: props.moduleData?.id,
        name: name.value,
        defaultScaleShift: Number(defaultScaleShift.value),
        emulatorId: emulatorId.value,
        autoPorts: autoPorts.value,
    });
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
                <label>Default Placement Scale</label>
                <select v-model="defaultScaleShift" class="select">
                    <option :value="0">1x (Same size as internals)</option>
                    <option :value="1">0.5x (2x smaller)</option>
                    <option :value="2">0.25x (4x smaller)</option>
                    <option :value="3">0.125x (8x smaller)</option>
                </select>
            </div>

            <div class="field">
                <label>Optional Fast Behavioral Emulator (src/emulators/*.js)</label>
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

            <div class="modal-actions">
                <button
                    v-if="mode === 'edit' && moduleData && !moduleData.isRoot"
                    class="btn danger"
                    @click="emit('delete', moduleData.id)"
                >
                    Delete Module
                </button>
                <div class="spacer"></div>
                <button class="btn" @click="emit('close')">Cancel</button>
                <button class="btn primary" @click="submit">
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
.field label {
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
