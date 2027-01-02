<script setup>
import { ref, computed, watch, onBeforeUnmount } from 'vue';

const props = defineProps({
    statusMessage: { type: String, default: '' },
    ercErrors: { type: Array, default: () => [] },
});

const emit = defineEmits(['dismissStatus']);

const AUTO_DISMISS_MS = 4000;
const ercCollapsed = ref(false);
let dismissTimer = null;

function classifyStatusTone(msg) {
    const text = String(msg || '').trim();
    if (/^(Import failed|Error)/i.test(text)) return 'error';
    if (/^(Blocked:|Cannot delete|Warning)/i.test(text)) return 'warn';
    return 'info';
}

const statusTone = computed(() => classifyStatusTone(props.statusMessage));

function clearDismissTimer() {
    if (dismissTimer !== null) {
        clearTimeout(dismissTimer);
        dismissTimer = null;
    }
}

function scheduleDismiss(msg) {
    clearDismissTimer();
    if (!msg || classifyStatusTone(msg) !== 'info') return;
    dismissTimer = setTimeout(() => {
        dismissTimer = null;
        emit('dismissStatus');
    }, AUTO_DISMISS_MS);
}

watch(
    () => props.statusMessage,
    (msg) => {
        scheduleDismiss(msg);
    },
    { immediate: true }
);

watch(
    () => props.ercErrors.length,
    (next, prev) => {
        if (next > prev) {
            ercCollapsed.value = false;
        }
    }
);

onBeforeUnmount(() => {
    clearDismissTimer();
});
</script>

<template>
    <div v-if="statusMessage || ercErrors.length > 0" class="canvas-notifs" aria-live="polite">
        <!-- ERC Errors Panel (red, collapsible, clamped to LOW) -->
        <div v-if="ercErrors.length > 0" class="notif-card erc-card" :class="{ collapsed: ercCollapsed }">
            <button
                class="erc-head"
                :aria-expanded="!ercCollapsed"
                :title="ercCollapsed ? 'Expand ERC errors' : 'Collapse ERC errors'"
                @click="ercCollapsed = !ercCollapsed"
            >
                <span class="erc-head-left">
                    <svg class="notif-icon" viewBox="0 0 16 16" style="width: 0.8125rem; height: 0.8125rem" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        <path d="M8 2L14.5 13.5H1.5L8 2z" />
                        <line x1="8" y1="6.2" x2="8" y2="9.4" />
                        <circle cx="8" cy="11.5" r="0.6" fill="currentColor" stroke="none" />
                    </svg>
                    <span class="erc-title">
                        ERC Errors ({{ ercErrors.length }}) - clamped to <span class="sig-token">LOW</span>
                    </span>
                </span>
                <span class="erc-chevron">{{ ercCollapsed ? '▸' : '▾' }}</span>
            </button>

            <div v-if="!ercCollapsed" class="erc-list">
                <div v-for="(err, idx) in ercErrors" :key="idx" class="erc-item">
                    <span class="erc-scope">[{{ err.scope }}]</span> {{ err.message }}
                </div>
            </div>
        </div>

        <!-- Status Notification Toast (info = sky blue, warn = amber, error = red) -->
        <div
            v-if="statusMessage"
            class="notif-card status-card"
            :class="`tone-${statusTone}`"
            @pointerenter="clearDismissTimer"
            @pointerleave="scheduleDismiss(statusMessage)"
        >
            <svg
                v-if="statusTone === 'error'"
                class="notif-icon status-icon"
                viewBox="0 0 16 16" style="width: 0.8125rem; height: 0.8125rem"
                fill="none"
                stroke="currentColor"
                stroke-width="1.6"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
            >
                <path d="M8 2L14.5 13.5H1.5L8 2z" />
                <line x1="8" y1="6.2" x2="8" y2="9.4" />
                <circle cx="8" cy="11.5" r="0.6" fill="currentColor" stroke="none" />
            </svg>
            <svg
                v-else-if="statusTone === 'warn'"
                class="notif-icon status-icon"
                viewBox="0 0 16 16" style="width: 0.8125rem; height: 0.8125rem"
                fill="none"
                stroke="currentColor"
                stroke-width="1.6"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
            >
                <circle cx="8" cy="8" r="6" />
                <line x1="8" y1="5.2" x2="8" y2="8.4" />
                <circle cx="8" cy="10.9" r="0.65" fill="currentColor" stroke="none" />
            </svg>
            <svg
                v-else
                class="notif-icon status-icon"
                viewBox="0 0 16 16" style="width: 0.8125rem; height: 0.8125rem"
                fill="none"
                stroke="currentColor"
                stroke-width="1.6"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
            >
                <circle cx="8" cy="8" r="6" />
                <circle cx="8" cy="5.2" r="0.65" fill="currentColor" stroke="none" />
                <line x1="8" y1="7.5" x2="8" y2="11.1" />
            </svg>
            <span class="status-text">{{ statusMessage }}</span>
            <button
                class="dismiss-btn"
                title="Dismiss notification"
                aria-label="Dismiss notification"
                @click="emit('dismissStatus')"
            >
                ×
            </button>
        </div>
    </div>
</template>

<style scoped>
.canvas-notifs {
    position: absolute;
    top: 0.75rem;
    right: 0.75rem;
    z-index: 16;
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 0.5rem;
    max-width: min(22.5rem, calc(100% - 1.5rem));
    pointer-events: none;
}
.notif-card {
    pointer-events: auto;
    width: 100%;
    border-radius: 0.4375rem;
    box-shadow: 0 0.5rem 1.5rem rgba(2, 6, 23, 0.65);
    backdrop-filter: blur(0.5rem);
}
.notif-icon {
    flex-shrink: 0;
    display: block;
}
.erc-card {
    background: rgba(35, 13, 20, 0.92);
    border: 1px solid rgba(239, 68, 68, 0.58);
    overflow: hidden;
}
.erc-head {
    width: 100%;
    background: transparent;
    border: none;
    padding: 0.4375rem 0.625rem;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    cursor: pointer;
    color: #fca5a5;
    text-align: left;
    transition: background 0.12s;
}
.erc-head:hover {
    background: rgba(239, 68, 68, 0.12);
}
.erc-head-left {
    display: inline-flex;
    align-items: center;
    gap: 0.375rem;
    min-width: 0;
}
.erc-title {
    font-size: 0.71875rem;
    font-weight: 600;
    letter-spacing: 0.15px;
    white-space: nowrap;
}
.sig-token {
    display: inline-block;
    font-family: 'JetBrains Mono', monospace;
    font-size: 0.65625rem;
    font-weight: 700;
    letter-spacing: 0.3px;
    color: #fff;
    background: rgba(239, 68, 68, 0.28);
    border: 1px solid rgba(248, 113, 113, 0.5);
    border-radius: 0.1875rem;
    padding: 0 0.25rem;
    line-height: 0.9375rem;
}
.erc-chevron {
    font-size: 0.625rem;
    color: #f87171;
    flex-shrink: 0;
}
.erc-list {
    padding: 0.375rem 0.625rem 0.5rem;
    display: flex;
    flex-direction: column;
    gap: 0.3125rem;
    max-height: 11.25rem;
    overflow-y: auto;
    border-top: 1px solid rgba(239, 68, 68, 0.22);
}
.erc-item {
    font-size: 0.71875rem;
    line-height: 1.4;
    color: #fecaca;
}
.erc-scope {
    font-family: 'JetBrains Mono', monospace;
    color: #f87171;
    font-weight: 700;
}
.status-card {
    padding: 0.4375rem 0.5rem 0.4375rem 0.625rem;
    display: flex;
    align-items: flex-start;
    gap: 0.4375rem;
    font-size: 0.71875rem;
    line-height: 1.38;
}
.status-icon {
    margin-top: 1px;
}
.status-text {
    flex: 1;
    min-width: 0;
}
.dismiss-btn {
    background: transparent;
    border: none;
    font-size: 0.9375rem;
    line-height: 1;
    padding: 0 0.1875rem;
    cursor: pointer;
    border-radius: 0.1875rem;
    flex-shrink: 0;
    opacity: 0.78;
}
.dismiss-btn:hover {
    opacity: 1;
}

/* Info tone (cool sky / slate blue) */
.status-card.tone-info {
    background: rgba(15, 28, 46, 0.94);
    border: 1px solid rgba(56, 189, 248, 0.52);
    color: #e0f2fe;
}
.status-card.tone-info .status-icon {
    color: #38bdf8;
}
.status-card.tone-info .dismiss-btn {
    color: #7dd3fc;
}
.status-card.tone-info .dismiss-btn:hover {
    background: rgba(56, 189, 248, 0.2);
    color: #f0f9ff;
}

/* Warning tone (amber) */
.status-card.tone-warn {
    background: rgba(34, 24, 11, 0.92);
    border: 1px solid rgba(245, 158, 11, 0.58);
    color: #fde68a;
}
.status-card.tone-warn .status-icon {
    color: #fbbf24;
}
.status-card.tone-warn .dismiss-btn {
    color: #fcd34d;
}
.status-card.tone-warn .dismiss-btn:hover {
    background: rgba(245, 158, 11, 0.22);
    color: #fef3c7;
}

/* Error tone (red) */
.status-card.tone-error {
    background: rgba(35, 13, 20, 0.92);
    border: 1px solid rgba(239, 68, 68, 0.58);
    color: #fecaca;
}
.status-card.tone-error .status-icon {
    color: #f87171;
}
.status-card.tone-error .dismiss-btn {
    color: #fca5a5;
}
.status-card.tone-error .dismiss-btn:hover {
    background: rgba(239, 68, 68, 0.22);
    color: #fee2e2;
}

@media (max-width: 640px) {
    .canvas-notifs {
        top: 0.5rem;
        right: 0.5rem;
        max-width: calc(100% - 1rem);
    }
    .erc-title {
        white-space: normal;
    }
}</style>
