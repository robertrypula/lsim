<script setup>
import { PRIMITIVE_LIST } from '../core/model.js';

defineProps({
    ui: { type: Object, required: true },
});

const emit = defineEmits(['place', 'openModule', 'newModule', 'editModule']);
</script>

<template>
    <aside class="sidebar">
        <div class="section">
            <div class="section-title">DTL Primitives</div>
            <div class="palette-list">
                <button
                    v-for="p in PRIMITIVE_LIST"
                    :key="p.id"
                    class="palette-item"
                    :class="{ active: ui.tool === 'place' && ui.placeModuleId === p.id }"
                    @click="emit('place', p.id)"
                >
                    <span class="badge">{{ p.short }}</span>
                    <span class="label">{{ p.name }}</span>
                    <span class="key">{{ p.shortcut }}</span>
                </button>
            </div>
        </div>

        <div class="section">
            <div class="section-head">
                <span class="section-title">Modules</span>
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
                        :disabled="m.id === ui.activeModuleId"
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
                    No submodules yet. Click "+ New" to create one.
                </div>
            </div>
        </div>

        <div v-if="ui.statusMessage" class="status-warn">
            {{ ui.statusMessage }}
        </div>

        <div class="help-box">
            <div><strong>DTL Rules</strong></div>
            <div>• Always put a <strong>Diode</strong> before an <strong>Inverter</strong></div>
            <div>• Always finish stages with an <strong>Inverter</strong></div>
            <div>• Click switches to toggle <code>1 / 0</code></div>
            <div>• Box-drag bus ends + <code>Arrows</code> to stretch</div>
            <div>• <code>Ctrl+C/V/D</code> copy, paste, duplicate</div>
            <div>• Press <code>R</code> to rotate or flip bus corner</div>
            <div v-if="ui.isSubmoduleView" class="sub-tip">
                Submodule view: click any <strong>PORT</strong> diamond to toggle a test input.
            </div>
        </div>
    </aside>
</template>

<style scoped>
.sidebar {
    width: 228px;
    background: var(--panel-alt);
    border-right: 1px solid var(--border);
    display: flex;
    flex-direction: column;
    padding: 10px;
    gap: 14px;
    overflow-y: auto;
    flex-shrink: 0;
}
.section-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 6px;
}
.section-title {
    font-size: 11px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.6px;
    color: var(--muted);
    margin-bottom: 6px;
}
.section-head .section-title {
    margin-bottom: 0;
}
.palette-list {
    display: flex;
    flex-direction: column;
    gap: 4px;
}
.palette-item {
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 5px;
    padding: 6px 8px;
    display: flex;
    align-items: center;
    gap: 8px;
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
    font-size: 10px;
    font-weight: 700;
    font-family: monospace;
    background: #0f172a;
    color: var(--high);
    border: 1px solid #334155;
    border-radius: 3px;
    padding: 1px 4px;
    min-width: 30px;
    text-align: center;
}
.badge.mod {
    color: #c4b5fd;
}
.label {
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
.key {
    font-size: 10px;
    color: var(--muted);
    font-family: monospace;
}
.module-row {
    display: flex;
    gap: 4px;
}
.icon-btn {
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 5px;
    padding: 0 7px;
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
    padding: 7px 9px;
    font-size: 11px;
    line-height: 1.4;
}
.help-box {
    margin-top: auto;
    background: rgba(15, 23, 42, 0.6);
    border: 1px solid var(--border);
    border-radius: 6px;
    padding: 8px 10px;
    font-size: 11px;
    color: var(--muted);
    line-height: 1.55;
}
.help-box code {
    color: var(--text);
    background: #1e293b;
    padding: 0 3px;
    border-radius: 3px;
}
.sub-tip {
    margin-top: 6px;
    color: #fde68a;
}
</style>
