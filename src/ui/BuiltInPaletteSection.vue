<script setup>
import { inject } from 'vue';
import PaletteIcon from './PaletteIcon.vue';

const props = defineProps({
    title: { type: String, required: true },
    accentClass: { type: String, required: true },
    open: { type: Boolean, default: true },
    items: { type: Array, default: () => [] },
    isSearching: { type: Boolean, default: false },
    filters: { type: Array, default: () => [] },
    activeFilter: { type: [String, Number], default: 'all' },
    iconKind: { type: String, required: true }, // 'gate' | 'flipflop' | 'standard'
    iconIdField: { type: String, default: '' },
    activePlaceId: { type: String, default: '' },
    isReadOnly: { type: Boolean, default: false },
});

const emit = defineEmits(['toggle', 'update:activeFilter', 'place', 'openModule']);
const controller = inject('controller');

function formatUsageTitle(m) {
    if (!m.usageCount) return 'Unused in project';
    const where = (m.usedBy || []).map((u) => `${u.name} (${u.count})`).join(', ');
    return `Used ${m.usageCount} time${m.usageCount === 1 ? '' : 's'}: ${where}`;
}

function formatPlaceTitle(m) {
    if (props.iconKind === 'gate') return `Place ${m.name} logic gate`;
    if (props.iconKind === 'standard' && m.category) return `Place ${m.name} (${m.category})`;
    return `Place ${m.name}`;
}
</script>

<template>
    <div
        v-if="!isSearching || items.length > 0"
        class="sub-section"
        :class="[accentClass, { 'is-open': open }]"
    >
        <div class="section-head sub-head">
            <button class="section-toggle grow" @click="emit('toggle')">
                <span class="chevron">{{ open ? '▾' : '▸' }}</span>
                <span class="section-title">{{ title }}</span>
                <span class="section-count">{{ items.length }}</span>
            </button>
        </div>

        <div v-if="open" class="section-body">
            <div v-if="!isSearching && filters.length > 0" class="cat-chips">
                <button
                    v-for="f in filters"
                    :key="f.id"
                    class="cat-chip"
                    :class="{ active: activeFilter === f.id }"
                    :title="f.title || f.label"
                    @click="emit('update:activeFilter', f.id)"
                >
                    {{ f.label }}
                </button>
            </div>

            <div class="palette-list">
                <div
                    v-for="m in items"
                    :key="m.id"
                    class="module-row"
                >
                    <button
                        class="palette-item grow"
                        :class="{ active: activePlaceId === m.id }"
                        :disabled="isReadOnly"
                        :title="formatPlaceTitle(m)"
                        @click="emit('place', m.id)"
                    >
                        <PaletteIcon :kind="iconKind" :id="iconIdField ? m[iconIdField] : ''" />
                        <span class="label">{{ m.name }}</span>
                        <span v-if="m.usageCount > 0" class="usage-tag" :title="formatUsageTitle(m)">×{{ m.usageCount }}</span>
                    </button>
                    <button
                        class="icon-btn"
                        title="View discrete DTL internals (read-only)"
                        aria-label="View internals"
                        @click="emit('openModule', m.id)"
                    >
                        <svg viewBox="0 0 16 16" style="width: 0.8125rem; height: 0.8125rem" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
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
                        <svg viewBox="0 0 16 16" style="width: 0.8125rem; height: 0.8125rem" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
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
</template>

<style scoped>
.sub-section {
    display: flex;
    flex-direction: column;
    border-left: 2px solid var(--sub-accent-muted, rgba(148, 163, 184, 0.25));
    transition: border-left-color 0.14s, background 0.14s;
}
.sub-section.is-open,
.sub-section:hover {
    border-left-color: var(--sub-accent, rgba(148, 163, 184, 0.65));
}
.sub-section.is-open {
    margin-bottom: 0.3125rem;
    background: rgba(30, 41, 59, 0.16);
}
.sub-section.is-open:last-child {
    margin-bottom: 0;
}
.accent-gate {
    --sub-accent-muted: rgba(125, 211, 252, 0.30);
    --sub-accent: rgba(125, 211, 252, 0.78);
}
.accent-ff {
    --sub-accent-muted: rgba(165, 180, 252, 0.30);
    --sub-accent: rgba(165, 180, 252, 0.78);
}
.accent-std {
    --sub-accent-muted: rgba(56, 189, 248, 0.30);
    --sub-accent: rgba(56, 189, 248, 0.78);
}
.section-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.375rem;
    min-height: 1.5rem;
    padding: 1px 0.5rem 1px 0.375rem;
    background: transparent;
    transition: background 0.12s, color 0.12s;
}
.section-head:hover {
    background: rgba(30, 41, 59, 0.45);
}
.section-body {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    padding: 0.1875rem 0.5rem 0 0.375rem;
}
.section-toggle {
    background: transparent;
    border: none;
    padding: 0.125rem 0.125rem;
    display: flex;
    align-items: center;
    gap: 0.3125rem;
    cursor: pointer;
    text-align: left;
    border-radius: 0.25rem;
    color: var(--muted);
}
.section-toggle.grow {
    flex: 1;
    min-width: 0;
}
.sub-section.is-open .section-toggle {
    color: #cbd5e1;
}
.section-head:hover .section-toggle {
    color: var(--text);
}
.chevron {
    font-size: 0.625rem;
    width: 0.625rem;
    text-align: center;
    color: #64748b;
}
.section-title {
    font-size: 0.625rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.55px;
    color: inherit;
}
.section-count {
    font-family: 'JetBrains Mono', monospace;
    font-size: 0.59375rem;
    color: #64748b;
    background: rgba(15, 23, 42, 0.65);
    border-radius: 999px;
    padding: 0 0.3125rem;
    line-height: 0.9375rem;
}
.cat-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 0.1875rem;
    margin-bottom: 0.125rem;
}
.cat-chip {
    background: #0f172a;
    border: 1px solid var(--border);
    border-radius: 0.25rem;
    padding: 0.125rem 0.375rem;
    font-size: 0.625rem;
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
    gap: 0.1875rem;
}
.palette-item {
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 0.3125rem;
    padding: 0.25rem 0.375rem;
    display: flex;
    align-items: center;
    gap: 0.375rem;
    cursor: pointer;
    text-align: left;
    min-height: 1.6875rem;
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
    font-size: 0.75rem;
}
.usage-tag {
    font-size: 0.625rem;
    font-weight: 600;
    color: #93c5fd;
    background: rgba(56, 189, 248, 0.12);
    border: 1px solid rgba(56, 189, 248, 0.28);
    border-radius: 0.1875rem;
    padding: 0 0.25rem;
    font-family: monospace;
}
.module-row {
    display: flex;
    gap: 0.1875rem;
    align-items: center;
}
.icon-btn {
    width: 1.5rem;
    height: 1.6875rem;
    padding: 0;
    flex-shrink: 0;
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 0.3125rem;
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
}</style>
