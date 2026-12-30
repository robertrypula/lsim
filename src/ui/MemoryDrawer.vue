<script setup>
import { ref, computed, watch, nextTick } from 'vue';
import { formatWord, parseWord, exportFalstadHex } from '../core/memoryFormat.js';

const props = defineProps({
    memory: { type: Object, default: null },
});

const emit = defineEmits(['close', 'editWord', 'importHex', 'clear']);

const radix = ref('hex'); // 'hex' | 'dec' | 'bin'
const followActive = ref(true);
const showPaste = ref(false);
const pasteText = ref('');
const editingAddr = ref(null);
const editDraft = ref('');
const gridScrollRef = ref(null);

const cols = computed(() => (radix.value === 'bin' ? 4 : 8));

const rows = computed(() => {
    if (!props.memory) return [];
    const perRow = cols.value;
    const list = [];
    for (let base = 0; base < props.memory.words.length; base += perRow) {
        const cells = [];
        for (let i = base; i < Math.min(props.memory.words.length, base + perRow); i++) {
            cells.push({ addr: i, val: props.memory.words[i] });
        }
        list.push({ base, cells });
    }
    return list;
});

// Auto-scroll active addressed word into view while CPU runs
watch(
    () => props.memory?.activeAddr,
    async (addr) => {
        if (!followActive.value || addr === undefined || !gridScrollRef.value) return;
        await nextTick();
        const el = gridScrollRef.value.querySelector(`[data-addr="${addr}"]`);
        if (el) el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
);

function startEdit(addr, val) {
    editingAddr.value = addr;
    editDraft.value = formatWord(val, props.memory.dataBits, radix.value);
}

function commitEdit(addr) {
    if (editingAddr.value !== addr || !props.memory) return;
    const parsed = parseWord(editDraft.value, props.memory.dataBits, radix.value);
    if (parsed !== null) {
        emit('editWord', { compId: props.memory.compId, addr, value: parsed });
    }
    editingAddr.value = null;
}

function openPastePanel() {
    if (!props.memory) return;
    pasteText.value = exportFalstadHex(props.memory.words, props.memory.dataBits, 8);
    showPaste.value = !showPaste.value;
}

function applyPaste() {
    if (!props.memory) return;
    emit('importHex', { compId: props.memory.compId, text: pasteText.value });
    showPaste.value = false;
}
</script>

<template>
    <section v-if="memory" class="mem-drawer">
        <div class="drawer-bar">
            <div class="left">
                <span class="kind-badge" :class="memory.kind.toLowerCase()">{{ memory.kind }}</span>
                <strong>{{ memory.label }}</strong>
                <span class="meta">
                    {{ memory.words.length }}×{{ memory.dataBits }}-bit
                    <template v-if="memory.kind === 'RAM'">
                        ({{ memory.trigger === 'level' ? 'Level WE' : 'Rising CLK+WE' }})
                    </template>
                </span>
                <span class="active-pill">
                    Active @{{ formatWord(memory.activeAddr, memory.addrBits, radix) }}
                    = {{ formatWord(memory.words[memory.activeAddr], memory.dataBits, radix) }}
                </span>
            </div>

            <div class="right">
                <div class="radix-group">
                    <button class="btn tiny" :class="{ active: radix === 'hex' }" @click="radix = 'hex'">HEX</button>
                    <button class="btn tiny" :class="{ active: radix === 'dec' }" @click="radix = 'dec'">DEC</button>
                    <button class="btn tiny" :class="{ active: radix === 'bin' }" @click="radix = 'bin'">BIN</button>
                </div>

                <label class="follow-toggle">
                    <input v-model="followActive" type="checkbox" />
                    <span>Follow Active</span>
                </label>

                <button class="btn tiny" :class="{ active: showPaste }" @click="openPastePanel">
                    Paste Falstad Hex
                </button>
                <button class="btn tiny danger" @click="emit('clear', memory.compId)">Clear</button>
                <button class="btn tiny" title="Close Memory View" @click="emit('close')">✕</button>
            </div>
        </div>

        <div v-if="showPaste" class="paste-pane">
            <div class="paste-hint">
                Paste space/newline hex bytes (Falstad/Logisim format: supports <code>0x</code>, comments, <code>addr:</code> jumps, and repeats like <code>4*0a</code>):
            </div>
            <textarea v-model="pasteText" class="paste-area" spellcheck="false"></textarea>
            <div class="paste-actions">
                <button class="btn tiny" @click="showPaste = false">Cancel</button>
                <button class="btn tiny primary" @click="applyPaste">Load Hex into {{ memory.kind }}</button>
            </div>
        </div>

        <div v-else ref="gridScrollRef" class="mem-grid">
            <div v-for="row in rows" :key="row.base" class="mem-row">
                <span class="addr-col">{{ formatWord(row.base, memory.addrBits, 'hex') }}:</span>
                <div class="cells-row">
                    <div
                        v-for="cell in row.cells"
                        :key="cell.addr"
                        :data-addr="cell.addr"
                        class="mem-cell"
                        :class="{
                            active: cell.addr === memory.activeAddr,
                            nonzero: cell.val !== 0,
                        }"
                        :title="`Addr ${formatWord(cell.addr, memory.addrBits, 'hex')} (${cell.addr}) — click to edit`"
                        @click="startEdit(cell.addr, cell.val)"
                    >
                        <input
                            v-if="editingAddr === cell.addr"
                            v-model="editDraft"
                            class="cell-input"
                            autofocus
                            @click.stop
                            @blur="commitEdit(cell.addr)"
                            @keyup.enter="commitEdit(cell.addr)"
                            @keyup.escape="editingAddr = null"
                        />
                        <span v-else>{{ formatWord(cell.val, memory.dataBits, radix) }}</span>
                    </div>
                </div>
            </div>
        </div>
    </section>
</template>

<style scoped>
.mem-drawer {
    height: 215px;
    background: #111a2e;
    border-top: 2px solid var(--border);
    display: flex;
    flex-direction: column;
    flex-shrink: 0;
}
.drawer-bar {
    height: 34px;
    background: var(--panel);
    border-bottom: 1px solid var(--border);
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0 10px;
    gap: 10px;
}
.left, .right {
    display: flex;
    align-items: center;
    gap: 8px;
}
.kind-badge {
    font-family: monospace;
    font-size: 10px;
    font-weight: 800;
    padding: 2px 5px;
    border-radius: 3px;
}
.kind-badge.rom {
    background: rgba(167, 139, 250, 0.2);
    color: #c4b5fd;
    border: 1px solid rgba(167, 139, 250, 0.5);
}
.kind-badge.ram {
    background: rgba(56, 189, 248, 0.2);
    color: #7dd3fc;
    border: 1px solid rgba(56, 189, 248, 0.5);
}
.meta {
    font-size: 11px;
    color: var(--muted);
}
.active-pill {
    font-family: monospace;
    font-size: 11px;
    color: #4ade80;
    background: rgba(34, 197, 94, 0.14);
    border: 1px solid rgba(34, 197, 94, 0.45);
    padding: 1px 6px;
    border-radius: 4px;
}
.radix-group {
    display: flex;
    gap: 2px;
}
.btn.tiny {
    padding: 2px 7px;
    font-size: 11px;
}
.follow-toggle {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-size: 11px;
    color: var(--muted);
    cursor: pointer;
}
.mem-grid {
    flex: 1;
    overflow-y: auto;
    padding: 6px 10px;
    font-family: monospace;
    font-size: 12px;
    display: flex;
    flex-direction: column;
    gap: 3px;
}
.mem-row {
    display: flex;
    align-items: center;
    gap: 8px;
}
.addr-col {
    color: var(--muted);
    min-width: 34px;
    text-align: right;
    font-size: 11px;
}
.cells-row {
    display: flex;
    flex-wrap: nowrap;
    gap: 4px;
}
.mem-cell {
    min-width: 36px;
    padding: 2px 6px;
    border-radius: 3px;
    background: #0f172a;
    border: 1px solid #1e293b;
    color: #64748b;
    text-align: center;
    cursor: pointer;
}
.mem-cell:hover {
    border-color: var(--accent);
}
.mem-cell.nonzero {
    color: #e2e8f0;
}
.mem-cell.active {
    background: rgba(34, 197, 94, 0.24);
    border-color: #22c55e;
    color: #bbf7d0;
    font-weight: 700;
}
.cell-input {
    width: 100%;
    min-width: 36px;
    max-width: 120px;
    background: #020617;
    border: none;
    outline: none;
    color: #fff;
    font-family: monospace;
    font-size: 12px;
    text-align: center;
}
.paste-pane {
    flex: 1;
    padding: 8px 10px;
    display: flex;
    flex-direction: column;
    gap: 6px;
}
.paste-hint {
    font-size: 11px;
    color: var(--muted);
}
.paste-hint code {
    color: #c4b5fd;
}
.paste-area {
    flex: 1;
    background: #0b1120;
    border: 1px solid var(--border);
    border-radius: 4px;
    color: #e2e8f0;
    font-family: monospace;
    font-size: 12px;
    padding: 6px 8px;
    resize: none;
    outline: none;
}
.paste-area:focus {
    border-color: var(--accent);
}
.paste-actions {
    display: flex;
    justify-content: flex-end;
    gap: 6px;
}
</style>
