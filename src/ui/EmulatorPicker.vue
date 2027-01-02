<script setup>
import { ref, computed } from 'vue';
import { EMULATORS, listEmulatorGroups } from '../ics/index.js';

const props = defineProps({
    modelValue: { type: String, default: '' },
    mode: { type: String, default: 'create' }, // 'create' | 'edit'
    autoPorts: { type: Boolean, default: true },
    moduleId: { type: String, default: '' },
});

const emit = defineEmits(['update:modelValue', 'update:autoPorts', 'generatePorts']);

const EMU_FILTER_TABS = [
    { id: 'all', label: 'All' },
    { id: 'Bistables', label: 'Bistables' },
    { id: 'Storage', label: 'Regs' },
    { id: 'Arithmetic', label: 'Arith' },
    { id: 'Mux', label: 'Mux' },
    { id: 'Gates', label: 'Gates' },
];

const emulatorGroups = listEmulatorGroups();
const pickerOpen = ref(false);
const searchQuery = ref('');
const activeCategory = ref('all');

const selectedEmulator = computed(() => (props.modelValue ? EMULATORS[props.modelValue] : null));

const filteredGroups = computed(() => {
    const q = searchQuery.value.trim().toLowerCase();
    const cat = activeCategory.value;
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

function selectEmulator(id) {
    emit('update:modelValue', id);
    pickerOpen.value = false;
}

function clearEmulator() {
    emit('update:modelValue', '');
    pickerOpen.value = false;
}

function reset() {
    searchQuery.value = '';
    activeCategory.value = 'all';
    pickerOpen.value = false;
}

function isOpen() {
    return pickerOpen.value;
}

function closePicker() {
    pickerOpen.value = false;
}

defineExpose({ reset, isOpen, closePicker });
</script>

<template>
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
                :class="{ open: pickerOpen, 'has-clear': !!selectedEmulator }"
                @click="pickerOpen = !pickerOpen"
            >
                <span class="emu-trigger-main">
                    <template v-if="selectedEmulator">
                        <span class="emu-trigger-name">{{ selectedEmulator.name }}</span>
                        <code class="emu-id-chip">{{ selectedEmulator.id }}</code>
                    </template>
                    <span v-else class="emu-trigger-placeholder">None (pure discrete DTL)</span>
                </span>
                <span class="emu-caret">{{ pickerOpen ? '▴' : '▾' }}</span>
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
        <div v-if="pickerOpen" class="emu-picker">
            <div class="emu-picker-top">
                <input
                    v-model="searchQuery"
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
                        :class="{ active: activeCategory === tab.id }"
                        @click="activeCategory = tab.id"
                    >
                        {{ tab.label }}
                    </button>
                </div>
            </div>

            <div class="emu-list">
                <div v-for="g in filteredGroups" :key="g.label" class="emu-group">
                    <div class="emu-group-lbl">{{ g.label }}</div>
                    <button
                        v-for="e in g.items"
                        :key="e.id"
                        type="button"
                        class="emu-opt"
                        :class="{ selected: modelValue === e.id }"
                        @click="selectEmulator(e.id)"
                    >
                        <span class="emu-opt-name">{{ e.name }}</span>
                        <span class="emu-opt-meta">
                            <code>{{ e.id }}</code>
                            <span class="emu-port-count">{{ e.inPorts.length }}→{{ e.outPorts.length }}</span>
                        </span>
                    </button>
                </div>
                <div v-if="filteredGroups.length === 0" class="emu-empty">
                    No emulators match "{{ searchQuery }}".
                </div>
            </div>
        </div>

        <div v-if="selectedEmulator" class="emu-info">
            <div><strong>Port mapping (by exact PORT label):</strong></div>
            <div><code>IN:</code> {{ selectedEmulator.inPorts.join(', ') }}</div>
            <div><code>OUT:</code> {{ selectedEmulator.outPorts.join(', ') }}</div>

            <label v-if="mode === 'create'" class="checkbox-row">
                <input
                    :checked="autoPorts"
                    type="checkbox"
                    class="emu-checkbox"
                    @change="emit('update:autoPorts', $event.target.checked)"
                />
                <span>Auto-generate these PORT components on creation</span>
            </label>

            <button
                v-else
                type="button"
                class="btn"
                @click="emit('generatePorts', { id: moduleId, emulatorId: modelValue })"
            >
                Generate Missing Emulator Ports
            </button>
        </div>
    </div>
</template>

<style scoped>
.emu-card {
    background: rgba(167, 139, 250, 0.05);
    border: 1px solid rgba(167, 139, 250, 0.24);
    border-radius: 0.4375rem;
    padding: 0.5rem 0.625rem;
    display: flex;
    flex-direction: column;
    gap: 0.4375rem;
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
    gap: 0.5rem;
}
.emu-title {
    font-size: 0.6875rem;
    font-weight: 600;
    color: #c4b5fd;
}
.emu-opt-tag {
    font-size: 0.59375rem;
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
    width: 0.875rem;
    height: 0.875rem;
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
    min-height: 1.875rem;
    padding: 0.25rem 0.5rem;
    background: #0f172a;
    border: 1px solid rgba(167, 139, 250, 0.36);
    border-radius: 0.375rem;
    color: var(--text);
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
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
    width: 1.875rem;
    flex-shrink: 0;
    margin-left: -1px;
    background: #0f172a;
    border: 1px solid rgba(167, 139, 250, 0.36);
    border-radius: 0 0.375rem 0.375rem 0;
    color: #c4b5fd;
    font-size: 1rem;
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
    gap: 0.375rem;
    min-width: 0;
    flex-wrap: wrap;
}
.emu-trigger-name {
    font-size: 0.75rem;
    font-weight: 600;
    color: #f1f5f9;
}
.emu-trigger-placeholder {
    font-size: 0.75rem;
    color: var(--muted);
}
.emu-id-chip {
    font-family: 'JetBrains Mono', monospace;
    font-size: 0.625rem;
    color: #c4b5fd;
    background: rgba(167, 139, 250, 0.16);
    border: 1px solid rgba(167, 139, 250, 0.35);
    border-radius: 0.25rem;
    padding: 1px 0.3125rem;
}
.emu-caret {
    font-size: 0.6875rem;
    color: #c4b5fd;
    flex-shrink: 0;
}
.emu-picker {
    background: #0b1324;
    border: 1px solid rgba(167, 139, 250, 0.38);
    border-radius: 0.375rem;
    overflow: hidden;
    display: flex;
    flex-direction: column;
}
.emu-picker-top {
    padding: 0.375rem;
    background: #101b30;
    border-bottom: 1px solid rgba(51, 65, 85, 0.75);
    display: flex;
    flex-direction: column;
    gap: 0.3125rem;
}
.emu-search-input {
    width: 100%;
    height: 1.625rem;
    padding: 0 0.5rem;
    background: #0f172a;
    border: 1px solid var(--border);
    border-radius: 0.3125rem;
    color: var(--text);
    font-size: 0.71875rem;
    outline: none;
}
.emu-search-input:focus {
    border-color: #a78bfa;
}
.emu-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem;
}
.emu-chip {
    height: 1.25rem;
    padding: 0 0.4375rem;
    border-radius: 999px;
    border: 1px solid var(--border);
    background: rgba(30, 41, 59, 0.75);
    color: var(--muted);
    font-size: 0.65625rem;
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
    max-height: 10.75rem;
    overflow-y: auto;
    padding: 0.25rem;
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
}
.emu-group {
    display: flex;
    flex-direction: column;
    gap: 0.125rem;
}
.emu-group-lbl {
    font-size: 0.59375rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.55px;
    color: #94a3b8;
    padding: 0.1875rem 0.375rem 1px;
}
.emu-opt {
    width: 100%;
    padding: 0.3125rem 0.4375rem;
    background: transparent;
    border: 1px solid transparent;
    border-radius: 0.3125rem;
    color: var(--text);
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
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
    font-size: 0.71875rem;
    font-weight: 500;
    color: #e2e8f0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
.emu-opt-meta {
    display: inline-flex;
    align-items: center;
    gap: 0.375rem;
    flex-shrink: 0;
}
.emu-opt-meta code {
    font-family: 'JetBrains Mono', monospace;
    font-size: 0.625rem;
    color: #c4b5fd;
}
.emu-port-count {
    font-family: 'JetBrains Mono', monospace;
    font-size: 0.59375rem;
    color: #64748b;
}
.emu-empty {
    padding: 0.75rem 0.5rem;
    text-align: center;
    font-size: 0.71875rem;
    color: var(--muted);
}
.emu-info {
    background: rgba(15, 23, 42, 0.85);
    border: 1px solid rgba(167, 139, 250, 0.28);
    border-radius: 0.375rem;
    padding: 0.5rem 0.625rem;
    font-size: 0.6875rem;
    color: var(--muted);
    display: flex;
    flex-direction: column;
    gap: 0.3125rem;
}
.emu-info code {
    color: #c4b5fd;
}
.checkbox-row {
    display: flex;
    align-items: center;
    gap: 0.375rem;
    color: var(--text);
    margin-top: 0.1875rem;
    cursor: pointer;
}</style>
