<script setup>
import { ref, computed, nextTick, onMounted, onBeforeUnmount } from 'vue';

const props = defineProps({
    stepMode: { type: String, default: 'delta' },
    hasClock: { type: Boolean, default: false },
    compact: { type: Boolean, default: false },
});

const emit = defineEmits(['update:stepMode', 'stepDelta', 'stepHalfClock', 'stepFullClock', 'menuOpened']);

const STEP_MODES = [
    {
        id: 'delta',
        short: '1 Δ',
        isClock: false,
        label: 'Delta Cycle',
        desc: 'Advance 1 gate / diode delta',
        needsClock: false,
    },
    {
        id: 'half-clock',
        short: '0.5',
        isClock: true,
        label: 'Half Clock',
        desc: 'Toggle clock once (1 edge)',
        needsClock: true,
    },
    {
        id: 'full-clock',
        short: '1',
        isClock: true,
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
    const menuW = 232;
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
            :title="`${effectiveStepMode.label} - ${effectiveStepMode.desc}`"
            :aria-label="effectiveStepMode.label"
            @click="executeStep"
        >
            <svg class="step-icon" viewBox="0 0 14 14" :width="compact ? 11 : 12" :height="compact ? 11 : 12" fill="currentColor" aria-hidden="true">
                <rect x="1.5" y="2.5" width="2" height="9" rx="0.6" />
                <polygon points="5.2,2.5 12.5,7 5.2,11.5" />
            </svg>
            <span v-if="!compact" class="step-val">
                <span>{{ effectiveStepMode.short }}</span>
                <svg
                    v-if="effectiveStepMode.isClock"
                    class="clk-wave-icon"
                    viewBox="0 0 16 12"
                    width="14"
                    height="10"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.55"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                >
                    <polyline points="1,9 4,9 4,3 8.5,3 8.5,9 12.5,9 12.5,3 15,3" />
                </svg>
            </span>
        </button>
        <button
            class="btn rbtn step-caret"
            :class="{ active: menuOpen }"
            title="Choose step granularity (Delta, Half Clock, Full Clock)"
            aria-label="Choose step granularity"
            @click.stop="toggleMenu"
        >
            ▾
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
                                <span>{{ m.short }}</span>
                                <svg
                                    v-if="m.isClock"
                                    class="clk-wave-icon"
                                    viewBox="0 0 16 12"
                                    width="12"
                                    height="9"
                                    fill="none"
                                    stroke="currentColor"
                                    stroke-width="1.55"
                                    stroke-linecap="round"
                                    stroke-linejoin="round"
                                    aria-hidden="true"
                                >
                                    <polyline points="1,9 4,9 4,3 8.5,3 8.5,9 12.5,9 12.5,3 15,3" />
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
    height: 26px;
    padding: 0 8px;
    font-size: 12px;
}
.step-split {
    position: relative;
    display: inline-flex;
    align-items: stretch;
}
.step-main {
    border-top-right-radius: 0;
    border-bottom-right-radius: 0;
    width: 72px;
    padding: 0 6px;
    gap: 5px;
    font-weight: 500;
    font-variant-numeric: tabular-nums;
}
.step-val {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    line-height: 1;
}
.clk-wave-icon {
    flex-shrink: 0;
    display: block;
}
.step-main:hover {
    position: relative;
    z-index: 1;
}
.step-icon {
    color: #22c55e;
    flex-shrink: 0;
}
.step-caret {
    border-top-left-radius: 0;
    border-bottom-left-radius: 0;
    margin-left: -1px;
    width: 20px;
    padding: 0;
    font-size: 11px;
    color: var(--muted);
}
.step-caret:hover,
.step-caret.active {
    position: relative;
    z-index: 2;
}

.step-split.compact .rbtn {
    height: 22px;
    background: rgba(30, 41, 59, 0.85);
}
.step-split.compact .step-main {
    width: 24px;
    padding: 0;
}
.step-split.compact .step-caret {
    width: 15px;
    font-size: 9.5px;
}

@media (max-width: 768px) {
    .step-split:not(.compact) .step-main {
        width: 58px;
        padding: 0 5px;
        gap: 4px;
    }
}
</style>

<style>
.step-menu {
    position: fixed;
    width: 232px;
    padding: 4px;
    background: #0f172a;
    border: 1px solid #475569;
    border-radius: 7px;
    box-shadow: 0 12px 28px rgba(2, 6, 23, 0.72);
    display: flex;
    flex-direction: column;
    gap: 2px;
    z-index: 110;
}
.step-menu-item {
    background: transparent;
    border: 1px solid transparent;
    border-radius: 5px;
    padding: 6px 8px;
    display: flex;
    align-items: flex-start;
    gap: 7px;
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
    width: 12px;
    color: var(--accent);
    font-weight: 700;
    font-size: 12px;
    line-height: 1.2;
    flex-shrink: 0;
}
.step-item-main {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
}
.step-item-title {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    font-size: 12px;
    font-weight: 600;
}
.step-item-code {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-family: 'JetBrains Mono', monospace;
    font-size: 10px;
    color: #94a3b8;
    background: rgba(30, 41, 59, 0.9);
    border: 1px solid var(--border);
    border-radius: 3px;
    padding: 2px 5px;
    line-height: 1;
}
.step-item-desc {
    font-size: 10.5px;
    color: var(--muted);
    line-height: 1.25;
}
</style>
