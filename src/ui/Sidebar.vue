<script setup>
import { ref, computed, watch, nextTick, inject } from 'vue';
import { PRIMITIVE_LIST } from '../core/model.js';
import { moduleScaleFromShift, formatScaleMultiplier } from '../core/geometry.js';
import { useScrollFade } from './use-scroll-fade.js';
import { getHotkeyOverride, formatHotkeyOverrideTitle } from './hotkey-helpers.js';
import PaletteIcon from './PaletteIcon.vue';

const SIDEBAR_STATE_KEY = 'lsim_sidebar_state_v1';

const props = defineProps({
    ui: { type: Object, required: true },
    width: { type: Number, default: 232 },
    mobile: { type: Boolean, default: false },
});

const emit = defineEmits(['place', 'openModule', 'newModule', 'editModule', 'close']);
const controller = inject('controller');

const PRIMITIVE_GROUPS = [
    { id: 'logic', title: 'DTL Logic' },
    { id: 'inputs', title: 'Inputs' },
    { id: 'outputs', title: 'Outputs' },
    { id: 'mem', title: 'Memory' },
    { id: 'schematic', title: 'Schematic' },
];

const GATE_INPUT_FILTERS = [
    { id: 'all', label: 'All', title: 'All logic gates' },
    { id: 1, label: '1-in', title: '1-input gates (Not, Buffer)' },
    { id: 2, label: '2-in', title: '2-input gates' },
    { id: 3, label: '3-in', title: '3-input gates' },
];

const FF_KIND_FILTERS = [
    { id: 'all', label: 'All', title: 'All latches & flip-flops' },
    { id: 'latch', label: 'Latches', title: 'Level-triggered & SR latches' },
    { id: 'ff', label: 'Flip-Flops', title: 'Clocked flip-flops (MS, Edge, JK, T)' },
];

const STD_CATEGORIES = [
    { id: 'all', label: 'All' },
    { id: 'Mux', label: 'Mux' },
    { id: 'Storage', label: 'Registers' },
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
const gateInputFilter = ref(
    GATE_INPUT_FILTERS.some((f) => f.id === saved.gateInputFilter) ? saved.gateInputFilter : 'all'
);
const ffKindFilter = ref(
    FF_KIND_FILTERS.some((f) => f.id === saved.ffKindFilter) ? saved.ffKindFilter : 'all'
);
const stdCategory = ref(
    STD_CATEGORIES.some((c) => c.id === saved.stdCategory) ? saved.stdCategory : 'all'
);
const collapsed = ref({
    primitivesRoot: !!saved.collapsed?.primitivesRoot,
    builtInRoot: !!saved.collapsed?.builtInRoot,
    logic: !!saved.collapsed?.logic,
    inputs: !!saved.collapsed?.inputs,
    outputs: !!saved.collapsed?.outputs,
    mem: !!saved.collapsed?.mem,
    schematic: !!saved.collapsed?.schematic,
    myModules: !!saved.collapsed?.myModules,
    logicGates: !!saved.collapsed?.logicGates,
    flipFlops: !!saved.collapsed?.flipFlops,
    standardIcs: !!saved.collapsed?.standardIcs,
});

watch(
    [collapsed, gateInputFilter, ffKindFilter, stdCategory],
    () => {
        try {
            localStorage.setItem(
                SIDEBAR_STATE_KEY,
                JSON.stringify({
                    collapsed: collapsed.value,
                    gateInputFilter: gateInputFilter.value,
                    ffKindFilter: ffKindFilter.value,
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

const visiblePrimitiveGroups = computed(() =>
    PRIMITIVE_GROUPS.map((g) => ({
        ...g,
        items: filteredPrimitives(g.id),
    })).filter((g) => !isSearching.value || g.items.length > 0)
);

const totalVisiblePrimitives = computed(() =>
    visiblePrimitiveGroups.value.reduce((acc, g) => acc + g.items.length, 0)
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
    return list.filter((m) => {
        if (!q && gateInputFilter.value !== 'all' && m.inputCount !== gateInputFilter.value) {
            return false;
        }
        if (!q) return true;
        const inTag = m.inputCount ? `${m.inputCount}-in` : '';
        return (
            m.name.toLowerCase().includes(q) ||
            (m.gateSymbol && m.gateSymbol.toLowerCase().includes(q)) ||
            (inTag && inTag.includes(q)) ||
            'logic gate'.includes(q)
        );
    });
});

const filteredFlipFlops = computed(() => {
    const list = props.ui.flipFlops || [];
    const q = normalizedQuery.value;
    return list.filter((m) => {
        if (!q && ffKindFilter.value !== 'all' && m.ffKind !== ffKindFilter.value) {
            return false;
        }
        if (!q) return true;
        return (
            m.name.toLowerCase().includes(q) ||
            (m.ffSymbol && m.ffSymbol.toLowerCase().includes(q)) ||
            (m.ffKind === 'latch' && 'latch'.includes(q)) ||
            (m.ffKind === 'ff' && 'flip-flop'.includes(q))
        );
    });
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

const totalVisibleBuiltIns = computed(() =>
    (props.ui.logicGates?.length || 0) +
    (props.ui.flipFlops?.length || 0) +
    (props.ui.standardIcs?.length || 0)
);

const hasVisibleBuiltIns = computed(() =>
    !isSearching.value ||
    filteredLogicGates.value.length > 0 ||
    filteredFlipFlops.value.length > 0 ||
    filteredStandardIcs.value.length > 0
);

const hasAnySearchMatch = computed(() => {
    if (!isSearching.value) return true;
    return (
        visiblePrimitiveGroups.value.length > 0 ||
        filteredCustomModules.value.length > 0 ||
        filteredLogicGates.value.length > 0 ||
        filteredFlipFlops.value.length > 0 ||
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
                <svg class="search-icon" viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true">
                    <circle cx="7" cy="7" r="4.6" />
                    <line x1="10.6" y1="10.6" x2="14" y2="14" />
                </svg>
                <input
                    ref="searchInputRef"
                    v-model="searchQuery"
                    type="text"
                    class="search-input"
                    placeholder="Filter components..."
                    aria-label="Filter components"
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
                    @click.stop="getHotkeyOverride(ui, '/') && controller.focusHotkeyOverride('/')"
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
                <!-- ======================================================= -->
                <!-- TOP LEVEL 1: PRIMITIVES                                 -->
                <!-- ======================================================= -->
                <div v-if="!isSearching || visiblePrimitiveGroups.length > 0" class="root-group">
                    <div class="root-head">
                        <button class="section-toggle grow" @click="toggleSection('primitivesRoot')">
                            <span class="chevron">{{ isSectionOpen('primitivesRoot') ? '▾' : '▸' }}</span>
                            <span class="root-title">Primitives</span>
                            <span class="section-count">{{ totalVisiblePrimitives }}</span>
                        </button>
                    </div>

                    <div v-if="isSectionOpen('primitivesRoot')" class="sub-sections">
                        <div
                            v-for="g in visiblePrimitiveGroups"
                            :key="g.id"
                            class="sub-section"
                            :class="{ 'is-open': isSectionOpen(g.id) }"
                        >
                            <div class="section-head sub-head">
                                <button class="section-toggle grow" @click="toggleSection(g.id)">
                                    <span class="chevron">{{ isSectionOpen(g.id) ? '▾' : '▸' }}</span>
                                    <span class="sub-dot" :class="`dot-${g.id}`" aria-hidden="true"></span>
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
                                        <PaletteIcon kind="primitive" :id="p.id" :group="p.group" />
                                        <span class="label">{{ p.name }}</span>
                                        <kbd
                                            :class="{ overridden: !!getHotkeyOverride(ui, p.shortcut) }"
                                            :title="formatHotkeyOverrideTitle(ui, p.shortcut, `Shortcut ${p.shortcut.toUpperCase()}`)"
                                            @click.stop.prevent="getHotkeyOverride(ui, p.shortcut) && controller.focusHotkeyOverride(p.shortcut)"
                                        >{{ p.shortcut.toUpperCase() }}</kbd>
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- ======================================================= -->
                <!-- TOP LEVEL 2: MY MODULES                                 -->
                <!-- ======================================================= -->
                <div v-if="!isSearching || filteredCustomModules.length > 0" class="root-group">
                    <div class="root-head root-head-mod">
                        <button class="section-toggle grow" @click="toggleSection('myModules')">
                            <span class="chevron">{{ isSectionOpen('myModules') ? '▾' : '▸' }}</span>
                            <span class="root-title">My Modules</span>
                            <span class="section-count">{{ filteredCustomModules.length }}</span>
                        </button>
                        <button class="btn tiny" title="Create new custom module" @click="emit('newModule')">+ New</button>
                    </div>

                    <div v-if="isSectionOpen('myModules')" class="section-body mod-body">
                        <div v-if="filteredCustomModules.length === 0" class="empty-hint">
                            No custom modules yet. Click <strong>+ New</strong> or fork any Built-in component below.
                        </div>

                        <div v-else class="palette-list">
                            <div
                                v-for="m in filteredCustomModules"
                                :key="m.id"
                                class="module-row"
                            >
                                <button
                                    class="palette-item grow"
                                    :class="{ active: ui.tool === 'place' && ui.placeModuleId === m.id }"
                                    :disabled="ui.isReadOnlyView || m.id === ui.activeModuleId"
                                    :title="`Place ${m.name} (${formatScaleMultiplier(moduleScaleFromShift(m.defaultScaleShift))})`"
                                    @click="emit('place', m.id)"
                                >
                                    <PaletteIcon kind="module" />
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
                                        <path d="M11.3 2.3l2.4 2.4-8.2 8.2-3 .6.6-3 8.2-8.2z" />
                                    </svg>
                                </button>
                                <button
                                    class="icon-btn"
                                    title="Module settings & delete"
                                    aria-label="Module settings"
                                    @click="emit('editModule', m)"
                                >
                                    <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                                        <circle cx="8" cy="8" r="2.1" />
                                        <path d="M6.8 1.9h2.4l.4 1.6a4.8 4.8 0 0 1 1.2.5l1.4-.9 1.7 1.7-.9 1.4c.2.4.4.8.5 1.2l1.6.4v2.4l-1.6.4a4.8 4.8 0 0 1-.5 1.2l.9 1.4-1.7 1.7-1.4-.9a4.8 4.8 0 0 1-1.2.5l-.4 1.6H6.8l-.4-1.6a4.8 4.8 0 0 1-1.2-.5l-1.4.9-1.7-1.7.9-1.4a4.8 4.8 0 0 1-.5-1.2l-1.6-.4V6.8l1.6-.4c.1-.4.3-.8.5-1.2l-.9-1.4 1.7-1.7 1.4.9c.4-.2.8-.4 1.2-.5l.4-1.6Z" />
                                    </svg>
                                </button>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- ======================================================= -->
                <!-- TOP LEVEL 3: BUILT-IN (Composed from Discrete DTL)      -->
                <!-- ======================================================= -->
                <div v-if="hasVisibleBuiltIns" class="root-group">
                    <div class="root-head root-head-builtin">
                        <button class="section-toggle grow" @click="toggleSection('builtInRoot')">
                            <span class="chevron">{{ isSectionOpen('builtInRoot') ? '▾' : '▸' }}</span>
                            <span class="root-title">Built-in</span>
                            <span class="section-count">{{ totalVisibleBuiltIns }}</span>
                        </button>
                    </div>

                    <div v-if="isSectionOpen('builtInRoot')" class="sub-sections">
                        <!-- Built-in Sub 1: Logic Gates -->
                        <div
                            v-if="!isSearching || filteredLogicGates.length > 0"
                            class="sub-section"
                            :class="{ 'is-open': isSectionOpen('logicGates') }"
                        >
                            <div class="section-head sub-head">
                                <button class="section-toggle grow" @click="toggleSection('logicGates')">
                                    <span class="chevron">{{ isSectionOpen('logicGates') ? '▾' : '▸' }}</span>
                                    <span class="sub-dot dot-gate" aria-hidden="true"></span>
                                    <span class="section-title">Logic Gates</span>
                                    <span class="section-count">{{ filteredLogicGates.length }}</span>
                                </button>
                            </div>

                            <div v-if="isSectionOpen('logicGates')" class="section-body">
                                <div v-if="!isSearching" class="cat-chips">
                                    <button
                                        v-for="f in GATE_INPUT_FILTERS"
                                        :key="f.id"
                                        class="cat-chip"
                                        :class="{ active: gateInputFilter === f.id }"
                                        :title="f.title"
                                        @click="gateInputFilter = f.id"
                                    >
                                        {{ f.label }}
                                    </button>
                                </div>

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
                                            <PaletteIcon kind="gate" :id="m.gateSymbol" />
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
                                            @click="controller.forkStandardModule(m.id)"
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

                        <!-- Built-in Sub 2: Latches & Flip-Flops -->
                        <div
                            v-if="!isSearching || filteredFlipFlops.length > 0"
                            class="sub-section"
                            :class="{ 'is-open': isSectionOpen('flipFlops') }"
                        >
                            <div class="section-head sub-head">
                                <button class="section-toggle grow" @click="toggleSection('flipFlops')">
                                    <span class="chevron">{{ isSectionOpen('flipFlops') ? '▾' : '▸' }}</span>
                                    <span class="sub-dot dot-ff" aria-hidden="true"></span>
                                    <span class="section-title">Latches &amp; Flip-Flops</span>
                                    <span class="section-count">{{ filteredFlipFlops.length }}</span>
                                </button>
                            </div>

                            <div v-if="isSectionOpen('flipFlops')" class="section-body">
                                <div v-if="!isSearching" class="cat-chips">
                                    <button
                                        v-for="f in FF_KIND_FILTERS"
                                        :key="f.id"
                                        class="cat-chip"
                                        :class="{ active: ffKindFilter === f.id }"
                                        :title="f.title"
                                        @click="ffKindFilter = f.id"
                                    >
                                        {{ f.label }}
                                    </button>
                                </div>

                                <div class="palette-list">
                                    <div
                                        v-for="m in filteredFlipFlops"
                                        :key="m.id"
                                        class="module-row"
                                    >
                                        <button
                                            class="palette-item grow"
                                            :class="{ active: ui.tool === 'place' && ui.placeModuleId === m.id }"
                                            :disabled="ui.isReadOnlyView"
                                            :title="`Place ${m.name}`"
                                            @click="emit('place', m.id)"
                                        >
                                            <PaletteIcon kind="flipflop" :id="m.ffSymbol" />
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
                                            @click="controller.forkStandardModule(m.id)"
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

                        <!-- Built-in Sub 3: Standard ICs (Rectangular Multi-Bit Modules) -->
                        <div
                            v-if="!isSearching || filteredStandardIcs.length > 0"
                            class="sub-section"
                            :class="{ 'is-open': isSectionOpen('standardIcs') }"
                        >
                            <div class="section-head sub-head">
                                <button class="section-toggle grow" @click="toggleSection('standardIcs')">
                                    <span class="chevron">{{ isSectionOpen('standardIcs') ? '▾' : '▸' }}</span>
                                    <span class="sub-dot dot-std" aria-hidden="true"></span>
                                    <span class="section-title">Standard ICs</span>
                                    <span class="section-count">{{ filteredStandardIcs.length }}</span>
                                </button>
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
                                            <PaletteIcon kind="standard" />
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
                                            @click="controller.forkStandardModule(m.id)"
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
/* Top-level category groups (Primitives, My Modules, Built-in) */
.root-group {
    display: flex;
    flex-direction: column;
    border-bottom: 1px solid rgba(51, 65, 85, 0.85);
}
.root-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    min-height: 31px;
    padding: 3px 8px;
    background: linear-gradient(180deg, rgba(24, 35, 58, 0.92), rgba(15, 23, 42, 0.88));
    border-left: 2px solid rgba(74, 222, 128, 0.65);
    transition: background 0.12s;
}
.root-head:hover {
    background: linear-gradient(180deg, rgba(30, 44, 72, 0.96), rgba(20, 31, 54, 0.94));
}
.root-head-mod {
    border-left-color: rgba(196, 181, 253, 0.78);
}
.root-head-builtin {
    border-left-color: rgba(56, 189, 248, 0.78);
}
.root-title {
    font-size: 10.5px;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.7px;
    color: #e2e8f0;
}
/* Recessed nested tray for second-level groups (depth via surface tone + inset shadow, no harsh line) */
.sub-sections {
    display: flex;
    flex-direction: column;
    background: rgba(9, 14, 26, 0.44);
    box-shadow: inset 0 5px 8px -5px rgba(2, 6, 23, 0.78);
}
.sub-section {
    display: flex;
    flex-direction: column;
    border-top: 1px solid rgba(30, 41, 59, 0.82);
    transition: background 0.14s;
}
.sub-section:first-child {
    border-top: none;
}
.sub-section.is-open {
    background: rgba(15, 23, 42, 0.34);
}
.section-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    min-height: 27px;
    padding: 2px 8px 2px 15px;
    background: transparent;
    transition: background 0.12s, color 0.12s;
}
.sub-section.is-open > .sub-head {
    background: rgba(30, 41, 59, 0.28);
}
.section-head:hover,
.sub-section.is-open > .sub-head:hover {
    background: rgba(30, 41, 59, 0.56);
}
.sub-dot {
    width: 5px;
    height: 5px;
    border-radius: 999px;
    flex-shrink: 0;
    opacity: 0.78;
    transition: opacity 0.12s, transform 0.12s;
}
.sub-section.is-open .sub-dot,
.section-head:hover .sub-dot {
    opacity: 1;
}
.dot-logic {
    background: #4ade80;
    box-shadow: 0 0 5px rgba(74, 222, 128, 0.45);
}
.dot-inputs {
    background: #38bdf8;
    box-shadow: 0 0 5px rgba(56, 189, 248, 0.45);
}
.dot-outputs {
    background: #34d399;
    box-shadow: 0 0 5px rgba(52, 211, 153, 0.45);
}
.dot-mem {
    background: #c4b5fd;
    box-shadow: 0 0 5px rgba(196, 181, 253, 0.45);
}
.dot-schematic {
    background: #fde68a;
    box-shadow: 0 0 5px rgba(253, 230, 138, 0.45);
}
.dot-gate {
    background: #7dd3fc;
    box-shadow: 0 0 5px rgba(125, 211, 252, 0.45);
}
.dot-ff {
    background: #a5b4fc;
    box-shadow: 0 0 5px rgba(165, 180, 252, 0.5);
}
.dot-std {
    background: #38bdf8;
    box-shadow: 0 0 5px rgba(56, 189, 248, 0.45);
}
.section-body {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 4px 8px 9px 15px;
}
.section-body.mod-body {
    padding: 6px 8px 9px 10px;
    background: rgba(9, 14, 26, 0.36);
    box-shadow: inset 0 5px 8px -5px rgba(2, 6, 23, 0.72);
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
.section-head:hover .section-toggle,
.root-head:hover .section-toggle {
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
    letter-spacing: 0.55px;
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
    border-radius: 3px;
    padding: 0 4px;
    font-family: monospace;
}
.scale-tag {
    font-size: 10px;
    color: var(--muted);
    font-family: monospace;
}
.module-row {
    display: flex;
    gap: 3px;
    align-items: center;
}
.icon-btn {
    width: 24px;
    height: 27px;
    padding: 0;
    flex-shrink: 0;
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 5px;
    color: var(--muted);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    transition: background 0.12s, border-color 0.12s, color 0.12s;
}
.icon-btn:hover {
    color: var(--text);
    border-color: #475569;
    background: #253349;
}
.empty-hint {
    font-size: 11px;
    color: var(--muted);
    line-height: 1.4;
    padding: 2px 2px;
}
.empty-hint.center {
    text-align: center;
    padding: 16px 10px;
}
</style>
