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
        const activeClkHz = this.simTimingMode === 'timed' ? this.timedClockHz : this.clockHz;
        const isSmoothSlow = this.simTimingMode === 'timed'
            ? this.timedSpeed > 0
            : this.simRate <= 60;
        const slowManualWave = activeClkHz === 0 && this.running && isSmoothSlow;
        if (!slowManualWave) {
            this.running = false;
        }
        this._nextClockEdgeNs = null;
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
        this._nextClockEdgeNs = null;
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
        this.simRate = Math.max(0.05, Math.min(10000000, n));
        this._deltaAccum = 0;
        this._saveProject();
        this._emitUi();
    },

    setTimedSpeed(val) {
        const n = Number(val);
        if (!Number.isFinite(n)) return;
        this.timedSpeed = n <= 0 ? -1 : Math.max(0.1, Math.min(1e10, n));
        this._saveProject();
        this._emitUi();
    },

    setClockHz(val) {
        const n = Number(val);
        if (!Number.isFinite(n)) return;
        this.clockHz = n < 0 ? -1 : n === 0 ? 0 : Math.max(0.001, Math.min(1e6, n));
        this._clockAccum = 0;
        this._saveProject();
        this._emitUi();
    },

    setTimedClockHz(val) {
        const n = Number(val);
        if (!Number.isFinite(n)) return;
        this.timedClockHz = n < 0 ? -1 : n === 0 ? 0 : Math.max(0.001, Math.min(1e9, n));
        this._nextClockEdgeNs = null;
        this._saveProject();
        this._emitUi();
    },

    resetSimulationStates() {
        this.behavioralStates.clear();
        this.standalonePortStates.clear();
        this.transistorTracker.clear();
        this._clockAccum = 0;
        this._nextClockEdgeNs = null;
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

            if (engine.timedMode) {
                // Falstad-style Timed Mode: both gates and clocks share one simulated timeline (simTime)
                if (hasClocks && this.timedClockHz < 0) {
                    // MAX (Settle): settle each half-period then toggle as fast as CPU permits
                    if (engine.activeCount > 0) {
                        this._deltasSinceStat += engine.propagate(256);
                    }
                    let ranHalfEdges = 0;
                    let clocksToggled = false;
                    while (ranHalfEdges < 1000000) {
                        this._toggleClocksFast();
                        clocksToggled = true;
                        ranHalfEdges++;
                        this._deltasSinceStat += engine.propagate(256);
                        if ((ranHalfEdges & 31) === 0 && performance.now() - frameStart >= FRAME_SIM_BUDGET_MS) {
                            break;
                        }
                    }
                    if (clocksToggled) {
                        this._syncClockPropsToModel();
                    }
                } else if (hasClocks && this.timedClockHz > 0) {
                    const halfPeriodNs = 5e8 / this.timedClockHz;
                    if (
                        this._nextClockEdgeNs === null ||
                        this._nextClockEdgeNs < engine.simTime ||
                        this._nextClockEdgeNs > engine.simTime + halfPeriodNs * 1.0001
                    ) {
                        this._nextClockEdgeNs = engine.simTime + halfPeriodNs;
                    }

                    let clocksToggled = false;
                    if (this.timedSpeed > 0) {
                        // Smooth playback at timedSpeed ns/s: clocks & delays scale in lockstep
                        let remainingNs = dt * this.timedSpeed;
                        let iter = 0;
                        while (remainingNs > 1e-6) {
                            const distToEdge = this._nextClockEdgeNs - engine.simTime;
                            if (distToEdge <= remainingNs + 1e-6) {
                                const stepSpan = Math.max(0, distToEdge);
                                this._deltasSinceStat += engine.advanceTime(stepSpan, 1024, true);
                                engine.simTime = this._nextClockEdgeNs;
                                this._toggleClocksFast();
                                clocksToggled = true;
                                this._nextClockEdgeNs = engine.simTime + halfPeriodNs;
                                remainingNs -= stepSpan;
                            } else {
                                this._deltasSinceStat += engine.advanceTime(remainingNs, 1024, true);
                                remainingNs = 0;
                            }
                            iter++;
                            if ((iter & 15) === 0 && performance.now() - frameStart >= FRAME_SIM_BUDGET_MS) {
                                break;
                            }
                        }
                    } else {
                        // MAX (Instant) playback at exact simulated timedClockHz (preserves real DTL frequency limits)
                        let ranHalfEdges = 0;
                        while (ranHalfEdges < 1000000) {
                            const distToEdge = Math.max(0, this._nextClockEdgeNs - engine.simTime);
                            this._deltasSinceStat += engine.advanceTime(distToEdge, 1024, true);
                            engine.simTime = this._nextClockEdgeNs;
                            this._toggleClocksFast();
                            clocksToggled = true;
                            ranHalfEdges++;
                            this._nextClockEdgeNs = engine.simTime + halfPeriodNs;
                            if ((ranHalfEdges & 15) === 0 && performance.now() - frameStart >= FRAME_SIM_BUDGET_MS) {
                                break;
                            }
                        }
                    }
                    if (clocksToggled) {
                        this._syncClockPropsToModel();
                    }
                } else {
                    // No clocks or Manual clock in Timed mode
                    if (this.timedSpeed > 0) {
                        if (engine.activeCount > 0) {
                            this._deltasSinceStat += engine.advanceTime(dt * this.timedSpeed, 1024, false);
                        } else {
                            engine.isOscillating = false;
                        }
                    } else if (engine.activeCount > 0) {
                        this._deltasSinceStat += engine.propagate(1024);
                    } else {
                        engine.isOscillating = false;
                    }
                }
            } else if (hasClocks && this.clockHz !== 0 && this.simRate > 60) {
                // Fast (Delta) mode: High-speed interleaved clock + propagation (up to 100kHz+ & MAX)
                let targetHalfEdges;
                if (this.clockHz < 0) {
                    targetHalfEdges = 1000000;
                } else {
                    this._clockAccum += dt * this.clockHz * 2;
                    targetHalfEdges = Math.floor(this._clockAccum);
                    this._clockAccum -= targetHalfEdges;
                }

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

                    if ((ranHalfEdges & 31) === 0 && performance.now() - frameStart >= FRAME_SIM_BUDGET_MS) {
                        this._clockAccum = 0;
                        break;
                    }
                }
                if (clocksToggled) {
                    this._syncClockPropsToModel();
                }
            } else {
                // Fast (Delta) mode: Slow-motion wave mode OR manual clock mode
                if (hasClocks && this.clockHz > 0) {
                    this._clockAccum += dt * this.clockHz * 2;
                    if (this._clockAccum >= 1) {
                        this._clockAccum %= 1;
                        this._toggleClocksFast();
                        this._syncClockPropsToModel();
                    }
                }

                if (engine.activeCount > 0) {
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
            const rawHz = (this._halfEdgesSinceStat / 2) / this._statsTimer;
            this.clockActualHz = rawHz >= 10 ? Math.round(rawHz) : Math.round(rawHz * 10) / 10;
            this._deltasSinceStat = 0;
            this._halfEdgesSinceStat = 0;
            this._statsTimer = 0;
            this._emitUi();
        }

        const engineRef = this.compilation?.engine;
        const isTimed = !!engineRef?.timedMode;
        const activeClockHz = isTimed ? this.timedClockHz : this.clockHz;
        const clockHighSpeed = this.running && activeClockHz !== 0 && (
            isTimed
                ? (activeClockHz < 0 || this.timedSpeed <= 0 || (activeClockHz * this.timedSpeed) / 1e9 > 15)
                : (activeClockHz < 0 || activeClockHz > 15)
        );
        if (clockHighSpeed) {
            this._clockVisualAngle = (this._clockVisualAngle + dt * Math.PI * 10) % (Math.PI * 2);
        }

        let clockAnimAccum = this._clockAccum;
        if (isTimed && activeClockHz > 0 && this._nextClockEdgeNs !== null) {
            const halfPeriodNs = 5e8 / activeClockHz;
            clockAnimAccum = 1 - Math.max(0, Math.min(1, (this._nextClockEdgeNs - engineRef.simTime) / halfPeriodNs));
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
                    clockHz: activeClockHz,
                    accum: clockAnimAccum,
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
