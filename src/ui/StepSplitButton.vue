<script setup>
import { ref, computed, nextTick, onMounted, onBeforeUnmount } from 'vue';
import { getRootUiScale } from './ui-scale.js';

const props = defineProps({
    stepMode: { type: String, default: 'delta' },
    hasClock: { type: Boolean, default: false },
    compact: { type: Boolean, default: false },
});

const emit = defineEmits(['update:stepMode', 'stepDelta', 'stepHalfClock', 'stepFullClock', 'menuOpened']);

const STEP_MODES = [
    {
        id: 'delta',
        label: 'Delta Cycle',
        desc: 'Advance 1 gate / diode delta',
        needsClock: false,
    },
    {
        id: 'half-clock',
        label: 'Half Clock',
        desc: 'Toggle clock once (1 edge)',
        needsClock: true,
    },
    {
        id: 'full-clock',
        label: 'Full Clock',
        desc: 'Toggle clock twice (full cycle)',
        needsClock: true,
    },
];

const rootRef = ref(null);
const menuRef = ref(null);
const menuOpen = ref(false);
const menuPos = ref({ top: 44, left: 8 });

const effectiveStepMode = computed(() => {
    const requested = STEP_MODES.find((m) => m.id === props.stepMode) || STEP_MODES[0];
    if (requested.needsClock && !props.hasClock) {
        return STEP_MODES[0];
    }
    return requested;
});

function positionMenu() {
    const el = rootRef.value;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const menuW = Math.round(232 * getRootUiScale());
    const rawLeft = rect.right - menuW;
    const left = Math.max(8, Math.min(window.innerWidth - menuW - 8, rawLeft));
    menuPos.value = {
        top: Math.round(rect.bottom + 5),
        left: Math.round(left),
    };
}

function executeStep() {
    menuOpen.value = false;
    const mode = effectiveStepMode.value.id;
    if (mode === 'half-clock') emit('stepHalfClock');
    else if (mode === 'full-clock') emit('stepFullClock');
    else emit('stepDelta');
}

function toggleMenu() {
    const next = !menuOpen.value;
    menuOpen.value = next;
    if (next) {
        positionMenu();
        nextTick(positionMenu);
        emit('menuOpened');
    }
}

function chooseStepMode(modeId) {
    const target = STEP_MODES.find((m) => m.id === modeId);
    if (!target || (target.needsClock && !props.hasClock)) return;
    emit('update:stepMode', modeId);
    menuOpen.value = false;
}

function close() {
    menuOpen.value = false;
}

function handleDocPointerDown(e) {
    if (!menuOpen.value) return;
    const inRoot = rootRef.value?.contains(e.target);
    const inMenu = menuRef.value?.contains(e.target);
    if (!inRoot && !inMenu) {
        menuOpen.value = false;
        if (e.target?.closest?.('.canvas-wrap')) {
            e.stopPropagation();
            e.preventDefault();
        }
    }
}

function handleDocKeyDown(e) {
    if (menuOpen.value && e.key === 'Escape') {
        menuOpen.value = false;
    }
}

function handleWindowResize() {
    if (menuOpen.value) positionMenu();
}

onMounted(() => {
    window.addEventListener('pointerdown', handleDocPointerDown, true);
    window.addEventListener('keydown', handleDocKeyDown);
    window.addEventListener('resize', handleWindowResize);
});

onBeforeUnmount(() => {
    window.removeEventListener('pointerdown', handleDocPointerDown, true);
    window.removeEventListener('keydown', handleDocKeyDown);
    window.removeEventListener('resize', handleWindowResize);
});

defineExpose({ close });
</script>

<template>
    <div ref="rootRef" class="step-split" :class="{ compact }">
        <button
            class="btn rbtn step-main"
            :title="`Step (${effectiveStepMode.label}) - ${effectiveStepMode.desc}`"
            :aria-label="`Step (${effectiveStepMode.label})`"
            @click="executeStep"
        >
            <svg class="step-icon" viewBox="0 0 14 14" :style="{ width: compact ? '0.6875rem' : '0.75rem', height: compact ? '0.6875rem' : '0.75rem' }" fill="currentColor" aria-hidden="true">
                <rect x="1.5" y="2.5" width="2" height="9" rx="0.6" />
                <polygon points="5.2,2.5 12.5,7 5.2,11.5" />
            </svg>
        </button>
        <button
            class="btn rbtn step-caret"
            :class="{ active: menuOpen }"
            :title="`Step mode: ${effectiveStepMode.label} (click to change)`"
            aria-label="Choose step granularity"
            @click.stop="toggleMenu"
        >
            <span class="step-val">
                <svg
                    v-if="effectiveStepMode.id === 'delta'"
                    class="step-mode-icon"
                    viewBox="0 0 12 12"
                    :style="{ width: compact ? '0.5625rem' : '0.6875rem', height: compact ? '0.5625rem' : '0.6875rem' }"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.6"
                    stroke-linejoin="round"
                    aria-hidden="true"
                >
                    <polygon points="6,1.6 10.6,10.4 1.4,10.4" />
                </svg>
                <svg
                    v-else-if="effectiveStepMode.id === 'half-clock'"
                    class="step-mode-icon"
                    viewBox="0 0 16 12"
                    :style="{ width: compact ? '0.75rem' : '0.875rem', height: compact ? '0.5625rem' : '0.625rem' }"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.6"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                >
                    <polyline points="1.5,9.5 8,9.5 8,2.5 14.5,2.5" />
                </svg>
                <svg
                    v-else
                    class="step-mode-icon"
                    viewBox="0 0 16 12"
                    :style="{ width: compact ? '0.75rem' : '0.875rem', height: compact ? '0.5625rem' : '0.625rem' }"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.6"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                >
                    <polyline points="1.5,9.5 4.5,9.5 4.5,2.5 11.5,2.5 11.5,9.5 14.5,9.5" />
                </svg>
            </span>
            <span class="step-caret-arrow" aria-hidden="true">▾</span>
        </button>

        <Teleport to="body">
            <div
                v-if="menuOpen"
                ref="menuRef"
                class="step-menu"
                role="menu"
                :style="{ top: `${menuPos.top}px`, left: `${menuPos.left}px` }"
            >
                <button
                    v-for="m in STEP_MODES"
                    :key="m.id"
                    class="step-menu-item"
                    :class="{ selected: effectiveStepMode.id === m.id }"
                    :disabled="m.needsClock && !hasClock"
                    role="menuitemradio"
                    :aria-checked="effectiveStepMode.id === m.id"
                    @click="chooseStepMode(m.id)"
                >
                    <span class="step-check">{{ effectiveStepMode.id === m.id ? '✓' : '' }}</span>
                    <span class="step-item-main">
                        <span class="step-item-title">
                            <span>{{ m.label }}</span>
                            <span class="step-item-code">
                                <svg
                                    v-if="m.id === 'delta'"
                                    class="step-mode-icon"
                                    viewBox="0 0 12 12" style="width: 0.625rem; height: 0.625rem"
                                    fill="none"
                                    stroke="currentColor"
                                    stroke-width="1.6"
                                    stroke-linejoin="round"
                                    aria-hidden="true"
                                >
                                    <polygon points="6,1.6 10.6,10.4 1.4,10.4" />
                                </svg>
                                <svg
                                    v-else-if="m.id === 'half-clock'"
                                    class="step-mode-icon"
                                    viewBox="0 0 16 12" style="width: 0.875rem; height: 0.625rem"
                                    fill="none"
                                    stroke="currentColor"
                                    stroke-width="1.6"
                                    stroke-linecap="round"
                                    stroke-linejoin="round"
                                    aria-hidden="true"
                                >
                                    <polyline points="1.5,9.5 8,9.5 8,2.5 14.5,2.5" />
                                </svg>
                                <svg
                                    v-else
                                    class="step-mode-icon"
                                    viewBox="0 0 16 12" style="width: 0.875rem; height: 0.625rem"
                                    fill="none"
                                    stroke="currentColor"
                                    stroke-width="1.6"
                                    stroke-linecap="round"
                                    stroke-linejoin="round"
                                    aria-hidden="true"
                                >
                                    <polyline points="1.5,9.5 4.5,9.5 4.5,2.5 11.5,2.5 11.5,9.5 14.5,9.5" />
                                </svg>
                            </span>
                        </span>
                        <span class="step-item-desc">
                            {{ m.needsClock && !hasClock ? 'Requires a Clock Source component' : m.desc }}
                        </span>
                    </span>
                </button>
            </div>
        </Teleport>
    </div>
</template>

<style scoped>
.rbtn {
    height: 1.625rem;
    padding: 0 0.5rem;
    font-size: 0.75rem;
}
.step-split {
    position: relative;
    display: inline-flex;
    align-items: stretch;
}
.step-main {
    border-top-right-radius: 0;
    border-bottom-right-radius: 0;
    width: 1.75rem;
    padding: 0;
}
.step-main:hover {
    position: relative;
    z-index: 1;
}
.step-icon {
    color: #22c55e;
    flex-shrink: 0;
    display: block;
}
.step-caret {
    border-top-left-radius: 0;
    border-bottom-left-radius: 0;
    margin-left: -1px;
    width: 2.375rem;
    padding: 0 0.3125rem;
    gap: 0.25rem;
    color: #cbd5e1;
}
.step-caret:hover,
.step-caret.active {
    position: relative;
    z-index: 2;
    color: #f8fafc;
}
.step-val {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    line-height: 1;
}
.step-mode-icon {
    flex-shrink: 0;
    display: block;
}
.step-caret-arrow {
    font-size: 0.65625rem;
    line-height: 1;
    color: var(--muted);
}
.step-caret:hover .step-caret-arrow,
.step-caret.active .step-caret-arrow {
    color: var(--text);
}

.step-split.compact .rbtn {
    height: 1.375rem;
    background: rgba(30, 41, 59, 0.85);
}
.step-split.compact .step-main {
    width: 1.5rem;
    padding: 0;
}
.step-split.compact .step-caret {
    width: 2rem;
    padding: 0 0.25rem;
    gap: 0.1875rem;
}
.step-split.compact .step-caret-arrow {
    font-size: 0.59375rem;
}

@media (max-width: 768px) {
    .step-split:not(.compact) .step-main {
        width: 1.625rem;
    }
    .step-split:not(.compact) .step-caret {
        width: 2.25rem;
        padding: 0 0.25rem;
        gap: 0.1875rem;
    }
}</style>

<style>
.step-menu {
    position: fixed;
    width: 14.5rem;
    padding: 0.25rem;
    background: #0f172a;
    border: 1px solid #475569;
    border-radius: 0.4375rem;
    box-shadow: 0 0.75rem 1.75rem rgba(2, 6, 23, 0.72);
    display: flex;
    flex-direction: column;
    gap: 0.125rem;
    z-index: 110;
}
.step-menu-item {
    background: transparent;
    border: 1px solid transparent;
    border-radius: 0.3125rem;
    padding: 0.375rem 0.5rem;
    display: flex;
    align-items: flex-start;
    gap: 0.4375rem;
    text-align: left;
    cursor: pointer;
    color: var(--text);
    transition: background 0.12s, border-color 0.12s;
}
.step-menu-item:hover:not(:disabled) {
    background: #1e293b;
    border-color: #334155;
}
.step-menu-item.selected {
    background: rgba(56, 189, 248, 0.14);
    border-color: rgba(56, 189, 248, 0.5);
}
.step-menu-item.selected:hover:not(:disabled) {
    background: rgba(56, 189, 248, 0.24);
    border-color: rgba(125, 211, 252, 0.75);
}
.step-menu-item:disabled {
    opacity: 0.45;
    cursor: not-allowed;
}
.step-check {
    width: 0.75rem;
    color: var(--accent);
    font-weight: 700;
    font-size: 0.75rem;
    line-height: 1.2;
    flex-shrink: 0;
}
.step-item-main {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 0.125rem;
    min-width: 0;
}
.step-item-title {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    font-size: 0.75rem;
    font-weight: 600;
}
.step-item-code {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 1.5rem;
    height: 1.125rem;
    color: #cbd5e1;
    background: rgba(30, 41, 59, 0.9);
    border: 1px solid var(--border);
    border-radius: 0.1875rem;
    padding: 0 0.3125rem;
    line-height: 1;
}
.step-item-desc {
    font-size: 0.65625rem;
    color: var(--muted);
    line-height: 1.25;
}</style>
