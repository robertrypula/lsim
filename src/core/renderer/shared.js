import { inverseTransformOffset } from '../geometry.js';

export const COLOR_HIGH = '#22c55e';
export const COLOR_LOW = '#475569';
export const COLOR_ERROR = '#ef4444';
export const COLOR_ACCENT = '#38bdf8';
export const COLOR_WARN = '#f59e0b';
export const COLOR_STROKE = '#94a3b8';
export const MAX_SAFE_XRAY_DEPTH = 64;

const FLOATING_NET_INFO = Object.freeze({
    wid: -1,
    val: 0,
    isError: false,
    isFloating: true,
    color: COLOR_LOW,
});

export const NO_PULSE_OFF = Object.freeze({ alpha: 0, toActive: false });
export const NO_PULSE_ON = Object.freeze({ alpha: 0, toActive: true });

export function getNetColor(wid, compilation) {
    if (wid === undefined || wid < 0 || !compilation) return COLOR_LOW;
    if (compilation.errorWires?.has(wid)) return COLOR_ERROR;
    return compilation.engine?.wireState?.[wid] === 1 ? COLOR_HIGH : COLOR_LOW;
}

export function getPointNetColor(view, compilation, gx, gy, lowColor = COLOR_LOW) {
    const wireState = compilation?.engine?.wireState;
    if (!view || !wireState) return lowColor;
    const wid = view.pointToEngineId.get(`${gx},${gy}`);
    if (wid === undefined || wid < 0) return lowColor;
    if (compilation.errorWires?.has(wid)) return COLOR_ERROR;
    return wireState[wid] === 1 ? COLOR_HIGH : lowColor;
}

export function getPointNetInfo(view, compilation, gx, gy) {
    const wireState = compilation?.engine?.wireState;
    if (!view || !wireState) return FLOATING_NET_INFO;
    const wid = view.pointToEngineId.get(`${gx},${gy}`);
    if (wid === undefined || wid < 0) return FLOATING_NET_INFO;
    const isError = !!compilation.errorWires?.has(wid);
    const isFloating = !!compilation.floatingWires?.has(wid);
    const val = wireState[wid];
    const color = isError ? COLOR_ERROR : val === 1 ? COLOR_HIGH : COLOR_LOW;
    return { wid, val, isError, isFloating, color };
}

export function resolveTriMode(overrideMode, globalFlag) {
    if (overrideMode === 'show') return true;
    if (overrideMode === 'hide') return false;
    return !!globalFlag;
}

export function getSwitchPulse(tracker, key, active, nowMs, animState = null) {
    if (!tracker) return active ? NO_PULSE_ON : NO_PULSE_OFF;
    let rec = tracker.get(key);
    if (!rec) {
        rec = { prev: active, switchedAt: -1e9, toActive: active };
        tracker.set(key, rec);
    } else if (rec.prev !== active) {
        rec.prev = active;
        rec.switchedAt = nowMs;
        rec.toActive = active;
    }
    const elapsed = nowMs - rec.switchedAt;
    const PULSE_MS = 320;
    if (elapsed >= 0 && elapsed < PULSE_MS) {
        if (animState) animState.active = true;
        return { alpha: 1 - elapsed / PULSE_MS, toActive: rec.toActive };
    }
    return rec.toActive ? NO_PULSE_ON : NO_PULSE_OFF;
}

export function computeChildViewRect(parentRect, comp, metrics) {
    if (!parentRect) return null;
    const c0 = inverseTransformOffset(parentRect.minX - comp.x, parentRect.minY - comp.y, comp.rotation, comp.flipX, comp.flipY);
    const c1 = inverseTransformOffset(parentRect.maxX - comp.x, parentRect.minY - comp.y, comp.rotation, comp.flipX, comp.flipY);
    const c2 = inverseTransformOffset(parentRect.minX - comp.x, parentRect.maxY - comp.y, comp.rotation, comp.flipX, comp.flipY);
    const c3 = inverseTransformOffset(parentRect.maxX - comp.x, parentRect.maxY - comp.y, comp.rotation, comp.flipX, comp.flipY);

    const bMinX = Math.min(c0[0], c1[0], c2[0], c3[0]);
    const bMinY = Math.min(c0[1], c1[1], c2[1], c3[1]);
    const bMaxX = Math.max(c0[0], c1[0], c2[0], c3[0]);
    const bMaxY = Math.max(c0[1], c1[1], c2[1], c3[1]);

    const cMinX = Math.max(0, bMinX);
    const cMinY = Math.max(0, bMinY);
    const cMaxX = Math.min(metrics.width, bMaxX);
    const cMaxY = Math.min(metrics.height, bMaxY);
    if (cMinX > cMaxX || cMinY > cMaxY) return null;

    const invScale = 1 / metrics.scale;
    return {
        minX: metrics.originX + cMinX * invScale,
        minY: metrics.originY + cMinY * invScale,
        maxX: metrics.originX + cMaxX * invScale,
        maxY: metrics.originY + cMaxY * invScale,
    };
}
