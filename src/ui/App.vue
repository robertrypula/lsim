<script setup>
import { ref, shallowRef, computed, watch, nextTick, onMounted, onBeforeUnmount, provide } from 'vue';
import { buildCanvasHint } from './canvas-hints.js';
import { SimulatorController } from '../core/controller/index.js';
import { useScrollFade } from './use-scroll-fade.js';
import { getHotkeyOverride, formatHotkeyOverrideTitle } from './hotkey-helpers.js';
import { isNetlifyDeploy } from './deploy-env.js';
import {
    loadUiScaleSetting,
    saveUiScaleSetting,
    resolveUiScale,
    applyRootUiScale,
    clampUiScale,
} from './ui-scale.js';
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
const ui = shallowRef(null);
const stats = shallowRef(null);
const cursor = shallowRef({ x: 0, y: 0, inside: false });
const zoomPercent = ref(100);
const memorySnapshot = shallowRef(null);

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
const uiScaleSetting = ref(loadUiScaleSetting());
const effectiveUiScale = ref(resolveUiScale(uiScaleSetting.value));
applyRootUiScale(effectiveUiScale.value);

function setUiScaleSetting(next) {
    const val = next === 'auto' ? 'auto' : clampUiScale(next);
    uiScaleSetting.value = val;
    saveUiScaleSetting(val);
    effectiveUiScale.value = resolveUiScale(val);
    applyRootUiScale(effectiveUiScale.value);
}

const renderedSidebarWidth = computed(() => {
    const scaled = Math.round(sidebarWidth.value * effectiveUiScale.value);
    if (isMobile.value) {
        const vw = typeof window !== 'undefined' ? window.innerWidth : 390;
        return Math.min(Math.round(280 * effectiveUiScale.value), Math.max(220, vw - 36), scaled);
    }
    return scaled;
});

const renderedInspectorWidth = computed(() => {
    const scaled = Math.round(inspectorWidth.value * effectiveUiScale.value);
    if (isMobile.value) {
        const vw = typeof window !== 'undefined' ? window.innerWidth : 390;
        return Math.min(Math.round(300 * effectiveUiScale.value), Math.max(240, vw - 36), scaled);
    }
    return scaled;
});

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
    if (uiScaleSetting.value === 'auto') {
        const nextScale = resolveUiScale('auto');
        if (nextScale !== effectiveUiScale.value) {
            effectiveUiScale.value = nextScale;
            applyRootUiScale(nextScale);
        }
    }
}

let preLockPanels = null;
let drawerBackdropDown = false;

function onDrawerBackdropDown() {
    drawerBackdropDown = true;
}

function onDrawerBackdropUp() {
    if (drawerBackdropDown) {
        closeMobileDrawers();
    }
    drawerBackdropDown = false;
}

function persistUiLayout() {
    if (isMobile.value || ui.value?.projectLocked) return;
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

watch(
    [activeRibbonTab, ribbonCollapsed, showSidebar, showInspector, showHints],
    persistUiLayout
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
provide('controller', controller);
ui.value = controller.getUiSnapshot();
stats.value = controller.getStatsSnapshot();

if (ui.value?.projectLocked) {
    preLockPanels = { sidebar: showSidebar.value, inspector: showInspector.value };
    showSidebar.value = false;
    showInspector.value = false;
}

watch(
    () => ui.value?.projectLocked,
    (locked, prev) => {
        if (locked === prev) return;
        if (locked) {
            preLockPanels = { sidebar: showSidebar.value, inspector: showInspector.value };
            showSidebar.value = false;
            showInspector.value = false;
            modalOpen.value = false;
        } else if (preLockPanels) {
            if (!isMobile.value) {
                showSidebar.value = preLockPanels.sidebar;
                showInspector.value = preLockPanels.inspector;
            }
            preLockPanels = null;
        }
    }
);

const activeHint = computed(() => buildCanvasHint(ui.value));

function handleGlobalShortcut(e) {
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (ui.value?.projectLocked) return;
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
    const scale = effectiveUiScale.value || 1;
    const dx = (e.clientX - resizeStartX) / scale;
    if (activeResizeSide === 'left') {
        sidebarWidth.value = Math.round(Math.max(170, Math.min(360, resizeStartW + dx)));
    } else {
        inspectorWidth.value = Math.round(Math.max(210, Math.min(420, resizeStartW - dx)));
    }
}

function stopSideResize() {
    const wasResizing = activeResizeSide !== null;
    activeResizeSide = null;
    document.body.style.cursor = '';
    window.removeEventListener('pointermove', onSideResizeMove);
    window.removeEventListener('pointerup', stopSideResize);
    if (wasResizing) persistUiLayout();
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
            :ui-scale-setting="uiScaleSetting"
            :effective-ui-scale="effectiveUiScale"
            @update:active-tab="(t) => (activeRibbonTab = t)"
            @toggle-ribbon="ribbonCollapsed = !ribbonCollapsed"
            @update:ui-scale="setUiScaleSetting"
            @export-json="handleExport"
            @import-json="handleImport"
        />

        <div class="workspace">
            <div
                v-if="isMobile && !ui.projectLocked && (showSidebar || showInspector)"
                class="drawer-backdrop"
                @pointerdown.stop.prevent="onDrawerBackdropDown"
                @pointermove.stop.prevent
                @pointerup.stop.prevent="onDrawerBackdropUp"
                @click.stop.prevent
            ></div>

            <template v-if="showSidebar && !ui.projectLocked">
                <div class="side-drawer left" :class="{ overlay: isMobile }">
                    <Sidebar
                        ref="sidebarRef"
                        :ui="ui"
                        :width="renderedSidebarWidth"
                        :mobile="isMobile"
                        @place="handleSidebarPlace"
                        @open-module="handleSidebarOpenModule"
                        @new-module="openCreateModal"
                        @edit-module="openEditModal"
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
                <div v-if="!ui.projectLocked || ui.modules.length > 1 || ui.isSubmoduleView || ui.activeStandardModule" class="tabs-shell">
                    <button
                        v-if="!ui.projectLocked"
                        class="panel-toggle-btn left"
                        :class="{ active: showSidebar }"
                        :title="showSidebar ? 'Collapse left Sidebar' : 'Show left Sidebar'"
                        aria-label="Toggle Sidebar"
                        @click="toggleSidebarPanel"
                    >
                        <svg viewBox="0 0 16 16" style="width: 0.875rem; height: 0.875rem" fill="none" stroke="currentColor" stroke-width="1.4">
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
                            <button
                                v-if="!ui.projectLocked"
                                class="tab add-tab"
                                title="Create new submodule"
                                @click="openCreateModal"
                            >
                                +
                            </button>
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
                        v-if="!ui.projectLocked"
                        class="panel-toggle-btn right"
                        :class="{ active: showInspector }"
                        :title="showInspector ? 'Collapse right Inspector' : 'Show right Inspector'"
                        aria-label="Toggle Inspector"
                        @click="toggleInspectorPanel"
                    >
                        <svg viewBox="0 0 16 16" style="width: 0.875rem; height: 0.875rem" fill="none" stroke="currentColor" stroke-width="1.4">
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
                            v-if="!ui.projectLocked"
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
                        :class="{ 'netlify-lift': netlifyDeploy }"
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
                            @click="controller.duplicateSelection({ atCursor: false })"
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
                            <svg v-if="!isFullscreen" viewBox="0 0 16 16" style="width: 0.8125rem; height: 0.8125rem" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                                <polyline points="2.5,6 2.5,2.5 6,2.5" />
                                <polyline points="10,2.5 13.5,2.5 13.5,6" />
                                <polyline points="13.5,10 13.5,13.5 10,13.5" />
                                <polyline points="6,13.5 2.5,13.5 2.5,10" />
                            </svg>
                            <svg v-else viewBox="0 0 16 16" style="width: 0.8125rem; height: 0.8125rem" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                                <polyline points="6,2.5 6,6 2.5,6" />
                                <polyline points="13.5,6 10,6 10,2.5" />
                                <polyline points="10,13.5 10,10 13.5,10" />
                                <polyline points="2.5,10 6,10 6,13.5" />
                            </svg>
                        </button>
                    </div>
                </div>

                <MemoryDrawer :memory="memorySnapshot" :read-only="ui.projectLocked" />
            </main>

            <template v-if="showInspector && !ui.projectLocked">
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
                        :width="renderedInspectorWidth"
                        :mobile="isMobile"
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
    top: 2rem;
    bottom: 0;
    z-index: 26;
    max-width: 86vw;
    box-shadow: 0 0.875rem 2.25rem rgba(2, 6, 23, 0.78);
}
.side-drawer.overlay.left {
    left: 0;
}
.side-drawer.overlay.right {
    right: 0;
}
.drawer-backdrop {
    position: absolute;
    top: 2rem;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 24;
    background: rgba(2, 6, 23, 0.56);
    backdrop-filter: blur(0.125rem);
    touch-action: none;
}
.v-resizer {
    width: 0.25rem;
    background: transparent;
    cursor: ew-resize;
    flex-shrink: 0;
    transition: background 0.12s;
    margin: 0 -0.125rem;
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
    height: 2rem;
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
    width: 1.9375rem;
    background: rgba(2, 6, 23, 0.22);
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
    border-right: 1px solid rgba(51, 65, 85, 0.72);
}
.panel-toggle-btn.right {
    border-left: 1px solid rgba(51, 65, 85, 0.72);
}
.panel-toggle-btn:hover {
    color: var(--text);
    background: rgba(148, 163, 184, 0.1);
}
.panel-toggle-btn.active {
    color: var(--accent);
}
.panel-toggle-btn.active:hover {
    color: #7dd3fc;
    background: rgba(56, 189, 248, 0.14);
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
    padding: 0 0.375rem;
    gap: 0.1875rem;
    overflow-x: auto;
    overflow-y: hidden;
}
.tab {
    background: transparent;
    border: none;
    border-bottom: 2px solid transparent;
    padding: 0 0.75rem;
    color: var(--muted);
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: 0.375rem;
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
    font-size: 0.875rem;
}
.root-pill {
    font-size: 0.5625rem;
    font-weight: 700;
    padding: 1px 0.25rem;
    border-radius: 0.1875rem;
    background: rgba(56, 189, 248, 0.18);
    color: var(--accent);
}
.std-pill {
    font-size: 0.5625rem;
    font-weight: 700;
    padding: 1px 0.25rem;
    border-radius: 0.1875rem;
    background: rgba(167, 139, 250, 0.2);
    color: #c4b5fd;
}
.readonly-banner {
    background: rgba(56, 189, 248, 0.12);
    border-bottom: 1px solid rgba(56, 189, 248, 0.35);
    padding: 0.3125rem 0.625rem;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.625rem;
    font-size: 0.75rem;
    color: #bae6fd;
}
.banner-actions {
    display: flex;
    align-items: center;
    gap: 0.375rem;
}
.btn.tiny {
    padding: 0.1875rem 0.5rem;
    font-size: 0.6875rem;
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
    gap: 0.25rem;
    padding: 0.25rem;
    background: rgba(15, 23, 42, 0.86);
    border: 1px solid rgba(71, 85, 105, 0.8);
    border-radius: 0.4375rem;
    box-shadow: 0 0.375rem 1.25rem rgba(2, 6, 23, 0.55);
    backdrop-filter: blur(0.375rem);
}
.zoom-float {
    right: 0.75rem;
    bottom: 0.75rem;
    transition: bottom 0.15s ease;
}
.zoom-float.netlify-lift {
    bottom: 74px;
}
.hints-float {
    left: 0.75rem;
    bottom: 0.75rem;
    max-width: calc(100% - 15.75rem);
    overflow: hidden;
}
.hints-toggle {
    width: 1.5rem;
    padding: 0;
    font-weight: 700;
    font-family: 'JetBrains Mono', monospace;
    color: var(--accent);
    flex-shrink: 0;
}
.hint-badge {
    display: inline-flex;
    align-items: center;
    height: 1.125rem;
    font-size: 0.625rem;
    font-weight: 700;
    line-height: 1;
    text-transform: uppercase;
    letter-spacing: 0.4px;
    color: #bae6fd;
    background: rgba(56, 189, 248, 0.14);
    border: 1px solid rgba(56, 189, 248, 0.35);
    border-radius: 0.25rem;
    padding: 0 0.375rem;
    white-space: nowrap;
    flex-shrink: 0;
}
.hint-items {
    display: flex;
    align-items: center;
    gap: 0.625rem;
    padding: 0 0.25rem 0 0.125rem;
    overflow: hidden;
    white-space: nowrap;
}
.hint-item {
    display: inline-flex;
    align-items: center;
    height: 1.125rem;
    gap: 0.3125rem;
    font-size: 0.6875rem;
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
    width: 1.625rem;
    padding: 0;
}
.selection-float {
    top: 0.625rem;
    left: 50%;
    transform: translateX(-50%);
}
.float-btn {
    height: 1.5rem;
    padding: 0 0.5rem;
    font-size: 0.6875rem;
    background: rgba(30, 41, 59, 0.9);
}
.zoom-step {
    width: 1.5rem;
    padding: 0;
    font-weight: 700;
    font-size: 0.8125rem;
}
.zoom-readout {
    font-family: 'JetBrains Mono', monospace;
    min-width: 3rem;
    padding: 0 0.375rem;
}
.float-sep {
    width: 1px;
    height: 1rem;
    background: var(--border);
    margin: 0 1px;
}

@media (max-width: 768px), (hover: none) and (pointer: coarse) {
    .hints-float,
    .selection-float kbd {
        display: none;
    }
}

@media (max-width: 640px) {
    .zoom-float {
        right: 0.5rem;
        bottom: 0.5rem;
    }
    .zoom-float.netlify-lift {
        bottom: 70px;
    }
    .selection-float {
        top: auto;
        bottom: 3.125rem;
        max-width: calc(100% - 1rem);
        flex-wrap: wrap;
        justify-content: center;
    }
    .selection-float.netlify-lift {
        bottom: 112px;
    }
    .float-btn {
        height: 1.75rem;
        padding: 0 0.5625rem;
    }
    .fs-btn {
        width: 1.75rem;
        padding: 0;
    }
}</style>
