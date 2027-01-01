<script setup>
import { ref, computed, watch, nextTick } from 'vue';
import { PRIMITIVE_LIST } from '../core/model.js';
import { moduleScaleFromShift, formatScaleMultiplier } from '../core/geometry.js';
import { useScrollFade } from './use-scroll-fade.js';
import { getHotkeyOverride, formatHotkeyOverrideTitle } from './hotkey-helpers.js';

const SIDEBAR_STATE_KEY = 'lsim_sidebar_state_v1';

const props = defineProps({
    ui: { type: Object, required: true },
    width: { type: Number, default: 232 },
    mobile: { type: Boolean, default: false },
});

const emit = defineEmits(['place', 'openModule', 'newModule', 'editModule', 'forkStandard', 'focusHotkey', 'close']);

const GROUPS = [
    { id: 'logic', title: 'DTL Logic' },
    { id: 'inputs', title: 'Inputs' },
    { id: 'outputs', title: 'Outputs' },
    { id: 'mem', title: 'Memory' },
    { id: 'schematic', title: 'Schematic' },
];

const STD_CATEGORIES = [
    { id: 'all', label: 'All' },
    { id: 'Mux', label: 'Mux' },
    { id: 'Storage', label: 'Storage' },
    { id: 'Arithmetic', label: 'Arith' },
];

function loadSavedState() {
    try {
        const raw = localStorage.getItem(SIDEBAR_STATE_KEY);
        if (raw) return JSON.parse(raw);
    } catch {
        // Ignore storage read errors
    }
    return {};
}

const saved = loadSavedState();

const searchQuery = ref('');
const searchInputRef = ref(null);
const stdCategory = ref(
    STD_CATEGORIES.some((c) => c.id === saved.stdCategory) ? saved.stdCategory : 'all'
);
const collapsed = ref({
    logic: !!saved.collapsed?.logic,
    inputs: !!saved.collapsed?.inputs,
    outputs: !!saved.collapsed?.outputs,
    mem: !!saved.collapsed?.mem,
    schematic: !!saved.collapsed?.schematic,
    myModules: !!saved.collapsed?.myModules,
    logicGates: !!saved.collapsed?.logicGates,
    standardIcs: !!saved.collapsed?.standardIcs,
});

watch(
    [collapsed, stdCategory],
    () => {
        try {
            localStorage.setItem(
                SIDEBAR_STATE_KEY,
                JSON.stringify({
                    collapsed: collapsed.value,
                    stdCategory: stdCategory.value,
                })
            );
        } catch {
            // Ignore storage quota errors
        }
    },
    { deep: true }
);

function formatUsageTitle(m) {
    if (!m.usageCount) return 'Unused in project';
    const where = (m.usedBy || []).map((u) => `${u.name} (${u.count})`).join(', ');
    return `Used ${m.usageCount} time${m.usageCount === 1 ? '' : 's'}: ${where}`;
}

const scrollRef = ref(null);
const { fadeStart, fadeEnd, update: updateFade } = useScrollFade(scrollRef, 'y');

const normalizedQuery = computed(() => searchQuery.value.trim().toLowerCase());
const isSearching = computed(() => normalizedQuery.value.length > 0);

function toggleSection(id) {
    collapsed.value[id] = !collapsed.value[id];
    nextTick(updateFade);
}

function isSectionOpen(id) {
    return isSearching.value || !collapsed.value[id];
}

function filteredPrimitives(groupId) {
    const q = normalizedQuery.value;
    return PRIMITIVE_LIST.filter((p) => {
        if (p.group !== groupId) return false;
        if (!q) return true;
        return (
            p.name.toLowerCase().includes(q) ||
            p.short.toLowerCase().includes(q) ||
            p.id.toLowerCase().includes(q)
        );
    });
}

const visibleGroups = computed(() =>
    GROUPS.map((g) => ({
        ...g,
        items: filteredPrimitives(g.id),
    })).filter((g) => !isSearching.value || g.items.length > 0)
);

const customModules = computed(() =>
    props.ui.modules.filter((x) => !x.isRoot)
);

const filteredCustomModules = computed(() => {
    const q = normalizedQuery.value;
    if (!q) return customModules.value;
    return customModules.value.filter((m) => m.name.toLowerCase().includes(q));
});

const filteredLogicGates = computed(() => {
    const list = props.ui.logicGates || [];
    const q = normalizedQuery.value;
    if (!q) return list;
    return list.filter(
        (m) =>
            m.name.toLowerCase().includes(q) ||
            (m.gateSymbol && m.gateSymbol.toLowerCase().includes(q)) ||
            'logic gate'.includes(q)
    );
});

const filteredStandardIcs = computed(() => {
    const list = props.ui.standardIcs || [];
    const q = normalizedQuery.value;
    return list.filter((m) => {
        if (!q && stdCategory.value !== 'all' && m.category !== stdCategory.value) {
            return false;
        }
        if (!q) return true;
        return (
            m.name.toLowerCase().includes(q) ||
            (m.category && m.category.toLowerCase().includes(q))
        );
    });
});

const hasAnySearchMatch = computed(() => {
    if (!isSearching.value) return true;
    return (
        visibleGroups.value.length > 0 ||
        filteredCustomModules.value.length > 0 ||
        filteredLogicGates.value.length > 0 ||
        filteredStandardIcs.value.length > 0
    );
});

function clearSearch() {
    searchQuery.value = '';
    nextTick(updateFade);
}

function onSearchKeyDown(e) {
    if (e.key === 'Escape') {
        e.preventDefault();
        searchQuery.value = '';
        searchInputRef.value?.blur();
    }
}

function focusSearch() {
    nextTick(() => {
        searchInputRef.value?.focus();
        searchInputRef.value?.select();
    });
}

defineExpose({ focusSearch });
</script>

<template>
    <aside class="sidebar-shell" :style="{ width: `${width}px` }">
        <!-- Sticky Quick Filter Bar -->
        <div class="search-bar">
            <div class="search-input-wrap">
                <svg class="search-icon" viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
                    <circle cx="7" cy="7" r="4.5" />
                    <line x1="10.4" y1="10.4" x2="14" y2="14" stroke-linecap="round" />
                </svg>
                <input
                    ref="searchInputRef"
                    v-model="searchQuery"
                    class="search-input"
                    type="text"
                    placeholder="Filter components & ICs…"
                    aria-label="Filter components and ICs"
                    @keydown="onSearchKeyDown"
                />
                <button
                    v-if="searchQuery"
                    class="search-clear"
                    title="Clear filter (Esc)"
                    aria-label="Clear filter"
                    @click="clearSearch"
                >
                    ×
                </button>
                <kbd
                    v-else
                    class="search-kbd"
                    :class="{ overridden: !!getHotkeyOverride(ui, '/') }"
                    :title="formatHotkeyOverrideTitle(ui, '/', 'Press / to filter')"
                    @click.stop="getHotkeyOverride(ui, '/') && emit('focusHotkey', '/')"
                >/</kbd>
            </div>
            <button
                v-if="mobile"
                class="drawer-close-btn"
                title="Close sidebar"
                aria-label="Close sidebar"
                @click="emit('close')"
            >
                ×
            </button>
        </div>

        <div
            class="sidebar-scroll-wrap scroll-wrap-y"
            :class="{ 'fade-y-top': fadeStart, 'fade-y-bottom': fadeEnd }"
        >
            <div ref="scrollRef" class="sidebar">
                <!-- Primitive Groups -->
                <div v-for="g in visibleGroups" :key="g.id" class="section">
                    <div class="section-head">
                        <button class="section-toggle grow" @click="toggleSection(g.id)">
                            <span class="chevron">{{ isSectionOpen(g.id) ? '▾' : '▸' }}</span>
                            <span class="section-title">{{ g.title }}</span>
                            <span class="section-count">{{ g.items.length }}</span>
                        </button>
                    </div>

                    <div v-if="isSectionOpen(g.id)" class="section-body">
                        <div class="palette-list">
                        <button
                            v-for="p in g.items"
                            :key="p.id"
                            class="palette-item"
                            :class="{ active: ui.tool === 'place' && ui.placeModuleId === p.id }"
                            :disabled="ui.isReadOnlyView"
                            :title="`${p.name} (${p.shortcut.toUpperCase()})`"
                            @click="emit('place', p.id)"
                        >
                            <span class="prim-icon" :class="p.group" aria-hidden="true">
                                <!-- DIODE -->
                                <svg v-if="p.id === 'DIODE'" viewBox="0 0 18 14" width="18" height="14" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">
                                    <line x1="1" y1="7" x2="5.5" y2="7" />
                                    <line x1="5.5" y1="2.5" x2="5.5" y2="11.5" />
                                    <polygon points="12.5,2.8 12.5,11.2 6.2,7" fill="rgba(34,197,94,0.16)" />
                                    <line x1="12.5" y1="7" x2="17" y2="7" />
                                </svg>
                                <!-- INVERTER -->
                                <svg v-else-if="p.id === 'INVERTER'" viewBox="0 0 18 14" width="18" height="14" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round">
                                    <circle cx="9" cy="7" r="5" fill="rgba(34,197,94,0.12)" />
                                    <line x1="1" y1="7" x2="7.2" y2="7" />
                                    <line x1="7.2" y1="4.4" x2="7.2" y2="9.6" stroke-width="1.7" />
                                    <line x1="7.2" y1="5.6" x2="11.6" y2="3.8" />
                                    <line x1="11.6" y1="3.8" x2="17" y2="7" />
                                    <line x1="7.2" y1="8.4" x2="11.4" y2="10.6" />
                                </svg>
                                <!-- INPUT_SWITCH -->
                                <svg v-else-if="p.id === 'INPUT_SWITCH'" viewBox="0 0 18 14" width="18" height="14" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round">
                                    <line x1="1.5" y1="9.5" x2="5.5" y2="9.5" />
                                    <circle cx="5.5" cy="9.5" r="1.4" fill="currentColor" stroke="none" />
                                    <line x1="5.5" y1="9.5" x2="11.8" y2="4.2" />
                                    <circle cx="12.5" cy="9.5" r="1.4" fill="currentColor" stroke="none" />
                                    <line x1="12.5" y1="9.5" x2="16.5" y2="9.5" />
                                </svg>
                                <!-- BUTTON -->
                                <svg v-else-if="p.id === 'BUTTON'" viewBox="0 0 18 14" width="18" height="14" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round">
                                    <line x1="1.5" y1="10" x2="5.5" y2="10" />
                                    <circle cx="5.5" cy="10" r="1.3" fill="currentColor" stroke="none" />
                                    <circle cx="12.5" cy="10" r="1.3" fill="currentColor" stroke="none" />
                                    <line x1="12.5" y1="10" x2="16.5" y2="10" />
                                    <line x1="4.8" y1="6.2" x2="13.2" y2="6.2" />
                                    <line x1="9" y1="2.4" x2="9" y2="6.2" />
                                </svg>
                                <!-- CLOCK -->
                                <svg v-else-if="p.id === 'CLOCK'" viewBox="0 0 18 14" width="18" height="14" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">
                                    <polyline points="1.5,10 4.5,10 4.5,4 9,4 9,10 13.5,10 13.5,4 16.5,4" />
                                </svg>
                                <!-- LED_PROBE -->
                                <svg v-else-if="p.id === 'LED_PROBE'" viewBox="0 0 18 14" width="18" height="14" fill="none" stroke="currentColor" stroke-width="1.4">
                                    <line x1="1" y1="7" x2="5.2" y2="7" stroke-linecap="round" />
                                    <circle cx="10.2" cy="7" r="4.5" fill="rgba(56,189,248,0.22)" />
                                    <circle cx="10.2" cy="7" r="1.7" fill="currentColor" stroke="none" />
                                </svg>
                                <!-- SEVEN_SEG -->
                                <svg v-else-if="p.id === 'SEVEN_SEG'" viewBox="0 0 18 14" width="18" height="14" fill="none" stroke="currentColor" stroke-linecap="round">
                                    <rect x="3.8" y="1" width="10.4" height="12" rx="1.5" stroke-width="1.15" stroke-opacity="0.5" fill="rgba(56,189,248,0.08)" />
                                    <line x1="6.4" y1="3.9" x2="6.4" y2="6.2" stroke-width="1.3" stroke-opacity="0.24" />
                                    <line x1="6.4" y1="7.8" x2="6.4" y2="10.1" stroke-width="1.3" stroke-opacity="0.24" />
                                    <line x1="7.3" y1="3.1" x2="10.7" y2="3.1" stroke-width="1.35" />
                                    <line x1="11.6" y1="3.9" x2="11.6" y2="6.2" stroke-width="1.35" />
                                    <line x1="7.3" y1="7" x2="10.7" y2="7" stroke-width="1.35" />
                                    <line x1="11.6" y1="7.8" x2="11.6" y2="10.1" stroke-width="1.35" />
                                    <line x1="7.3" y1="10.9" x2="10.7" y2="10.9" stroke-width="1.35" />
                                </svg>
                                <!-- BUS_DISPLAY -->
                                <svg v-else-if="p.id === 'BUS_DISPLAY'" viewBox="0 0 18 14" width="18" height="14" fill="none" stroke="currentColor" stroke-width="1.25">
                                    <rect x="1.5" y="2.2" width="15" height="9.6" rx="1.8" fill="rgba(56,189,248,0.12)" />
                                    <text x="9" y="9.6" text-anchor="middle" fill="currentColor" stroke="none" font-family="monospace" font-size="7" font-weight="700">1F</text>
                                </svg>
                                <!-- ROM / RAM -->
                                <svg v-else-if="p.id === 'ROM' || p.id === 'RAM'" viewBox="0 0 18 14" width="18" height="14" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round">
                                    <rect x="4" y="1.6" width="10" height="10.8" rx="1.4" fill="rgba(196,181,253,0.14)" />
                                    <line x1="1.5" y1="4.5" x2="4" y2="4.5" />
                                    <line x1="1.5" y1="7" x2="4" y2="7" />
                                    <line x1="1.5" y1="9.5" x2="4" y2="9.5" />
                                    <line x1="14" y1="4.5" x2="16.5" y2="4.5" />
                                    <line x1="14" y1="9.5" x2="16.5" y2="9.5" />
                                    <line v-if="p.id === 'RAM'" x1="6.8" y1="5.2" x2="11.2" y2="5.2" />
                                    <line v-if="p.id === 'RAM'" x1="6.8" y1="8.8" x2="11.2" y2="8.8" />
                                    <circle v-if="p.id === 'ROM'" cx="9" cy="7" r="1.8" />
                                </svg>
                                <!-- PORT -->
                                <svg v-else-if="p.id === 'PORT'" viewBox="0 0 18 14" width="18" height="14" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round">
                                    <polygon points="9,2 14,7 9,12 4,7" fill="rgba(253,230,138,0.18)" />
                                </svg>
                                <!-- TEXT -->
                                <svg v-else viewBox="0 0 18 14" width="18" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round">
                                    <line x1="4" y1="3" x2="14" y2="3" />
                                    <line x1="9" y1="3" x2="9" y2="11.5" />
                                    <line x1="6.5" y1="11.5" x2="11.5" y2="11.5" />
                                </svg>
                            </span>
                            <span class="label">{{ p.name }}</span>
                            <kbd
                                :class="{ overridden: !!getHotkeyOverride(ui, p.shortcut) }"
                                :title="formatHotkeyOverrideTitle(ui, p.shortcut, `Shortcut ${p.shortcut.toUpperCase()}`)"
                                @click.stop.prevent="getHotkeyOverride(ui, p.shortcut) && emit('focusHotkey', p.shortcut)"
                            >{{ p.shortcut.toUpperCase() }}</kbd>
                        </button>
                        </div>
                    </div>
                </div>

                <!-- My Modules (Prioritized above Standard ICs for growing multi-variant CPU projects) -->
                <div v-if="!isSearching || filteredCustomModules.length > 0" class="section">
                    <div class="section-head">
                        <button class="section-toggle grow" @click="toggleSection('myModules')">
                            <span class="chevron">{{ isSectionOpen('myModules') ? '▾' : '▸' }}</span>
                            <span class="section-title">My Modules</span>
                            <span class="section-count">{{ filteredCustomModules.length }}</span>
                        </button>
                        <button class="btn tiny" title="Create new custom module" @click="emit('newModule')">+ New</button>
                    </div>

                    <div v-if="isSectionOpen('myModules')" class="section-body">
                        <div class="palette-list">
                        <div
                            v-for="m in filteredCustomModules"
                            :key="m.id"
                            class="module-row"
                        >
                            <button
                                class="palette-item grow"
                                :class="{ active: ui.tool === 'place' && ui.placeModuleId === m.id }"
                                :disabled="ui.isReadOnlyView || m.id === ui.activeModuleId"
                                :title="m.id === ui.activeModuleId ? 'Cannot place a module inside itself' : `Place ${m.name}`"
                                @click="emit('place', m.id)"
                            >
                                <span class="prim-icon mod" aria-hidden="true">
                                    <svg viewBox="0 0 18 14" width="18" height="14" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round">
                                        <rect x="4" y="2" width="10" height="10" rx="1.6" fill="rgba(196,181,253,0.16)" />
                                        <line x1="1.5" y1="5" x2="4" y2="5" />
                                        <line x1="1.5" y1="9" x2="4" y2="9" />
                                        <line x1="14" y1="7" x2="16.5" y2="7" />
                                    </svg>
                                </span>
                                <span class="label">{{ m.name }}</span>
                                <span v-if="m.usageCount > 0" class="usage-tag" :title="formatUsageTitle(m)">×{{ m.usageCount }}</span>
                                <span v-if="m.defaultScaleShift !== 0" class="scale-tag">{{ formatScaleMultiplier(moduleScaleFromShift(m.defaultScaleShift)) }}</span>
                            </button>
                            <button
                                class="icon-btn"
                                title="Edit schematic"
                                aria-label="Edit schematic"
                                @click="emit('openModule', m.id)"
                            >
                                <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                                    <path d="M11.3 2.5l2.2 2.2-7.8 7.8-2.9.7.7-2.9 7.8-7.8z" />
                                    <path d="M9.8 4l2.2 2.2" />
                                </svg>
                            </button>
                            <button
                                class="icon-btn gear-btn"
                                title="Module settings"
                                aria-label="Module settings"
                                @click="emit('editModule', m)"
                            >
                                ⚙
                            </button>
                        </div>
                        <div v-if="filteredCustomModules.length === 0" class="empty-hint">
                            No custom modules yet. Click "+ New" or Fork a Standard IC.
                        </div>
                        </div>
                    </div>
                </div>

                <!-- Logic Gates (Built-in compact IEEE-shape DTL gates) -->
                <div v-if="!isSearching || filteredLogicGates.length > 0" class="section">
                    <div class="section-head">
                        <button class="section-toggle grow" @click="toggleSection('logicGates')">
                            <span class="chevron">{{ isSectionOpen('logicGates') ? '▾' : '▸' }}</span>
                            <span class="section-title">Logic Gates</span>
                            <span class="section-count">{{ filteredLogicGates.length }}</span>
                        </button>
                        <span class="std-tag">IEEE</span>
                    </div>

                    <div v-if="isSectionOpen('logicGates')" class="section-body">
                        <div class="palette-list">
                            <div
                                v-for="m in filteredLogicGates"
                                :key="m.id"
                                class="module-row"
                            >
                                <button
                                    class="palette-item grow"
                                    :class="{ active: ui.tool === 'place' && ui.placeModuleId === m.id }"
                                    :disabled="ui.isReadOnlyView"
                                    :title="`Place ${m.name} logic gate`"
                                    @click="emit('place', m.id)"
                                >
                                    <span class="prim-icon gate" aria-hidden="true">
                                        <!-- NOT -->
                                        <svg v-if="m.gateSymbol === 'not'" viewBox="0 0 18 14" width="18" height="14" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round">
                                            <line x1="1" y1="7" x2="4" y2="7" />
                                            <polygon points="4,2.5 12,7 4,11.5" fill="rgba(56,189,248,0.14)" />
                                            <circle cx="13.7" cy="7" r="1.5" />
                                            <line x1="15.2" y1="7" x2="17" y2="7" />
                                        </svg>
                                        <!-- BUFFER -->
                                        <svg v-else-if="m.gateSymbol === 'buffer'" viewBox="0 0 18 14" width="18" height="14" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round">
                                            <line x1="1" y1="7" x2="4.5" y2="7" />
                                            <polygon points="4.5,2.5 13.5,7 4.5,11.5" fill="rgba(56,189,248,0.14)" />
                                            <line x1="13.5" y1="7" x2="17" y2="7" />
                                        </svg>
                                        <!-- AND -->
                                        <svg v-else-if="m.gateSymbol === 'and'" viewBox="0 0 18 14" width="18" height="14" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round">
                                            <line x1="1" y1="4.5" x2="4.5" y2="4.5" />
                                            <line x1="1" y1="9.5" x2="4.5" y2="9.5" />
                                            <path d="M4.5 2.5H9a4.5 4.5 0 0 1 0 9H4.5Z" fill="rgba(56,189,248,0.14)" />
                                            <line x1="13.5" y1="7" x2="17" y2="7" />
                                        </svg>
                                        <!-- NAND -->
                                        <svg v-else-if="m.gateSymbol === 'nand'" viewBox="0 0 18 14" width="18" height="14" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round">
                                            <line x1="1" y1="4.5" x2="4" y2="4.5" />
                                            <line x1="1" y1="9.5" x2="4" y2="9.5" />
                                            <path d="M4 2.5H7.8a4.5 4.5 0 0 1 0 9H4Z" fill="rgba(56,189,248,0.14)" />
                                            <circle cx="13.8" cy="7" r="1.4" />
                                            <line x1="15.2" y1="7" x2="17" y2="7" />
                                        </svg>
                                        <!-- OR -->
                                        <svg v-else-if="m.gateSymbol === 'or'" viewBox="0 0 18 14" width="18" height="14" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round">
                                            <line x1="1" y1="4.5" x2="5" y2="4.5" />
                                            <line x1="1" y1="9.5" x2="5" y2="9.5" />
                                            <path d="M4 2.5C8 2.5 11.5 4 13.8 7 11.5 10 8 11.5 4 11.5 5.6 9 5.6 5 4 2.5Z" fill="rgba(56,189,248,0.14)" />
                                            <line x1="13.8" y1="7" x2="17" y2="7" />
                                        </svg>
                                        <!-- NOR -->
                                        <svg v-else-if="m.gateSymbol === 'nor'" viewBox="0 0 18 14" width="18" height="14" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round">
                                            <line x1="1" y1="4.5" x2="4.5" y2="4.5" />
                                            <line x1="1" y1="9.5" x2="4.5" y2="9.5" />
                                            <path d="M3.5 2.5C7 2.5 10.2 4 12.2 7 10.2 10 7 11.5 3.5 11.5 5 9 5 5 3.5 2.5Z" fill="rgba(56,189,248,0.14)" />
                                            <circle cx="13.8" cy="7" r="1.4" />
                                            <line x1="15.2" y1="7" x2="17" y2="7" />
                                        </svg>
                                        <!-- XOR -->
                                        <svg v-else-if="m.gateSymbol === 'xor'" viewBox="0 0 18 14" width="18" height="14" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round">
                                            <line x1="1" y1="4.5" x2="4.2" y2="4.5" />
                                            <line x1="1" y1="9.5" x2="4.2" y2="9.5" />
                                            <path d="M3.2 2.5C4.6 5 4.6 9 3.2 11.5" />
                                            <path d="M5.2 2.5C8.8 2.5 11.8 4 13.8 7 11.8 10 8.8 11.5 5.2 11.5 6.6 9 6.6 5 5.2 2.5Z" fill="rgba(56,189,248,0.14)" />
                                            <line x1="13.8" y1="7" x2="17" y2="7" />
                                        </svg>
                                        <!-- XNOR -->
                                        <svg v-else viewBox="0 0 18 14" width="18" height="14" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round">
                                            <line x1="1" y1="4.5" x2="3.8" y2="4.5" />
                                            <line x1="1" y1="9.5" x2="3.8" y2="9.5" />
                                            <path d="M2.8 2.5C4.1 5 4.1 9 2.8 11.5" />
                                            <path d="M4.6 2.5C7.6 2.5 10.4 4 12.2 7 10.4 10 7.6 11.5 4.6 11.5 5.9 9 5.9 5 4.6 2.5Z" fill="rgba(56,189,248,0.14)" />
                                            <circle cx="13.8" cy="7" r="1.4" />
                                            <line x1="15.2" y1="7" x2="17" y2="7" />
                                        </svg>
                                    </span>
                                    <span class="label">{{ m.name }}</span>
                                    <span v-if="m.usageCount > 0" class="usage-tag" :title="formatUsageTitle(m)">×{{ m.usageCount }}</span>
                                </button>
                                <button
                                    class="icon-btn"
                                    title="View discrete DTL internals (read-only)"
                                    aria-label="View internals"
                                    @click="emit('openModule', m.id)"
                                >
                                    <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                                        <path d="M1.5 8s2.4-4.2 6.5-4.2S14.5 8 14.5 8s-2.4 4.2-6.5 4.2S1.5 8 1.5 8z" />
                                        <circle cx="8" cy="8" r="1.9" />
                                    </svg>
                                </button>
                                <button
                                    class="icon-btn"
                                    title="Fork into My Modules to customize"
                                    aria-label="Fork into My Modules"
                                    @click="emit('forkStandard', m.id)"
                                >
                                    <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                                        <circle cx="4.5" cy="3.5" r="1.7" />
                                        <circle cx="11.5" cy="3.5" r="1.7" />
                                        <circle cx="8" cy="12.5" r="1.7" />
                                        <path d="M4.5 5.2v1.3c0 1.4 1.2 2 3.5 2s3.5-.6 3.5-2V5.2" />
                                        <line x1="8" y1="8.5" x2="8" y2="10.8" />
                                    </svg>
                                </button>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- Standard ICs (Collapsible + Quick Category Filter Chips) -->
                <div v-if="!isSearching || filteredStandardIcs.length > 0" class="section">
                    <div class="section-head">
                        <button class="section-toggle grow" @click="toggleSection('standardIcs')">
                            <span class="chevron">{{ isSectionOpen('standardIcs') ? '▾' : '▸' }}</span>
                            <span class="section-title">Standard ICs</span>
                            <span class="section-count">{{ filteredStandardIcs.length }}</span>
                        </button>
                        <span class="std-tag">Built-in</span>
                    </div>

                    <div v-if="isSectionOpen('standardIcs')" class="section-body">
                        <div v-if="!isSearching" class="cat-chips">
                            <button
                                v-for="cat in STD_CATEGORIES"
                                :key="cat.id"
                                class="cat-chip"
                                :class="{ active: stdCategory === cat.id }"
                                @click="stdCategory = cat.id"
                            >
                                {{ cat.label }}
                            </button>
                        </div>

                        <div class="palette-list">
                            <div
                                v-for="m in filteredStandardIcs"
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
                                    <span class="prim-icon std" aria-hidden="true">
                                        <svg viewBox="0 0 18 14" width="18" height="14" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round">
                                            <rect x="4" y="2" width="10" height="10" rx="1.6" fill="rgba(56,189,248,0.14)" />
                                            <line x1="1.5" y1="4.8" x2="4" y2="4.8" />
                                            <line x1="1.5" y1="9.2" x2="4" y2="9.2" />
                                            <line x1="14" y1="4.8" x2="16.5" y2="4.8" />
                                            <line x1="14" y1="9.2" x2="16.5" y2="9.2" />
                                        </svg>
                                    </span>
                                    <span class="label">{{ m.name }}</span>
                                    <span v-if="m.usageCount > 0" class="usage-tag" :title="formatUsageTitle(m)">×{{ m.usageCount }}</span>
                                </button>
                                <button
                                    class="icon-btn"
                                    title="View discrete DTL internals (read-only)"
                                    aria-label="View internals"
                                    @click="emit('openModule', m.id)"
                                >
                                    <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                                        <path d="M1.5 8s2.4-4.2 6.5-4.2S14.5 8 14.5 8s-2.4 4.2-6.5 4.2S1.5 8 1.5 8z" />
                                        <circle cx="8" cy="8" r="1.9" />
                                    </svg>
                                </button>
                                <button
                                    class="icon-btn"
                                    title="Fork into My Modules to customize"
                                    aria-label="Fork into My Modules"
                                    @click="emit('forkStandard', m.id)"
                                >
                                    <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                                        <circle cx="4.5" cy="3.5" r="1.7" />
                                        <circle cx="11.5" cy="3.5" r="1.7" />
                                        <circle cx="8" cy="12.5" r="1.7" />
                                        <path d="M4.5 5.2v1.3c0 1.4 1.2 2 3.5 2s3.5-.6 3.5-2V5.2" />
                                        <line x1="8" y1="8.5" x2="8" y2="10.8" />
                                    </svg>
                                </button>
                            </div>
                        </div>
                    </div>
                </div>

                <div v-if="!hasAnySearchMatch" class="empty-hint center">
                    No components match "{{ searchQuery }}".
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
    max-width: 100%;
    display: flex;
    flex-direction: column;
}
.search-bar {
    padding: 7px 8px;
    border-bottom: 1px solid rgba(51, 65, 85, 0.75);
    background: #131d30;
    flex-shrink: 0;
    display: flex;
    align-items: center;
    gap: 6px;
}
.drawer-close-btn {
    width: 27px;
    height: 27px;
    padding: 0;
    flex-shrink: 0;
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 5px;
    color: var(--muted);
    font-size: 16px;
    line-height: 1;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
}
.drawer-close-btn:hover {
    color: var(--text);
    border-color: #475569;
    background: #253349;
}
.search-input-wrap {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 5px;
    background: #0f172a;
    border: 1px solid var(--border);
    border-radius: 5px;
    padding: 0 6px;
    height: 27px;
    transition: border-color 0.12s;
}
.search-input-wrap:focus-within {
    border-color: var(--accent);
}
.search-icon {
    color: #64748b;
    flex-shrink: 0;
}
.search-input {
    flex: 1;
    min-width: 0;
    background: transparent;
    border: none;
    outline: none;
    color: var(--text);
    font-size: 12px;
    padding: 0;
}
.search-input::placeholder {
    color: #64748b;
}
.search-clear {
    background: transparent;
    border: none;
    color: var(--muted);
    font-size: 14px;
    line-height: 1;
    padding: 0 2px;
    cursor: pointer;
}
.search-clear:hover {
    color: var(--text);
}
.search-kbd {
    opacity: 0.75;
}
.sidebar-scroll-wrap {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    overflow: hidden;
}
.sidebar {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    padding: 0 0 12px;
    gap: 0;
    overflow-y: auto;
}
.section {
    display: flex;
    flex-direction: column;
    border-bottom: 1px solid rgba(51, 65, 85, 0.55);
}
.section-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    min-height: 29px;
    padding: 3px 8px;
    background: rgba(15, 23, 42, 0.22);
    transition: background 0.12s;
}
.section-head:hover {
    background: rgba(30, 41, 59, 0.55);
}
.section-body {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 4px 8px 9px;
}
.section-toggle {
    background: transparent;
    border: none;
    padding: 2px 2px;
    display: flex;
    align-items: center;
    gap: 5px;
    cursor: pointer;
    text-align: left;
    border-radius: 4px;
    color: var(--muted);
}
.section-toggle.grow {
    flex: 1;
    min-width: 0;
}
.section-head:hover .section-toggle {
    color: var(--text);
}
.chevron {
    font-size: 10px;
    width: 10px;
    text-align: center;
    color: #64748b;
}
.section-title {
    font-size: 10px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.6px;
    color: inherit;
}
.section-count {
    font-family: 'JetBrains Mono', monospace;
    font-size: 9.5px;
    color: #64748b;
    background: rgba(15, 23, 42, 0.6);
    border-radius: 999px;
    padding: 0 5px;
    line-height: 15px;
}
.std-tag {
    font-size: 9px;
    font-family: monospace;
    color: #7dd3fc;
    background: rgba(56, 189, 248, 0.14);
    border: 1px solid rgba(56, 189, 248, 0.35);
    border-radius: 3px;
    padding: 1px 4px;
    flex-shrink: 0;
}
.cat-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 3px;
    margin-bottom: 2px;
}
.cat-chip {
    background: #0f172a;
    border: 1px solid var(--border);
    border-radius: 4px;
    padding: 2px 6px;
    font-size: 10px;
    color: var(--muted);
    cursor: pointer;
    line-height: 1.25;
}
.cat-chip:hover {
    color: var(--text);
    border-color: #475569;
}
.cat-chip.active {
    background: var(--accent-dim);
    border-color: var(--accent);
    color: #bae6fd;
}
.cat-chip.active:hover {
    background: rgba(56, 189, 248, 0.28);
    border-color: #7dd3fc;
    color: #e0f2fe;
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
    padding: 4px 6px;
    display: flex;
    align-items: center;
    gap: 6px;
    cursor: pointer;
    text-align: left;
    min-height: 27px;
}
.palette-item:hover:not(:disabled) {
    border-color: #475569;
    background: #253349;
}
.palette-item.active {
    border-color: var(--accent);
    background: var(--accent-dim);
}
.palette-item.active:hover:not(:disabled) {
    border-color: #7dd3fc;
    background: rgba(56, 189, 248, 0.26);
}
.palette-item:disabled {
    opacity: 0.45;
    cursor: not-allowed;
}
.palette-item.grow {
    flex: 1;
    min-width: 0;
}
.prim-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 22px;
    height: 18px;
    border-radius: 3px;
    background: #0f172a;
    border: 1px solid rgba(51, 65, 85, 0.85);
    flex-shrink: 0;
    color: var(--high);
}
.prim-icon.inputs {
    color: #38bdf8;
}
.prim-icon.outputs {
    color: #34d399;
}
.prim-icon.mem {
    color: #c4b5fd;
}
.prim-icon.schematic {
    color: #fde68a;
}
.prim-icon.gate {
    color: #7dd3fc;
}
.prim-icon.std {
    color: #38bdf8;
}
.prim-icon.mod {
    color: #c4b5fd;
}
.label {
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 12px;
}
.usage-tag {
    font-size: 10px;
    font-weight: 600;
    color: #93c5fd;
    background: rgba(56, 189, 248, 0.12);
    border: 1px solid rgba(56, 189, 248, 0.28);
    border-radius: 999px;
    padding: 0 5px;
    line-height: 15px;
    font-family: 'JetBrains Mono', monospace;
    flex-shrink: 0;
}
.scale-tag {
    font-size: 10px;
    color: var(--muted);
    font-family: 'JetBrains Mono', monospace;
    flex-shrink: 0;
}
.module-row {
    display: flex;
    gap: 3px;
}
.icon-btn {
    width: 25px;
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 5px;
    padding: 0;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    cursor: pointer;
    color: var(--muted);
    transition: color 0.12s, border-color 0.12s, background 0.12s;
}
.icon-btn:hover {
    color: var(--text);
    border-color: #475569;
    background: #253349;
}
.gear-btn {
    font-size: 13px;
    line-height: 1;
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
.empty-hint.center {
    text-align: center;
    padding: 12px 6px;
}
</style>
