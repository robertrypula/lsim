<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue';
import { SimulatorController } from '../core/controller.js';
import Toolbar from './Toolbar.vue';
import Sidebar from './Sidebar.vue';
import Inspector from './Inspector.vue';
import MemoryDrawer from './MemoryDrawer.vue';
import ModuleModal from './ModuleModal.vue';

const canvasRef = ref(null);
const ui = ref(null);
const cursor = ref({ x: 0, y: 0, inside: false });
const memorySnapshot = ref(null);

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
    }
);
ui.value = controller.getUiSnapshot();

onMounted(() => {
    if (canvasRef.value) controller.mount(canvasRef.value);
});

onBeforeUnmount(() => {
    controller.unmount();
});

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
            @clean-wires="controller.cleanActiveWires()"
            @undo="controller.undo()"
            @redo="controller.redo()"
            @reset-view="controller.resetView()"
            @reset-demo="controller.resetDemoProject()"
            @export-json="handleExport"
            @import-json="handleImport"
        />

        <div class="workspace">
            <Sidebar
                :ui="ui"
                @place="(id) => controller.setTool('place', id)"
                @open-module="(id) => controller.openModule(id)"
                @new-module="openCreateModal"
                @edit-module="openEditModal"
            />

            <main class="center-pane">
                <div class="tabs-bar">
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
                    <button class="tab add-tab" title="Create new submodule" @click="openCreateModal">+</button>
                </div>

                <div class="canvas-wrap">
                    <canvas ref="canvasRef" class="sim-canvas"></canvas>
                </div>

                <MemoryDrawer
                    :memory="memorySnapshot"
                    @close="controller.closeMemoryDrawer()"
                    @edit-word="({ compId, addr, value }) => controller.editMemoryWord(compId, addr, value)"
                    @import-hex="({ compId, text }) => controller.importMemoryFalstadHex(compId, text)"
                    @clear="(compId) => controller.clearMemory(compId)"
                />
            </main>

            <Inspector
                :ui="ui"
                :cursor="cursor"
                @update-comp="(patch) => controller.updateSelectedComponent(patch)"
                @rotate="controller.rotateAction()"
                @duplicate="controller.duplicateSelection()"
                @delete="controller.deleteSelection()"
                @open-module="(id) => controller.openModule(id)"
                @open-memory="(id) => controller.openMemoryDrawer(id)"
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
.center-pane {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
}
.tabs-bar {
    height: 32px;
    background: #131c2e;
    border-bottom: 1px solid var(--border);
    display: flex;
    align-items: stretch;
    padding: 0 8px;
    gap: 3px;
    overflow-x: auto;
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
