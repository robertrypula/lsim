<script setup>
defineProps({
    label: { type: String, required: true },
    inherited: { type: Boolean, default: true },
    disabled: { type: Boolean, default: false },
});

const emit = defineEmits(['toggle']);
</script>

<template>
    <div class="field" :class="{ 'is-disabled': disabled }">
        <div class="inherit-head">
            <label class="inherit-label" :class="{ overridden: !inherited }">{{ label }}</label>
            <button
                type="button"
                class="chain-btn"
                :class="{ linked: inherited, unlinked: !inherited }"
                :disabled="disabled"
                :title="inherited
                    ? 'Inherited from global setting - click to unlink and override locally'
                    : 'Overridden locally - click to restore global inheritance'"
                :aria-label="inherited ? `Unlink ${label} from global setting` : `Restore global inheritance for ${label}`"
                :aria-pressed="!inherited"
                @click="emit('toggle')"
            >
                <!-- Intact chain (linked / inheriting global) -->
                <svg
                    v-if="inherited"
                    viewBox="0 0 16 16"
                    width="13"
                    height="13"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.5"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                >
                    <path d="M6.6 9.4a3 3 0 0 0 4.2.1l2-2a3 3 0 0 0-4.2-4.3L7.5 4.3" />
                    <path d="M9.4 6.6a3 3 0 0 0-4.2-.1l-2 2a3 3 0 0 0 4.2 4.3l1.1-1.1" />
                </svg>
                <!-- Broken chain (unlinked / local override) -->
                <svg
                    v-else
                    viewBox="0 0 16 16"
                    width="13"
                    height="13"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.5"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                >
                    <path d="M9.6 3.2l1.2-1.2a2.8 2.8 0 0 1 4 4l-1.2 1.2" />
                    <path d="M6.4 12.8L5.2 14a2.8 2.8 0 0 1-4-4l1.2-1.2" />
                    <line x1="5.2" y1="3.4" x2="6.3" y2="5.1" />
                    <line x1="3.4" y1="5.5" x2="5.1" y2="6.3" />
                    <line x1="10.8" y1="12.6" x2="9.7" y2="10.9" />
                    <line x1="12.6" y1="10.5" x2="10.9" y2="9.7" />
                </svg>
            </button>
        </div>

        <div class="inherit-body" :class="{ 'is-inherited': inherited && !disabled }">
            <slot />
        </div>
    </div>
</template>

<style scoped>
.field {
    display: flex;
    flex-direction: column;
    gap: 4px;
}
.inherit-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
}
.chain-btn {
    width: 20px;
    height: 18px;
    padding: 0;
    border-radius: 4px;
    border: 1px solid transparent;
    background: transparent;
    color: var(--muted);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    flex-shrink: 0;
    transition: background 0.12s, border-color 0.12s, color 0.12s;
}
.chain-btn.linked:hover:not(:disabled) {
    background: rgba(148, 163, 184, 0.16);
    border-color: rgba(148, 163, 184, 0.35);
    color: var(--text);
}
.chain-btn.unlinked {
    background: rgba(56, 189, 248, 0.14);
    border-color: rgba(56, 189, 248, 0.45);
    color: var(--accent);
}
.chain-btn.unlinked:hover:not(:disabled) {
    background: rgba(56, 189, 248, 0.26);
    border-color: #7dd3fc;
    color: #e0f2fe;
}
.chain-btn:disabled {
    opacity: 0.4;
    cursor: not-allowed;
}
.inherit-label {
    font-size: 11px;
    color: var(--muted);
    line-height: 1.2;
}
.inherit-label.overridden {
    color: #cbd5e1;
}
.inherit-body {
    display: flex;
    flex-direction: column;
    gap: 4px;
    transition: opacity 0.14s ease;
}
.inherit-body.is-inherited {
    opacity: 0.72;
}
.inherit-body.is-inherited:hover {
    opacity: 0.96;
}
.field.is-disabled .inherit-label {
    opacity: 0.55;
}
.field.is-disabled .inherit-body {
    opacity: 0.45;
}
</style>
