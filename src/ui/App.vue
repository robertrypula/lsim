<script setup>
import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue';
import { PRIMITIVES } from '../core/model.js';
import { SimulatorController } from '../core/controller/index.js';
import { useScrollFade } from './use-scroll-fade.js';
import { getHotkeyOverride, formatHotkeyOverrideTitle } from './hotkey-helpers.js';
import { isNetlifyDeploy } from './deploy-env.js';
import Toolbar from './Toolbar.vue';
import Sidebar from './Sidebar.vue';
import Inspector from './Inspector.vue';
import MemoryDrawer from './MemoryDrawer.vue';
import ModuleModal from './ModuleModal.vue';
import CanvasNotifications from './CanvasNotifications.vue';

const LAYOUT_STORAGE_KEY = 'lsim_ui_layout_v1';

function loadUiLayout() {
    try {
        const raw = localStorage.getItem(LAYOUT_STORAGE_KEY);
        if (raw) return JSON.parse(raw);
    } catch {
        // Ignore storage read errors
    }
    return {};
}

const savedLayout = loadUiLayout();

const canvasRef = ref(null);
const tabsRef = ref(null);
const sidebarRef = ref(null);
const ui = ref(null);
const stats = ref(null);
const cursor = ref({ x: 0, y: 0, inside: false });
const zoomPercent = ref(100);
const memorySnapshot = ref(null);

const isMobile = ref(typeof window !== 'undefined' && window.innerWidth <= 768);
const activeRibbonTab = ref(['file', 'build', 'sim', 'view'].includes(savedLayout.activeRibbonTab) ? savedLayout.activeRibbonTab : 'build');
const ribbonCollapsed = ref(!!savedLayout.ribbonCollapsed);
const showSidebar = ref(isMobile.value ? false : savedLayout.showSidebar !== false);
const showInspector = ref(isMobile.value ? false : savedLayout.showInspector !== false);
const netlifyDeploy = isNetlifyDeploy();
const showHints = ref(savedLayout.showHints !== false);
const isFullscreen = ref(false);
const sidebarWidth = ref(Math.max(170, Math.min(360, Number(savedLayout.sidebarWidth) || 232)));
const inspectorWidth = ref(Math.max(210, Math.min(420, Number(savedLayout.inspectorWidth) || 266)));

function toggleSidebarPanel() {
    const next = !showSidebar.value;
    showSidebar.value = next;
    if (isMobile.value && next) showInspector.value = false;
}

function toggleInspectorPanel() {
    const next = !showInspector.value;
    showInspector.value = next;
    if (isMobile.value && next) showSidebar.value = false;
}

function closeMobileDrawers() {
    if (!isMobile.value) return;
    showSidebar.value = false;
    showInspector.value = false;
}

function handleSidebarPlace(id) {
    controller.setTool('place', id);
    if (isMobile.value) showSidebar.value = false;
}

function handleSidebarOpenModule(id) {
    controller.openModule(id);
    if (isMobile.value) showSidebar.value = false;
}

function handleViewportResize() {
    const nowMobile = window.innerWidth <= 768;
    if (nowMobile !== isMobile.value) {
        isMobile.value = nowMobile;
        if (nowMobile) {
            showSidebar.value = false;
            showInspector.value = false;
        }
    }
}

watch(
    [activeRibbonTab, ribbonCollapsed, showSidebar, showInspector, showHints, sidebarWidth, inspectorWidth],
    () => {
        if (isMobile.value) return;
        try {
            localStorage.setItem(
                LAYOUT_STORAGE_KEY,
                JSON.stringify({
                    activeRibbonTab: activeRibbonTab.value,
                    ribbonCollapsed: ribbonCollapsed.value,
                    showSidebar: showSidebar.value,
                    showInspector: showInspector.value,
                    showHints: showHints.value,
                    sidebarWidth: sidebarWidth.value,
                    inspectorWidth: inspectorWidth.value,
                })
            );
        } catch {
            // Ignore storage quota errors
        }
    }
);

const tabsFade = useScrollFade(tabsRef, 'x');

const modalOpen = ref(false);
const isCanvasBlocked = computed(() => (isMobile.value && (showSidebar.value || showInspector.value)) || modalOpen.value);
const modalMode = ref('create');
const modalModuleId = ref(null);
const modalModule = computed(() => {
    if (!modalModuleId.value || !ui.value?.modules) return null;
    return ui.value.modules.find((m) => m.id === modalModuleId.value) || null;
});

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
    },
    (s) => {
        stats.value = s;
    }
);

watch(isCanvasBlocked, (blocked) => {
    if (blocked) controller.cancelPointerInteraction();
});
ui.value = controller.getUiSnapshot();
stats.value = controller.getStatsSnapshot();

const activeHint = computed(() => {
    const u = ui.value;
    if (!u) return { badge: 'Select', items: [] };

    if (u.isReadOnlyView && u.activeStandardModule) {
        return {
            badge: 'Inspect',
            items: [
                { text: 'Click PORT diamonds to toggle test inputs' },
                { text: 'Fork to customize' },
                { text: 'Wheel zoom · Right-drag pan' },
            ],
        };
    }

    if (u.tool === 'hand') {
        return {
            badge: 'Hand',
            items: [
                { text: 'Drag to pan' },
                { text: 'Click switch / button / PORT' },
                { text: 'Double-click ROM/RAM or IC' },
                { key: 'V', text: 'select' },
            ],
        };
    }

    if (u.tool === 'wire') {
        const laneLabel = u.busLanes > 1 ? `Wire ${u.busLanes}-bit · pitch ${u.busPitch}` : 'Wire';
        return {
            badge: laneLabel,
            items: [
                { text: 'Drag to route' },
                { key: 'R', text: 'flip corner' },
                { key: 'Alt', text: 'fine snap' },
                { key: 'Esc', text: 'done' },
            ],
        };
    }

    if (u.tool === 'place' && u.placeModuleId) {
        if (u.placeModuleId === 'DIODE') {
            return {
                badge: 'Diode',
                items: [
                    { text: 'Click to place' },
                    { text: 'Click-drag for diagonal' },
                    { key: 'R', text: 'polarity / rotate' },
                    { key: 'Esc', text: 'done' },
                ],
            };
        }
        const prim = PRIMITIVES[u.placeModuleId];
        const mod =
            u.modules.find((m) => m.id === u.placeModuleId) ||
            u.standardModules.find((m) => m.id === u.placeModuleId);
        const label = prim?.short || mod?.name || 'Place';
        return {
            badge: label,
            items: [
                { text: 'Click to place' },
                { key: 'R', text: 'rotate' },
                { keys: ['X', 'Y'], text: 'flip' },
                { key: 'Esc', text: 'done' },
            ],
        };
    }

    if (u.selectionSummary.total > 0) {
        if (u.selectedComponent?.moduleId === 'DIODE') {
            return {
                badge: 'Diode',
                items: [
                    { text: 'Drag blue pins to angle' },
                    { key: 'R', text: 'rotate' },
                    { keys: ['X', 'Y'], text: 'flip' },
                    { key: 'Arrows', text: `move (${u.gridSnap})` },
                    { key: 'Del', text: 'delete' },
                ],
            };
        }
        if (u.selectedComponent && (u.selectedComponent.moduleId === 'ROM' || u.selectedComponent.moduleId === 'RAM')) {
            return {
                badge: u.selectedComponent.moduleId,
                items: [
                    { text: 'Double-click for live memory editor' },
                    { key: 'Arrows', text: `move (${u.gridSnap})` },
                    { key: 'Ctrl+D', text: 'duplicate' },
                ],
            };
        }
        return {
            badge: 'Selected',
            items: [
                { key: 'Arrows', text: `move (${u.gridSnap})` },
                { key: 'R', text: 'rotate' },
                { keys: ['X', 'Y'], text: 'flip' },
                { key: 'Ctrl+D', text: 'duplicate' },
                { key: 'Del', text: 'delete' },
            ],
        };
    }

    if (u.isSubmoduleView) {
        return {
            badge: 'Submodule',
            items: [
                { text: 'Click PORT diamonds to test' },
                { text: 'Box-drag to select' },
                { key: '/', text: 'filter sidebar' },
            ],
        };
    }

    return {
        badge: 'Select',
        items: [
            { text: 'Click switch to toggle' },
            { text: 'Double-click ROM/RAM or IC' },
            { key: 'Ctrl+A', text: 'select all' },
            { key: '/', text: 'filter sidebar' },
        ],
    };
});

function handleGlobalShortcut(e) {
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (getHotkeyOverride(ui.value, '/')) return;
        e.preventDefault();
        if (!showSidebar.value) showSidebar.value = true;
        nextTick(() => sidebarRef.value?.focusSearch());
    }
}

function syncFullscreenState() {
    isFullscreen.value = !!(document.fullscreenElement || document.webkitFullscreenElement);
}

function toggleFullscreen() {
    if (document.fullscreenElement || document.webkitFullscreenElement) {
        if (document.exitFullscreen) {
            document.exitFullscreen().catch(() => {});
        } else if (document.webkitExitFullscreen) {
            document.webkitExitFullscreen();
        }
    } else {
        const el = document.documentElement;
        if (el.requestFullscreen) {
            el.requestFullscreen().catch(() => {});
        } else if (el.webkitRequestFullscreen) {
            el.webkitRequestFullscreen();
        }
    }
}

onMounted(() => {
    if (canvasRef.value) controller.mount(canvasRef.value);
    syncFullscreenState();
    window.addEventListener('keydown', handleGlobalShortcut);
    window.addEventListener('resize', handleViewportResize);
    document.addEventListener('fullscreenchange', syncFullscreenState);
    document.addEventListener('webkitfullscreenchange', syncFullscreenState);
});

onBeforeUnmount(() => {
    window.removeEventListener('keydown', handleGlobalShortcut);
    window.removeEventListener('resize', handleViewportResize);
    document.removeEventListener('fullscreenchange', syncFullscreenState);
    document.removeEventListener('webkitfullscreenchange', syncFullscreenState);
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
    modalModuleId.value = null;
    modalOpen.value = true;
}

function openEditModal(mod) {
    modalMode.value = 'edit';
    modalModuleId.value = mod?.id || null;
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

function handleModalDelete(payload) {
    const id = typeof payload === 'string' ? payload : payload?.id;
    const force = typeof payload === 'object' ? !!payload?.force : false;
    const deleted = controller.deleteModule(id, { force });
    if (deleted) {
        modalOpen.value = false;
        modalModuleId.value = null;
    }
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
            :stats="stats"
            :active-tab="activeRibbonTab"
            :step-mode="ui.stepMode"
            :ribbon-collapsed="ribbonCollapsed"
            :show-sidebar="showSidebar"
            :show-inspector="showInspector"
            @update:active-tab="(t) => (activeRibbonTab = t)"
            @update:step-mode="(m) => controller.setStepMode(m)"
            @toggle-ribbon="ribbonCollapsed = !ribbonCollapsed"
            @toggle-sidebar="toggleSidebarPanel"
            @toggle-inspector="toggleInspectorPanel"
            @set-tool="(t) => controller.setTool(t)"
            @set-bus-lanes="(n) => controller.setBusLanes(n)"
            @set-bus-pitch="(p) => controller.setBusPitch(p)"
            @set-grid-snap="(v) => controller.setGridSnap(v)"
            @set-after-place-tool="(m) => controller.setAfterPlaceTool(m)"
            @clean-wires="controller.cleanActiveWires()"
            @toggle-run="controller.toggleRun()"
            @step-delta="controller.stepDelta()"
            @step-half-clock="controller.stepHalfClock()"
            @step-full-clock="controller.stepFullClock()"
            @set-timed-speed="(v) => controller.setTimedSpeed(v)"
            @set-clock-hz="(v) => controller.setClockHz(v)"
            @set-timed-clock-hz="(v) => controller.setTimedClockHz(v)"
            @set-sim-timing-mode="(m) => controller.setSimTimingMode(m)"
            @set-global-delay="({ key, value }) => controller.setGlobalDelay(key, value)"
            @apply-timing-preset="(p) => controller.applyTimingPreset(p)"
            @reset-states="controller.resetSimulationStates()"
            @toggle-show-internals="controller.toggleShowInternals()"
            @set-xray-max-depth="(d) => controller.setXrayMaxDepth(d)"
            @toggle-xray-auto-lod="controller.toggleXrayAutoLod()"
            @toggle-show-module-labels="controller.toggleShowModuleLabels()"
            @set-module-label-pos="(p) => controller.setModuleLabelPos(p)"
            @set-module-label-placement="(p) => controller.setModuleLabelPlacement(p)"
            @set-module-label-size="(v) => controller.setModuleLabelSize(v)"
            @toggle-show-comp-labels="controller.toggleShowCompLabels()"
            @set-comp-label-side="(s) => controller.setCompLabelSide(s)"
            @set-comp-label-size="(v) => controller.setCompLabelSize(v)"
            @toggle-show-module-bg="controller.toggleShowModuleBg()"
            @toggle-show-gate-internals="controller.toggleShowGateInternals()"
            @toggle-show-gate-bg="controller.toggleShowGateBg()"
            @toggle-show-gate-symbols="controller.toggleShowGateSymbols()"
            @toggle-show-switch-internals="controller.toggleShowSwitchInternals()"
            @toggle-show-input-bg="controller.toggleShowInputBg()"
            @toggle-show-scale-tags="controller.toggleShowScaleTags()"
            @set-transistor-fx="(m) => controller.setTransistorFx(m)"
            @undo="controller.undo()"
            @redo="controller.redo()"
            @new-circuit="controller.newBlankProject()"
            @reset-demo="controller.resetDemoProject()"
            @export-json="handleExport"
            @import-json="handleImport"
            @focus-hotkey="(k) => controller.focusHotkeyOverride(k)"
        />

        <div class="workspace">
            <div
                v-if="isMobile && (showSidebar || showInspector)"
                class="drawer-backdrop"
                @pointerdown.stop.prevent
                @pointermove.stop.prevent
                @pointerup.stop.prevent="closeMobileDrawers"
                @click.stop.prevent
            ></div>

            <template v-if="showSidebar">
                <div class="side-drawer left" :class="{ overlay: isMobile }">
                    <Sidebar
                        ref="sidebarRef"
                        :ui="ui"
                        :width="isMobile ? Math.min(280, sidebarWidth) : sidebarWidth"
                        :mobile="isMobile"
                        @place="handleSidebarPlace"
                        @open-module="handleSidebarOpenModule"
                        @new-module="openCreateModal"
                        @edit-module="openEditModal"
                        @fork-standard="(id) => controller.forkStandardModule(id)"
                        @focus-hotkey="(k) => controller.focusHotkeyOverride(k)"
                        @close="closeMobileDrawers"
                    />
                </div>
                <div
                    v-if="!isMobile"
                    class="v-resizer"
                    title="Drag to resize Sidebar"
                    @pointerdown.prevent="startSideResize('left', $event)"
                ></div>
            </template>

            <main class="center-pane">
                <div class="tabs-shell">
                    <button
                        class="panel-toggle-btn left"
                        :class="{ active: showSidebar }"
                        :title="showSidebar ? 'Collapse left Sidebar' : 'Show left Sidebar'"
                        aria-label="Toggle Sidebar"
                        @click="toggleSidebarPanel"
                    >
                        <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.4">
                            <rect x="1.5" y="2.5" width="13" height="11" rx="1.5" />
                            <line x1="5.5" y1="2.5" x2="5.5" y2="13.5" />
                        </svg>
                    </button>

                    <div
                        class="tabs-scroll-wrap scroll-wrap-x"
                        :class="{ 'fade-x-left': tabsFade.fadeStart.value, 'fade-x-right': tabsFade.fadeEnd.value }"
                    >
                        <button
                            v-if="tabsFade.fadeStart.value"
                            class="scroll-arrow left"
                            title="Scroll tabs left"
                            aria-label="Scroll tabs left"
                            @click="tabsFade.scrollBy(-160)"
                        >
                            ‹
                        </button>
                        <div ref="tabsRef" class="tabs-bar no-scrollbar">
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
                        <button
                            v-if="tabsFade.fadeEnd.value"
                            class="scroll-arrow right"
                            title="Scroll tabs right"
                            aria-label="Scroll tabs right"
                            @click="tabsFade.scrollBy(160)"
                        >
                            ›
                        </button>
                    </div>

                    <button
                        class="panel-toggle-btn right"
                        :class="{ active: showInspector }"
                        :title="showInspector ? 'Collapse right Inspector' : 'Show right Inspector'"
                        aria-label="Toggle Inspector"
                        @click="toggleInspectorPanel"
                    >
                        <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.4">
                            <rect x="1.5" y="2.5" width="13" height="11" rx="1.5" />
                            <line x1="10.5" y1="2.5" x2="10.5" y2="13.5" />
                        </svg>
                    </button>
                </div>

                <div v-if="ui.isReadOnlyView && ui.activeStandardModule" class="readonly-banner">
                    <span>
                        Inspecting built-in Standard IC <strong>{{ ui.activeStandardModule.name }}</strong> (read-only - click input PORT diamonds to test live).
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
                    <canvas ref="canvasRef" class="sim-canvas" :class="{ 'tool-hand': ui.tool === 'hand', 'is-blocked': isCanvasBlocked }"></canvas>

                    <!-- Floating Top-Right ERC Errors & Status Notifications -->
                    <CanvasNotifications
                        :status-message="ui.statusMessage"
                        :erc-errors="ui.ercErrors"
                        @dismiss-status="controller.clearStatusMessage()"
                    />

                    <!-- Floating Selection Actions Pill (shown only when Inspector is collapsed) -->
                    <div
                        v-if="!showInspector && !ui.isReadOnlyView && ui.selectionSummary.total > 0"
                        class="canvas-float-bar selection-float"
                    >
                        <button
                            v-if="ui.selectionSummary.components > 0"
                            class="btn float-btn"
                            title="Rotate 90° clockwise (R)"
                            @click="controller.rotateAction()"
                        >
                            <span>Rotate</span>
                            <kbd
                                :class="{ overridden: !!getHotkeyOverride(ui, 'r') }"
                                :title="formatHotkeyOverrideTitle(ui, 'r', 'Shortcut R')"
                                @click.stop.prevent="getHotkeyOverride(ui, 'r') && controller.focusHotkeyOverride('r')"
                            >R</kbd>
                        </button>
                        <button
                            v-if="ui.selectionSummary.components > 0"
                            class="btn float-btn"
                            title="Mirror horizontally (X)"
                            @click="controller.flipAction('x')"
                        >
                            <span>Flip X</span>
                            <kbd
                                :class="{ overridden: !!getHotkeyOverride(ui, 'x') }"
                                :title="formatHotkeyOverrideTitle(ui, 'x', 'Shortcut X')"
                                @click.stop.prevent="getHotkeyOverride(ui, 'x') && controller.focusHotkeyOverride('x')"
                            >X</kbd>
                        </button>
                        <button
                            v-if="ui.selectionSummary.components > 0"
                            class="btn float-btn"
                            title="Mirror vertically (Y)"
                            @click="controller.flipAction('y')"
                        >
                            <span>Flip Y</span>
                            <kbd
                                :class="{ overridden: !!getHotkeyOverride(ui, 'y') }"
                                :title="formatHotkeyOverrideTitle(ui, 'y', 'Shortcut Y')"
                                @click.stop.prevent="getHotkeyOverride(ui, 'y') && controller.focusHotkeyOverride('y')"
                            >Y</kbd>
                        </button>
                        <button
                            v-if="ui.selectionSummary.components > 0 || ui.selectionSummary.wires > 0"
                            class="btn float-btn"
                            title="Duplicate (Ctrl+D)"
                            @click="controller.duplicateSelection()"
                        >
                            Duplicate
                        </button>
                        <button
                            class="btn float-btn danger"
                            title="Delete selection (Del)"
                            @click="controller.deleteSelection()"
                        >
                            Delete
                        </button>
                    </div>

                    <!-- Floating Collapsible Context-Aware Hints Pill (bottom-left) -->
                    <div
                        class="canvas-float-bar hints-float"
                        :class="{ collapsed: !showHints }"
                    >
                        <button
                            class="btn float-btn hints-toggle"
                            :title="showHints ? 'Collapse quick hints' : 'Show quick hints for active tool'"
                            :aria-label="showHints ? 'Collapse quick hints' : 'Show quick hints'"
                            @click="showHints = !showHints"
                        >
                            ?
                        </button>
                        <template v-if="showHints">
                            <span class="hint-badge">{{ activeHint.badge }}</span>
                            <div class="hint-items">
                                <span
                                    v-for="(item, idx) in activeHint.items"
                                    :key="idx"
                                    class="hint-item"
                                >
                                    <template v-if="item.keys">
                                        <kbd
                                            v-for="k in item.keys"
                                            :key="k"
                                            :class="{ overridden: k.length === 1 && !!getHotkeyOverride(ui, k) }"
                                            :title="k.length === 1 ? formatHotkeyOverrideTitle(ui, k, '') : ''"
                                            @click.stop="k.length === 1 && getHotkeyOverride(ui, k) && controller.focusHotkeyOverride(k)"
                                        >{{ k }}</kbd>
                                    </template>
                                    <kbd
                                        v-else-if="item.key"
                                        :class="{ overridden: item.key.length === 1 && !!getHotkeyOverride(ui, item.key) }"
                                        :title="item.key.length === 1 ? formatHotkeyOverrideTitle(ui, item.key, '') : ''"
                                        @click.stop="item.key.length === 1 && getHotkeyOverride(ui, item.key) && controller.focusHotkeyOverride(item.key)"
                                    >{{ item.key }}</kbd>
                                    <span class="hint-text">{{ item.text }}</span>
                                </span>
                            </div>
                        </template>
                    </div>

                    <!-- Floating Zoom, Fit & Fullscreen Pill (always accessible on every Ribbon tab) -->
                    <div class="canvas-float-bar zoom-float" :class="{ 'netlify-lift': netlifyDeploy && !showInspector }">
                        <button class="btn float-btn zoom-step" title="Zoom Out" @click="controller.zoomOut()">−</button>
                        <button class="btn float-btn zoom-readout" title="Reset zoom to 100%" @click="controller.resetView()">
                            {{ zoomPercent }}%
                        </button>
                        <button class="btn float-btn zoom-step" title="Zoom In" @click="controller.zoomIn()">+</button>
                        <span class="float-sep"></span>
                        <button class="btn float-btn" title="Fit circuit in viewport" @click="controller.fitView()">Fit</button>
                        <span class="float-sep"></span>
                        <button
                            class="btn float-btn fs-btn"
                            :class="{ active: isFullscreen }"
                            :title="isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'"
                            :aria-label="isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'"
                            @click="toggleFullscreen"
                        >
                            <svg v-if="!isFullscreen" viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                                <polyline points="2.5,6 2.5,2.5 6,2.5" />
                                <polyline points="10,2.5 13.5,2.5 13.5,6" />
                                <polyline points="13.5,10 13.5,13.5 10,13.5" />
                                <polyline points="6,13.5 2.5,13.5 2.5,10" />
                            </svg>
                            <svg v-else viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                                <polyline points="6,2.5 6,6 2.5,6" />
                                <polyline points="13.5,6 10,6 10,2.5" />
                                <polyline points="10,13.5 10,10 13.5,10" />
                                <polyline points="2.5,10 6,10 6,13.5" />
                            </svg>
                        </button>
                    </div>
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

            <template v-if="showInspector">
                <div
                    v-if="!isMobile"
                    class="v-resizer"
                    title="Drag to resize Inspector"
                    @pointerdown.prevent="startSideResize('right', $event)"
                ></div>
                <div class="side-drawer right" :class="{ overlay: isMobile }">
                    <Inspector
                        :ui="ui"
                        :stats="stats"
                        :cursor="cursor"
                        :width="isMobile ? Math.min(300, inspectorWidth) : inspectorWidth"
                        :mobile="isMobile"
                        @update-comp="(patch) => controller.updateSelectedComponent(patch)"
                        @rotate="controller.rotateAction()"
                        @flip="(axis) => controller.flipAction(axis)"
                        @reverse-diode="controller.reverseSelectedDiode()"
                        @duplicate="controller.duplicateSelection()"
                        @delete="controller.deleteSelection()"
                        @open-module="(id) => controller.openModule(id)"
                        @open-memory="(id) => controller.openMemoryDrawer(id)"
                        @fork-standard="(id) => controller.forkStandardModule(id)"
                        @focus-hotkey="(k) => controller.focusHotkeyOverride(k)"
                        @set-sim-timing-mode="(m) => controller.setSimTimingMode(m)"
                        @close="closeMobileDrawers"
                    />
                </div>
            </template>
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
    position: relative;
}
.side-drawer {
    display: flex;
    flex-shrink: 0;
    min-height: 0;
}
.side-drawer.overlay {
    position: absolute;
    top: 32px;
    bottom: 0;
    z-index: 26;
    max-width: 86vw;
    box-shadow: 0 14px 36px rgba(2, 6, 23, 0.78);
}
.side-drawer.overlay.left {
    left: 0;
}
.side-drawer.overlay.right {
    right: 0;
}
.drawer-backdrop {
    position: absolute;
    top: 32px;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 24;
    background: rgba(2, 6, 23, 0.56);
    backdrop-filter: blur(2px);
    touch-action: none;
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
    display: flex;
    align-items: stretch;
    overflow: hidden;
    position: relative;
    z-index: 28;
}
.panel-toggle-btn {
    width: 30px;
    background: transparent;
    border: none;
    color: #64748b;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    transition: color 0.12s, background 0.12s;
}
.panel-toggle-btn.left {
    border-right: 1px solid rgba(51, 65, 85, 0.6);
}
.panel-toggle-btn.right {
    border-left: 1px solid rgba(51, 65, 85, 0.6);
}
.panel-toggle-btn:hover {
    color: var(--text);
    background: rgba(148, 163, 184, 0.08);
}
.panel-toggle-btn.active {
    color: var(--accent);
}
.panel-toggle-btn.active:hover {
    color: #7dd3fc;
    background: rgba(56, 189, 248, 0.12);
}
.tabs-scroll-wrap {
    flex: 1;
    min-width: 0;
    height: 100%;
    overflow: hidden;
}
.tabs-bar {
    width: 100%;
    height: 100%;
    display: flex;
    align-items: stretch;
    padding: 0 6px;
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
.tab.active:hover {
    color: #f8fafc;
    background: rgba(56, 189, 248, 0.15);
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
    padding: 3px 8px;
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
    touch-action: none;
}
.sim-canvas.tool-hand {
    cursor: grab;
}
.sim-canvas.tool-hand:active {
    cursor: grabbing;
}
.sim-canvas.is-blocked {
    pointer-events: none;
}
.canvas-float-bar {
    position: absolute;
    z-index: 15;
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 4px;
    background: rgba(15, 23, 42, 0.86);
    border: 1px solid rgba(71, 85, 105, 0.8);
    border-radius: 7px;
    box-shadow: 0 6px 20px rgba(2, 6, 23, 0.55);
    backdrop-filter: blur(6px);
}
.zoom-float {
    right: 12px;
    bottom: 12px;
    transition: bottom 0.15s ease;
}
.zoom-float.netlify-lift {
    bottom: 58px;
}
.hints-float {
    left: 12px;
    bottom: 12px;
    max-width: calc(100% - 252px);
    overflow: hidden;
}
.hints-toggle {
    width: 24px;
    padding: 0;
    font-weight: 700;
    font-family: 'JetBrains Mono', monospace;
    color: var(--accent);
    flex-shrink: 0;
}
.hint-badge {
    display: inline-flex;
    align-items: center;
    height: 18px;
    font-size: 10px;
    font-weight: 700;
    line-height: 1;
    text-transform: uppercase;
    letter-spacing: 0.4px;
    color: #bae6fd;
    background: rgba(56, 189, 248, 0.14);
    border: 1px solid rgba(56, 189, 248, 0.35);
    border-radius: 4px;
    padding: 0 6px;
    white-space: nowrap;
    flex-shrink: 0;
}
.hint-items {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 0 4px 0 2px;
    overflow: hidden;
    white-space: nowrap;
}
.hint-item {
    display: inline-flex;
    align-items: center;
    height: 18px;
    gap: 5px;
    font-size: 11px;
    line-height: 1;
    color: var(--muted);
    white-space: nowrap;
}
.hint-text {
    display: inline-flex;
    align-items: center;
    line-height: 1;
    position: relative;
    top: -1px;
}
.fs-btn {
    width: 26px;
    padding: 0;
}
.selection-float {
    top: 10px;
    left: 50%;
    transform: translateX(-50%);
}
.float-btn {
    height: 24px;
    padding: 0 8px;
    font-size: 11px;
    background: rgba(30, 41, 59, 0.9);
}
.zoom-step {
    width: 24px;
    padding: 0;
    font-weight: 700;
    font-size: 13px;
}
.zoom-readout {
    font-family: 'JetBrains Mono', monospace;
    min-width: 48px;
    padding: 0 6px;
}
.float-sep {
    width: 1px;
    height: 16px;
    background: var(--border);
    margin: 0 1px;
}

@media (max-width: 768px), (hover: none) and (pointer: coarse) {
    .hints-float {
        display: none;
    }
}

@media (max-width: 640px) {
    .zoom-float {
        right: 8px;
        bottom: 8px;
    }
    .zoom-float.netlify-lift {
        bottom: 54px;
    }
    .selection-float {
        top: 8px;
        max-width: calc(100% - 16px);
        flex-wrap: wrap;
        justify-content: center;
    }
    .float-btn {
        height: 28px;
        padding: 0 9px;
    }
    .fs-btn {
        width: 28px;
        padding: 0;
    }
}
</style>
