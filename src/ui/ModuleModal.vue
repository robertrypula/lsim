<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue';
import {
    MIN_MODULE_SCALE_SHIFT,
    MAX_MODULE_SCALE_SHIFT,
    clampModuleScaleShift,
    moduleScaleFromShift,
    formatScaleMultiplier,
} from '../core/geometry.js';
import EmulatorPicker from './EmulatorPicker.vue';

const props = defineProps({
    open: Boolean,
    mode: { type: String, default: 'create' }, // 'create' | 'edit'
    moduleData: { type: Object, default: null },
});

const emit = defineEmits(['close', 'save', 'delete', 'generatePorts']);

const name = ref('');
const defaultScaleShift = ref(0);
const emulatorId = ref('');
const autoPorts = ref(true);
const confirmDelete = ref(false);
const emuPickerRef = ref(null);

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
        confirmDelete.value = false;
        emuPickerRef.value?.reset();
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
    if (!confirmDelete.value) {
        confirmDelete.value = true;
        return;
    }
    emit('delete', { id: props.moduleData.id, force: true });
}

let backdropDownOnSelf = false;

function onBackdropPointerDown(e) {
    backdropDownOnSelf = e.target === e.currentTarget;
}

function onBackdropClick(e) {
    if (backdropDownOnSelf && e.target === e.currentTarget) {
        emit('close');
    }
    backdropDownOnSelf = false;
}

function handleKeyDown(e) {
    if (props.open && e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (emuPickerRef.value?.isOpen()) {
            emuPickerRef.value.closePicker();
            return;
        }
        emit('close');
    }
}

onMounted(() => {
    window.addEventListener('keydown', handleKeyDown, true);
});

onBeforeUnmount(() => {
    window.removeEventListener('keydown', handleKeyDown, true);
});
</script>

<template>
    <div v-if="open" class="backdrop" @pointerdown="onBackdropPointerDown" @click="onBackdropClick">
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

            <EmulatorPicker
                ref="emuPickerRef"
                v-model="emulatorId"
                v-model:auto-ports="autoPorts"
                :mode="mode"
                :module-id="moduleData?.id || ''"
                @generate-ports="(payload) => emit('generatePorts', payload)"
            />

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
                    Not currently placed in any schematic.
                </div>
            </div>

            <!-- Inline confirmation warning before deleting any custom module (used or unused) -->
            <div v-if="confirmDelete && mode === 'edit' && moduleData && !moduleData.isRoot" class="delete-warn">
                <div v-if="usageCount > 0" class="delete-warn-text">
                    <strong>Module is in use!</strong> Deleting <code>{{ moduleData?.name }}</code> will also remove
                    <strong>{{ usageCount }}</strong> placed instance{{ usageCount === 1 ? '' : 's' }} from your circuit (Ctrl+Z to undo).
                </div>
                <div v-else class="delete-warn-text">
                    <strong>Delete module?</strong> Are you sure you want to delete <code>{{ moduleData?.name }}</code>? (Ctrl+Z to undo)
                </div>
                <div class="delete-warn-actions">
                    <button type="button" class="btn" @click="confirmDelete = false">Cancel</button>
                    <button type="button" class="btn danger" @click="requestDelete">
                        <template v-if="usageCount > 0">
                            Delete &amp; Remove {{ usageCount }} Instance{{ usageCount === 1 ? '' : 's' }}
                        </template>
                        <template v-else>
                            Delete Module
                        </template>
                    </button>
                </div>
            </div>

            <div class="modal-actions">
                <button
                    v-if="mode === 'edit' && moduleData && !moduleData.isRoot && !confirmDelete"
                    type="button"
                    class="btn danger"
                    @click="requestDelete"
                >
                    Delete Module
                </button>
                <div class="spacer"></div>
                <button type="button" class="btn" @click="emit('close')">Cancel</button>
                <button type="button" class="btn primary" @click="submit">
                    {{ mode === 'edit' ? 'Save' : 'Create' }}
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
    width: 27.5rem;
    max-width: calc(100vw - 1.5rem);
    max-height: calc(100dvh - 1.5rem);
    overflow-y: auto;
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 0.5rem;
    padding: 1rem;
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    box-shadow: 0 1.25rem 3.125rem rgba(0, 0, 0, 0.5);
}
.modal h3 {
    margin: 0 0 0.25rem;
    font-size: 0.9375rem;
}
.field {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
}
.field-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
}
.field label {
    font-size: 0.6875rem;
    color: var(--muted);
}
.link-btn {
    background: transparent;
    border: none;
    color: var(--accent);
    font-size: 0.6875rem;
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
    border-radius: 0.3125rem;
    overflow: hidden;
    height: 1.875rem;
}
.step-btn {
    width: 1.875rem;
    height: 100%;
    background: #1e293b;
    border: none;
    color: var(--text);
    font-size: 0.875rem;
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
    gap: 0.5rem;
    font-size: 0.75rem;
    padding: 0 0.5rem;
}
.step-val strong {
    font-family: 'JetBrains Mono', monospace;
    color: var(--text);
}
.step-desc {
    font-size: 0.6875rem;
    color: var(--muted);
}
.usage-box {
    background: #0f172a;
    border: 1px solid var(--border);
    border-radius: 0.375rem;
    padding: 0.5rem 0.625rem;
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    font-size: 0.6875rem;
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
    font-size: 0.65625rem;
    padding: 1px 0.375rem;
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
    border-radius: 0.375rem;
    padding: 0.5625rem 0.625rem;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
}
.delete-warn-text {
    font-size: 0.71875rem;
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
    gap: 0.375rem;
}
.modal-actions {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    margin-top: 0.375rem;
}
.spacer {
    flex: 1;
}</style>
