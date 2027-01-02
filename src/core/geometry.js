import { PRIMITIVES, PinRole, isPrimitive, getPrimitiveLayout, nextId } from './model.js';

export function isFreeEndpointComp(comp) {
    return (
        comp?.moduleId === 'DIODE' &&
        Number.isFinite(comp.x2) &&
        Number.isFinite(comp.y2)
    );
}

/**
 * Rotates a free-endpoint component 90 degrees clockwise around its midpoint
 * while preserving its exact integer vector span and length.
 */
export function rotateFreeEndpoints(x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const cx = (x1 + x2) / 2;
    const cy = (y1 + y2) / 2;
    const nx1 = Math.round(cx - (y1 - cy));
    const ny1 = Math.round(cy + (x1 - cx));
    return {
        x: nx1,
        y: ny1,
        x2: nx1 - dy,
        y2: ny1 + dx,
    };
}

/**
 * Converts a centered DIODE into a free-endpoint DIODE preserving its exact world pin positions.
 */
export function promoteToFreeEndpointDiode(comp, project, standardModules = null) {
    if (!comp || comp.moduleId !== 'DIODE' || isFreeEndpointComp(comp)) return false;
    const pins = getComponentWorldPins(comp, project, standardModules);
    if (pins.length < 2) return false;
    comp.x = pins[0].wx;
    comp.y = pins[0].wy;
    comp.x2 = pins[1].wx;
    comp.y2 = pins[1].wy;
    comp.rotation = 0;
    comp.flipX = false;
    comp.flipY = false;
    return true;
}

export function resolveModuleDef(project, moduleId, standardModules = null) {
    if (!moduleId) return null;
    if (project?.modules?.[moduleId]) return project.modules[moduleId];
    if (standardModules?.[moduleId]) return standardModules[moduleId];
    if (project?.standardModules?.[moduleId]) return project.standardModules[moduleId];
    return null;
}

function rotateOffset(dx, dy, rotation) {
    switch (rotation & 3) {
        case 1: return [-dy, dx];
        case 2: return [-dx, -dy];
        case 3: return [dy, -dx];
        default: return [dx, dy];
    }
}

function inverseRotateOffset(dx, dy, rotation) {
    switch (rotation & 3) {
        case 1: return [dy, -dx];
        case 2: return [-dx, -dy];
        case 3: return [-dy, dx];
        default: return [dx, dy];
    }
}

/**
 * Applies local flip (flipX, flipY) followed by 90-degree rotation - matching Canvas2D's
 * `translate -> rotate -> scale(sx, sy)` order.
 */
export function transformOffset(dx, dy, rotation, flipX = false, flipY = false) {
    const sx = flipX ? -1 : 1;
    const sy = flipY ? -1 : 1;
    return rotateOffset(dx * sx, dy * sy, rotation);
}

export function inverseTransformOffset(dx, dy, rotation, flipX = false, flipY = false) {
    const sx = flipX ? -1 : 1;
    const sy = flipY ? -1 : 1;
    const [ux, uy] = inverseRotateOffset(dx, dy, rotation);
    return [ux * sx, uy * sy];
}

/**
 * Toggles screen-space horizontal ('x') or vertical ('y') mirror flags on a
 * `{ rotation, flipX, flipY }` orientation.
 */
export function applyScreenFlipFlags(rotation, flipX, flipY, axis) {
    const oddRot = (rotation & 1) === 1;
    if (axis === 'x') {
        return oddRot
            ? { flipX: !!flipX, flipY: !flipY }
            : { flipX: !flipX, flipY: !!flipY };
    }
    return oddRot
        ? { flipX: !flipX, flipY: !!flipY }
        : { flipX: !!flipX, flipY: !flipY };
}

/**
 * Flips a component along screen-space 'x' (horizontal) or 'y' (vertical) axis
 * while preserving its exact world bounding-box footprint in place.
 */
export function flipComponentInPlace(comp, axis, project, standardModules = null) {
    if (!comp) return;
    if (isFreeEndpointComp(comp)) {
        if (axis === 'x') {
            const tx = comp.x;
            comp.x = comp.x2;
            comp.x2 = tx;
        } else {
            const ty = comp.y;
            comp.y = comp.y2;
            comp.y2 = ty;
        }
        return;
    }

    const oldBounds = getComponentWorldBounds(comp, project, standardModules);
    const nextFlags = applyScreenFlipFlags(comp.rotation, comp.flipX, comp.flipY, axis);
    comp.flipX = nextFlags.flipX;
    comp.flipY = nextFlags.flipY;
    const newBounds = getComponentWorldBounds(comp, project, standardModules);

    const dx = Math.round(((oldBounds.minX + oldBounds.maxX) - (newBounds.minX + newBounds.maxX)) / 2);
    const dy = Math.round(((oldBounds.minY + oldBounds.maxY) - (newBounds.minY + newBounds.maxY)) / 2);
    comp.x += dx;
    comp.y += dy;
}

export function wouldCreateCycle(project, targetModuleId, candidateModuleId, standardModules = null) {
    if (targetModuleId === candidateModuleId) return true;
    const visited = new Set();
    const stack = [candidateModuleId];

    while (stack.length > 0) {
        const cur = stack.pop();
        if (cur === targetModuleId) return true;
        if (visited.has(cur)) continue;
        visited.add(cur);

        const mod = resolveModuleDef(project, cur, standardModules);
        if (!mod) continue;
        for (const comp of mod.components) {
            if (!isPrimitive(comp.moduleId)) {
                stack.push(comp.moduleId);
            }
        }
    }
    return false;
}

export function buildBusWireSegments(x1, y1, x2, y2, lanes = 1, flipCorner = false, pitch = 1) {
    if (x1 === x2 && y1 === y2) return [];
    const n = Math.max(1, lanes | 0);
    const p = Math.max(1, pitch | 0);
    const dx = x2 - x1;
    const dy = y2 - y1;
    const sx = Math.sign(dx);
    const sy = Math.sign(dy);
    const segs = [];

    if (dy === 0) {
        for (let i = 0; i < n; i++) {
            segs.push({ x1, y1: y1 + i * p, x2, y2: y2 + i * p });
        }
        return segs;
    }

    if (dx === 0) {
        for (let i = 0; i < n; i++) {
            segs.push({ x1: x1 + i * p, y1, x2: x2 + i * p, y2 });
        }
        return segs;
    }

    let hFirst = Math.abs(dx) >= Math.abs(dy);
    if (flipCorner) hFirst = !hFirst;

    const span = (n - 1) * p;
    if (hFirst) {
        const endY = n === 1
            ? y2
            : (sy > 0 ? Math.max(y2, y1 + span + 1) : Math.min(y2, y1 - 1));
        for (let i = 0; i < n; i++) {
            const startY = y1 + i * p;
            const offset = (sy > 0 ? (n - 1 - i) : i) * p;
            const cx = x2 + sx * offset;
            segs.push({ x1, y1: startY, x2: cx, y2: startY });
            segs.push({ x1: cx, y1: startY, x2: cx, y2: endY });
        }
    } else {
        const endX = n === 1
            ? x2
            : (sx > 0 ? Math.max(x2, x1 + span + 1) : Math.min(x2, x1 - 1));
        for (let i = 0; i < n; i++) {
            const startX = x1 + i * p;
            const offset = (sx > 0 ? (n - 1 - i) : i) * p;
            const cy = y2 + sy * offset;
            segs.push({ x1: startX, y1, x2: startX, y2: cy });
            segs.push({ x1: startX, y1: cy, x2: endX, y2: cy });
        }
    }

    return segs;
}

export const MIN_MODULE_SCALE_SHIFT = -6; // 64x enlargement
export const MAX_MODULE_SCALE_SHIFT = 4;  // 0.0625x miniaturization

export function clampModuleScaleShift(shift) {
    const n = Math.round(Number(shift));
    if (!Number.isFinite(n)) return 0;
    return Math.max(MIN_MODULE_SCALE_SHIFT, Math.min(MAX_MODULE_SCALE_SHIFT, n));
}

export function moduleScaleFromShift(shift) {
    return Math.pow(2, -clampModuleScaleShift(shift));
}

export function formatScaleMultiplier(scale) {
    const n = Number(scale);
    if (!Number.isFinite(n) || n <= 0) return '1x';
    if (n >= 1) return `${Math.round(n)}x`;
    return `${Number(n.toFixed(6))}x`;
}

export function getModuleMetrics(moduleDef, project, scaleShiftOverride, standardModules = null, _visiting = null, metricsCache = null) {
    const shift = clampModuleScaleShift(scaleShiftOverride ?? moduleDef.defaultScaleShift ?? 0);
    const cacheKey = metricsCache ? `${moduleDef.id}:${shift}` : null;
    if (cacheKey && metricsCache.has(cacheKey)) {
        return metricsCache.get(cacheKey);
    }

    const div = Math.pow(2, shift);
    const scale = Math.pow(2, -shift);

    if (_visiting && _visiting.has(moduleDef.id)) {
        return {
            shift, div, scale, originX: 0, originY: 0, width: 8, height: 8,
            pins: [], hasPinCollision: false,
        };
    }
    const visiting = _visiting || new Set();
    visiting.add(moduleDef.id);

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    const include = (x, y) => {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
    };

    for (const w of moduleDef.wires) {
        include(w.x1, w.y1);
        include(w.x2, w.y2);
        if (w.y1 === w.y2) {
            include(w.x1, w.y1 - 1);
            include(w.x2, w.y2 + 1);
        } else if (w.x1 === w.x2) {
            include(w.x1 - 1, w.y1);
            include(w.x2 + 1, w.y2);
        }
    }

    const ports = [];
    for (const comp of moduleDef.components) {
        if (isPrimitive(comp.moduleId)) {
            const prim = PRIMITIVES[comp.moduleId];
            if (isFreeEndpointComp(comp)) {
                include(comp.x, comp.y);
                include(comp.x2, comp.y2);
                include(Math.min(comp.x, comp.x2) - 1, Math.min(comp.y, comp.y2) - 1);
                include(Math.max(comp.x, comp.x2) + 1, Math.max(comp.y, comp.y2) + 1);
            } else {
                const b = getPrimitiveLayout(comp).gridBounds;
                const corners = [
                    [b.minX, b.minY], [b.maxX, b.minY],
                    [b.minX, b.maxY], [b.maxX, b.maxY],
                ];
                for (const [cx, cy] of corners) {
                    const [rx, ry] = transformOffset(cx, cy, comp.rotation, comp.flipX, comp.flipY);
                    include(comp.x + rx, comp.y + ry);
                }
            }
            if (prim.isPort) {
                ports.push(comp);
            }
        } else {
            const childMod = resolveModuleDef(project, comp.moduleId, standardModules);
            if (childMod) {
                const cm = getModuleMetrics(childMod, project, comp.scaleShift, standardModules, visiting, metricsCache);
                const corners = [
                    [0, 0], [cm.width, 0],
                    [0, cm.height], [cm.width, cm.height],
                ];
                for (const [cx, cy] of corners) {
                    const [rx, ry] = transformOffset(cx, cy, comp.rotation, comp.flipX, comp.flipY);
                    include(comp.x + rx, comp.y + ry);
                }
            }
        }
    }

    visiting.delete(moduleDef.id);

    if (!Number.isFinite(minX)) {
        minX = 0; minY = 0; maxX = 16; maxY = 16;
    }

    const eps = 0.01;
    const hasInteriorTopPort = ports.some((p) => p.y <= minY + eps && p.x > minX + eps && p.x < maxX - eps);
    const hasInteriorBotPort = ports.some((p) => p.y >= maxY - eps && p.x > minX + eps && p.x < maxX - eps);
    const hasCornerTopPort = ports.some((p) => p.y <= minY + eps && (p.x <= minX + eps || p.x >= maxX - eps));
    const hasCornerBotPort = ports.some((p) => p.y >= maxY - eps && (p.x <= minX + eps || p.x >= maxX - eps));

    const padMinX = minX;
    const padMaxX = (maxX - minX < eps) ? maxX + 8 * div : maxX;
    const cornerPad = Math.max(4, 2 * div);

    let padMinY;
    if (hasInteriorTopPort) {
        padMinY = minY;
    } else if (hasCornerTopPort) {
        padMinY = minY - cornerPad;
    } else {
        padMinY = minY - 1.8;
    }

    let padMaxY;
    if (hasInteriorBotPort) {
        padMaxY = maxY;
    } else if (hasCornerBotPort) {
        padMaxY = maxY + cornerPad;
    } else {
        padMaxY = maxY + 1.8;
    }

    const originX = Math.floor(padMinX / div) * div;
    const alignY = hasInteriorTopPort ? div : Math.max(2, div);
    const originY = Math.floor(padMinY / alignY) * alignY;
    const width = Math.max(4, Math.ceil((padMaxX - originX) / div));
    const endY = moduleDef.isGate && !hasInteriorTopPort && !hasInteriorBotPort
        ? Math.ceil(padMaxY / alignY) * alignY
        : padMaxY;
    const height = Math.max(4, Math.ceil((endY - originY) / div));

    const seenPinCoords = new Set();
    let hasPinCollision = false;

    const pins = ports.map((p) => {
        let dx;
        if (p.x <= minX + eps && Math.abs(minX - originX) < div) {
            dx = 0;
        } else if (p.x >= maxX - eps && maxX - minX > eps) {
            dx = width;
        } else {
            dx = Math.round((p.x - originX) / div);
        }

        let dy;
        if (hasInteriorTopPort && p.y <= minY + eps) {
            dy = 0;
        } else if (hasInteriorBotPort && p.y >= maxY - eps) {
            dy = height;
        } else {
            dy = Math.round((p.y - originY) / div);
        }

        const key = `${dx},${dy}`;
        if (seenPinCoords.has(key)) hasPinCollision = true;
        seenPinCoords.add(key);

        return {
            portId: p.props.portId,
            name: p.props.label || 'P',
            dx,
            dy,
            rawX: p.x,
            rawY: p.y,
        };
    });

    const result = { shift, div, scale, originX, originY, width, height, pins, hasPinCollision };
    if (cacheKey) metricsCache.set(cacheKey, result);
    return result;
}

export function getComponentWorldPins(comp, project, standardModules = null, metricsCache = null) {
    if (isFreeEndpointComp(comp)) {
        return [
            { name: 'in', dx: 0, dy: 0, wx: comp.x, wy: comp.y, role: PinRole.SIGNAL_LOAD },
            {
                name: 'out',
                dx: comp.x2 - comp.x,
                dy: comp.y2 - comp.y,
                wx: comp.x2,
                wy: comp.y2,
                role: PinRole.BASE_DRIVER,
            },
        ];
    }

    if (isPrimitive(comp.moduleId)) {
        const layout = getPrimitiveLayout(comp);
        return layout.pins.map((pin) => {
            const [rx, ry] = transformOffset(pin.dx, pin.dy, comp.rotation, comp.flipX, comp.flipY);
            return {
                ...pin,
                wx: comp.x + rx,
                wy: comp.y + ry,
            };
        });
    }

    const mod = resolveModuleDef(project, comp.moduleId, standardModules);
    if (!mod) return [];
    const metrics = getModuleMetrics(mod, project, comp.scaleShift, standardModules, null, metricsCache);
    return metrics.pins.map((pin) => {
        const [rx, ry] = transformOffset(pin.dx, pin.dy, comp.rotation, comp.flipX, comp.flipY);
        return {
            ...pin,
            wx: comp.x + rx,
            wy: comp.y + ry,
        };
    });
}

export function getComponentLocalVisualCenter(comp, project, standardModules = null, metricsCache = null) {
    if (isPrimitive(comp.moduleId)) {
        const layout = getPrimitiveLayout(comp);
        const b = layout.gridBounds || { minX: 0, minY: 0, maxX: layout.width || 0, maxY: layout.height || 0 };
        return [(b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2];
    }
    const mod = resolveModuleDef(project, comp.moduleId, standardModules);
    if (!mod) return [4, 4];
    const m = getModuleMetrics(mod, project, comp.scaleShift, standardModules, null, metricsCache);
    return [m.width / 2, m.height / 2];
}

export function computeCenteredPlaceOrigin(comp, targetX, targetY, snap, snapFn, project, standardModules = null, metricsCache = null) {
    const [cx, cy] = getComponentLocalVisualCenter(comp, project, standardModules, metricsCache);
    const [rcx, rcy] = transformOffset(cx, cy, comp.rotation, comp.flipX, comp.flipY);
    return {
        x: snapFn(targetX - rcx, snap),
        y: snapFn(targetY - rcy, snap),
    };
}

function getComponentLocalHitBox(comp, project, standardModules = null, metricsCache = null) {
    if (isPrimitive(comp.moduleId)) {
        return getPrimitiveLayout(comp).hitBox;
    }
    const mod = resolveModuleDef(project, comp.moduleId, standardModules);
    if (!mod) return { minX: 0, minY: 0, maxX: 8, maxY: 8 };
    const m = getModuleMetrics(mod, project, comp.scaleShift, standardModules, null, metricsCache);
    return { minX: -0.5, minY: -0.5, maxX: m.width + 0.5, maxY: m.height + 0.5 };
}

export function getComponentWorldBounds(comp, project, standardModules = null, metricsCache = null) {
    if (isFreeEndpointComp(comp)) {
        const len = Math.hypot(comp.x2 - comp.x, comp.y2 - comp.y);
        const pad = Math.max(0.6, Math.min(1.8, len * 0.25));
        return {
            minX: Math.min(comp.x, comp.x2) - pad,
            minY: Math.min(comp.y, comp.y2) - pad,
            maxX: Math.max(comp.x, comp.x2) + pad,
            maxY: Math.max(comp.y, comp.y2) + pad,
        };
    }

    const b = getComponentLocalHitBox(comp, project, standardModules, metricsCache);
    const corners = [
        [b.minX, b.minY], [b.maxX, b.minY],
        [b.minX, b.maxY], [b.maxX, b.maxY],
    ];
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const [cx, cy] of corners) {
        const [rx, ry] = transformOffset(cx, cy, comp.rotation, comp.flipX, comp.flipY);
        const wx = comp.x + rx;
        const wy = comp.y + ry;
        if (wx < minX) minX = wx;
        if (wy < minY) minY = wy;
        if (wx > maxX) maxX = wx;
        if (wy > maxY) maxY = wy;
    }
    return { minX, minY, maxX, maxY };
}

export function rectsIntersect(a, b) {
    return a.minX <= b.maxX && a.maxX >= b.minX && a.minY <= b.maxY && a.maxY >= b.minY;
}

export function hitTestComponent(comp, gx, gy, project, standardModules = null, metricsCache = null) {
    if (isFreeEndpointComp(comp)) {
        const len = Math.hypot(comp.x2 - comp.x, comp.y2 - comp.y);
        const hitR = Math.max(0.65, Math.min(1.5, len * 0.28));
        return pointToSegmentDist(gx, gy, comp.x, comp.y, comp.x2, comp.y2) <= hitR;
    }
    const [lx, ly] = inverseTransformOffset(gx - comp.x, gy - comp.y, comp.rotation, comp.flipX, comp.flipY);
    const box = getComponentLocalHitBox(comp, project, standardModules, metricsCache);
    return lx >= box.minX && lx <= box.maxX && ly >= box.minY && ly <= box.maxY;
}

export function pointToSegmentDist(px, py, x1, y1, x2, y2) {
    const vx = x2 - x1;
    const vy = y2 - y1;
    const lenSq = vx * vx + vy * vy;
    if (lenSq === 0) return Math.hypot(px - x1, py - y1);
    let t = ((px - x1) * vx + (py - y1) * vy) / lenSq;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (x1 + t * vx), py - (y1 + t * vy));
}

function upperBound(sortedArr, val) {
    let lo = 0;
    let hi = sortedArr.length;
    while (lo < hi) {
        const mid = (lo + hi) >>> 1;
        if (sortedArr[mid] <= val) lo = mid + 1;
        else hi = mid;
    }
    return lo;
}

/**
 * Single-pass batched orthogonal wire splitting splitting every orthogonal segment at every for every `[px, py]` in `points`, while preserving wire directions and
 * returning the original `wires` reference when nothing splits.
 */
export function splitWiresAtPoints(wires, points) {
    if (!wires || wires.length === 0 || !points || points.length === 0) {
        return wires;
    }

    const hCutsByY = new Map();
    const vCutsByX = new Map();
    for (let i = 0; i < points.length; i++) {
        const pt = points[i];
        const px = pt[0];
        const py = pt[1];
        let hArr = hCutsByY.get(py);
        if (!hArr) {
            hArr = [];
            hCutsByY.set(py, hArr);
        }
        hArr.push(px);

        let vArr = vCutsByX.get(px);
        if (!vArr) {
            vArr = [];
            vCutsByX.set(px, vArr);
        }
        vArr.push(py);
    }

    for (const arr of hCutsByY.values()) {
        if (arr.length > 1) arr.sort((a, b) => a - b);
    }
    for (const arr of vCutsByX.values()) {
        if (arr.length > 1) arr.sort((a, b) => a - b);
    }

    let changed = false;
    const out = [];

    for (let i = 0; i < wires.length; i++) {
        const w = wires[i];
        const { x1, y1, x2, y2 } = w;

        if (y1 === y2 && x1 !== x2) {
            const cuts = hCutsByY.get(y1);
            if (cuts) {
                const lo = x1 < x2 ? x1 : x2;
                const hi = x1 < x2 ? x2 : x1;
                let idx = upperBound(cuts, lo);
                if (idx < cuts.length && cuts[idx] < hi) {
                    changed = true;
                    const inner = [];
                    let last = NaN;
                    while (idx < cuts.length && cuts[idx] < hi) {
                        const c = cuts[idx++];
                        if (c !== last) {
                            inner.push(c);
                            last = c;
                        }
                    }
                    let prev = x1;
                    if (x1 < x2) {
                        for (let k = 0; k < inner.length; k++) {
                            const c = inner[k];
                            out.push({ id: nextId('w'), x1: prev, y1, x2: c, y2: y1 });
                            prev = c;
                        }
                    } else {
                        for (let k = inner.length - 1; k >= 0; k--) {
                            const c = inner[k];
                            out.push({ id: nextId('w'), x1: prev, y1, x2: c, y2: y1 });
                            prev = c;
                        }
                    }
                    out.push({ id: nextId('w'), x1: prev, y1, x2, y2: y1 });
                    continue;
                }
            }
        } else if (x1 === x2 && y1 !== y2) {
            const cuts = vCutsByX.get(x1);
            if (cuts) {
                const lo = y1 < y2 ? y1 : y2;
                const hi = y1 < y2 ? y2 : y1;
                let idx = upperBound(cuts, lo);
                if (idx < cuts.length && cuts[idx] < hi) {
                    changed = true;
                    const inner = [];
                    let last = NaN;
                    while (idx < cuts.length && cuts[idx] < hi) {
                        const c = cuts[idx++];
                        if (c !== last) {
                            inner.push(c);
                            last = c;
                        }
                    }
                    let prev = y1;
                    if (y1 < y2) {
                        for (let k = 0; k < inner.length; k++) {
                            const c = inner[k];
                            out.push({ id: nextId('w'), x1, y1: prev, x2: x1, y2: c });
                            prev = c;
                        }
                    } else {
                        for (let k = inner.length - 1; k >= 0; k--) {
                            const c = inner[k];
                            out.push({ id: nextId('w'), x1, y1: prev, x2: x1, y2: c });
                            prev = c;
                        }
                    }
                    out.push({ id: nextId('w'), x1, y1: prev, x2: x1, y2 });
                    continue;
                }
            }
        }

        out.push(w);
    }

    return changed ? out : wires;
}

export function cleanWires(wires) {
    const seen = new Set();
    const out = [];
    for (const w of wires) {
        if (w.x1 === w.x2 && w.y1 === w.y2) continue;
        const a = `${w.x1},${w.y1}`;
        const b = `${w.x2},${w.y2}`;
        const key = a < b ? `${a}|${b}` : `${b}|${a}`;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(w);
    }
    return out;
}

export function analyzeWireHygiene(moduleDef, project, standardModules = null, metricsCache = null) {
    const cache = metricsCache || new Map();
    const pinPoints = new Set();
    for (const comp of moduleDef.components) {
        for (const p of getComponentWorldPins(comp, project, standardModules, cache)) {
            pinPoints.add(`${p.wx},${p.wy}`);
        }
    }

    const hGroups = new Map();
    const vGroups = new Map();
    const ptWires = new Map();

    const addPt = (x, y, w) => {
        const k = `${x},${y}`;
        let list = ptWires.get(k);
        if (!list) {
            list = [];
            ptWires.set(k, list);
        }
        list.push(w);
    };

    for (const w of moduleDef.wires) {
        if (w.x1 === w.x2 && w.y1 === w.y2) continue;
        if (w.y1 === w.y2) {
            const a = Math.min(w.x1, w.x2);
            const b = Math.max(w.x1, w.x2);
            if (!hGroups.has(w.y1)) hGroups.set(w.y1, []);
            hGroups.get(w.y1).push([a, b]);
        } else if (w.x1 === w.x2) {
            const a = Math.min(w.y1, w.y2);
            const b = Math.max(w.y1, w.y2);
            if (!vGroups.has(w.x1)) vGroups.set(w.x1, []);
            vGroups.get(w.x1).push([a, b]);
        }
        addPt(w.x1, w.y1, w);
        addPt(w.x2, w.y2, w);
    }

    const overlaps = [];
    for (const [y, segs] of hGroups) {
        segs.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
        let curEnd = -Infinity;
        for (const [a, b] of segs) {
            if (a < curEnd) {
                overlaps.push({ x1: a, y1: y, x2: Math.min(b, curEnd), y2: y });
            }
            if (b > curEnd) curEnd = b;
        }
    }
    for (const [x, segs] of vGroups) {
        segs.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
        let curEnd = -Infinity;
        for (const [a, b] of segs) {
            if (a < curEnd) {
                overlaps.push({ x1: x, y1: a, x2: x, y2: Math.min(b, curEnd) });
            }
            if (b > curEnd) curEnd = b;
        }
    }

    const redundantSplits = [];
    for (const [key, ws] of ptWires) {
        if (ws.length !== 2 || pinPoints.has(key)) continue;
        const [w1, w2] = ws;
        const [px, py] = key.split(',').map(Number);
        const bothH = w1.y1 === w1.y2 && w2.y1 === w2.y2;
        const bothV = w1.x1 === w1.x2 && w2.x1 === w2.x2;
        if (bothH) {
            const o1 = w1.x1 === px ? w1.x2 : w1.x1;
            const o2 = w2.x1 === px ? w2.x2 : w2.x1;
            if ((o1 - px) * (o2 - px) < 0) redundantSplits.push([px, py]);
        } else if (bothV) {
            const o1 = w1.y1 === py ? w1.y2 : w1.y1;
            const o2 = w2.y1 === py ? w2.y2 : w2.y1;
            if ((o1 - py) * (o2 - py) < 0) redundantSplits.push([px, py]);
        }
    }

    return { overlaps, redundantSplits };
}

export function mergeCollinearWires(wires, components, project, standardModules = null, metricsCache = null) {
    const cache = metricsCache || new Map();
    const hGroups = new Map();
    const vGroups = new Map();
    const other = [];
    const hSplitPts = new Set();
    const vSplitPts = new Set();

    for (const comp of components) {
        for (const p of getComponentWorldPins(comp, project, standardModules, cache)) {
            const k = `${p.wx},${p.wy}`;
            hSplitPts.add(k);
            vSplitPts.add(k);
        }
    }

    for (const w of wires) {
        if (w.x1 === w.x2 && w.y1 === w.y2) continue;
        if (w.y1 === w.y2) {
            const a = Math.min(w.x1, w.x2);
            const b = Math.max(w.x1, w.x2);
            if (!hGroups.has(w.y1)) hGroups.set(w.y1, []);
            hGroups.get(w.y1).push([a, b]);
            vSplitPts.add(`${a},${w.y1}`);
            vSplitPts.add(`${b},${w.y1}`);
        } else if (w.x1 === w.x2) {
            const a = Math.min(w.y1, w.y2);
            const b = Math.max(w.y1, w.y2);
            if (!vGroups.has(w.x1)) vGroups.set(w.x1, []);
            vGroups.get(w.x1).push([a, b]);
            hSplitPts.add(`${w.x1},${a}`);
            hSplitPts.add(`${w.x1},${b}`);
        } else {
            other.push(w);
            hSplitPts.add(`${w.x1},${w.y1}`);
            hSplitPts.add(`${w.x2},${w.y2}`);
            vSplitPts.add(`${w.x1},${w.y1}`);
            vSplitPts.add(`${w.x2},${w.y2}`);
        }
    }

    const result = [...other];

    const hCutsByY = new Map();
    for (const k of hSplitPts) {
        const [x, y] = k.split(',').map(Number);
        if (!hCutsByY.has(y)) hCutsByY.set(y, []);
        hCutsByY.get(y).push(x);
    }
    for (const arr of hCutsByY.values()) arr.sort((a, b) => a - b);

    const vCutsByX = new Map();
    for (const k of vSplitPts) {
        const [x, y] = k.split(',').map(Number);
        if (!vCutsByX.has(x)) vCutsByX.set(x, []);
        vCutsByX.get(x).push(y);
    }
    for (const arr of vCutsByX.values()) arr.sort((a, b) => a - b);

    for (const [y, segs] of hGroups) {
        segs.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
        const merged = [];
        for (const [a, b] of segs) {
            if (merged.length > 0 && a <= merged[merged.length - 1][1]) {
                merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], b);
            } else {
                merged.push([a, b]);
            }
        }
        const cuts = hCutsByY.get(y) || [];
        for (const [a, b] of merged) {
            const pts = [a];
            for (let idx = upperBound(cuts, a); idx < cuts.length && cuts[idx] < b; idx++) {
                const c = cuts[idx];
                if (pts[pts.length - 1] !== c) pts.push(c);
            }
            pts.push(b);
            for (let i = 0; i < pts.length - 1; i++) {
                result.push({ id: nextId('w'), x1: pts[i], y1: y, x2: pts[i + 1], y2: y });
            }
        }
    }

    for (const [x, segs] of vGroups) {
        segs.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
        const merged = [];
        for (const [a, b] of segs) {
            if (merged.length > 0 && a <= merged[merged.length - 1][1]) {
                merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], b);
            } else {
                merged.push([a, b]);
            }
        }
        const cuts = vCutsByX.get(x) || [];
        for (const [a, b] of merged) {
            const pts = [a];
            for (let idx = upperBound(cuts, a); idx < cuts.length && cuts[idx] < b; idx++) {
                const c = cuts[idx];
                if (pts[pts.length - 1] !== c) pts.push(c);
            }
            pts.push(b);
            for (let i = 0; i < pts.length - 1; i++) {
                result.push({ id: nextId('w'), x1: x, y1: pts[i], x2: x, y2: pts[i + 1] });
            }
        }
    }

    return result;
}

export function computeJunctionDots(moduleDef, project, standardModules = null, metricsCache = null) {
    const cache = metricsCache || new Map();
    const counts = new Map();
    const bump = (x, y) => {
        const k = `${x},${y}`;
        counts.set(k, (counts.get(k) || 0) + 1);
    };

    for (const w of moduleDef.wires) {
        bump(w.x1, w.y1);
        bump(w.x2, w.y2);
    }

    for (const comp of moduleDef.components) {
        const pins = getComponentWorldPins(comp, project, standardModules, cache);
        for (const p of pins) bump(p.wx, p.wy);
    }

    const dots = [];
    for (const [k, count] of counts) {
        if (count >= 3) {
            const [x, y] = k.split(',').map(Number);
            dots.push([x, y]);
        }
    }
    return dots;
}
