<script setup>
import { ref, computed, watch } from 'vue';

const props = defineProps({
    stats: { type: Object, required: true },
    netlifyDeploy: { type: Boolean, default: false },
});

const INSPECTOR_STATE_KEY = 'lsim_inspector_state_v1';

function loadStatsCollapsed() {
    try {
        const raw = localStorage.getItem(INSPECTOR_STATE_KEY);
        if (raw) return !!JSON.parse(raw).statsCollapsed;
    } catch {
        // Ignore storage read errors
    }
    return false;
}

const statsCollapsed = ref(loadStatsCollapsed());
watch(statsCollapsed, (val) => {
    try {
        localStorage.setItem(INSPECTOR_STATE_KEY, JSON.stringify({ statsCollapsed: !!val }));
    } catch {
        // Ignore storage quota errors
    }
});

const compactSpeedLabel = computed(() => {
    const n = props.stats?.deltasPerSec || 0;
    if (n >= 1000000) return `${(n / 1000000).toFixed(1)}M Δ/s`;
    if (n >= 1000) return `${Math.round(n / 1000)}k Δ/s`;
    return `${n} Δ/s`;
});

function formatHz(hz) {
    if (hz >= 1000000) return `${(hz / 1000000).toFixed(2)} MHz`;
    if (hz >= 1000) return `${(hz / 1000).toFixed(1)} kHz`;
    if (hz > 0 && hz < 10) return `${hz.toFixed(1)} Hz`;
    return `${hz} Hz`;
}

function formatNs(ns) {
    const v = Number(ns) || 0;
    if (v >= 1e9) return `${(v / 1e9).toFixed(2)} s`;
    if (v >= 1e6) return `${(v / 1e6).toFixed(2)} ms`;
    if (v >= 1e3) return `${(v / 1e3).toFixed(2)} us`;
    return Math.abs(v - Math.round(v)) < 0.05 ? `${Math.round(v)} ns` : `${v.toFixed(1)} ns`;
}
</script>

<template>
    <div class="stats-dock" :class="{ 'netlify-pad': netlifyDeploy, collapsed: statsCollapsed }">
        <button
            class="stats-toggle"
            :aria-expanded="!statsCollapsed"
            :title="statsCollapsed ? 'Expand Engine Stats' : 'Collapse Engine Stats'"
            @click="statsCollapsed = !statsCollapsed"
        >
            <span class="stats-head-left">
                <span class="chevron">{{ statsCollapsed ? '▸' : '▾' }}</span>
                <span class="section-title">Engine Stats</span>
            </span>
            <span v-if="statsCollapsed" class="stats-summary">
                <span
                    class="stats-state-dot"
                    :class="stats.isOscillating ? 'dot-warn' : stats.isPropagating ? 'dot-info' : 'dot-ok'"
                ></span>
                <span class="stats-summary-val">{{ compactSpeedLabel }}</span>
            </span>
        </button>

        <div v-if="!statsCollapsed" class="stats-body">
            <div class="stats-group">
                <div class="stats-group-title">Circuit</div>
                <div class="stat-row"><span>Wires</span><strong>{{ stats.wires }}</strong></div>
                <div class="stat-row"><span>Diodes</span><strong>{{ stats.diodes }}</strong></div>
                <div class="stat-row"><span>Inverters</span><strong>{{ stats.inverters }}</strong></div>
                <div class="stat-row"><span>ROMs</span><strong>{{ stats.roms }}</strong></div>
                <div class="stat-row"><span>RAMs</span><strong>{{ stats.rams }}</strong></div>
                <div class="stat-row"><span>Emulated ICs</span><strong>{{ stats.emulated }}</strong></div>
            </div>

            <div class="stats-group stats-group-sep">
                <div class="stats-group-title">Simulation</div>
                <div class="stat-row">
                    <span>State</span>
                    <strong
                        :class="stats.isOscillating ? 'text-warn' : stats.isPropagating ? 'text-info' : 'text-ok'"
                    >
                        {{ stats.isOscillating ? 'OSCILLATING' : stats.isPropagating ? 'PROPAGATING' : 'STABLE' }}
                    </strong>
                </div>
                <div class="stat-row">
                    <span>Timing</span>
                    <strong :class="stats.timedMode ? 'text-timed' : ''">
                        {{ stats.timedMode ? 'Timed (ns)' : 'Fast (Δ)' }}
                    </strong>
                </div>
                <div class="stat-row"><span>Actual Clock</span><strong>{{ formatHz(stats.clockActualHz) }}</strong></div>
                <div class="stat-row">
                    <span>Last Settle</span>
                    <strong>
                        {{ stats.lastSettleDeltas }} Δ<template v-if="stats.timedMode"> ({{ formatNs(stats.lastSettleTimeNs) }})</template>
                    </strong>
                </div>
                <div v-if="stats.timedMode" class="stat-row"><span>Sim Time</span><strong>{{ formatNs(stats.simTimeNs) }}</strong></div>
                <div class="stat-row"><span>Speed</span><strong>{{ stats.deltasPerSec.toLocaleString() }} Δ/s</strong></div>
            </div>
        </div>
    </div>
</template>

<style scoped>
.stats-dock {
    flex-shrink: 0;
    background: #131c2e;
    border-top: 1px solid var(--border);
    display: flex;
    flex-direction: column;
}
.stats-dock.netlify-pad {
    padding-bottom: 54px;
}
.stats-toggle {
    width: 100%;
    height: 30px;
    padding: 0 10px;
    background: transparent;
    border: none;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    cursor: pointer;
    color: var(--muted);
    transition: background 0.12s, color 0.12s;
}
.stats-toggle:hover {
    background: rgba(30, 41, 59, 0.65);
    color: var(--text);
}
.stats-head-left {
    display: inline-flex;
    align-items: center;
    gap: 6px;
}
.section-title {
    font-size: 11px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.6px;
    color: inherit;
}
.chevron {
    font-size: 10px;
    width: 10px;
    text-align: center;
    color: #64748b;
}
.stats-summary {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-family: 'JetBrains Mono', monospace;
    font-size: 10.5px;
    color: var(--text);
}
.stats-state-dot {
    width: 7px;
    height: 7px;
    border-radius: 999px;
    flex-shrink: 0;
}
.dot-ok {
    background: #4ade80;
    box-shadow: 0 0 6px rgba(74, 222, 128, 0.55);
}
.dot-info {
    background: #38bdf8;
    box-shadow: 0 0 6px rgba(56, 189, 248, 0.55);
}
.dot-warn {
    background: #fbbf24;
    box-shadow: 0 0 6px rgba(251, 191, 36, 0.55);
}
.stats-body {
    padding: 2px 10px 9px;
    display: flex;
    flex-direction: column;
    gap: 7px;
}
.stats-group {
    display: flex;
    flex-direction: column;
    gap: 3px;
}
.stats-group-sep {
    padding-top: 7px;
    border-top: 1px solid rgba(51, 65, 85, 0.72);
}
.stats-group-title {
    font-size: 9.5px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.65px;
    color: #64748b;
    margin-bottom: 1px;
}
.stat-row {
    display: flex;
    justify-content: space-between;
    font-size: 12px;
    color: var(--muted);
}
.stat-row strong {
    color: var(--text);
    font-family: monospace;
}
.text-warn {
    color: #fbbf24 !important;
}
.text-info {
    color: #38bdf8 !important;
}
.text-ok {
    color: #4ade80 !important;
}
.text-timed {
    color: #d8b4fe !important;
}
</style>
