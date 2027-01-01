/**
 * Shared formatting, unit decomposition, and log-slider helpers for Clock & Speed popovers.
 */

export const FREQ_UNITS = [
    { id: 'Hz', mult: 1 },
    { id: 'kHz', mult: 1e3 },
    { id: 'MHz', mult: 1e6 },
];

export const DELTA_SPEED_UNITS = [
    { id: 'Δ/s', mult: 1 },
    { id: 'kΔ/s', mult: 1e3 },
    { id: 'MΔ/s', mult: 1e6 },
];

export const TIMED_SPEED_UNITS = [
    { id: 'ns/s', mult: 1 },
    { id: 'us/s', mult: 1e3 },
    { id: 'ms/s', mult: 1e6 },
    { id: 's/s', mult: 1e9 },
];

export function formatCleanNumber(num, maxDecimals = 3) {
    if (!Number.isFinite(num)) return '0';
    const factor = Math.pow(10, maxDecimals);
    const rounded = Math.round(num * factor) / factor;
    if (Math.abs(rounded) >= 100) return String(Math.round(rounded * 10) / 10);
    return String(rounded);
}

export function decomposeUnitValue(val, units) {
    const abs = Math.abs(Number(val) || 0);
    let chosen = units[0];
    for (let i = units.length - 1; i >= 0; i--) {
        if (abs >= units[i].mult * 0.9999) {
            chosen = units[i];
            break;
        }
    }
    const scaled = (Number(val) || 0) / chosen.mult;
    return {
        value: Number(formatCleanNumber(scaled, 3)),
        unit: chosen.id,
        mult: chosen.mult,
    };
}

export function formatClockFreq(hz) {
    const n = Number(hz);
    if (!Number.isFinite(n) || n === 0) return 'Manual';
    if (n < 0) return 'MAX';
    const d = decomposeUnitValue(n, FREQ_UNITS);
    return `${formatCleanNumber(d.value, 3)} ${d.unit}`;
}

export function formatDeltaRate(rate) {
    const n = Number(rate);
    if (!Number.isFinite(n) || n <= 0) return '1 Δ/s';
    if (n >= 5000000) return 'MAX Δ/s';
    if (n >= 1e6) return `${formatCleanNumber(n / 1e6, 2)}M Δ/s`;
    if (n >= 1e3) return `${formatCleanNumber(n / 1e3, 2)}k Δ/s`;
    return `${formatCleanNumber(n, 2)} Δ/s`;
}

export function formatTimedSpeed(nsPerSec) {
    const n = Number(nsPerSec);
    if (!Number.isFinite(n) || n <= 0) return 'MAX';
    const d = decomposeUnitValue(n, TIMED_SPEED_UNITS);
    return `${formatCleanNumber(d.value, 2)} ${d.unit}`;
}

export function formatDurationNs(ns) {
    const v = Number(ns) || 0;
    if (v >= 1e9) return `${formatCleanNumber(v / 1e9, 2)} s`;
    if (v >= 1e6) return `${formatCleanNumber(v / 1e6, 2)} ms`;
    if (v >= 1e3) return `${formatCleanNumber(v / 1e3, 2)} us`;
    return `${formatCleanNumber(v, 1)} ns`;
}

export function formatRealSeconds(sec) {
    const s = Number(sec) || 0;
    if (s >= 3600) return `${formatCleanNumber(s / 3600, 1)} h`;
    if (s >= 60) return `${formatCleanNumber(s / 60, 1)} min`;
    if (s >= 1) return `${formatCleanNumber(s, 2)} s`;
    if (s >= 1e-3) return `${formatCleanNumber(s * 1e3, 1)} ms`;
    return '< 1 ms';
}

/**
 * Maps a log10 slider value to a clean 2-significant-digit engineering number.
 */
export function snapLogValue(logVal) {
    const raw = Math.pow(10, Number(logVal));
    if (!Number.isFinite(raw) || raw <= 0) return 1;
    const exp = Math.floor(Math.log10(raw));
    const base = Math.pow(10, exp);
    const mantissa = raw / base;
    const steps = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];
    let best = steps[0];
    let bestDist = Infinity;
    for (const s of steps) {
        const d = Math.abs(mantissa - s);
        if (d < bestDist) {
            bestDist = d;
            best = s;
        }
    }
    const result = best * base;
    return Number(result.toPrecision(4));
}
