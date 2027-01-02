<script setup>
import { ref, inject } from 'vue';
import { useScrollFade } from './use-scroll-fade.js';
import BrandLinks from './BrandLinks.vue';
import StepSplitButton from './StepSplitButton.vue';

defineProps({
    ui: { type: Object, required: true },
    stepMode: { type: String, default: 'delta' },
    hasClock: { type: Boolean, default: false },
    clockPillLabel: { type: String, default: '' },
    clockPillLive: { type: Boolean, default: false },
});

const controller = inject('controller');

const lockedScrollRef = ref(null);
const stepSplitRef = ref(null);
const lockedFade = useScrollFade(lockedScrollRef, 'x');
</script>

<template>
    <!-- Minimal Interactive Play / Locked Bar (Sticky Left | Scrollable Middle | Sticky Right) -->
    <header class="locked-bar">
        <div class="locked-left">
            <BrandLinks hide-version-mobile />
        </div>

        <div
            class="locked-scroll-wrap scroll-wrap-x"
            :class="{ 'fade-x-left': lockedFade.fadeStart.value, 'fade-x-right': lockedFade.fadeEnd.value }"
        >
            <button
                v-if="lockedFade.fadeStart.value"
                class="scroll-arrow left"
                title="Scroll left"
                aria-label="Scroll left"
                @click="lockedFade.scrollBy(-140)"
            >
                ‹
            </button>
            <div ref="lockedScrollRef" class="locked-scroll no-scrollbar" @scroll="stepSplitRef?.close()">
                <div class="locked-sim-group">
                    <button
                        class="btn rbtn run-btn"
                        :class="ui.running ? 'is-running' : 'primary'"
                        :title="ui.running ? 'Pause simulation' : 'Run simulation'"
                        :aria-label="ui.running ? 'Pause simulation' : 'Run simulation'"
                        @click="controller.toggleRun()"
                    >
                        <span class="play-glyph">{{ ui.running ? '❚❚' : '▶' }}</span>
                        <span class="run-label">{{ ui.running ? 'Pause' : 'Run' }}</span>
                    </button>

                    <StepSplitButton
                        ref="stepSplitRef"
                        :step-mode="stepMode"
                        :has-clock="hasClock"
                        @update:step-mode="(m) => controller.setStepMode(m)"
                        @step-delta="controller.stepDelta()"
                        @step-half-clock="controller.stepHalfClock()"
                        @step-full-clock="controller.stepFullClock()"
                    />

                    <button
                        class="btn rbtn reset-btn"
                        title="Power-cycle circuit: reset flip-flops, RAM, and runtime states (keeps wiring & ROM)"
                        @click="controller.resetSimulationStates()"
                    >
                        <svg class="btn-icon" viewBox="0 0 16 16" style="width: 0.75rem; height: 0.75rem" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                            <path d="M3 8a5 5 0 1 0 1.4-3.5L3 6" />
                            <path d="M3 2.8V6h3.2" />
                        </svg>
                        <span>Reset</span>
                    </button>

                    <button
                        class="btn rbtn"
                        :class="{ active: ui.showInternals || ui.showFlipFlopInternals || ui.showGateInternals }"
                        title="Toggle X-Ray view to inspect module, flip-flop, and logic gate internals live"
                        @click="controller.toggleLockedXRay()"
                    >
                        X-Ray
                    </button>
                </div>

                <div class="spacer"></div>

                <span
                    v-if="hasClock"
                    class="pill sim-pill static-pill"
                    :class="clockPillLive ? 'sim-live' : 'sim-idle'"
                    title="Clock frequency"
                >
                    <svg class="clk-wave-icon" viewBox="0 0 16 12" style="width: 0.8125rem; height: 0.625rem" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        <polyline points="1,9 4,9 4,3 8.5,3 8.5,9 12.5,9 12.5,3 15,3" />
                    </svg>
                    <span>{{ clockPillLabel }}</span>
                </span>
            </div>
            <button
                v-if="lockedFade.fadeEnd.value"
                class="scroll-arrow right"
                title="Scroll right"
                aria-label="Scroll right"
                @click="lockedFade.scrollBy(140)"
            >
                ›
            </button>
        </div>

        <div v-if="!ui.embedMode" class="locked-right">
            <button
                class="btn rbtn lock-toggle-btn"
                title="Unlock project to return to full schematic editor"
                @click="controller.setProjectLocked(false)"
            >
                <svg viewBox="0 0 16 16" style="width: 0.75rem; height: 0.75rem" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <rect x="3" y="7" width="10" height="7" rx="1.5" />
                    <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" />
                </svg>
                <span>Unlock</span>
            </button>
        </div>
    </header>
</template>

<style scoped>
.locked-bar {
    height: 2.375rem;
    background: #10192b;
    border-bottom: 1px solid rgba(56, 189, 248, 0.25);
    display: flex;
    align-items: stretch;
    flex-shrink: 0;
    position: relative;
    z-index: 30;
    overflow: hidden;
}
.locked-left {
    display: flex;
    align-items: center;
    padding: 0 0.625rem;
    flex-shrink: 0;
    background: #0d1626;
    border-right: 1px solid rgba(56, 189, 248, 0.22);
}
.locked-scroll-wrap {
    flex: 1;
    min-width: 0;
    height: 100%;
    overflow: hidden;
}
.locked-scroll {
    height: 100%;
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0 0.625rem;
    overflow-x: auto;
    overflow-y: hidden;
}
.locked-right {
    display: flex;
    align-items: center;
    padding: 0 0.625rem;
    flex-shrink: 0;
    background: #0d1626;
    border-left: 1px solid rgba(51, 65, 85, 0.75);
}
.locked-sim-group {
    display: flex;
    align-items: center;
    gap: 0.3125rem;
    flex-shrink: 0;
}
.spacer {
    flex: 1;
    min-width: 0.5rem;
}
.rbtn {
    height: 1.625rem;
    padding: 0 0.5rem;
    font-size: 0.75rem;
}
.run-btn {
    width: 4.625rem;
    font-weight: 600;
}
.run-btn.is-running {
    background: rgba(34, 197, 94, 0.16);
    border-color: rgba(34, 197, 94, 0.55);
    color: #bbf7d0;
}
.run-btn.is-running:hover:not(:disabled) {
    background: rgba(34, 197, 94, 0.26);
    border-color: rgba(74, 222, 128, 0.78);
    color: #dcfce7;
}
.play-glyph {
    font-size: 0.5625rem;
    line-height: 1;
    display: inline-flex;
    align-items: center;
}
.reset-btn {
    gap: 0.3125rem;
}
.btn-icon {
    flex-shrink: 0;
    display: block;
}
.clk-wave-icon {
    flex-shrink: 0;
    display: block;
}
.pill {
    font-size: 0.625rem;
    font-weight: 700;
    font-family: monospace;
    padding: 0.125rem 0.4375rem;
    border-radius: 999px;
    letter-spacing: 0.4px;
    white-space: nowrap;
    flex-shrink: 0;
}
.sim-pill {
    display: inline-flex;
    align-items: center;
    gap: 0.3125rem;
    height: 1.25rem;
    line-height: 1;
}
.static-pill {
    cursor: default;
}
.sim-pill.sim-live {
    background: rgba(34, 197, 94, 0.16);
    border: 1px solid rgba(34, 197, 94, 0.55);
    color: #bbf7d0;
}
.sim-pill.sim-idle {
    background: rgba(148, 163, 184, 0.12);
    border: 1px solid rgba(148, 163, 184, 0.35);
    color: var(--muted);
}
.lock-toggle-btn {
    height: 1.625rem;
    padding: 0 0.5625rem;
    gap: 0.25rem;
    font-size: 0.6875rem;
    background: rgba(245, 158, 11, 0.16);
    border-color: rgba(245, 158, 11, 0.55);
    color: #fde68a;
    font-weight: 600;
}
.lock-toggle-btn:hover {
    background: rgba(245, 158, 11, 0.26);
    border-color: #fbbf24;
    color: #fef3c7;
}

@media (max-width: 768px) {
    .run-label {
        display: none;
    }
    .run-btn {
        width: 1.875rem;
        padding: 0;
    }
    .locked-left,
    .locked-right {
        padding: 0 0.4375rem;
    }
    .locked-scroll {
        padding: 0 0.5rem;
        gap: 0.375rem;
    }
}</style>
