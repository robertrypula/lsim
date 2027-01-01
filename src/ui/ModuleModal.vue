<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue';
import { EMULATORS, listEmulatorGroups } from '../ics/index.js';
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

const EMU_FILTER_TABS = [
    { id: 'all', label: 'All' },
    { id: 'Bistables', label: 'Bistables' },
    { id: 'Storage', label: 'Regs' },
    { id: 'Arithmetic', label: 'Arith' },
    { id: 'Mux', label: 'Mux' },
    { id: 'Gates', label: 'Gates' },
];

const emulatorGroups = listEmulatorGroups();
const name = ref('');
const defaultScaleShift = ref(0);
const emulatorId = ref('');
const emuPickerOpen = ref(false);
const emuSearch = ref('');
const emuCategory = ref('all');
const autoPorts = ref(true);
const confirmDelete = ref(false);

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

const filteredEmulatorGroups = computed(() => {
    const q = emuSearch.value.trim().toLowerCase();
    const cat = emuCategory.value;
    return emulatorGroups
        .filter((g) => {
            if (q || cat === 'all') return true;
            if (cat === 'Gates') return g.label.startsWith('Logic Gates');
            return g.label === cat;
        })
        .map((g) => ({
            label: g.label,
            items: q
                ? g.items.filter(
                    (e) =>
                        e.name.toLowerCase().includes(q) ||
                        e.id.toLowerCase().includes(q) ||
                        g.label.toLowerCase().includes(q)
                )
                : g.items,
        }))
        .filter((g) => g.items.length > 0);
});

watch(
    [() => props.open, () => props.moduleData?.id, () => props.mode],
    () => {
        if (!props.open) return;
        confirmDelete.value = false;
        emuSearch.value = '';
        emuCategory.value = 'all';
        emuPickerOpen.value = false;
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

function selectEmulator(id) {
    emulatorId.value = id;
    emuPickerOpen.value = false;
}

function clearEmulator() {
    emulatorId.value = '';
    emuPickerOpen.value = false;
}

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
        if (emuPickerOpen.value) {
            emuPickerOpen.value = false;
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

            <div class="emu-card" :class="{ active: !!selectedEmulator }">
                <div class="emu-head">
                    <span class="emu-title">Fast Behavioral Emulator</span>
                    <span class="emu-opt-tag">{{ selectedEmulator ? 'Attached' : 'Optional' }}</span>
                </div>

                <!-- Single Clearable Trigger Row -->
                <div class="emu-trigger-row">
                    <button
                        type="button"
                        class="emu-trigger"
                        :class="{ open: emuPickerOpen, selected: !!selectedEmulator, 'has-clear': !!selectedEmulator }"
                        @click="emuPickerOpen = !emuPickerOpen"
                    >
                        <span class="emu-trigger-main">
                            <template v-if="selectedEmulator">
                                <span class="emu-trigger-name">{{ selectedEmulator.name }}</span>
                                <code class="emu-id-chip">{{ selectedEmulator.id }}</code>
                            </template>
                            <span v-else class="emu-trigger-placeholder">None (pure discrete DTL)</span>
                        </span>
                        <span class="emu-caret">{{ emuPickerOpen ? '▴' : '▾' }}</span>
                    </button>
                    <button
                        v-if="selectedEmulator"
                        type="button"
                        class="emu-clear-btn"
                        title="Detach fast emulator (revert to pure discrete DTL)"
                        aria-label="Detach fast emulator"
                        @click="clearEmulator"
                    >
                        ×
                    </button>
                </div>

                <!-- Inline Custom Emulator Picker Widget -->
                <div v-if="emuPickerOpen" class="emu-picker">
                    <div class="emu-picker-top">
                        <input
                            v-model="emuSearch"
                            type="text"
                            class="emu-search-input"
                            placeholder="Filter emulators..."
                            aria-label="Filter emulators"
                        />
                        <div class="emu-chips">
                            <button
                                v-for="tab in EMU_FILTER_TABS"
                                :key="tab.id"
                                type="button"
                                class="emu-chip"
                                :class="{ active: emuCategory === tab.id }"
                                @click="emuCategory = tab.id"
                            >
                                {{ tab.label }}
                            </button>
                        </div>
                    </div>

                    <div class="emu-list">
                        <div v-for="g in filteredEmulatorGroups" :key="g.label" class="emu-group">
                            <div class="emu-group-lbl">{{ g.label }}</div>
                            <button
                                v-for="e in g.items"
                                :key="e.id"
                                type="button"
                                class="emu-opt"
                                :class="{ selected: emulatorId === e.id }"
                                @click="selectEmulator(e.id)"
                            >
                                <span class="emu-opt-name">{{ e.name }}</span>
                                <span class="emu-opt-meta">
                                    <code>{{ e.id }}</code>
                                    <span class="emu-port-count">{{ e.inPorts.length }}→{{ e.outPorts.length }}</span>
                                </span>
                            </button>
                        </div>
                        <div v-if="filteredEmulatorGroups.length === 0" class="emu-empty">
                            No emulators match "{{ emuSearch }}".
                        </div>
                    </div>
                </div>

                <div v-if="selectedEmulator" class="emu-info">
                    <div><strong>Port mapping (by exact PORT label):</strong></div>
                    <div><code>IN:</code> {{ selectedEmulator.inPorts.join(', ') }}</div>
                    <div><code>OUT:</code> {{ selectedEmulator.outPorts.join(', ') }}</div>

                    <label v-if="mode === 'create'" class="checkbox-row">
                        <input v-model="autoPorts" type="checkbox" class="emu-checkbox" />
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
    width: 440px;
    max-width: calc(100vw - 24px);
    max-height: calc(100dvh - 24px);
    overflow-y: auto;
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
.emu-card {
    background: rgba(167, 139, 250, 0.05);
    border: 1px solid rgba(167, 139, 250, 0.24);
    border-radius: 7px;
    padding: 8px 10px;
    display: flex;
    flex-direction: column;
    gap: 7px;
    transition: background 0.14s, border-color 0.14s;
}
.emu-card.active {
    background: rgba(167, 139, 250, 0.12);
    border-color: rgba(196, 181, 253, 0.55);
}
.emu-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
}
.emu-title {
    font-size: 11px;
    font-weight: 600;
    color: #c4b5fd;
}
.emu-opt-tag {
    font-size: 9.5px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.45px;
    color: #a78bfa;
    opacity: 0.85;
}
.emu-card.active .emu-opt-tag {
    color: #ddd6fe;
    opacity: 1;
}
.emu-checkbox {
    accent-color: #a78bfa;
    width: 14px;
    height: 14px;
    margin: 0;
    flex-shrink: 0;
    cursor: pointer;
}
.emu-trigger-row {
    display: flex;
    align-items: stretch;
    width: 100%;
}
.emu-trigger {
    flex: 1;
    min-width: 0;
    min-height: 30px;
    padding: 4px 8px;
    background: #0f172a;
    border: 1px solid rgba(167, 139, 250, 0.36);
    border-radius: 6px;
    color: var(--text);
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    cursor: pointer;
    text-align: left;
    transition: border-color 0.12s, background 0.12s;
}
.emu-trigger.has-clear {
    border-top-right-radius: 0;
    border-bottom-right-radius: 0;
}
.emu-trigger:hover,
.emu-trigger.open {
    border-color: #c4b5fd;
    background: #131f35;
    position: relative;
    z-index: 1;
}
.emu-clear-btn {
    width: 30px;
    flex-shrink: 0;
    margin-left: -1px;
    background: #0f172a;
    border: 1px solid rgba(167, 139, 250, 0.36);
    border-radius: 0 6px 6px 0;
    color: #c4b5fd;
    font-size: 16px;
    line-height: 1;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    transition: background 0.12s, border-color 0.12s, color 0.12s;
}
.emu-clear-btn:hover {
    background: rgba(239, 68, 68, 0.18);
    border-color: rgba(248, 113, 113, 0.65);
    color: #fecaca;
    position: relative;
    z-index: 2;
}
.emu-trigger-main {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    flex-wrap: wrap;
}
.emu-trigger-name {
    font-size: 12px;
    font-weight: 600;
    color: #f1f5f9;
}
.emu-trigger-placeholder {
    font-size: 12px;
    color: var(--muted);
}
.emu-id-chip {
    font-family: 'JetBrains Mono', monospace;
    font-size: 10px;
    color: #c4b5fd;
    background: rgba(167, 139, 250, 0.16);
    border: 1px solid rgba(167, 139, 250, 0.35);
    border-radius: 4px;
    padding: 1px 5px;
}
.emu-caret {
    font-size: 11px;
    color: #c4b5fd;
    flex-shrink: 0;
}
.emu-picker {
    background: #0b1324;
    border: 1px solid rgba(167, 139, 250, 0.38);
    border-radius: 6px;
    overflow: hidden;
    display: flex;
    flex-direction: column;
}
.emu-picker-top {
    padding: 6px;
    background: #101b30;
    border-bottom: 1px solid rgba(51, 65, 85, 0.75);
    display: flex;
    flex-direction: column;
    gap: 5px;
}
.emu-search-input {
    width: 100%;
    height: 26px;
    padding: 0 8px;
    background: #0f172a;
    border: 1px solid var(--border);
    border-radius: 5px;
    color: var(--text);
    font-size: 11.5px;
    outline: none;
}
.emu-search-input:focus {
    border-color: #a78bfa;
}
.emu-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
}
.emu-chip {
    height: 20px;
    padding: 0 7px;
    border-radius: 999px;
    border: 1px solid var(--border);
    background: rgba(30, 41, 59, 0.75);
    color: var(--muted);
    font-size: 10.5px;
    font-weight: 600;
    cursor: pointer;
    transition: background 0.12s, border-color 0.12s, color 0.12s;
}
.emu-chip:hover {
    color: var(--text);
    border-color: #64748b;
}
.emu-chip.active {
    background: rgba(167, 139, 250, 0.22);
    border-color: rgba(196, 181, 253, 0.65);
    color: #ede9fe;
}
.emu-list {
    max-height: 172px;
    overflow-y: auto;
    padding: 4px;
    display: flex;
    flex-direction: column;
    gap: 4px;
}
.emu-group {
    display: flex;
    flex-direction: column;
    gap: 2px;
}
.emu-group-lbl {
    font-size: 9.5px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.55px;
    color: #94a3b8;
    padding: 3px 6px 1px;
}
.emu-opt {
    width: 100%;
    padding: 5px 7px;
    background: transparent;
    border: 1px solid transparent;
    border-radius: 5px;
    color: var(--text);
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    cursor: pointer;
    text-align: left;
    transition: background 0.1s, border-color 0.1s;
}
.emu-opt:hover {
    background: rgba(30, 41, 59, 0.85);
    border-color: rgba(71, 85, 105, 0.7);
}
.emu-opt.selected {
    background: rgba(167, 139, 250, 0.2);
    border-color: rgba(196, 181, 253, 0.62);
}
.emu-opt-name {
    font-size: 11.5px;
    font-weight: 500;
    color: #e2e8f0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
.emu-opt-meta {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    flex-shrink: 0;
}
.emu-opt-meta code {
    font-family: 'JetBrains Mono', monospace;
    font-size: 10px;
    color: #c4b5fd;
}
.emu-port-count {
    font-family: 'JetBrains Mono', monospace;
    font-size: 9.5px;
    color: #64748b;
}
.emu-empty {
    padding: 12px 8px;
    text-align: center;
    font-size: 11.5px;
    color: var(--muted);
}
.emu-info {
    background: rgba(15, 23, 42, 0.85);
    border: 1px solid rgba(167, 139, 250, 0.28);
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
