<script setup>
defineProps({
    label: { type: String, required: true },
    modelValue: { type: String, default: 'inherit' },
    options: {
        type: Array,
        default: () => [
            { value: 'inherit', label: 'Inherit' },
            { value: 'show', label: 'Show' },
            { value: 'hide', label: 'Hide' },
        ],
    },
    disabled: { type: Boolean, default: false },
});

const emit = defineEmits(['update:modelValue']);
</script>

<template>
    <div class="field">
        <label>{{ label }}</label>
        <div class="tri-grid">
            <button
                v-for="opt in options"
                :key="opt.value"
                class="btn"
                :disabled="disabled"
                :class="{ active: (modelValue || 'inherit') === opt.value }"
                @click="emit('update:modelValue', opt.value)"
            >
                {{ opt.label }}
            </button>
        </div>
    </div>
</template>

<style scoped>
.field {
    display: flex;
    flex-direction: column;
    gap: 4px;
}
.field label {
    font-size: 11px;
    color: var(--muted);
}
.tri-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 4px;
}
.tri-grid .btn {
    justify-content: center;
    padding: 4px 4px;
    font-size: 11px;
}
</style>
