<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue';
import { SimulatorController } from '../core/controller.js';
import { useScrollFade } from './use-scroll-fade.js';
import Toolbar from './Toolbar.vue';
import Sidebar from './Sidebar.vue';
import Inspector from './Inspector.vue';
import MemoryDrawer from './MemoryDrawer.vue';
import ModuleModal from './ModuleModal.vue';

const canvasRef = ref(null);
const tabsRef = ref(null);
const ui = ref(null);
const cursor = ref({ x: 0, y: 0, inside: false });
const zoomPercent = ref(100);
const memorySnapshot = ref(null);

const sidebarWidth = ref(224);
const inspectorWidth = ref(266);

const tabsFade = useScrollFade(tabsRef, 'x');

const modalOpen = ref(false);
const modalMode = ref('create');
const modalModule = ref(null);

const controller = new SimulatorController(
    (snapshot) => {
        ui.value = snapshot;
    },
    (pos) => {
        cursor.value = pos;
    },
    (mem) => {
        memorySnapshot.value = mem;
    },
    (z) => {
        zoomPercent.value = z;
    }
);
ui.value = controller.getUiSnapshot();

onMounted(() => {
    if (canvasRef.value) controller.mount(canvasRef.value);
});

onBeforeUnmount(() => {
    stopSideResize();
    controller.unmount();
});

// --- Draggable Sidebar & Inspector edges ---
let activeResizeSide = null; // 'left' | 'right'
let resizeStartX = 0;
let resizeStartW = 0;

function startSideResize(side, e) {
    activeResizeSide = side;
    resizeStartX = e.clientX;
    resizeStartW = side === 'left' ? sidebarWidth.value : inspectorWidth.value;
    document.body.style.cursor = 'ew-resize';
    window.addEventListener('pointermove', onSideResizeMove);
    window.addEventListener('pointerup', stopSideResize);
}

function onSideResizeMove(e) {
    if (!activeResizeSide) return;
    const dx = e.clientX - resizeStartX;
    if (activeResizeSide === 'left') {
        sidebarWidth.value = Math.max(170, Math.min(360, resizeStartW + dx));
    } else {
        inspectorWidth.value = Math.max(210, Math.min(420, resizeStartW - dx));
    }
}

function stopSideResize() {
    activeResizeSide = null;
    document.body.style.cursor = '';
    window.removeEventListener('pointermove', onSideResizeMove);
    window.removeEventListener('pointerup', stopSideResize);
}

function openCreateModal() {
    modalMode.value = 'create';
    modalModule.value = null;
    modalOpen.value = true;
}

function openEditModal(mod) {
    modalMode.value = 'edit';
    modalModule.value = mod;
    modalOpen.value = true;
}

function handleModalSave({ id, name, defaultScaleShift, emulatorId, autoPorts }) {
    if (modalMode.value === 'create') {
        controller.createModule(name, defaultScaleShift, emulatorId, autoPorts);
    } else if (id) {
        controller.updateModuleMeta(id, { name, defaultScaleShift, emulatorId });
    }
    modalOpen.value = false;
}

function handleGeneratePorts({ id, emulatorId }) {
    controller.updateModuleMeta(id, { emulatorId });
    controller.generateEmulatorPorts(id);
}

function handleModalDelete(id) {
    controller.deleteModule(id);
    modalOpen.value = false;
}

function handleExport() {
    const blob = new Blob([controller.exportProjectJson()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'circuit.lsim.json';
    a.click();
    URL.revokeObjectURL(url);
}

function handleImport(text) {
    try {
        controller.importProjectJson(text);
    } catch (err) {
        controller.statusMessage = `Import failed: ${err.message}`;
        controller._emitUi();
    }
}
</script>

<template>
    <div v-if="ui" class="app-shell">
        <Toolbar
            :ui="ui"
            :zoom-percent="zoomPercent"
            @set-tool="(t) => controller.setTool(t)"
            @set-bus-lanes="(n) => controller.setBusLanes(n)"
            @toggle-run="controller.toggleRun()"
            @step-delta="controller.stepDelta()"
            @tick-clocks="controller.tickClocks()"
            @set-sim-rate="(v) => controller.setSimRate(v)"
            @set-arrow-step="(v) => controller.setArrowStep(v)"
            @set-clock-hz="(v) => controller.setClockHz(v)"
            @toggle-show-internals="controller.toggleShowInternals()"
            @toggle-show-module-labels="controller.toggleShowModuleLabels()"
            @toggle-show-module-bg="controller.toggleShowModuleBg()"
            @toggle-show-switch-internals="controller.toggleShowSwitchInternals()"
            @set-transistor-fx="(m) => controller.setTransistorFx(m)"
            @clean-wires="controller.cleanActiveWires()"
            @undo="controller.undo()"
            @redo="controller.redo()"
            @zoom-in="controller.zoomIn()"
            @zoom-out="controller.zoomOut()"
            @reset-view="controller.resetView()"
            @fit-view="controller.fitView()"
            @new-circuit="controller.newBlankProject()"
            @reset-demo="controller.resetDemoProject()"
            @export-json="handleExport"
            @import-json="handleImport"
        />

        <div class="workspace">
            <Sidebar
                :ui="ui"
                :width="sidebarWidth"
                @place="(id) => controller.setTool('place', id)"
                @open-module="(id) => controller.openModule(id)"
                @new-module="openCreateModal"
                @edit-module="openEditModal"
                @fork-standard="(id) => controller.forkStandardModule(id)"
            />
            <div
                class="v-resizer"
                title="Drag to resize Sidebar"
                @pointerdown.prevent="startSideResize('left', $event)"
            ></div>

            <main class="center-pane">
                <div class="tabs-shell">
                    <div
                        ref="tabsRef"
                        class="tabs-bar no-scrollbar"
                        :class="{ 'fade-x-left': tabsFade.fadeStart.value, 'fade-x-right': tabsFade.fadeEnd.value }"
                    >
                        <button
                            v-for="m in ui.modules"
                            :key="m.id"
                            class="tab"
                            :class="{ active: m.id === ui.activeModuleId }"
                            @click="controller.openModule(m.id)"
                        >
                            {{ m.name }}
                            <span v-if="m.isRoot" class="root-pill">ROOT</span>
                        </button>
                        <button
                            v-if="ui.activeStandardModule"
                            class="tab active std-tab"
                            @click="controller.openModule(ui.activeStandardModule.id)"
                        >
                            {{ ui.activeStandardModule.name }}
                            <span class="std-pill">STD</span>
                        </button>
                        <button class="tab add-tab" title="Create new submodule" @click="openCreateModal">+</button>
                    </div>
                </div>

                <div v-if="ui.isReadOnlyView && ui.activeStandardModule" class="readonly-banner">
                    <span>
                        Inspecting built-in Standard IC <strong>{{ ui.activeStandardModule.name }}</strong> (read-only — click PORT diamonds to test live).
                    </span>
                    <div class="banner-actions">
                        <button
                            class="btn tiny primary"
                            @click="controller.forkStandardModule(ui.activeStandardModule.id)"
                        >
                            Fork to My Modules
                        </button>
                        <button class="btn tiny" @click="controller.openModule('main')">Back to main</button>
                    </div>
                </div>

                <div class="canvas-wrap">
                    <canvas ref="canvasRef" class="sim-canvas"></canvas>
                </div>

                <MemoryDrawer
                    :memory="memorySnapshot"
                    @close="controller.closeMemoryDrawer()"
                    @edit-word="({ compId, addr, value }) => controller.editMemoryWord(compId, addr, value)"
                    @import-hex="({ compId, text }) => controller.importMemoryHex(compId, text)"
                    @clear="(compId) => controller.clearMemory(compId)"
                    @clear-trail="(compId) => controller.clearMemoryTrail(compId)"
                />
            </main>

            <div
                class="v-resizer"
                title="Drag to resize Inspector"
                @pointerdown.prevent="startSideResize('right', $event)"
            ></div>
            <Inspector
                :ui="ui"
                :cursor="cursor"
                :width="inspectorWidth"
                @update-comp="(patch) => controller.updateSelectedComponent(patch)"
                @rotate="controller.rotateAction()"
                @flip="(axis) => controller.flipAction(axis)"
                @reverse-diode="controller.reverseSelectedDiode()"
                @duplicate="controller.duplicateSelection()"
                @delete="controller.deleteSelection()"
                @open-module="(id) => controller.openModule(id)"
                @open-memory="(id) => controller.openMemoryDrawer(id)"
                @fork-standard="(id) => controller.forkStandardModule(id)"
            />
        </div>

        <ModuleModal
            :open="modalOpen"
            :mode="modalMode"
            :module-data="modalModule"
            @close="modalOpen = false"
            @save="handleModalSave"
            @delete="handleModalDelete"
            @generate-ports="handleGeneratePorts"
        />
    </div>
</template>

<style scoped>
.app-shell {
    width: 100%;
    height: 100%;
    display: flex;
    flex-direction: column;
}
.workspace {
    flex: 1;
    min-height: 0;
    display: flex;
}
.v-resizer {
    width: 4px;
    background: transparent;
    cursor: ew-resize;
    flex-shrink: 0;
    transition: background 0.12s;
    margin: 0 -2px;
    z-index: 10;
}
.v-resizer:hover {
    background: rgba(56, 189, 248, 0.45);
}
.center-pane {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
}
.tabs-shell {
    height: 32px;
    background: #131c2e;
    border-bottom: 1px solid var(--border);
    flex-shrink: 0;
    overflow: hidden;
}
.tabs-bar {
    height: 100%;
    display: flex;
    align-items: stretch;
    padding: 0 8px;
    gap: 3px;
    overflow-x: auto;
    overflow-y: hidden;
}
.tab {
    background: transparent;
    border: none;
    border-bottom: 2px solid transparent;
    padding: 0 12px;
    color: var(--muted);
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    flex-shrink: 0;
}
.tab:hover {
    color: var(--text);
    background: rgba(148, 163, 184, 0.08);
}
.tab.active {
    color: var(--text);
    border-bottom-color: var(--accent);
    background: rgba(56, 189, 248, 0.08);
}
.add-tab {
    font-weight: 700;
    font-size: 14px;
}
.root-pill {
    font-size: 9px;
    font-weight: 700;
    padding: 1px 4px;
    border-radius: 3px;
    background: rgba(56, 189, 248, 0.18);
    color: var(--accent);
}
.std-pill {
    font-size: 9px;
    font-weight: 700;
    padding: 1px 4px;
    border-radius: 3px;
    background: rgba(167, 139, 250, 0.2);
    color: #c4b5fd;
}
.readonly-banner {
    background: rgba(56, 189, 248, 0.12);
    border-bottom: 1px solid rgba(56, 189, 248, 0.35);
    padding: 5px 10px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    font-size: 12px;
    color: #bae6fd;
}
.banner-actions {
    display: flex;
    align-items: center;
    gap: 6px;
}
.btn.tiny {
    padding: 2px 8px;
    font-size: 11px;
}
.canvas-wrap {
    flex: 1;
    min-height: 0;
    position: relative;
    overflow: hidden;
}
.sim-canvas {
    display: block;
    width: 100%;
    height: 100%;
    cursor: crosshair;
}
</style>
