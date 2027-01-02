<script setup>
import { ref, computed, watch, nextTick, onBeforeUnmount, inject } from 'vue';
import { formatWord, parseWord, exportHexDump } from '../core/memory-format.js';
import { useScrollFade } from './use-scroll-fade.js';
import { getRootUiScale } from './ui-scale.js';

const props = defineProps({
    memory: { type: Object, default: null },
    readOnly: { type: Boolean, default: false },
});

const controller = inject('controller');

const COL_OPTIONS = [1, 2, 4, 8, 16];

const drawerHeight = ref(230);
const cols = ref(8);
const addrRadix = ref('hex'); // 'hex' | 'dec' | 'bin'
const dataRadix = ref('hex'); // 'hex' | 'dec' | 'bin'
const showTrail = ref(true);
const followActive = ref(true);
const showPaste = ref(false);
const pasteText = ref('');
const editingAddr = ref(null);
const editDraft = ref('');

const barRef = ref(null);
const gridScrollRef = ref(null);
const barFade = useScrollFade(barRef, 'x');
const gridFade = useScrollFade(gridScrollRef, 'y');

const rows = computed(() => {
    if (!props.memory) return [];
    const perRow = Math.max(1, Number(cols.value) || 8);
    const list = [];
    for (let base = 0; base < props.memory.words.length; base += perRow) {
        const cells = [];
        for (let i = base; i < Math.min(props.memory.words.length, base + perRow); i++) {
            cells.push({
                addr: i,
                val: props.memory.words[i],
                heat: props.memory.heat ? props.memory.heat[i] : 0,
            });
        }
        list.push({ base, cells });
    }
    return list;
});

watch(
    () => props.memory?.activeAddr,
    async (addr) => {
        if (!followActive.value || addr === undefined || !gridScrollRef.value) return;
        await nextTick();
        const el = gridScrollRef.value.querySelector(`[data-addr="${addr}"]`);
        if (el) el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
);

function cellStyle(cell) {
    if (!props.memory || cell.addr === props.memory.activeAddr) return undefined;
    if (!showTrail.value || !cell.heat) return undefined;
    const t = Math.min(1, cell.heat / 255);
    const bgAlpha = (t * 0.28).toFixed(3);
    const borderAlpha = (0.2 + t * 0.65).toFixed(3);
    return {
        backgroundColor: `rgba(56, 189, 248, ${bgAlpha})`,
        borderColor: `rgba(56, 189, 248, ${borderAlpha})`,
        color: t > 0.35 ? '#e0f2fe' : undefined,
    };
}

async function startEdit(addr, val) {
    if (props.readOnly) return;
    editingAddr.value = addr;
    editDraft.value = formatWord(val, props.memory.dataBits, dataRadix.value);
    await nextTick();
    const inputEl = gridScrollRef.value?.querySelector(`[data-addr="${addr}"] .cell-input`);
    if (inputEl) {
        inputEl.focus();
        inputEl.select();
    }
}

function commitEdit(addr) {
    if (editingAddr.value !== addr || !props.memory) return;
    const parsed = parseWord(editDraft.value, props.memory.dataBits, dataRadix.value);
    if (parsed !== null) {
        controller.editMemoryWord(props.memory.compId, addr, parsed);
    }
    editingAddr.value = null;
}

function openPastePanel() {
    if (!props.memory || props.readOnly) return;
    pasteText.value = exportHexDump(props.memory.words, props.memory.dataBits, cols.value === 1 ? 1 : 8);
    showPaste.value = !showPaste.value;
}

function applyPaste() {
    if (!props.memory) return;
    controller.importMemoryHex(props.memory.compId, pasteText.value);
    showPaste.value = false;
}

// --- Draggable top resize handle ---
let resizing = false;
let startY = 0;
let startH = 0;

function onResizeStart(e) {
    resizing = true;
    startY = e.clientY;
    startH = drawerHeight.value;
    document.body.style.cursor = 'ns-resize';
    window.addEventListener('pointermove', onResizeMove);
    window.addEventListener('pointerup', onResizeEnd);
}

function onResizeMove(e) {
    if (!resizing) return;
    const scale = getRootUiScale();
    const maxH = Math.max(220, Math.floor((window.innerHeight * 0.72) / scale));
    const nextH = startH + (startY - e.clientY) / scale;
    drawerHeight.value = Math.round(Math.max(120, Math.min(maxH, nextH)));
}

function onResizeEnd() {
    resizing = false;
    document.body.style.cursor = '';
    window.removeEventListener('pointermove', onResizeMove);
    window.removeEventListener('pointerup', onResizeEnd);
}

onBeforeUnmount(onResizeEnd);
</script>

<template>
    <section v-if="memory" class="mem-drawer" :style="{ height: `${(drawerHeight / 16).toFixed(4)}rem` }">
        <div class="resize-handle" title="Drag to resize Memory View" @pointerdown.prevent="onResizeStart">
            <span class="grip"></span>
        </div>

        <div
            class="drawer-bar-shell scroll-wrap-x"
            :class="{ 'fade-x-left': barFade.fadeStart.value, 'fade-x-right': barFade.fadeEnd.value }"
        >
            <button
                v-if="barFade.fadeStart.value"
                class="scroll-arrow left"
                title="Scroll left"
                aria-label="Scroll left"
                @click="barFade.scrollBy(-160)"
            >
                ‹
            </button>
            <div ref="barRef" class="drawer-bar no-scrollbar">
                <div class="left">
                    <span class="kind-badge" :class="memory.kind.toLowerCase()">{{ memory.kind }}</span>
                    <strong>{{ memory.label }}</strong>
                    <span class="meta">
                        {{ memory.words.length }}×{{ memory.dataBits }}b
                        <template v-if="memory.kind === 'RAM'">
                            ({{ memory.trigger === 'level' ? 'LVL' : 'EDGE' }})
                        </template>
                    </span>
                    <span class="active-pill">
                        @{{ formatWord(memory.activeAddr, memory.addrBits, addrRadix) }}
                        = {{ formatWord(memory.words[memory.activeAddr], memory.dataBits, dataRadix) }}
                    </span>
                </div>

                <div class="right">
                    <label class="ctrl-field" title="Words displayed per row (use 1 for line-by-line microcode)">
                        <span>Cols</span>
                        <select v-model.number="cols" class="mini-select">
                            <option v-for="c in COL_OPTIONS" :key="c" :value="c">{{ c }}</option>
                        </select>
                    </label>

                    <label class="ctrl-field" title="Address display format">
                        <span>Addr</span>
                        <select v-model="addrRadix" class="mini-select">
                            <option value="hex">HEX</option>
                            <option value="dec">DEC</option>
                            <option value="bin">BIN</option>
                        </select>
                    </label>

                    <label class="ctrl-field" title="Data display format">
                        <span>Data</span>
                        <select v-model="dataRadix" class="mini-select">
                            <option value="hex">HEX</option>
                            <option value="dec">DEC</option>
                            <option value="bin">BIN</option>
                        </select>
                    </label>

                    <label class="check-toggle" title="Highlight recently executed addresses with a decay trail">
                        <input v-model="showTrail" type="checkbox" />
                        <span>Trail</span>
                    </label>

                    <label class="check-toggle" title="Auto-scroll active address into view">
                        <input v-model="followActive" type="checkbox" />
                        <span>Follow</span>
                    </label>

                    <button
                        v-if="showTrail"
                        class="btn tiny"
                        title="Reset visited address trail"
                        @click="controller.clearMemoryTrail(memory.compId)"
                    >
                        Clear Trail
                    </button>
                    <span v-if="readOnly" class="ro-mem-badge" title="Project is locked - live read-only inspection">Read-only</span>
                    <template v-else>
                        <button class="btn tiny" :class="{ active: showPaste }" @click="openPastePanel">
                            Paste Hex
                        </button>
                        <button class="btn tiny danger" @click="controller.clearMemory(memory.compId)">Clear</button>
                    </template>
                    <button class="btn tiny" title="Close Memory View" @click="controller.closeMemoryDrawer()">✕</button>
                </div>
            </div>
            <button
                v-if="barFade.fadeEnd.value"
                class="scroll-arrow right"
                title="Scroll right"
                aria-label="Scroll right"
                @click="barFade.scrollBy(160)"
            >
                ›
            </button>
        </div>

        <div v-if="showPaste" class="paste-pane">
            <div class="paste-hint">
                Paste space/newline hex values (supports <code>0x</code> prefixes, <code>#</code>/<code>//</code> comments, <code>addr:</code> jumps, and repeats like <code>4*0a</code>):
            </div>
            <textarea v-model="pasteText" class="paste-area" spellcheck="false"></textarea>
            <div class="paste-actions">
                <button class="btn tiny" @click="showPaste = false">Cancel</button>
                <button class="btn tiny primary" @click="applyPaste">Load Hex into {{ memory.kind }}</button>
            </div>
        </div>

        <div
            v-else
            class="mem-grid-wrap scroll-wrap-y"
            :class="{
                'fade-y-top': gridFade.fadeStart.value,
                'fade-y-bottom': gridFade.fadeEnd.value,
            }"
        >
            <div ref="gridScrollRef" class="mem-grid">
            <div v-for="row in rows" :key="row.base" class="mem-row">
                <span class="addr-col">{{ formatWord(row.base, memory.addrBits, addrRadix) }}:</span>
                <div class="cells-row" :class="{ single: cols === 1 }">
                    <div
                        v-for="cell in row.cells"
                        :key="cell.addr"
                        :data-addr="cell.addr"
                        class="mem-cell"
                        :class="{
                            active: cell.addr === memory.activeAddr,
                            nonzero: cell.val !== 0n && cell.val !== 0,
                            readonly: readOnly,
                        }"
                        :style="cellStyle(cell)"
                        :title="readOnly
                            ? `Addr ${formatWord(cell.addr, memory.addrBits, addrRadix)} (${cell.addr}) - read-only`
                            : `Addr ${formatWord(cell.addr, memory.addrBits, addrRadix)} (${cell.addr}) - click to edit`"
                        @click="startEdit(cell.addr, cell.val)"
                    >
                        <span class="cell-val" :class="{ hidden: editingAddr === cell.addr }">
                            {{ formatWord(cell.val, memory.dataBits, dataRadix) }}
                        </span>
                        <input
                            v-if="editingAddr === cell.addr"
                            v-model="editDraft"
                            class="cell-input"
                            size="1"
                            @click.stop
                            @blur="commitEdit(cell.addr)"
                            @keyup.enter="commitEdit(cell.addr)"
                            @keyup.escape="editingAddr = null"
                        />
                    </div>
                </div>
                </div>
            </div>
        </div>
    </section>
</template>

<style scoped>
.mem-drawer {
    background: #111a2e;
    display: flex;
    flex-direction: column;
    flex-shrink: 0;
    min-height: 7.5rem;
}
.resize-handle {
    height: 0.4375rem;
    background: var(--panel);
    border-top: 1px solid var(--border);
    cursor: ns-resize;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
}
.resize-handle:hover {
    background: #273449;
}
.grip {
    width: 2.25rem;
    height: 0.1875rem;
    border-radius: 999px;
    background: #475569;
}
.drawer-bar-shell {
    height: 2.125rem;
    background: var(--panel);
    border-bottom: 1px solid var(--border);
    flex-shrink: 0;
    overflow: hidden;
}
.drawer-bar {
    height: 100%;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0 0.625rem;
    gap: 0.625rem;
    overflow-x: auto;
    overflow-y: hidden;
}
.left, .right {
    display: flex;
    align-items: center;
    gap: 0.4375rem;
    flex-shrink: 0;
}
.kind-badge {
    font-family: monospace;
    font-size: 0.625rem;
    font-weight: 800;
    padding: 0.125rem 0.3125rem;
    border-radius: 0.1875rem;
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
    font-size: 0.6875rem;
    color: var(--muted);
    white-space: nowrap;
}
.active-pill {
    font-family: monospace;
    font-size: 0.6875rem;
    color: #4ade80;
    background: rgba(34, 197, 94, 0.14);
    border: 1px solid rgba(34, 197, 94, 0.45);
    padding: 1px 0.375rem;
    border-radius: 0.25rem;
    white-space: nowrap;
}
.ctrl-field {
    display: inline-flex;
    align-items: center;
    gap: 0.1875rem;
    font-size: 0.6875rem;
    color: var(--muted);
}
.mini-select {
    background: #0f172a;
    border: 1px solid var(--border);
    border-radius: 0.25rem;
    padding: 0.125rem 0.25rem;
    font-size: 0.6875rem;
    cursor: pointer;
}
.btn.tiny {
    padding: 0.125rem 0.4375rem;
    font-size: 0.6875rem;
}
.check-toggle {
    display: inline-flex;
    align-items: center;
    gap: 0.1875rem;
    font-size: 0.6875rem;
    color: var(--muted);
    cursor: pointer;
    white-space: nowrap;
}
.mem-grid-wrap {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    overflow: hidden;
}
.mem-grid {
    flex: 1;
    min-height: 0;
    overflow: auto;
    padding: 0.375rem 0.625rem;
    font-family: monospace;
    font-size: 0.75rem;
    display: flex;
    flex-direction: column;
    gap: 0.1875rem;
}
.mem-row {
    display: flex;
    align-items: center;
    gap: 0.5rem;
}
.addr-col {
    color: var(--muted);
    min-width: 2.375rem;
    text-align: right;
    font-size: 0.6875rem;
    white-space: nowrap;
}
.cells-row {
    display: flex;
    flex-wrap: nowrap;
    gap: 0.25rem;
}
.cells-row.single {
    flex: 1;
}
.cells-row.single .mem-cell {
    text-align: left;
    padding: 0.125rem 0.5rem;
}
.cells-row.single .cell-input {
    text-align: left;
    padding: 0 0.5rem;
}
.mem-cell {
    position: relative;
    min-width: 2.25rem;
    padding: 0.125rem 0.375rem;
    border-radius: 0.1875rem;
    background: #0f172a;
    border: 1px solid #1e293b;
    color: #64748b;
    text-align: center;
    cursor: pointer;
    white-space: nowrap;
    transition: background-color 0.08s linear, border-color 0.08s linear;
}
.mem-cell:hover {
    border-color: var(--accent);
}
.mem-cell.nonzero {
    color: #e2e8f0;
}
.mem-cell.active {
    background: rgba(34, 197, 94, 0.28) !important;
    border-color: #22c55e !important;
    color: #bbf7d0 !important;
    font-weight: 700;
}
.cell-val.hidden {
    visibility: hidden;
}
.cell-input {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    min-width: 0;
    padding: 0 0.375rem;
    margin: 0;
    background: #020617;
    border: none;
    border-radius: 0.125rem;
    outline: 1px solid var(--accent);
    color: #fff;
    font-family: monospace;
    font-size: 0.75rem;
    text-align: center;
}
.paste-pane {
    flex: 1;
    min-height: 0;
    padding: 0.5rem 0.625rem;
    display: flex;
    flex-direction: column;
    gap: 0.375rem;
}
.paste-hint {
    font-size: 0.6875rem;
    color: var(--muted);
}
.paste-hint code {
    color: #c4b5fd;
}
.paste-area {
    flex: 1;
    background: #0b1120;
    border: 1px solid var(--border);
    border-radius: 0.25rem;
    color: #e2e8f0;
    font-family: monospace;
    font-size: 0.75rem;
    padding: 0.375rem 0.5rem;
    resize: none;
    outline: none;
}
.paste-area:focus {
    border-color: var(--accent);
}
.paste-actions {
    display: flex;
    justify-content: flex-end;
    gap: 0.375rem;
}
.ro-mem-badge {
    font-family: 'JetBrains Mono', monospace;
    font-size: 0.625rem;
    font-weight: 700;
    color: #fde68a;
    background: rgba(245, 158, 11, 0.14);
    border: 1px solid rgba(245, 158, 11, 0.45);
    border-radius: 0.25rem;
    padding: 0.125rem 0.375rem;
}
.mem-cell.readonly {
    cursor: default;
}</style>
