<script setup>
import { ref } from 'vue';
import { PRIMITIVE_LIST } from '../core/model.js';
import { useScrollFade } from './use-scroll-fade.js';

defineProps({
    ui: { type: Object, required: true },
    width: { type: Number, default: 232 },
});

const emit = defineEmits(['place', 'openModule', 'newModule', 'editModule', 'forkStandard']);

const GROUPS = [
    { id: 'logic', title: 'DTL Logic' },
    { id: 'io', title: 'Controls & Displays' },
    { id: 'mem', title: 'Memory' },
    { id: 'struct', title: 'Module & Notes' },
];

const scrollRef = ref(null);
const { fadeStart, fadeEnd } = useScrollFade(scrollRef, 'y');

function itemsInGroup(groupId) {
    return PRIMITIVE_LIST.filter((p) => p.group === groupId);
}
</script>

<template>
    <aside class="sidebar-shell" :style="{ width: `${width}px` }">
        <div
            ref="scrollRef"
            class="sidebar"
            :class="{ 'fade-y-top': fadeStart, 'fade-y-bottom': fadeEnd }"
        >
            <div v-for="g in GROUPS" :key="g.id" class="section">
                <div class="section-title">{{ g.title }}</div>
                <div class="palette-list">
                    <button
                        v-for="p in itemsInGroup(g.id)"
                        :key="p.id"
                        class="palette-item"
                        :class="{ active: ui.tool === 'place' && ui.placeModuleId === p.id }"
                        :disabled="ui.isReadOnlyView"
                        @click="emit('place', p.id)"
                    >
                        <span class="badge" :class="p.group">{{ p.short }}</span>
                        <span class="label">{{ p.name }}</span>
                        <span class="key">{{ p.shortcut.toUpperCase() }}</span>
                    </button>
                </div>
            </div>

            <div class="section">
                <div class="section-head">
                    <span class="section-title">Standard ICs</span>
                    <span class="std-tag">Built-in</span>
                </div>
                <div class="palette-list">
                    <div
                        v-for="m in ui.standardModules"
                        :key="m.id"
                        class="module-row"
                    >
                        <button
                            class="palette-item grow"
                            :class="{ active: ui.tool === 'place' && ui.placeModuleId === m.id }"
                            :disabled="ui.isReadOnlyView"
                            :title="`Place ${m.name} (${m.category})`"
                            @click="emit('place', m.id)"
                        >
                            <span class="badge std">STD</span>
                            <span class="label">{{ m.name }}</span>
                        </button>
                        <button
                            class="icon-btn"
                            title="Inspect discrete DTL internals (read-only)"
                            @click="emit('openModule', m.id)"
                        >
                            View
                        </button>
                        <button
                            class="icon-btn"
                            title="Copy into My Modules to customize"
                            @click="emit('forkStandard', m.id)"
                        >
                            Fork
                        </button>
                    </div>
                </div>
            </div>

            <div class="section">
                <div class="section-head">
                    <span class="section-title">My Modules</span>
                    <button class="btn tiny" @click="emit('newModule')">+ New</button>
                </div>
                <div class="palette-list">
                    <div
                        v-for="m in ui.modules.filter((x) => !x.isRoot)"
                        :key="m.id"
                        class="module-row"
                    >
                        <button
                            class="palette-item grow"
                            :class="{ active: ui.tool === 'place' && ui.placeModuleId === m.id }"
                            :disabled="ui.isReadOnlyView || m.id === ui.activeModuleId"
                            :title="m.id === ui.activeModuleId ? 'Cannot place a module inside itself' : 'Click to place instance'"
                            @click="emit('place', m.id)"
                        >
                            <span class="badge mod">IC</span>
                            <span class="label">{{ m.name }}</span>
                            <span v-if="m.defaultScaleShift > 0" class="key">1/{{ 1 << m.defaultScaleShift }}x</span>
                        </button>
                        <button class="icon-btn" title="Open schematic" @click="emit('openModule', m.id)">Edit</button>
                        <button class="icon-btn" title="Module settings" @click="emit('editModule', m)">⚙</button>
                    </div>
                    <div v-if="ui.modules.filter((x) => !x.isRoot).length === 0" class="empty-hint">
                        No custom modules yet. Click "+ New" or Fork a Standard IC.
                    </div>
                </div>
            </div>

            <div v-if="ui.statusMessage" class="status-warn">
                {{ ui.statusMessage }}
            </div>

            <div class="help-box">
                <div><strong>Quick Controls</strong></div>
                <div>• Click-drag <strong>Diode</strong> for diagonal placement</div>
                <div>• Double-click <strong>ROM/RAM</strong> for live editor</div>
                <div>• Uncheck <strong>Fast Emulator</strong> to X-Ray ICs</div>
                <div>• <code>Ctrl+C/V/D</code> copy, paste, duplicate</div>
                <div>• <code>R</code> rotate, <code>X</code> / <code>Y</code> flip X/Y</div>
                <div>• Box-drag bus ends + <code>Arrows</code></div>
                <div v-if="ui.isSubmoduleView" class="sub-tip">
                    Submodule view: click any <strong>PORT</strong> diamond to toggle a test input.
                </div>
            </div>
        </div>
    </aside>
</template>

<style scoped>
.sidebar-shell {
    background: var(--panel-alt);
    border-right: 1px solid var(--border);
    flex-shrink: 0;
    min-height: 0;
    display: flex;
    flex-direction: column;
}
.sidebar {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    padding: 8px 9px;
    gap: 10px;
    overflow-y: auto;
}
.section-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 5px;
}
.section-title {
    font-size: 10px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.6px;
    color: var(--muted);
    margin-bottom: 4px;
}
.section-head .section-title {
    margin-bottom: 0;
}
.std-tag {
    font-size: 9px;
    font-family: monospace;
    color: #7dd3fc;
    background: rgba(56, 189, 248, 0.14);
    border: 1px solid rgba(56, 189, 248, 0.35);
    border-radius: 3px;
    padding: 1px 4px;
}
.palette-list {
    display: flex;
    flex-direction: column;
    gap: 3px;
}
.palette-item {
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 5px;
    padding: 5px 7px;
    display: flex;
    align-items: center;
    gap: 7px;
    cursor: pointer;
    text-align: left;
}
.palette-item:hover:not(:disabled) {
    border-color: #475569;
    background: #253349;
}
.palette-item.active {
    border-color: var(--accent);
    background: var(--accent-dim);
}
.palette-item:disabled {
    opacity: 0.45;
    cursor: not-allowed;
}
.palette-item.grow {
    flex: 1;
    min-width: 0;
}
.badge {
    font-size: 9px;
    font-weight: 700;
    font-family: monospace;
    background: #0f172a;
    color: var(--high);
    border: 1px solid #334155;
    border-radius: 3px;
    padding: 1px 4px;
    min-width: 34px;
    text-align: center;
}
.badge.mem {
    color: #c4b5fd;
}
.badge.io {
    color: #7dd3fc;
}
.badge.struct {
    color: #fde68a;
}
.badge.std {
    color: #38bdf8;
}
.badge.mod {
    color: #c4b5fd;
}
.label {
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 12px;
}
.key {
    font-size: 10px;
    color: var(--muted);
    font-family: monospace;
}
.module-row {
    display: flex;
    gap: 3px;
}
.icon-btn {
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 5px;
    padding: 0 5px;
    font-size: 11px;
    cursor: pointer;
    color: var(--muted);
}
.icon-btn:hover {
    color: var(--text);
    border-color: #475569;
}
.btn.tiny {
    padding: 2px 7px;
    font-size: 11px;
}
.empty-hint {
    font-size: 11px;
    color: var(--muted);
    padding: 4px 2px;
}
.status-warn {
    background: rgba(245, 158, 11, 0.14);
    border: 1px solid rgba(245, 158, 11, 0.5);
    color: #fde68a;
    border-radius: 5px;
    padding: 6px 8px;
    font-size: 11px;
    line-height: 1.35;
}
.help-box {
    margin-top: auto;
    background: rgba(15, 23, 42, 0.6);
    border: 1px solid var(--border);
    border-radius: 6px;
    padding: 7px 9px;
    font-size: 11px;
    color: var(--muted);
    line-height: 1.5;
}
.help-box code {
    color: var(--text);
    background: #1e293b;
    padding: 0 3px;
    border-radius: 3px;
}
.sub-tip {
    margin-top: 5px;
    color: #fde68a;
}
</style>
