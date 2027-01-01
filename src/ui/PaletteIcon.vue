<script setup>
defineProps({
    kind: { type: String, required: true }, // 'primitive' | 'gate' | 'flipflop' | 'module' | 'standard'
    id: { type: String, default: '' },
    group: { type: String, default: '' },
});
</script>

<template>
    <span
        class="prim-icon"
        :class="kind === 'primitive' ? group : kind === 'gate' ? 'gate' : kind === 'flipflop' ? 'ff' : kind === 'module' ? 'mod' : 'std'"
        aria-hidden="true"
    >
        <template v-if="kind === 'primitive'">
            <!-- DIODE -->
            <svg v-if="id === 'DIODE'" viewBox="0 0 18 14" width="18" height="14" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">
                <line x1="1" y1="7" x2="5.5" y2="7" />
                <line x1="5.5" y1="2.5" x2="5.5" y2="11.5" />
                <polygon points="12.5,2.8 12.5,11.2 6.2,7" fill="rgba(34,197,94,0.16)" />
                <line x1="12.5" y1="7" x2="17" y2="7" />
            </svg>
            <!-- INVERTER -->
            <svg v-else-if="id === 'INVERTER'" viewBox="0 0 18 14" width="18" height="14" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="9" cy="7" r="5" fill="rgba(34,197,94,0.12)" />
                <line x1="1" y1="7" x2="7.2" y2="7" />
                <line x1="7.2" y1="4.4" x2="7.2" y2="9.6" stroke-width="1.7" />
                <line x1="7.2" y1="5.6" x2="11.6" y2="3.8" />
                <line x1="11.6" y1="3.8" x2="17" y2="7" />
                <line x1="7.2" y1="8.4" x2="11.4" y2="10.6" />
            </svg>
            <!-- INPUT_SWITCH -->
            <svg v-else-if="id === 'INPUT_SWITCH'" viewBox="0 0 18 14" width="18" height="14" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round">
                <line x1="1.5" y1="9.5" x2="5.5" y2="9.5" />
                <circle cx="5.5" cy="9.5" r="1.4" fill="currentColor" stroke="none" />
                <line x1="5.5" y1="9.5" x2="11.8" y2="4.2" />
                <circle cx="12.5" cy="9.5" r="1.4" fill="currentColor" stroke="none" />
                <line x1="12.5" y1="9.5" x2="16.5" y2="9.5" />
            </svg>
            <!-- BUTTON -->
            <svg v-else-if="id === 'BUTTON'" viewBox="0 0 18 14" width="18" height="14" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round">
                <line x1="1.5" y1="10" x2="5.5" y2="10" />
                <circle cx="5.5" cy="10" r="1.3" fill="currentColor" stroke="none" />
                <circle cx="12.5" cy="10" r="1.3" fill="currentColor" stroke="none" />
                <line x1="12.5" y1="10" x2="16.5" y2="10" />
                <line x1="4.8" y1="6.2" x2="13.2" y2="6.2" />
                <line x1="9" y1="2.4" x2="9" y2="6.2" />
            </svg>
            <!-- CLOCK -->
            <svg v-else-if="id === 'CLOCK'" viewBox="0 0 18 14" width="18" height="14" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="1.5,10 4.5,10 4.5,4 9,4 9,10 13.5,10 13.5,4 16.5,4" />
            </svg>
            <!-- LED_PROBE -->
            <svg v-else-if="id === 'LED_PROBE'" viewBox="0 0 18 14" width="18" height="14" fill="none" stroke="currentColor" stroke-width="1.4">
                <line x1="1" y1="7" x2="5.2" y2="7" stroke-linecap="round" />
                <circle cx="10.2" cy="7" r="4.5" fill="rgba(56,189,248,0.22)" />
                <circle cx="10.2" cy="7" r="1.7" fill="currentColor" stroke="none" />
            </svg>
            <!-- SEVEN_SEG -->
            <svg v-else-if="id === 'SEVEN_SEG'" viewBox="0 0 18 14" width="18" height="14" fill="none" stroke="currentColor" stroke-linecap="round">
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
            <svg v-else-if="id === 'BUS_DISPLAY'" viewBox="0 0 18 14" width="18" height="14" fill="none" stroke="currentColor" stroke-width="1.25">
                <rect x="1.5" y="2.2" width="15" height="9.6" rx="1.8" fill="rgba(56,189,248,0.12)" />
                <text x="9" y="9.6" text-anchor="middle" fill="currentColor" stroke="none" font-family="monospace" font-size="7" font-weight="700">1F</text>
            </svg>
            <!-- ROM / RAM -->
            <svg v-else-if="id === 'ROM' || id === 'RAM'" viewBox="0 0 18 14" width="18" height="14" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round">
                <rect x="4" y="1.6" width="10" height="10.8" rx="1.4" fill="rgba(196,181,253,0.14)" />
                <line x1="1.5" y1="4.5" x2="4" y2="4.5" />
                <line x1="1.5" y1="7" x2="4" y2="7" />
                <line x1="1.5" y1="9.5" x2="4" y2="9.5" />
                <line x1="14" y1="4.5" x2="16.5" y2="4.5" />
                <line x1="14" y1="9.5" x2="16.5" y2="9.5" />
                <line v-if="id === 'RAM'" x1="6.8" y1="5.2" x2="11.2" y2="5.2" />
                <line v-if="id === 'RAM'" x1="6.8" y1="8.8" x2="11.2" y2="8.8" />
                <circle v-if="id === 'ROM'" cx="9" cy="7" r="1.8" />
            </svg>
            <!-- PORT -->
            <svg v-else-if="id === 'PORT'" viewBox="0 0 18 14" width="18" height="14" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round">
                <polygon points="9,2 14,7 9,12 4,7" fill="rgba(253,230,138,0.18)" />
            </svg>
            <!-- TEXT -->
            <svg v-else viewBox="0 0 18 14" width="18" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round">
                <line x1="4" y1="3" x2="14" y2="3" />
                <line x1="9" y1="3" x2="9" y2="11.5" />
                <line x1="6.5" y1="11.5" x2="11.5" y2="11.5" />
            </svg>
        </template>

        <template v-else-if="kind === 'gate'">
            <!-- NOT -->
            <svg v-if="id === 'not'" viewBox="0 0 18 14" width="18" height="14" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round">
                <line x1="1" y1="7" x2="4" y2="7" />
                <polygon points="4,2.5 12,7 4,11.5" fill="rgba(56,189,248,0.14)" />
                <circle cx="13.7" cy="7" r="1.5" />
                <line x1="15.2" y1="7" x2="17" y2="7" />
            </svg>
            <!-- BUFFER -->
            <svg v-else-if="id === 'buffer'" viewBox="0 0 18 14" width="18" height="14" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round">
                <line x1="1" y1="7" x2="4.5" y2="7" />
                <polygon points="4.5,2.5 13.5,7 4.5,11.5" fill="rgba(56,189,248,0.14)" />
                <line x1="13.5" y1="7" x2="17" y2="7" />
            </svg>
            <!-- AND -->
            <svg v-else-if="id === 'and'" viewBox="0 0 18 14" width="18" height="14" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round">
                <line x1="1" y1="4.5" x2="4.5" y2="4.5" />
                <line x1="1" y1="9.5" x2="4.5" y2="9.5" />
                <path d="M4.5 2.5H9a4.5 4.5 0 0 1 0 9H4.5Z" fill="rgba(56,189,248,0.14)" />
                <line x1="13.5" y1="7" x2="17" y2="7" />
            </svg>
            <!-- NAND -->
            <svg v-else-if="id === 'nand'" viewBox="0 0 18 14" width="18" height="14" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round">
                <line x1="1" y1="4.5" x2="4" y2="4.5" />
                <line x1="1" y1="9.5" x2="4" y2="9.5" />
                <path d="M4 2.5H7.8a4.5 4.5 0 0 1 0 9H4Z" fill="rgba(56,189,248,0.14)" />
                <circle cx="13.8" cy="7" r="1.4" />
                <line x1="15.2" y1="7" x2="17" y2="7" />
            </svg>
            <!-- OR -->
            <svg v-else-if="id === 'or'" viewBox="0 0 18 14" width="18" height="14" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round">
                <line x1="1" y1="4.5" x2="5" y2="4.5" />
                <line x1="1" y1="9.5" x2="5" y2="9.5" />
                <path d="M4 2.5C8 2.5 11.5 4 13.8 7 11.5 10 8 11.5 4 11.5 5.6 9 5.6 5 4 2.5Z" fill="rgba(56,189,248,0.14)" />
                <line x1="13.8" y1="7" x2="17" y2="7" />
            </svg>
            <!-- NOR -->
            <svg v-else-if="id === 'nor'" viewBox="0 0 18 14" width="18" height="14" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round">
                <line x1="1" y1="4.5" x2="4.5" y2="4.5" />
                <line x1="1" y1="9.5" x2="4.5" y2="9.5" />
                <path d="M3.5 2.5C7 2.5 10.2 4 12.2 7 10.2 10 7 11.5 3.5 11.5 5 9 5 5 3.5 2.5Z" fill="rgba(56,189,248,0.14)" />
                <circle cx="13.8" cy="7" r="1.4" />
                <line x1="15.2" y1="7" x2="17" y2="7" />
            </svg>
            <!-- XOR -->
            <svg v-else-if="id === 'xor'" viewBox="0 0 18 14" width="18" height="14" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round">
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
        </template>

        <template v-else-if="kind === 'flipflop'">
            <!-- SR Latch (active-low bubbles) -->
            <svg v-if="id === 'sr'" viewBox="0 0 18 14" width="18" height="14" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round">
                <rect x="4.6" y="1.6" width="8.8" height="10.8" rx="1.4" fill="rgba(129,140,248,0.16)" />
                <line x1="1" y1="4.4" x2="2.6" y2="4.4" />
                <circle cx="3.6" cy="4.4" r="1" />
                <line x1="1" y1="9.6" x2="2.6" y2="9.6" />
                <circle cx="3.6" cy="9.6" r="1" />
                <line x1="13.4" y1="4.4" x2="17" y2="4.4" />
                <circle cx="14.4" cy="9.6" r="1" />
                <line x1="15.4" y1="9.6" x2="17" y2="9.6" />
                <text x="9" y="8.8" text-anchor="middle" fill="currentColor" stroke="none" font-family="monospace" font-size="5.4" font-weight="700">SR</text>
            </svg>
            <!-- D Latch (level-triggered) -->
            <svg v-else-if="id === 'dlatch'" viewBox="0 0 18 14" width="18" height="14" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round">
                <rect x="4.2" y="1.6" width="9.2" height="10.8" rx="1.4" fill="rgba(129,140,248,0.16)" />
                <line x1="1" y1="4.4" x2="4.2" y2="4.4" />
                <line x1="1" y1="9.6" x2="4.2" y2="9.6" />
                <line x1="13.4" y1="4.4" x2="17" y2="4.4" />
                <circle cx="14.4" cy="9.6" r="1" />
                <line x1="15.4" y1="9.6" x2="17" y2="9.6" />
                <text x="8.8" y="8.8" text-anchor="middle" fill="currentColor" stroke="none" font-family="monospace" font-size="6" font-weight="700">D</text>
            </svg>
            <!-- Edge-triggered Flip-Flop (clock triangle + Q/QN) -->
            <svg v-else viewBox="0 0 18 14" width="18" height="14" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round">
                <rect x="4.2" y="1.6" width="9.2" height="10.8" rx="1.4" fill="rgba(129,140,248,0.16)" />
                <line x1="1" y1="4.4" x2="4.2" y2="4.4" />
                <line x1="1" y1="9.4" x2="4.2" y2="9.4" />
                <polyline points="4.2,7.8 6.6,9.4 4.2,11" />
                <line x1="13.4" y1="4.4" x2="17" y2="4.4" />
                <circle cx="14.4" cy="9.6" r="1" />
                <line x1="15.4" y1="9.6" x2="17" y2="9.6" />
            </svg>
        </template>

        <svg v-else-if="kind === 'module'" viewBox="0 0 18 14" width="18" height="14" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round">
            <rect x="4" y="2" width="10" height="10" rx="1.6" fill="rgba(196,181,253,0.16)" />
            <line x1="1.5" y1="5" x2="4" y2="5" />
            <line x1="1.5" y1="9" x2="4" y2="9" />
            <line x1="14" y1="7" x2="16.5" y2="7" />
        </svg>

        <svg v-else viewBox="0 0 18 14" width="18" height="14" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round">
            <rect x="4" y="2" width="10" height="10" rx="1.6" fill="rgba(56,189,248,0.14)" />
            <line x1="1.5" y1="4.8" x2="4" y2="4.8" />
            <line x1="1.5" y1="9.2" x2="4" y2="9.2" />
            <line x1="14" y1="4.8" x2="16.5" y2="4.8" />
            <line x1="14" y1="9.2" x2="16.5" y2="9.2" />
        </svg>
    </span>
</template>

<style scoped>
.prim-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 22px;
    height: 16px;
    flex-shrink: 0;
    color: #cbd5e1;
}
.prim-icon.logic {
    color: #4ade80;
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
.prim-icon.ff {
    color: #a5b4fc;
}
.prim-icon.std {
    color: #38bdf8;
}
.prim-icon.mod {
    color: #c4b5fd;
}
</style>
