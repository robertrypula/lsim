import { PRIMITIVES, isPrimitive, nextId } from './model.js';

export function rotateOffset(dx, dy, rotation) {
    switch (rotation & 3) {
        case 1: return [-dy, dx];  // 90 deg CW
        case 2: return [-dx, -dy]; // 180 deg
        case 3: return [dy, -dx];  // 270 deg CW
        default: return [dx, dy];
    }
}

export function inverseRotateOffset(dx, dy, rotation) {
    switch (rotation & 3) {
        case 1: return [dy, -dx];
        case 2: return [-dx, -dy];
        case 3: return [-dy, dx];
        default: return [dx, dy];
    }
}

/**
 * Checks whether placing `candidateModuleId` inside `targetModuleId` would create
 * a circular module hierarchy.
 */
export function wouldCreateCycle(project, targetModuleId, candidateModuleId) {
    if (targetModuleId === candidateModuleId) return true;
    const visited = new Set();
    const stack = [candidateModuleId];

    while (stack.length > 0) {
        const cur = stack.pop();
        if (cur === targetModuleId) return true;
        if (visited.has(cur)) continue;
        visited.add(cur);

        const mod = project.modules[cur];
        if (!mod) continue;
        for (const comp of mod.components) {
            if (!isPrimitive(comp.moduleId)) {
                stack.push(comp.moduleId);
            }
        }
    }
    return false;
}

/**
 * Computes a user module's bounding box and power-of-2 scaled pins directly from its internals.
 *
 * - Default scaleShift = 0 -> 1:1 with internals.
 * - scaleShift = 1, 2, 3 -> 1/2x, 1/4x, 1/8x.
 * - Origin is floored to a multiple of `div = 1 << scaleShift` so pins placed on
 *   major grid intersections stay cleanly aligned without half-grid drift.
 */
export function getModuleMetrics(moduleDef, project, scaleShiftOverride, _visiting = new Set()) {
    const shift = Math.max(0, Math.min(3, scaleShiftOverride ?? moduleDef.defaultScaleShift ?? 0));
    const div = 1 << shift;

    if (_visiting.has(moduleDef.id)) {
        return {
            shift, div, originX: 0, originY: 0, width: 4, height: 4,
            pins: [], hasPinCollision: false,
        };
    }
    _visiting.add(moduleDef.id);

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
            include(w.x1, w.y1 - 0.35);
            include(w.x2, w.y2 + 0.35);
        } else if (w.x1 === w.x2) {
            include(w.x1 - 0.35, w.y1);
            include(w.x2 + 0.35, w.y2);
        }
    }

    const ports = [];
    for (const comp of moduleDef.components) {
        if (isPrimitive(comp.moduleId)) {
            const prim = PRIMITIVES[comp.moduleId];
            const b = prim.gridBounds;
            const corners = [
                [b.minX, b.minY], [b.maxX, b.minY],
                [b.minX, b.maxY], [b.maxX, b.maxY],
            ];
            for (const [cx, cy] of corners) {
                const [rx, ry] = rotateOffset(cx, cy, comp.rotation);
                include(comp.x + rx, comp.y + ry);
            }
            if (prim.isPort) {
                ports.push(comp);
            }
        } else {
            const childMod = project.modules[comp.moduleId];
            if (childMod) {
                const cm = getModuleMetrics(childMod, project, comp.scaleShift, _visiting);
                const corners = [
                    [0, 0], [cm.width, 0],
                    [0, cm.height], [cm.width, cm.height],
                ];
                for (const [cx, cy] of corners) {
                    const [rx, ry] = rotateOffset(cx, cy, comp.rotation);
                    include(comp.x + rx, comp.y + ry);
                }
            }
        }
    }

    _visiting.delete(moduleDef.id);

    if (!Number.isFinite(minX)) {
        minX = 0; minY = 0; maxX = 4; maxY = 4;
    }

    // Add breathing room on top/bottom when no PORT sits flush on that edge
    const hasTopPort = ports.some((p) => p.y <= minY + 0.01);
    const hasBottomPort = ports.some((p) => p.y >= maxY - 0.01);
    const padMinY = hasTopPort ? minY : minY - 0.4;
    const padMaxY = hasBottomPort ? maxY : maxY + 0.4;

    const originX = Math.floor(minX / div) * div;
    const originY = Math.floor(padMinY / div) * div;
    const width = Math.max(2, Math.ceil((maxX - originX) / div));
    const height = Math.max(2, Math.ceil((padMaxY - originY) / div));

    const seenPinCoords = new Set();
    let hasPinCollision = false;

    const pins = ports.map((p) => {
        const dx = Math.round((p.x - originX) / div);
        const dy = Math.round((p.y - originY) / div);
        const key = `${dx},${dy}`;
        if (seenPinCoords.has(key)) hasPinCollision = true;
        seenPinCoords.add(key);

        return {
            portId: p.props.portId,
            name: p.props.label || 'P',
            dir: p.props.dir || 'inout',
            dx,
            dy,
            rawX: p.x,
            rawY: p.y,
        };
    });

    return { shift, div, originX, originY, width, height, pins, hasPinCollision };
}

export function getComponentWorldPins(comp, project) {
    if (isPrimitive(comp.moduleId)) {
        const prim = PRIMITIVES[comp.moduleId];
        return prim.pins.map((pin) => {
            const [rx, ry] = rotateOffset(pin.dx, pin.dy, comp.rotation);
            return {
                ...pin,
                wx: comp.x + rx,
                wy: comp.y + ry,
            };
        });
    }

    const mod = project.modules[comp.moduleId];
    if (!mod) return [];
    const metrics = getModuleMetrics(mod, project, comp.scaleShift);
    return metrics.pins.map((pin) => {
        const [rx, ry] = rotateOffset(pin.dx, pin.dy, comp.rotation);
        return {
            ...pin,
            wx: comp.x + rx,
            wy: comp.y + ry,
        };
    });
}

export function getComponentLocalHitBox(comp, project) {
    if (isPrimitive(comp.moduleId)) {
        return PRIMITIVES[comp.moduleId].hitBox;
    }
    const mod = project.modules[comp.moduleId];
    if (!mod) return { minX: 0, minY: 0, maxX: 2, maxY: 2 };
    const m = getModuleMetrics(mod, project, comp.scaleShift);
    return { minX: -0.2, minY: -0.2, maxX: m.width + 0.2, maxY: m.height + 0.2 };
}

export function hitTestComponent(comp, gx, gy, project) {
    const [lx, ly] = inverseRotateOffset(gx - comp.x, gy - comp.y, comp.rotation);
    const box = getComponentLocalHitBox(comp, project);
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

export function splitWiresAtPoint(wires, px, py) {
    let changed = false;
    const out = [];

    for (const w of wires) {
        const onH =
            w.y1 === w.y2 && py === w.y1 &&
            px > Math.min(w.x1, w.x2) && px < Math.max(w.x1, w.x2);
        const onV =
            w.x1 === w.x2 && px === w.x1 &&
            py > Math.min(w.y1, w.y2) && py < Math.max(w.y1, w.y2);

        if (onH || onV) {
            changed = true;
            out.push(
                { id: nextId('w'), x1: w.x1, y1: w.y1, x2: px, y2: py },
                { id: nextId('w'), x1: px, y1: py, x2: w.x2, y2: w.y2 }
            );
        } else {
            out.push(w);
        }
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

export function computeJunctionDots(moduleDef, project) {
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
        const pins = getComponentWorldPins(comp, project);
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
