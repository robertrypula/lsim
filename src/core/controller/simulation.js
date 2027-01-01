import { renderCanvas } from '../renderer/index.js';

const FRAME_SIM_BUDGET_MS = 10; // Caps simulation CPU time per frame so 60 FPS UI never freezes

export const simulationMethods = {
    toggleRun() {
        this.running = !this.running;
        this._saveProject();
        this._emitUi();
    },

    setStepMode(mode) {
        if (!['delta', 'half-clock', 'full-clock'].includes(mode)) return;
        this.stepMode = mode;
        this._saveProject();
        this._emitUi();
    },

    stepDelta() {
        this.running = false;
        this.compilation.engine.propagate(1);
        this._saveProject();
        this._emitUi();
        this._emitMemorySnapshot();
    },

    _toggleClocksFast() {
        const engine = this.compilation.engine;
        const clocks = this.compilation.clocks;
        for (let i = 0; i < clocks.length; i++) {
            const clk = clocks[i];
            clk.closed = !clk.closed;
            engine.setExternalDriver(clk.extId, clk.closed);
        }
        this._halfEdgesSinceStat++;
    },

    _syncClockPropsToModel() {
        const rootMod = this.getActiveModule();
        if (!rootMod || !this.compilation?.clocks?.length) return;
        for (const clk of this.compilation.clocks) {
            if (clk.instancePath === 'root') {
                const comp = rootMod.components.find((c) => c.id === clk.compId);
                if (comp) comp.props = { ...(comp.props || {}), closed: clk.closed };
            }
        }
    },

    stepHalfClock() {
        if (!this.compilation?.clocks?.length) return;
        const isSmoothSlow = this.simTimingMode === 'timed'
            ? this.timedSpeed > 0
            : this.simRate <= 60;
        const slowManualWave = this.clockHz === 0 && this.running && isSmoothSlow;
        if (!slowManualWave) {
            this.running = false;
        }
        this._toggleClocksFast();
        this._syncClockPropsToModel();
        if (!slowManualWave) {
            this.compilation.engine.propagate(256);
        }
        this._saveProject();
        this._emitUi();
        this._emitMemorySnapshot();
    },

    stepFullClock() {
        if (!this.compilation?.clocks?.length) return;
        this.running = false;
        this._toggleClocksFast();
        this.compilation.engine.propagate(256);
        this._toggleClocksFast();
        this.compilation.engine.propagate(256);
        this._syncClockPropsToModel();
        this._saveProject();
        this._emitUi();
        this._emitMemorySnapshot();
    },

    tickClocks() {
        this.stepHalfClock();
    },

    setSimRate(val) {
        const n = Number(val);
        if (!Number.isFinite(n) || n <= 0) return;
        this.simRate = Math.max(0.25, Math.min(10000000, n));
        this._deltaAccum = 0;
        this._saveProject();
        this._emitUi();
    },

    setTimedSpeed(val) {
        const n = Number(val);
        if (!Number.isFinite(n)) return;
        this.timedSpeed = n <= 0 ? -1 : Math.max(1, Math.min(1e9, n));
        this._saveProject();
        this._emitUi();
    },

    setClockHz(val) {
        const n = Number(val);
        if (!Number.isFinite(n)) return;
        this.clockHz = n; // -1 = MAX, 0 = Manual, >0 = target Hz
        this._clockAccum = 0;
        this._saveProject();
        this._emitUi();
    },

    resetSimulationStates() {
        this.behavioralStates.clear();
        this.standalonePortStates.clear();
        this.transistorTracker.clear();
        this._clockAccum = 0;
        this._deltaAccum = 0;
        this.statusMessage = 'Simulation states reset.';
        this.recompile({ warmRestart: false });
    },

    _tick(ts) {
        const dt = Math.min(0.1, (ts - this._lastFrameTs) / 1000);
        this._lastFrameTs = ts;

        if (this.running && this.compilation) {
            const engine = this.compilation.engine;
            const hasClocks = this.compilation.clocks.length > 0;
            const frameStart = performance.now();

            const useSmoothTimed = engine.timedMode && this.timedSpeed > 0;
            const useFastInterleaved = hasClocks && this.clockHz !== 0 && (
                engine.timedMode ? this.timedSpeed <= 0 : this.simRate > 60
            );

            if (useSmoothTimed) {
                // Smooth real-time nanosecond progression for visual delay waves
                if (hasClocks && this.clockHz > 0) {
                    this._clockAccum += dt * this.clockHz * 2;
                    if (this._clockAccum >= 1) {
                        this._clockAccum %= 1;
                        this._toggleClocksFast();
                        this._syncClockPropsToModel();
                    }
                }
                if (engine.activeCount > 0) {
                    const steps = engine.advanceTime(dt * this.timedSpeed, 1024);
                    this._deltasSinceStat += steps;
                } else {
                    engine.isOscillating = false;
                }
            } else if (useFastInterleaved) {
                // High-speed interleaved clock + propagation mode (supports up to 100kHz+ & MAX!)
                let targetHalfEdges;
                if (this.clockHz < 0) {
                    // MAX (Uncapped) - run as many full settle cycles as fit in FRAME_SIM_BUDGET_MS
                    targetHalfEdges = 1000000;
                } else {
                    this._clockAccum += dt * this.clockHz * 2;
                    targetHalfEdges = Math.floor(this._clockAccum);
                    this._clockAccum -= targetHalfEdges;
                }

                // Settle any pending pre-edge events first
                if (engine.activeCount > 0) {
                    this._deltasSinceStat += engine.propagate(256);
                }

                let ranHalfEdges = 0;
                let clocksToggled = false;
                while (ranHalfEdges < targetHalfEdges) {
                    this._toggleClocksFast();
                    clocksToggled = true;
                    ranHalfEdges++;
                    const steps = engine.propagate(256);
                    this._deltasSinceStat += steps;

                    // Check wall-clock budget periodically to keep 60 FPS UI responsive
                    if ((ranHalfEdges & 31) === 0 && performance.now() - frameStart >= FRAME_SIM_BUDGET_MS) {
                        // Drop backlog if CPU can't keep up with requested clockHz
                        this._clockAccum = 0;
                        break;
                    }
                }
                if (clocksToggled) {
                    this._syncClockPropsToModel();
                }
            } else {
                // Slow-motion wave mode OR manual clock mode
                if (hasClocks && this.clockHz > 0) {
                    this._clockAccum += dt * this.clockHz * 2;
                    if (this._clockAccum >= 1) {
                        this._clockAccum %= 1;
                        this._toggleClocksFast();
                        this._syncClockPropsToModel();
                    }
                }

                if (engine.activeCount > 0 && engine.timedMode && this.timedSpeed <= 0) {
                    const steps = engine.propagate(1024);
                    this._deltasSinceStat += steps;
                } else if (engine.activeCount > 0) {
                    this._deltaAccum += dt * this.simRate;
                    if (this._deltaAccum >= 1) {
                        const want = Math.floor(this._deltaAccum);
                        this._deltaAccum -= want;
                        let remaining = want;
                        while (remaining > 0 && engine.activeCount > 0) {
                            const chunk = Math.min(remaining, 1024);
                            const steps = engine.propagate(chunk);
                            this._deltasSinceStat += steps;
                            remaining -= chunk;
                            if (performance.now() - frameStart >= FRAME_SIM_BUDGET_MS) {
                                this._deltaAccum = 0;
                                break;
                            }
                        }
                    }
                } else {
                    this._deltaAccum = Math.min(1, this._deltaAccum + dt * this.simRate);
                    engine.isOscillating = false;
                }
            }
        }

        // Throttled live Memory Drawer refresh (~12.5 Hz) + visited-address decay trail
        if (this.openMemoryCompId) {
            this._memTickTimer += dt;
            if (this._memTickTimer >= 0.08) {
                this._memTickTimer = 0;
                this._decayOpenMemoryHeat();
                this._emitMemorySnapshot();
            }
        }

        // Throttled stats refresh (~4 Hz)
        this._statsTimer += dt;
        if (this._statsTimer >= 0.25) {
            this.deltasPerSec = Math.round(this._deltasSinceStat / this._statsTimer);
            this.clockActualHz = Math.round((this._halfEdgesSinceStat / 2) / this._statsTimer);
            this._deltasSinceStat = 0;
            this._halfEdgesSinceStat = 0;
            this._statsTimer = 0;
            this._emitUi();
        }

        const clockHighSpeed = this.running && (this.clockHz < 0 || this.clockHz > 15);
        if (clockHighSpeed) {
            this._clockVisualAngle = (this._clockVisualAngle + dt * Math.PI * 10) % (Math.PI * 2);
        }

        if (this.ctx && this.canvas) {
            const dpr = window.devicePixelRatio || 1;
            this.ctx.save();
            this.ctx.scale(dpr, dpr);
            renderCanvas(this.ctx, this.canvas.width / dpr, this.canvas.height / dpr, {
                project: this.project,
                activeModuleId: this.activeModuleId,
                compilation: this.compilation,
                camera: this.camera,
                selection: this.selection,
                tool: this.tool,
                wireDraft: this.wireDraft,
                diodeDraft: this.diodeDraft,
                marquee: this.marquee,
                ghost: this.ghost,
                showInternals: this.showInternals,
                xrayMaxDepth: this.xrayMaxDepth,
                xrayAutoLod: this.xrayAutoLod,
                showModuleLabels: this.showModuleLabels,
                moduleLabelPos: this.moduleLabelPos,
                moduleLabelPlacement: this.moduleLabelPlacement,
                moduleLabelSize: this.moduleLabelSize,
                showCompLabels: this.showCompLabels,
                compLabelSide: this.compLabelSide,
                compLabelSize: this.compLabelSize,
                showModuleBg: this.showModuleBg,
                showGateInternals: this.showGateInternals,
                showGateBg: this.showGateBg,
                showGateSymbols: this.showGateSymbols,
                showSwitchInternals: this.showSwitchInternals,
                showInputBg: this.showInputBg,
                showScaleTags: this.showScaleTags,
                transistorFx: this.transistorFx,
                transistorTracker: this.transistorTracker,
                nowMs: ts,
                pressedButtons: this.pressedButtons,
                standalonePortStates: this.standalonePortStates,
                clockAnim: {
                    running: this.running,
                    clockHz: this.clockHz,
                    accum: this._clockAccum,
                    highSpeed: clockHighSpeed,
                    spinAngle: this._clockVisualAngle,
                },
                gridSnap: this.gridSnap,
                snapPreview: this.snapPreview,
            });
            this.ctx.restore();
        }

        this._rafId = requestAnimationFrame((nextTs) => this._tick(nextTs));
    },
};
