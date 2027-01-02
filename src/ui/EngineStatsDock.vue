<script setup>
import { ref, computed, watch } from 'vue';

const props = defineProps({
    stats: { type: Object, required: true },
    netlifyDeploy: { type: Boolean, default: false },
});

const INSPECTOR_STATE_KEY = 'lsim_inspector_state_v1';

function loadDockState() {
    try {
        const raw = localStorage.getItem(INSPECTOR_STATE_KEY);
        if (raw) {
            const parsed = JSON.parse(raw);
            if (typeof parsed.simCollapsed === 'boolean' || typeof parsed.circuitCollapsed === 'boolean') {
                return {
                    simCollapsed: !!parsed.simCollapsed,
                    circuitCollapsed: !!parsed.circuitCollapsed,
                };
            }
            if (typeof parsed.statsCollapsed === 'boolean') {
                return {
                    simCollapsed: parsed.statsCollapsed,
                    circuitCollapsed: parsed.statsCollapsed,
                };
            }
        }
    } catch {
        // Ignore storage read errors
    }
    return { simCollapsed: false, circuitCollapsed: false };
}

const initial = loadDockState();
const simCollapsed = ref(initial.simCollapsed);
const circuitCollapsed = ref(initial.circuitCollapsed);

watch([simCollapsed, circuitCollapsed], ([simVal, circVal]) => {
    try {
        localStorage.setItem(
            INSPECTOR_STATE_KEY,
            JSON.stringify({ simCollapsed: !!simVal, circuitCollapsed: !!circVal })
        );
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

const compactCircuitLabel = computed(() => {
    const s = props.stats;
    if (!s) return '0Q · 0D';
    return `${s.inverters}Q · ${s.diodes}D · ${s.resistors ?? 0}R`;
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
    <div class="stats-dock" :class="{ 'netlify-pad': netlifyDeploy }">
        <!-- Simulation Accordion (top so live telemetry is primary) -->
        <div class="stats-accordion">
            <button
                class="stats-toggle"
                :aria-expanded="!simCollapsed"
                :title="simCollapsed ? 'Expand Simulation Stats' : 'Collapse Simulation Stats'"
                @click="simCollapsed = !simCollapsed"
            >
                <span class="stats-head-left">
                    <span class="chevron">{{ simCollapsed ? '▸' : '▾' }}</span>
                    <span class="section-title">Simulation</span>
                </span>
                <span v-if="simCollapsed" class="stats-summary">
                    <span
                        class="stats-state-dot"
                        :class="stats.isOscillating ? 'dot-warn' : stats.isPropagating ? 'dot-info' : 'dot-ok'"
                    ></span>
                    <span class="stats-summary-val">{{ compactSpeedLabel }}</span>
                </span>
            </button>

            <div v-if="!simCollapsed" class="stats-body">
                <div class="stat-row">
                    <span>State</span>
                    <strong
                        :class="stats.isOscillating ? 'text-warn' : stats.isPropagating ? 'text-info' : 'text-ok'"
                    >
                        {{ stats.isOscillating ? 'OSCILLATING' : stats.isPropagating ? 'PROPAGATING' : 'STABLE' }}
                    </strong>
                </div>
                <div class="stat-row">
                    <span>Engine</span>
                    <strong :class="stats.timedMode ? 'text-timed' : 'text-fast'">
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
                <div class="stat-row">
                    <span>Sim Time</span>
                    <strong :class="{ 'text-muted': !stats.timedMode }">
                        {{ stats.timedMode ? formatNs(stats.simTimeNs) : '-' }}
                    </strong>
                </div>
                <div class="stat-row"><span>Speed</span><strong>{{ stats.deltasPerSec.toLocaleString() }} Δ/s</strong></div>
            </div>
        </div>

        <!-- Circuit Accordion (bottom so static netlist counts can fold away independently) -->
        <div class="stats-accordion stats-accordion-sep">
            <button
                class="stats-toggle"
                :aria-expanded="!circuitCollapsed"
                :title="circuitCollapsed ? 'Expand Circuit Stats' : 'Collapse Circuit Stats'"
                @click="circuitCollapsed = !circuitCollapsed"
            >
                <span class="stats-head-left">
                    <span class="chevron">{{ circuitCollapsed ? '▸' : '▾' }}</span>
                    <span class="section-title">Circuit</span>
                </span>
                <span v-if="circuitCollapsed" class="stats-summary muted-summary">
                    <span class="stats-summary-val">{{ compactCircuitLabel }}</span>
                </span>
            </button>

            <div v-if="!circuitCollapsed" class="stats-body">
                <div class="sub-lbl">Hardware BOM</div>
                <div class="stat-row" title="Flattened discrete NPN transistors"><span>NPNs</span><strong>{{ stats.inverters }}</strong></div>
                <div class="stat-row" title="Flattened discrete DTL diodes"><span>Diodes</span><strong>{{ stats.diodes }}</strong></div>
                <div class="stat-row" title="Pull-up resistors (2 per NPN + 1 per switch/button/clock)"><span>Resistors</span><strong>{{ stats.resistors }}</strong></div>
                <div v-if="stats.inputs > 0 || stats.outputs > 0" class="stat-row" title="Switches, buttons, clocks / LEDs, 7-seg, bus displays">
                    <span>I/O (In / Out)</span>
                    <strong>{{ stats.inputs }} / {{ stats.outputs }}</strong>
                </div>
                <div v-if="stats.roms > 0" class="stat-row">
                    <span>ROMs</span>
                    <strong>{{ stats.roms }}<template v-if="stats.romSummary"> ({{ stats.romSummary }})</template></strong>
                </div>
                <div v-if="stats.rams > 0" class="stat-row">
                    <span>RAMs</span>
                    <strong>{{ stats.rams }}<template v-if="stats.ramSummary"> ({{ stats.ramSummary }})</template></strong>
                </div>
                <div v-if="stats.emulated > 0" class="stat-row" title="Behavioral shortcuts - excluded from discrete transistor BOM">
                    <span class="text-emu">Emulated ICs</span>
                    <strong class="text-emu">{{ stats.emulated }}</strong>
                </div>

                <div class="sub-lbl sub-lbl-sep">Structure</div>
                <div class="stat-row" title="Compiled electrical nets"><span>Nets</span><strong>{{ stats.wires }}</strong></div>
                <div class="stat-row" title="Placed built-in logic gate instances"><span>Logic Gates</span><strong>{{ stats.gates }}</strong></div>
                <div v-if="stats.flipFlops > 0" class="stat-row" title="Placed built-in bistable (latch & flip-flop) instances"><span>Bistables</span><strong>{{ stats.flipFlops }}</strong></div>
                <div v-if="stats.modules > 0" class="stat-row" title="Placed custom module & Standard IC instances"><span>Modules</span><strong>{{ stats.modules }}</strong></div>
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
    padding-bottom: 80px;
}
.stats-accordion {
    display: flex;
    flex-direction: column;
}
.stats-accordion-sep {
    border-top: 1px solid rgba(51, 65, 85, 0.85);
}
.stats-toggle {
    width: 100%;
    height: 1.8125rem;
    padding: 0 0.625rem;
    background: transparent;
    border: none;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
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
    gap: 0.375rem;
}
.section-title {
    font-size: 0.6875rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.6px;
    color: inherit;
}
.chevron {
    font-size: 0.625rem;
    width: 0.625rem;
    text-align: center;
    color: #64748b;
}
.stats-summary {
    display: inline-flex;
    align-items: center;
    gap: 0.375rem;
    font-family: 'JetBrains Mono', monospace;
    font-size: 0.65625rem;
    color: var(--text);
}
.stats-summary.muted-summary {
    color: #94a3b8;
}
.stats-state-dot {
    width: 0.4375rem;
    height: 0.4375rem;
    border-radius: 999px;
    flex-shrink: 0;
}
.dot-ok {
    background: #4ade80;
    box-shadow: 0 0 0.375rem rgba(74, 222, 128, 0.55);
}
.dot-info {
    background: #38bdf8;
    box-shadow: 0 0 0.375rem rgba(56, 189, 248, 0.55);
}
.dot-warn {
    background: #fbbf24;
    box-shadow: 0 0 0.375rem rgba(251, 191, 36, 0.55);
}
.stats-body {
    padding: 0.125rem 0.625rem 0.5rem;
    display: flex;
    flex-direction: column;
    gap: 0.1875rem;
}
.stat-row {
    display: flex;
    justify-content: space-between;
    font-size: 0.75rem;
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
.text-fast {
    color: #7dd3fc !important;
}
.text-timed {
    color: #d8b4fe !important;
}
.sub-lbl {
    font-size: 0.59375rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.55px;
    color: #64748b;
    margin-top: 1px;
}
.sub-lbl-sep {
    margin-top: 0.25rem;
    padding-top: 0.3125rem;
    border-top: 1px solid rgba(51, 65, 85, 0.55);
}
.text-emu {
    color: #c4b5fd !important;
}
.text-muted {
    color: #64748b !important;
}</style>
