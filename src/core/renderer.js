import { isPrimitive, getPrimitiveLayout, getDisplayColor } from './model.js';
import { resolveModuleDef, getModuleMetrics, getComponentWorldPins, getComponentWorldBounds, isFreeEndpointComp, transformOffset, inverseTransformOffset, buildBusWireSegments, formatScaleMultiplier } from './geometry.js';
import { formatWord, clampDataBits } from './memory-format.js';
import { STANDARD_MODULES } from '../library/index.js';
import { EMULATORS } from '../emulators/index.js';

const COLOR_HIGH = '#22c55e';
const COLOR_LOW = '#475569';
const COLOR_ERROR = '#ef4444';
const COLOR_ACCENT = '#38bdf8';
const COLOR_WARN = '#f59e0b';
const COLOR_STROKE = '#94a3b8';
const MAX_SAFE_XRAY_DEPTH = 64;

export function renderCanvas(ctx, width, height, state) {
    const {
        project,
        activeModuleId,
        compilation,
        camera,
        selection,
        tool,
        wireDraft,
        diodeDraft,
        marquee,
        ghost,
        showInternals,
        xrayMaxDepth = 0,
        xrayAutoLod = true,
        showModuleLabels = true,
        moduleLabelPos = 'auto',
        moduleLabelPlacement = 'inside',
        moduleLabelSize = 1.5,
        showCompLabels = true,
        compLabelSide = 'top',
        compLabelSize = 1.5,
        showModuleBg = true,
        showSwitchInternals = false,
        showInputBg = true,
        showScaleTags = true,
        transistorFx = 'pulse',
        transistorTracker = null,
        nowMs = 0,
        pressedButtons,
        standalonePortStates,
        clockAnim = null,
        gridSnap = 2,
        snapPreview = null,
    } = state;

    const moduleDef = resolveModuleDef(project, activeModuleId, STANDARD_MODULES);
    if (!moduleDef) return;

    ctx.save();
    ctx.fillStyle = '#0b1120';
    ctx.fillRect(0, 0, width, height);

    const gridPx = camera.gridSize * camera.zoom;
    ctx.translate(camera.offsetX, camera.offsetY);

    drawGrid(ctx, width, height, camera, gridSnap);
    ctx.scale(camera.zoom, camera.zoom);

    const metricsCache = new Map();
    const rootViewRect = {
        minX: -camera.offsetX / gridPx,
        minY: -camera.offsetY / gridPx,
        maxX: (width - camera.offsetX) / gridPx,
        maxY: (height - camera.offsetY) / gridPx,
    };

    const rootView = compilation.instanceViews.get('root');
    drawSchematicContent(ctx, {
        moduleDef,
        project,
        compilation,
        view: rootView,
        instancePath: 'root',
        gridSize: camera.gridSize,
        effectiveGridPx: gridPx,
        viewRect: rootViewRect,
        metricsCache,
        visitingModIds: new Set([moduleDef.id]),
        selection,
        showInternals,
        xrayMaxDepth,
        xrayAutoLod,
        showModuleLabels,
        moduleLabelPos,
        moduleLabelPlacement,
        moduleLabelSize,
        showCompLabels,
        compLabelSide,
        compLabelSize,
        showModuleBg,
        showSwitchInternals,
        showInputBg,
        showScaleTags,
        transistorFx,
        transistorTracker,
        nowMs,
        pressedButtons,
        clockAnim,
        isRoot: true,
        isSubmoduleStandalone: activeModuleId !== project.rootModuleId,
        standalonePortStates,
        depth: 0,
    });

    if (compilation?.wireHygiene) {
        drawWireHygiene(ctx, compilation.wireHygiene, camera.gridSize);
    }

    if (wireDraft) {
        drawWireDraft(ctx, wireDraft, camera.gridSize);
    }

    if (diodeDraft) {
        drawDiodeDraft(ctx, diodeDraft, camera.gridSize);
    }

    if (snapPreview) {
        const gs = camera.gridSize;
        const sx = snapPreview.x * gs;
        const sy = snapPreview.y * gs;
        const r = Math.max(3.6, 5.2 / camera.zoom);
        ctx.save();
        ctx.strokeStyle = COLOR_ACCENT;
        ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
        ctx.lineWidth = 1.6 / camera.zoom;
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
    }

    if (marquee) {
        const gs = camera.gridSize;
        const x = Math.min(marquee.x1, marquee.x2) * gs;
        const y = Math.min(marquee.y1, marquee.y2) * gs;
        const w = Math.abs(marquee.x2 - marquee.x1) * gs;
        const h = Math.abs(marquee.y2 - marquee.y1) * gs;
        ctx.save();
        ctx.fillStyle = 'rgba(56, 189, 248, 0.12)';
        ctx.strokeStyle = COLOR_ACCENT;
        ctx.lineWidth = 1.4 / camera.zoom;
        ctx.setLineDash([5 / camera.zoom, 3 / camera.zoom]);
        ctx.fillRect(x, y, w, h);
        ctx.strokeRect(x, y, w, h);
        ctx.restore();
    }

    const isDraggingDiode = !!(diodeDraft && (diodeDraft.x1 !== diodeDraft.x2 || diodeDraft.y1 !== diodeDraft.y2));
    if (tool === 'place' && ghost && !isDraggingDiode) {
        ctx.save();
        ctx.globalAlpha = 0.65;
        drawComponent(ctx, ghost, {
            project,
            compilation,
            view: null,
            instancePath: 'ghost',
            gridSize: camera.gridSize,
            effectiveGridPx: gridPx,
            isSelected: false,
            viewRect: null,
            metricsCache,
            visitingModIds: null,
            showInternals: false,
            xrayMaxDepth: 0,
            xrayAutoLod,
            showModuleLabels,
            moduleLabelPos,
            moduleLabelPlacement,
            moduleLabelSize,
            showCompLabels,
            compLabelSide,
            compLabelSize,
            showModuleBg,
            showSwitchInternals,
            showInputBg,
            showScaleTags,
            transistorFx: 'off',
            transistorTracker: null,
            nowMs,
            pressedButtons,
            clockAnim: null,
            isRoot: true,
            isSubmoduleStandalone: false,
            standalonePortStates,
            depth: 0,
        });
        ctx.restore();
    }

    ctx.restore();
}

function drawGrid(ctx, width, height, camera, gridSnap = 2) {
    const step = camera.gridSize * camera.zoom;
    if (step < 2) return;

    const startGx = Math.floor(-camera.offsetX / step) - 1;
    const endGx = Math.ceil((width - camera.offsetX) / step) + 1;
    const startGy = Math.floor(-camera.offsetY / step) - 1;
    const endGy = Math.ceil((height - camera.offsetY) / step) + 1;

    const lineStyle = (g) => {
        if (g === 0) return 'rgba(56, 189, 248, 0.24)';
        if (g % 16 === 0) return 'rgba(148, 163, 184, 0.18)';
        if (g % 8 === 0) return 'rgba(148, 163, 184, 0.11)';
        if (g % 4 === 0 && step >= 4) return 'rgba(148, 163, 184, 0.065)';
        if (g % 2 === 0 && step >= 7) return 'rgba(148, 163, 184, 0.038)';
        if (step >= 12) return 'rgba(148, 163, 184, 0.025)';
        return null;
    };

    ctx.lineWidth = 1;
    for (let gx = startGx; gx <= endGx; gx++) {
        const stroke = lineStyle(gx);
        if (!stroke) continue;
        const x = gx * step;
        ctx.strokeStyle = stroke;
        ctx.beginPath();
        ctx.moveTo(x, -camera.offsetY);
        ctx.lineTo(x, height - camera.offsetY);
        ctx.stroke();
    }

    for (let gy = startGy; gy <= endGy; gy++) {
        const stroke = lineStyle(gy);
        if (!stroke) continue;
        const y = gy * step;
        ctx.strokeStyle = stroke;
        ctx.beginPath();
        ctx.moveTo(-camera.offsetX, y);
        ctx.lineTo(width - camera.offsetX, y);
        ctx.stroke();
    }

    // Subtle dots highlighting the active Grid Snap interval
    const snap = Math.max(1, gridSnap | 0);
    const snapPx = snap * step;
    if (snapPx >= 12) {
        const sGx = Math.floor(startGx / snap) * snap;
        const sGy = Math.floor(startGy / snap) * snap;
        ctx.fillStyle = snapPx >= 22 ? 'rgba(148, 163, 184, 0.28)' : 'rgba(148, 163, 184, 0.18)';
        const dotSize = snapPx >= 24 ? 2 : 1.5;
        const half = dotSize / 2;
        for (let gx = sGx; gx <= endGx; gx += snap) {
            const x = gx * step - half;
            for (let gy = sGy; gy <= endGy; gy += snap) {
                ctx.fillRect(x, gy * step - half, dotSize, dotSize);
            }
        }
    }
}

function drawWireHygiene(ctx, hygiene, gs) {
    if (hygiene.overlaps.length > 0) {
        ctx.save();
        ctx.strokeStyle = COLOR_WARN;
        ctx.lineWidth = 4.2;
        ctx.globalAlpha = 0.72;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        for (const o of hygiene.overlaps) {
            ctx.moveTo(o.x1 * gs, o.y1 * gs);
            ctx.lineTo(o.x2 * gs, o.y2 * gs);
        }
        ctx.stroke();
        ctx.restore();
    }

    if (hygiene.redundantSplits.length > 0) {
        ctx.save();
        ctx.strokeStyle = COLOR_WARN;
        ctx.lineWidth = 1.5;
        for (const [sx, sy] of hygiene.redundantSplits) {
            ctx.beginPath();
            ctx.arc(sx * gs, sy * gs, 4.2, 0, Math.PI * 2);
            ctx.stroke();
        }
        ctx.restore();
    }
}

function drawMinimalPullUp(ctx, x, y, u, pinColor) {
    ctx.strokeStyle = pinColor;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y - u * 0.2);
    ctx.stroke();

    const rw = u * 0.22;
    const rh = u * 0.42;
    const rTop = y - u * 0.2 - rh;
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = COLOR_STROKE;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.rect(x - rw / 2, rTop, rw, rh);
    ctx.fill();
    ctx.stroke();

    const cRadius = u * 0.16;
    const cY = rTop - u * 0.13 - cRadius;
    ctx.strokeStyle = COLOR_HIGH;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(x, rTop);
    ctx.lineTo(x, cY + cRadius);
    ctx.stroke();

    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(x, cY, cRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const plus = cRadius * 0.55;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(x - plus, cY);
    ctx.lineTo(x + plus, cY);
    ctx.moveTo(x, cY - plus);
    ctx.lineTo(x, cY + plus);
    ctx.stroke();
}

/**
 * Bidirectional horizontal pull-up: (+) near `vccX` -> IEC resistor -> lead to `nodeX`.
 * Works left-to-right (`nodeX > vccX`) and right-to-left (`nodeX < vccX`) with clean ~2.1:1 proportions.
 */
function drawMinimalPullUpHoriz(ctx, vccX, nodeX, y, maxH, pinColor) {
    const span = Math.abs(nodeX - vccX);
    if (span < 6) return;
    const dir = nodeX >= vccX ? 1 : -1;

    const rH = Math.max(2.6, Math.min(maxH * 0.58, span * 0.28));
    const cR = Math.max(1.8, Math.min(rH * 0.64, maxH * 0.36, span * 0.16));
    const gap1 = Math.max(1.6, rH * 0.34);
    const gap2 = Math.max(1.8, rH * 0.42);
    const availForR = Math.max(3.4, span - cR * 2 - gap1 - gap2);
    const rW = Math.min(availForR, rH * 2.25);

    const totalLen = cR * 2 + gap1 + rW + gap2;
    const startShift = Math.max(0, (span - totalLen) * 0.38);

    const cX = vccX + dir * (startShift + cR);
    const rStart = cX + dir * (cR + gap1);
    const rEnd = rStart + dir * rW;
    const strokeW = Math.max(1.1, Math.min(1.6, rH * 0.2));

    // (+) circle
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = COLOR_HIGH;
    ctx.lineWidth = strokeW;
    ctx.beginPath();
    ctx.arc(cX, y, cR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const plus = cR * 0.55;
    ctx.lineWidth = Math.max(1.0, strokeW * 0.85);
    ctx.beginPath();
    ctx.moveTo(cX - plus, y);
    ctx.lineTo(cX + plus, y);
    ctx.moveTo(cX, y - plus);
    ctx.lineTo(cX, y + plus);
    ctx.stroke();

    // High-side lead into resistor
    ctx.strokeStyle = COLOR_HIGH;
    ctx.lineWidth = strokeW;
    ctx.beginPath();
    ctx.moveTo(cX + dir * cR, y);
    ctx.lineTo(rStart, y);
    ctx.stroke();

    // Horizontal European rectangular resistor
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = COLOR_STROKE;
    ctx.lineWidth = strokeW;
    ctx.beginPath();
    ctx.rect(Math.min(rStart, rEnd), y - rH / 2, Math.abs(rEnd - rStart), rH);
    ctx.fill();
    ctx.stroke();

    // Output-side lead from resistor to nodeX
    ctx.strokeStyle = pinColor;
    ctx.lineWidth = Math.max(1.2, strokeW * 1.08);
    ctx.beginPath();
    ctx.moveTo(rEnd, y);
    ctx.lineTo(nodeX, y);
    ctx.stroke();
}

function drawMinimalGnd(ctx, x, y, u) {
    ctx.strokeStyle = COLOR_LOW;
    ctx.lineWidth = Math.max(1.2, Math.min(1.8, u * 0.055));
    ctx.beginPath();
    ctx.moveTo(x - u * 0.24, y);
    ctx.lineTo(x + u * 0.24, y);
    ctx.moveTo(x - u * 0.15, y + u * 0.13);
    ctx.lineTo(x + u * 0.15, y + u * 0.13);
    ctx.moveTo(x - u * 0.06, y + u * 0.26);
    ctx.lineTo(x + u * 0.06, y + u * 0.26);
    ctx.stroke();
}

/**
 * 90-degree rotated GND symbol pointing to the right (used on compact-height inverters).
 */
function drawMinimalGndRight(ctx, x, y, u) {
    ctx.strokeStyle = COLOR_LOW;
    ctx.lineWidth = Math.max(1.2, Math.min(1.8, u * 0.055));
    ctx.beginPath();
    ctx.moveTo(x, y - u * 0.24);
    ctx.lineTo(x, y + u * 0.24);
    ctx.moveTo(x + u * 0.13, y - u * 0.15);
    ctx.lineTo(x + u * 0.13, y + u * 0.15);
    ctx.moveTo(x + u * 0.26, y - u * 0.06);
    ctx.lineTo(x + u * 0.26, y + u * 0.06);
    ctx.stroke();
}

function getNetColor(wid, compilation) {
    if (wid === undefined || wid < 0 || !compilation) return COLOR_LOW;
    if (compilation.errorWires?.has(wid)) return COLOR_ERROR;
    return compilation.engine?.wireState?.[wid] === 1 ? COLOR_HIGH : COLOR_LOW;
}

function getPointNetInfo(view, compilation, gx, gy) {
    if (!view || !compilation?.engine?.wireState) {
        return { wid: -1, val: 0, isError: false, isFloating: true, color: COLOR_LOW };
    }
    const wid = view.pointToEngineId.get(`${gx},${gy}`);
    if (wid === undefined || wid < 0) {
        return { wid: -1, val: 0, isError: false, isFloating: true, color: COLOR_LOW };
    }
    const isError = !!compilation.errorWires?.has(wid);
    const isFloating = !!compilation.floatingWires?.has(wid);
    const val = compilation.engine.wireState[wid];
    const color = isError ? COLOR_ERROR : val === 1 ? COLOR_HIGH : COLOR_LOW;
    return { wid, val, isError, isFloating, color };
}

function computeChildViewRect(parentRect, comp, metrics) {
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

function drawSchematicContent(ctx, opts) {
    const {
        moduleDef,
        project,
        compilation,
        view,
        instancePath,
        gridSize,
        effectiveGridPx,
        viewRect = null,
        metricsCache = null,
        visitingModIds = null,
        selection,
        showInternals,
        xrayMaxDepth = 0,
        xrayAutoLod = true,
        showModuleLabels,
        moduleLabelPos,
        moduleLabelPlacement,
        moduleLabelSize,
        showCompLabels,
        compLabelSide,
        compLabelSize,
        showModuleBg,
        showSwitchInternals,
        showInputBg,
        showScaleTags,
        transistorFx,
        transistorTracker,
        nowMs,
        pressedButtons,
        clockAnim,
        isRoot,
        isSubmoduleStandalone,
        standalonePortStates,
        depth,
    } = opts;

    const wirePad = Math.max(1.5, 8 / Math.max(0.25, effectiveGridPx));
    const wMinX = viewRect ? viewRect.minX - wirePad : -Infinity;
    const wMinY = viewRect ? viewRect.minY - wirePad : -Infinity;
    const wMaxX = viewRect ? viewRect.maxX + wirePad : Infinity;
    const wMaxY = viewRect ? viewRect.maxY + wirePad : Infinity;

    // Frustum-culled & color-batched wire rendering (at most 4 strokes per schematic level)
    const lowWires = [];
    const highWires = [];
    const errWires = [];
    const selWires = [];
    const selEndpoints = [];

    const wireState = compilation?.engine?.wireState;
    const errorWires = compilation?.errorWires;
    const wireToEngineId = view?.wireToEngineId;

    for (let i = 0; i < moduleDef.wires.length; i++) {
        const w = moduleDef.wires[i];
        if (viewRect) {
            const xMin = w.x1 < w.x2 ? w.x1 : w.x2;
            const xMax = w.x1 > w.x2 ? w.x1 : w.x2;
            const yMin = w.y1 < w.y2 ? w.y1 : w.y2;
            const yMax = w.y1 > w.y2 ? w.y1 : w.y2;
            if (xMax < wMinX || xMin > wMaxX || yMax < wMinY || yMin > wMaxY) continue;
        }

        const isSel = isRoot && !!selection?.wires?.has(w.id);
        const end1Sel = isRoot && !!selection?.wireEnds?.has(`${w.id}:1`);
        const end2Sel = isRoot && !!selection?.wireEnds?.has(`${w.id}:2`);
        if (isSel || end1Sel) selEndpoints.push(w.x1, w.y1);
        if (isSel || end2Sel) selEndpoints.push(w.x2, w.y2);

        if (isSel) {
            selWires.push(w);
            continue;
        }

        const wid = wireToEngineId?.get(w.id);
        if (wid !== undefined && errorWires?.has(wid)) {
            errWires.push(w);
        } else if (wid !== undefined && wid >= 0 && wireState?.[wid] === 1) {
            highWires.push(w);
        } else {
            lowWires.push(w);
        }
    }

    ctx.lineCap = 'round';
    const strokeWireBatch = (list, color, lineWidth) => {
        if (list.length === 0) return;
        ctx.strokeStyle = color;
        ctx.lineWidth = lineWidth;
        ctx.beginPath();
        for (let i = 0; i < list.length; i++) {
            const w = list[i];
            ctx.moveTo(w.x1 * gridSize, w.y1 * gridSize);
            ctx.lineTo(w.x2 * gridSize, w.y2 * gridSize);
        }
        ctx.stroke();
    };

    strokeWireBatch(lowWires, COLOR_LOW, 1.8);
    strokeWireBatch(highWires, COLOR_HIGH, 1.8);
    strokeWireBatch(errWires, COLOR_ERROR, 2.4);
    strokeWireBatch(selWires, COLOR_ACCENT, 2.8);

    if (selEndpoints.length > 0) {
        ctx.fillStyle = COLOR_ACCENT;
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.2;
        for (let i = 0; i < selEndpoints.length; i += 2) {
            ctx.beginPath();
            ctx.arc(selEndpoints[i] * gridSize, selEndpoints[i + 1] * gridSize, 3.6, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
        }
    }

    // Generous component frustum margin so outside labels, hotkey badges, and LED halos never clip at screen edges
    const maxLblUnits = Math.max(moduleLabelSize || 1.5, compLabelSize || 1.5);
    const compPad = Math.max(6, maxLblUnits * 10, 48 / Math.max(0.5, effectiveGridPx));
    const cMinX = viewRect ? viewRect.minX - compPad : -Infinity;
    const cMinY = viewRect ? viewRect.minY - compPad : -Infinity;
    const cMaxX = viewRect ? viewRect.maxX + compPad : Infinity;
    const cMaxY = viewRect ? viewRect.maxY + compPad : Infinity;

    for (let i = 0; i < moduleDef.components.length; i++) {
        const comp = moduleDef.components[i];
        if (!isRoot && comp.moduleId === 'PORT') continue;

        if (viewRect) {
            const b = getComponentWorldBounds(comp, project, STANDARD_MODULES, metricsCache);
            if (b.maxX < cMinX || b.minX > cMaxX || b.maxY < cMinY || b.minY > cMaxY) continue;
        }

        const isSel = isRoot && !!selection?.components?.has(comp.id);
        drawComponent(ctx, comp, {
            project,
            compilation,
            view,
            instancePath,
            gridSize,
            effectiveGridPx,
            viewRect,
            metricsCache,
            visitingModIds,
            isSelected: isSel,
            showInternals,
            xrayMaxDepth,
            xrayAutoLod,
            showModuleLabels,
            moduleLabelPos,
            moduleLabelPlacement,
            moduleLabelSize,
            showCompLabels,
            compLabelSide,
            compLabelSize,
            showModuleBg,
            showSwitchInternals,
            showInputBg,
            showScaleTags,
            transistorFx,
            transistorTracker,
            nowMs,
            pressedButtons,
            clockAnim,
            isRoot,
            isSubmoduleStandalone,
            standalonePortStates,
            depth,
        });
    }

    // Endpoint handles for selected DIODEs & selected diode endpoints (drag to angle freely)
    if (isRoot && selection) {
        for (const comp of moduleDef.components) {
            if (comp.moduleId !== 'DIODE') continue;
            const isSelComp = !!selection.components?.has(comp.id);
            const end0Sel = !!selection.compEnds?.has(`${comp.id}:0`);
            const end1Sel = !!selection.compEnds?.has(`${comp.id}:1`);
            if (!isSelComp && !end0Sel && !end1Sel) continue;

            const pins = getComponentWorldPins(comp, project, STANDARD_MODULES);
            if (pins.length < 2) continue;

            if (isSelComp || end0Sel) {
                ctx.fillStyle = COLOR_ACCENT;
                ctx.strokeStyle = '#0f172a';
                ctx.lineWidth = 1.2;
                ctx.beginPath();
                ctx.arc(pins[0].wx * gridSize, pins[0].wy * gridSize, 3.8, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();
            }
            if (isSelComp || end1Sel) {
                ctx.fillStyle = COLOR_ACCENT;
                ctx.strokeStyle = '#0f172a';
                ctx.lineWidth = 1.2;
                ctx.beginPath();
                ctx.arc(pins[1].wx * gridSize, pins[1].wy * gridSize, 3.8, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();
            }
        }
    }

    // Screen-space LOD & frustum culling for junction dots (skip sub-pixel dots)
    if (view?.junctionDots && (!xrayAutoLod || effectiveGridPx >= 2.5)) {
        for (let i = 0; i < view.junctionDots.length; i++) {
            const [jx, jy] = view.junctionDots[i];
            if (viewRect && (jx < wMinX || jx > wMaxX || jy < wMinY || jy > wMaxY)) continue;
            const info = getPointNetInfo(view, compilation, jx, jy);
            ctx.fillStyle = info.isError ? COLOR_ERROR : info.val === 1 ? COLOR_HIGH : COLOR_STROKE;
            ctx.beginPath();
            ctx.arc(jx * gridSize, jy * gridSize, 2.6, 0, Math.PI * 2);
            ctx.fill();
        }
    }
}

function drawComponent(ctx, comp, opts) {
    const {
        project,
        compilation,
        view,
        instancePath,
        gridSize,
        effectiveGridPx,
        viewRect,
        metricsCache,
        visitingModIds,
        isSelected,
        showInternals,
        xrayMaxDepth,
        xrayAutoLod,
        showModuleLabels,
        moduleLabelPos,
        moduleLabelPlacement,
        moduleLabelSize,
        showCompLabels,
        compLabelSide,
        compLabelSize,
        showModuleBg,
        showSwitchInternals,
        showInputBg,
        showScaleTags,
        transistorFx,
        transistorTracker,
        nowMs,
        pressedButtons,
        clockAnim,
        isRoot,
        isSubmoduleStandalone,
        standalonePortStates,
        depth,
    } = opts;

    if (isPrimitive(comp.moduleId)) {
        drawPrimitive(ctx, comp, {
            compilation,
            view,
            gridSize,
            effectiveGridPx,
            xrayAutoLod,
            isSelected,
            instancePath,
            showCompLabels,
            compLabelSide,
            compLabelSize,
            showModuleBg,
            showSwitchInternals,
            showInputBg,
            transistorFx,
            transistorTracker,
            nowMs,
            pressedButtons,
            clockAnim,
            isSubmoduleStandalone,
            standalonePortStates,
        });
    } else {
        drawModuleInstance(ctx, comp, {
            project,
            compilation,
            view,
            instancePath,
            gridSize,
            effectiveGridPx,
            viewRect,
            metricsCache,
            visitingModIds,
            isSelected,
            showInternals,
            xrayMaxDepth,
            xrayAutoLod,
            showModuleLabels,
            moduleLabelPos,
            moduleLabelPlacement,
            moduleLabelSize,
            showCompLabels,
            compLabelSide,
            compLabelSize,
            showModuleBg,
            showSwitchInternals,
            showInputBg,
            showScaleTags,
            transistorFx,
            transistorTracker,
            nowMs,
            pressedButtons,
            clockAnim,
            isRoot,
            depth,
        });
    }
}

/**
 * Draws an aspect-ratio-preserved 7-segment digit centered inside `(x, y, maxW, maxH)`.
 */
function drawSevenSegmentGlyph(ctx, x, y, maxW, maxH, segVals, onColor = COLOR_HIGH) {
    if (maxW < 8 || maxH < 12) return;
    const ASPECT = 0.56; // Classic 7-segment width / height ratio
    let w = maxW;
    let h = w / ASPECT;
    if (h > maxH) {
        h = maxH;
        w = h * ASPECT;
    }
    const gx = x + (maxW - w) / 2;
    const gy = y + (maxH - h) / 2;

    const t = Math.max(2.4, Math.min(w * 0.17, h * 0.095));
    const pad = t * 0.55;
    const x0 = gx + pad;
    const x1 = gx + w - pad;
    const y0 = gy + pad;
    const ym = gy + h / 2;
    const y1 = gy + h - pad;
    const g = t * 0.34;

    const drawH = (lx, rx, cy, on) => {
        ctx.fillStyle = on ? onColor : '#1e293b';
        ctx.beginPath();
        ctx.moveTo(lx + g, cy);
        ctx.lineTo(lx + g + t * 0.45, cy - t / 2);
        ctx.lineTo(rx - g - t * 0.45, cy - t / 2);
        ctx.lineTo(rx - g, cy);
        ctx.lineTo(rx - g - t * 0.45, cy + t / 2);
        ctx.lineTo(lx + g + t * 0.45, cy + t / 2);
        ctx.closePath();
        ctx.fill();
    };

    const drawV = (cx, ty, by, on) => {
        ctx.fillStyle = on ? onColor : '#1e293b';
        ctx.beginPath();
        ctx.moveTo(cx, ty + g);
        ctx.lineTo(cx + t / 2, ty + g + t * 0.45);
        ctx.lineTo(cx + t / 2, by - g - t * 0.45);
        ctx.lineTo(cx, by - g);
        ctx.lineTo(cx - t / 2, by - g - t * 0.45);
        ctx.lineTo(cx - t / 2, ty + g + t * 0.45);
        ctx.closePath();
        ctx.fill();
    };

    drawH(x0, x1, y0, segVals[0] === 1);
    drawV(x1, y0, ym, segVals[1] === 1);
    drawV(x1, ym, y1, segVals[2] === 1);
    drawH(x0, x1, y1, segVals[3] === 1);
    drawV(x0, ym, y1, segVals[4] === 1);
    drawV(x0, y0, ym, segVals[5] === 1);
    drawH(x0, x1, ym, segVals[6] === 1);
}

/**
 * Draws text upright even inside a flipped (`sx = -1` / `sy = -1`) component transform,
 * automatically mirroring text alignment so inside-box labels stay tucked inside the box.
 */
function drawUprightText(ctx, text, x, y, sx = 1, sy = 1, align = 'center', baseline = 'middle') {
    if (sx === 1 && sy === 1) {
        ctx.textAlign = align;
        ctx.textBaseline = baseline;
        ctx.fillText(text, x, y);
        return;
    }
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(sx, sy);
    let effAlign = align;
    if (sx === -1) {
        if (align === 'left') effAlign = 'right';
        else if (align === 'right') effAlign = 'left';
    }
    let effBase = baseline;
    if (sy === -1) {
        if (baseline === 'top') effBase = 'bottom';
        else if (baseline === 'bottom') effBase = 'top';
    }
    ctx.textAlign = effAlign;
    ctx.textBaseline = effBase;
    ctx.fillText(text, 0, 0);
    ctx.restore();
}

function resolveTriMode(overrideMode, globalFlag) {
    if (overrideMode === 'show') return true;
    if (overrideMode === 'hide') return false;
    return !!globalFlag;
}

function drawVisualText(ctx, text, x, y, sx = 1, sy = 1, visAlign = 'center', visBaseline = 'middle') {
    if (sx === 1 && sy === 1) {
        ctx.textAlign = visAlign;
        ctx.textBaseline = visBaseline;
        ctx.fillText(text, x, y);
        return;
    }
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(sx, sy);
    ctx.textAlign = visAlign;
    ctx.textBaseline = visBaseline;
    ctx.fillText(text, 0, 0);
    ctx.restore();
}

function resolveCompLabelSide(comp, globalSide) {
    if (comp.labelSide && comp.labelSide !== 'inherit') return comp.labelSide;
    return globalSide || 'top';
}

function resolveLabelSizeUnits(comp, globalUnits) {
    const ov = Number(comp.labelSize);
    if (Number.isFinite(ov) && ov > 0) return Math.max(0.5, Math.min(16, ov));
    const gl = Number(globalUnits);
    return Number.isFinite(gl) && gl > 0 ? Math.max(0.5, Math.min(16, gl)) : 1.5;
}

function drawExternalLabel(ctx, text, bounds, side, gs, sx = 1, sy = 1, opts = {}) {
    if (!text) return;
    const {
        fontPx = Math.max(7, Math.round(gs * 1.5)),
        color = '#cbd5e1',
        pad = Math.max(3, gs * 0.45),
        fontWeight = '',
        fontFamily = 'sans-serif',
    } = opts;
    const cx = (bounds.left + bounds.right) / 2;
    const cy = (bounds.top + bounds.bottom) / 2;
    const vLeft = sx === -1 ? bounds.right : bounds.left;
    const vRight = sx === -1 ? bounds.left : bounds.right;
    const vTop = sy === -1 ? bounds.bottom : bounds.top;
    const vBottom = sy === -1 ? bounds.top : bounds.bottom;
    const s = ['top', 'bottom', 'left', 'right'].includes(side) ? side : 'top';

    ctx.fillStyle = color;
    ctx.font = `${fontWeight ? fontWeight + ' ' : ''}${fontPx}px ${fontFamily}`;

    if (s === 'bottom') {
        drawVisualText(ctx, text, cx, vBottom + pad * sy, sx, sy, 'center', 'top');
    } else if (s === 'left') {
        drawVisualText(ctx, text, vLeft - pad * sx, cy, sx, sy, 'right', 'middle');
    } else if (s === 'right') {
        drawVisualText(ctx, text, vRight + pad * sx, cy, sx, sy, 'left', 'middle');
    } else {
        drawVisualText(ctx, text, cx, vTop - pad * sy, sx, sy, 'center', 'bottom');
    }
}

function drawModuleLabel(ctx, text, bw, bh, pos, placement, fontPx, gs, sx, sy, canXRay, isEmulated) {
    const effPos = pos === 'auto' ? (canXRay ? 'top' : 'center') : pos;
    const isOutside = effPos !== 'center' && placement === 'outside';

    const vLeft = sx === -1 ? bw : 0;
    const vRight = sx === -1 ? 0 : bw;
    const vTop = sy === -1 ? bh : 0;
    const vBottom = sy === -1 ? 0 : bh;
    const cx = bw / 2;
    const cy = bh / 2;
    const padX = Math.max(4, gs * 0.55);
    const padY = Math.max(3, gs * 0.45);

    ctx.fillStyle = isOutside
        ? '#cbd5e1'
        : canXRay
            ? 'rgba(226, 232, 240, 0.84)'
            : '#f8fafc';
    ctx.font = `bold ${fontPx}px sans-serif`;

    let x = cx;
    let y = cy;
    let align = 'center';
    let base = 'middle';

    switch (effPos) {
        case 'center':
            x = cx;
            y = cy - (isEmulated && !canXRay ? 7 * sy : 0);
            align = 'center';
            base = 'middle';
            break;
        case 'top':
            x = cx;
            y = isOutside ? vTop - padY * sy : vTop + padY * sy;
            align = 'center';
            base = isOutside ? 'bottom' : 'top';
            break;
        case 'bottom':
            x = cx;
            y = isOutside ? vBottom + padY * sy : vBottom - padY * sy;
            align = 'center';
            base = isOutside ? 'top' : 'bottom';
            break;
        case 'left':
            x = isOutside ? vLeft - padX * sx : vLeft + padX * sx;
            y = cy;
            align = isOutside ? 'right' : 'left';
            base = 'middle';
            break;
        case 'right':
            x = isOutside ? vRight + padX * sx : vRight - padX * sx;
            y = cy;
            align = isOutside ? 'left' : 'right';
            base = 'middle';
            break;
        case 'top-left':
            x = isOutside ? vLeft : vLeft + padX * sx;
            y = isOutside ? vTop - padY * sy : vTop + padY * sy;
            align = 'left';
            base = isOutside ? 'bottom' : 'top';
            break;
        case 'top-right':
            x = isOutside ? vRight : vRight - padX * sx;
            y = isOutside ? vTop - padY * sy : vTop + padY * sy;
            align = 'right';
            base = isOutside ? 'bottom' : 'top';
            break;
        case 'bottom-left':
            x = isOutside ? vLeft : vLeft + padX * sx;
            y = isOutside ? vBottom + padY * sy : vBottom - padY * sy;
            align = 'left';
            base = isOutside ? 'top' : 'bottom';
            break;
        case 'bottom-right':
            x = isOutside ? vRight : vRight - padX * sx;
            y = isOutside ? vBottom + padY * sy : vBottom - padY * sy;
            align = 'right';
            base = isOutside ? 'top' : 'bottom';
            break;
        default:
            break;
    }

    drawVisualText(ctx, text, x, y, sx, sy, align, base);
    return { effPos, isOutside };
}

function drawClockWaveSymbol(ctx, cx, cy, w, h, color) {
    const x0 = cx - w / 2;
    const yLo = cy + h * 0.34;
    const yHi = cy - h * 0.34;
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1.4, Math.min(2.4, Math.min(w, h) * 0.13));
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x0, yLo);
    ctx.lineTo(x0 + w * 0.2, yLo);
    ctx.lineTo(x0 + w * 0.2, yHi);
    ctx.lineTo(x0 + w * 0.52, yHi);
    ctx.lineTo(x0 + w * 0.52, yLo);
    ctx.lineTo(x0 + w * 0.8, yLo);
    ctx.lineTo(x0 + w * 0.8, yHi);
    ctx.lineTo(x0 + w, yHi);
    ctx.stroke();
}

function drawClockMotorXRay(ctx, opts) {
    const { boxX, boxW, boxH, closed, info, effInputBg, clockAnim, sx = 1, sy = 1 } = opts;

    // Outer translucent X-Ray enclosure
    ctx.fillStyle = 'rgba(30, 41, 59, 0.78)';
    ctx.strokeStyle = info.isError ? COLOR_ERROR : closed ? '#64748b' : COLOR_HIGH;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.roundRect(boxX, -boxH / 2, boxW, boxH, 4);
    if (effInputBg) ctx.fill();
    ctx.stroke();

    const isTall = boxH > boxW;
    const minSide = Math.min(boxW, boxH);
    const dotR = Math.max(1.4, Math.min(2.4, minSide * 0.055));
    const gndScale = Math.min(boxH * 0.40, boxW * 0.46);

    // Phase-locked cam angle: 0 rad points directly at the push-button plunger
    let relAngle;
    if (clockAnim?.highSpeed) {
        relAngle = clockAnim.spinAngle || 0;
    } else if (clockAnim?.running && clockAnim.clockHz > 0) {
        const frac = Math.max(0, Math.min(1, clockAnim.accum || 0));
        relAngle = closed
            ? -Math.PI / 2 + frac * Math.PI
            : Math.PI / 2 + frac * Math.PI;
    } else {
        relAngle = closed ? 0 : Math.PI;
    }

    const drawMotorAndCam = (mx, my, mr, armL, camAngle) => {
        // Subtle speed blur arc when running fast (>= 60 Hz or MAX)
        if (clockAnim?.highSpeed) {
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.36)';
            ctx.lineWidth = Math.max(1.1, mr * 0.22);
            ctx.beginPath();
            ctx.arc(mx, my, armL, camAngle - 1.35, camAngle - 0.15);
            ctx.stroke();
        }

        // Rotating cam arm + roller tip hitting the push button
        const tipX = mx + Math.cos(camAngle) * armL;
        const tipY = my + Math.sin(camAngle) * armL;
        const rollerR = Math.max(1.3, Math.min(2.8, mr * 0.36));

        ctx.strokeStyle = closed ? '#38bdf8' : '#94a3b8';
        ctx.lineWidth = Math.max(1.5, Math.min(3.2, mr * 0.44));
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(mx, my);
        ctx.lineTo(tipX, tipY);
        ctx.stroke();

        ctx.fillStyle = closed ? '#7dd3fc' : '#e2e8f0';
        ctx.beginPath();
        ctx.arc(tipX, tipY, rollerR, 0, Math.PI * 2);
        ctx.fill();

        // Motor housing circle
        ctx.fillStyle = '#0f172a';
        ctx.strokeStyle = clockAnim?.running && clockAnim.clockHz !== 0 ? '#38bdf8' : '#94a3b8';
        ctx.lineWidth = Math.max(1.1, Math.min(1.8, mr * 0.22));
        ctx.beginPath();
        ctx.arc(mx, my, mr, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        if (mr >= 4.2) {
            ctx.fillStyle = '#e2e8f0';
            ctx.font = `700 ${Math.max(6, Math.round(mr * 1.15))}px sans-serif`;
            drawUprightText(ctx, 'M', mx, my + 0.3, sx, sy, 'center', 'middle');
        } else {
            ctx.fillStyle = '#cbd5e1';
            ctx.beginPath();
            ctx.arc(mx, my, Math.max(1.0, mr * 0.3), 0, Math.PI * 2);
            ctx.fill();
        }
    };

    if (!isTall) {
        // Horizontal layout: top pull-up, left spinning motor+cam hitting vertical push-button -> GND
        const topY = -boxH * 0.29;
        const swCy = boxH * 0.14;
        const swHalf = Math.max(2.6, boxH * 0.18);
        const swTopY = swCy - swHalf;
        const swBotY = swCy + swHalf;
        const nodeX = boxX + boxW * 0.85;
        const contactX = boxX + boxW * 0.63;
        const maxPullH = boxH * 0.38;

        drawMinimalPullUpHoriz(ctx, boxX + boxW * 0.08, nodeX, topY, maxPullH, info.color);

        // Pull-up drop -> output node -> top push-button terminal
        ctx.strokeStyle = info.color;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(nodeX, topY);
        ctx.lineTo(nodeX, swTopY);
        ctx.lineTo(contactX, swTopY);
        ctx.moveTo(nodeX, 0);
        ctx.lineTo(boxX + boxW, 0);
        ctx.stroke();

        ctx.fillStyle = info.color;
        ctx.beginPath();
        ctx.arc(nodeX, 0, dotR, 0, Math.PI * 2);
        ctx.fill();

        // Bottom push-button terminal -> right-pointing GND
        const gndX = boxX + boxW * 0.82;
        ctx.strokeStyle = COLOR_LOW;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(contactX, swBotY);
        ctx.lineTo(gndX, swBotY);
        ctx.stroke();
        drawMinimalGndRight(ctx, gndX, swBotY, gndScale * 0.85);

        // Vertical push-button contact bar + left plunger hit by cam
        const openGap = Math.max(2.2, boxW * 0.075);
        const barX = closed ? contactX - dotR * 0.2 : contactX - openGap;
        const stemLen = Math.max(2.4, boxW * 0.09);

        ctx.strokeStyle = closed ? '#7dd3fc' : '#e2e8f0';
        ctx.lineWidth = 1.7;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(barX, swTopY - 1.0);
        ctx.lineTo(barX, swBotY + 1.0);
        ctx.moveTo(barX, swCy);
        ctx.lineTo(barX - stemLen, swCy);
        ctx.stroke();

        ctx.fillStyle = '#e2e8f0';
        ctx.beginPath();
        ctx.arc(contactX, swTopY, dotR, 0, Math.PI * 2);
        ctx.arc(contactX, swBotY, dotR, 0, Math.PI * 2);
        ctx.fill();

        // Spinning motor + cam positioned so roller meets plunger when camAngle == 0
        const mx = boxX + boxW * 0.23;
        const mr = Math.max(2.8, Math.min(boxW * 0.135, boxH * 0.24));
        const armL = Math.max(mr + 1.6, (contactX - dotR * 0.2 - stemLen) - mx);
        drawMotorAndCam(mx, swCy, mr, armL, relAngle);
    } else {
        // Tall layout: vertical pull-up on right, motor+cam on upper-left pushing downward onto push-button -> GND
        const nodeX = boxX + boxW * 0.78;
        const swLeftX = boxX + boxW * 0.20;
        const swRightX = boxX + boxW * 0.62;
        const swCx = (swLeftX + swRightX) / 2;
        const swY = boxH * 0.20;
        const pullU = Math.min((boxH * 0.44) / 1.05, (boxW * 0.42) / 0.32);

        ctx.strokeStyle = info.color;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(nodeX, 0);
        ctx.lineTo(boxX + boxW, 0);
        ctx.moveTo(nodeX, 0);
        ctx.lineTo(nodeX, swY);
        ctx.lineTo(swRightX, swY);
        ctx.stroke();

        drawMinimalPullUp(ctx, nodeX, 0, pullU, info.color);
        ctx.fillStyle = info.color;
        ctx.beginPath();
        ctx.arc(nodeX, 0, dotR, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = COLOR_LOW;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(swLeftX, swY);
        ctx.lineTo(swLeftX, boxH * 0.33);
        ctx.stroke();
        drawMinimalGnd(ctx, swLeftX, boxH * 0.33, gndScale);

        const openGap = Math.max(2.4, boxH * 0.065);
        const barY = closed ? swY - dotR * 0.2 : swY - openGap;
        const stemLen = Math.max(2.6, boxH * 0.075);

        ctx.strokeStyle = closed ? '#7dd3fc' : '#e2e8f0';
        ctx.lineWidth = 1.7;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(swLeftX - 1.0, barY);
        ctx.lineTo(swRightX + 1.0, barY);
        ctx.moveTo(swCx, barY);
        ctx.lineTo(swCx, barY - stemLen);
        ctx.stroke();

        ctx.fillStyle = '#e2e8f0';
        ctx.beginPath();
        ctx.arc(swLeftX, swY, dotR, 0, Math.PI * 2);
        ctx.arc(swRightX, swY, dotR, 0, Math.PI * 2);
        ctx.fill();

        const my = -boxH * 0.16;
        const mr = Math.max(2.8, Math.min(boxW * 0.20, boxH * 0.13));
        const armL = Math.max(mr + 1.6, (swY - dotR * 0.2 - stemLen) - my);
        drawMotorAndCam(swCx, my, mr, armL, relAngle + Math.PI / 2);
    }
}

function drawPinLabelInsideBox(ctx, pin, gs, sx = 1, sy = 1) {
    const px = pin.dx * gs;
    const py = pin.dy * gs;
    if (pin.side === 'left') {
        drawUprightText(ctx, pin.name, px + 5, py, sx, sy, 'left', 'middle');
    } else if (pin.side === 'right') {
        drawUprightText(ctx, pin.name, px - 5, py, sx, sy, 'right', 'middle');
    } else if (pin.side === 'top') {
        drawUprightText(ctx, pin.name, px, py + 4, sx, sy, 'center', 'top');
    } else {
        drawUprightText(ctx, pin.name, px, py - 4, sx, sy, 'center', 'bottom');
    }
}

function getSwitchPulse(tracker, key, active, nowMs) {
    if (!tracker) return { alpha: 0, toActive: active };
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
        return { alpha: 1 - elapsed / PULSE_MS, toActive: rec.toActive };
    }
    return { alpha: 0, toActive: rec.toActive };
}

function drawPrimitive(ctx, comp, opts) {
    const {
        compilation,
        view,
        gridSize: gs,
        effectiveGridPx,
        xrayAutoLod = true,
        isSelected,
        instancePath,
        showCompLabels = true,
        compLabelSide = 'top',
        compLabelSize = 1.5,
        showModuleBg = true,
        showSwitchInternals,
        showInputBg = true,
        transistorFx,
        transistorTracker,
        nowMs,
        pressedButtons,
        clockAnim,
        isSubmoduleStandalone,
        standalonePortStates,
    } = opts;

    const layout = getPrimitiveLayout(comp);
    const isFreeDiode = isFreeEndpointComp(comp);
    const u = gs * 4 * (layout.scale || 1);

    if (isFreeDiode) {
        const inInfo = getPointNetInfo(view, compilation, comp.x, comp.y);
        const outInfo = getPointNetInfo(view, compilation, comp.x2, comp.y2);
        const hasErr = inInfo.isError || outInfo.isError;
        const conducting = !hasErr && !inInfo.isFloating && inInfo.val === 0 && !outInfo.isFloating;
        const fx = (comp.fxMode && comp.fxMode !== 'inherit') ? comp.fxMode : (transistorFx || 'pulse');

        const pulse = (fx === 'pulse' && view)
            ? getSwitchPulse(transistorTracker, `${instancePath}/${comp.id}`, conducting, nowMs)
            : { alpha: 0, toActive: conducting };

        const x0 = comp.x * gs;
        const y0 = comp.y * gs;
        const x1 = comp.x2 * gs;
        const y1 = comp.y2 * gs;
        const mx = (x0 + x1) / 2;
        const my = (y0 + y1) / 2;
        const halfLen = Math.hypot(x1 - x0, y1 - y0) / 2;
        const angle = Math.atan2(y1 - y0, x1 - x0);
        const scaleFactor = Number(comp.props?.scale) || 1;
        const maxB = Math.max(2.4, 2 * scaleFactor * gs * 0.64);
        const b = Math.max(2.2, Math.min(maxB, halfLen * 0.52));

        ctx.save();
        ctx.translate(mx, my);
        ctx.rotate(angle);

        if (isSelected) {
            ctx.strokeStyle = COLOR_ACCENT;
            ctx.fillStyle = 'rgba(56, 189, 248, 0.1)';
            ctx.lineWidth = 1.4;
            ctx.setLineDash([4, 3]);
            ctx.beginPath();
            ctx.roundRect(-halfLen - 3, -b - 3, (halfLen + 3) * 2, (b + 3) * 2, 4);
            ctx.fill();
            ctx.stroke();
            ctx.setLineDash([]);
        }

        const lw = Math.max(1.3, Math.min(2.2, b * 0.2));
        ctx.lineWidth = lw;
        ctx.strokeStyle = inInfo.color;
        ctx.beginPath();
        ctx.moveTo(-halfLen, 0);
        ctx.lineTo(-b, 0);
        ctx.stroke();

        ctx.strokeStyle = outInfo.color;
        ctx.beginPath();
        ctx.moveTo(b, 0);
        ctx.lineTo(halfLen, 0);
        ctx.stroke();

        let fillStyle = '#1e293b';
        if (hasErr) {
            fillStyle = 'rgba(239, 68, 68, 0.2)';
        } else if (pulse.alpha > 0) {
            fillStyle = pulse.toActive
                ? `rgba(34, 197, 94, ${(0.24 + pulse.alpha * 0.34).toFixed(3)})`
                : `rgba(56, 189, 248, ${(pulse.alpha * 0.32).toFixed(3)})`;
        } else if (conducting) {
            fillStyle = fx === 'off' ? 'rgba(34, 197, 94, 0.14)' : 'rgba(34, 197, 94, 0.22)';
        }

        const strokeColor = hasErr
            ? COLOR_ERROR
            : conducting
                ? (fx === 'off' ? '#cbd5e1' : COLOR_HIGH)
                : '#cbd5e1';

        ctx.fillStyle = fillStyle;
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = Math.max(1.3, Math.min(2.0, b * 0.19));
        ctx.beginPath();
        ctx.moveTo(b, -b);
        ctx.lineTo(b, b);
        ctx.lineTo(-b * 0.94, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        if ((fx === 'conduction' || fx === 'pulse') && conducting && !hasErr) {
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.42)';
            ctx.lineWidth = Math.max(1.1, b * 0.15);
            ctx.beginPath();
            ctx.moveTo(b * 0.75, 0);
            ctx.lineTo(-b * 0.56, 0);
            ctx.stroke();
        }

        // Cathode bar
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = lw;
        ctx.beginPath();
        ctx.moveTo(-b, -b * 1.06);
        ctx.lineTo(-b, b * 1.06);
        ctx.stroke();

        if (pulse.alpha > 0 && !hasErr) {
            ctx.strokeStyle = pulse.toActive
                ? `rgba(34, 197, 94, ${(pulse.alpha * 0.85).toFixed(3)})`
                : `rgba(56, 189, 248, ${(pulse.alpha * 0.85).toFixed(3)})`;
            ctx.lineWidth = Math.max(1.7, Math.min(2.4, b * 0.22));
            const s = 1.12 + (1 - pulse.alpha) * 0.62;
            const cx = b * 0.35;
            ctx.beginPath();
            ctx.moveTo(cx + (b - cx) * s, -b * s);
            ctx.lineTo(cx + (b - cx) * s, b * s);
            ctx.lineTo(cx + (-b * 0.94 - cx) * s, 0);
            ctx.closePath();
            ctx.stroke();
        }

        if (effectiveGridPx >= 4) {
            ctx.fillStyle = inInfo.color;
            ctx.beginPath();
            ctx.arc(-halfLen, 0, 2.3, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = outInfo.color;
            ctx.beginPath();
            ctx.arc(halfLen, 0, 2.3, 0, Math.PI * 2);
            ctx.fill();
        }

        ctx.restore();
        return;
    }

    const sx = comp.flipX ? -1 : 1;
    const sy = comp.flipY ? -1 : 1;
    const pinInfos = layout.pins.map((p) => {
        const [rx, ry] = transformOffset(p.dx, p.dy, comp.rotation, comp.flipX, comp.flipY);
        return getPointNetInfo(view, compilation, comp.x + rx, comp.y + ry);
    });

    ctx.save();
    ctx.translate(comp.x * gs, comp.y * gs);
    ctx.rotate((comp.rotation * Math.PI) / 2);
    if (sx !== 1 || sy !== 1) ctx.scale(sx, sy);

    if (isSelected) {
        const b = layout.hitBox;
        ctx.strokeStyle = COLOR_ACCENT;
        ctx.fillStyle = 'rgba(56, 189, 248, 0.1)';
        ctx.lineWidth = 1.4;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.roundRect(
            b.minX * gs,
            b.minY * gs,
            (b.maxX - b.minX) * gs,
            (b.maxY - b.minY) * gs,
            4
        );
        ctx.fill();
        ctx.stroke();
        ctx.setLineDash([]);
    }

    switch (comp.moduleId) {
        case 'DIODE': {
            const inInfo = pinInfos[0];
            const outInfo = pinInfos[1];
            const hasErr = inInfo.isError || outInfo.isError;
            const conducting = !hasErr && !inInfo.isFloating && inInfo.val === 0 && !outInfo.isFloating;

            const halfW = (layout.halfX || 4) * gs;
            const halfH = (layout.halfY || 2) * gs;
            const b = Math.min(halfW * 0.32, halfH * 0.64);

            // Fast screen-space LOD silhouette when diode spans < 12px on screen
            if (xrayAutoLod && (layout.width * effectiveGridPx) < 12) {
                ctx.lineWidth = 1.6;
                ctx.strokeStyle = hasErr ? COLOR_ERROR : conducting ? COLOR_HIGH : inInfo.color;
                ctx.beginPath();
                ctx.moveTo(-halfW, 0);
                ctx.lineTo(halfW, 0);
                ctx.stroke();

                ctx.fillStyle = hasErr ? COLOR_ERROR : conducting ? COLOR_HIGH : '#94a3b8';
                ctx.beginPath();
                ctx.moveTo(b, -b);
                ctx.lineTo(b, b);
                ctx.lineTo(-b * 0.94, 0);
                ctx.closePath();
                ctx.fill();
                break;
            }

            const fx = (comp.fxMode && comp.fxMode !== 'inherit') ? comp.fxMode : (transistorFx || 'pulse');
            const pulse = (fx === 'pulse' && view)
                ? getSwitchPulse(transistorTracker, `${instancePath}/${comp.id}`, conducting, nowMs)
                : { alpha: 0, toActive: conducting };

            ctx.lineWidth = Math.max(1.4, Math.min(2.2, b * 0.2));
            ctx.strokeStyle = inInfo.color;
            ctx.beginPath();
            ctx.moveTo(-halfW, 0);
            ctx.lineTo(-b, 0);
            ctx.stroke();

            ctx.strokeStyle = outInfo.color;
            ctx.beginPath();
            ctx.moveTo(b, 0);
            ctx.lineTo(halfW, 0);
            ctx.stroke();

            let fillStyle = '#1e293b';
            if (hasErr) {
                fillStyle = 'rgba(239, 68, 68, 0.2)';
            } else if (pulse.alpha > 0) {
                fillStyle = pulse.toActive
                    ? `rgba(34, 197, 94, ${(0.24 + pulse.alpha * 0.34).toFixed(3)})`
                    : `rgba(56, 189, 248, ${(pulse.alpha * 0.32).toFixed(3)})`;
            } else if (conducting) {
                fillStyle = fx === 'off' ? 'rgba(34, 197, 94, 0.14)' : 'rgba(34, 197, 94, 0.22)';
            }

            const strokeColor = hasErr
                ? COLOR_ERROR
                : conducting
                    ? (fx === 'off' ? '#cbd5e1' : COLOR_HIGH)
                    : '#cbd5e1';

            ctx.fillStyle = fillStyle;
            ctx.strokeStyle = strokeColor;
            ctx.lineWidth = Math.max(1.4, Math.min(2.0, b * 0.19));
            ctx.beginPath();
            ctx.moveTo(b, -b);
            ctx.lineTo(b, b);
            ctx.lineTo(-b * 0.94, 0);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            if ((fx === 'conduction' || fx === 'pulse') && conducting && !hasErr) {
                ctx.strokeStyle = 'rgba(56, 189, 248, 0.42)';
                ctx.lineWidth = Math.max(1.2, b * 0.15);
                ctx.beginPath();
                ctx.moveTo(b * 0.75, 0);
                ctx.lineTo(-b * 0.56, 0);
                ctx.stroke();
            }

            ctx.strokeStyle = strokeColor;
            ctx.lineWidth = Math.max(1.4, Math.min(2.2, b * 0.2));
            ctx.beginPath();
            ctx.moveTo(-b, -b * 1.06);
            ctx.lineTo(-b, b * 1.06);
            ctx.stroke();

            if (pulse.alpha > 0 && !hasErr) {
                ctx.strokeStyle = pulse.toActive
                    ? `rgba(34, 197, 94, ${(pulse.alpha * 0.85).toFixed(3)})`
                    : `rgba(56, 189, 248, ${(pulse.alpha * 0.85).toFixed(3)})`;
                ctx.lineWidth = Math.max(1.7, Math.min(2.4, b * 0.22));
                const s = 1.12 + (1 - pulse.alpha) * 0.62;
                const cx = b * 0.35;
                ctx.beginPath();
                ctx.moveTo(cx + (b - cx) * s, -b * s);
                ctx.lineTo(cx + (b - cx) * s, b * s);
                ctx.lineTo(cx + (-b * 0.94 - cx) * s, 0);
                ctx.closePath();
                ctx.stroke();
            }
            break;
        }

        case 'INVERTER': {
            const inInfo = pinInfos[0];
            const outInfo = pinInfos[1];
            const hasErr = inInfo.isError || outInfo.isError;
            const on = inInfo.val === 1;

            const halfW = (layout.halfX || 4) * gs;
            const halfH = (layout.halfY || 4.4) * gs;
            const useCompact = halfH < halfW * 0.85;

            // Transistor circle radius (keeps classic 0.40 * u at default 8x8.8)
            const r = useCompact
                ? Math.min(halfH * 0.45, halfW * 0.34)
                : Math.min(halfH * (0.4 / 1.1), halfW * 0.4);

            // Fast screen-space LOD silhouette when inverter spans < 14px on screen
            if (xrayAutoLod && (layout.width * effectiveGridPx) < 14) {
                ctx.lineWidth = 1.6;
                ctx.strokeStyle = inInfo.color;
                ctx.beginPath();
                ctx.moveTo(-halfW, 0);
                ctx.lineTo(-r, 0);
                ctx.stroke();

                ctx.strokeStyle = outInfo.color;
                ctx.beginPath();
                ctx.moveTo(r, 0);
                ctx.lineTo(halfW, 0);
                ctx.stroke();

                ctx.fillStyle = hasErr ? COLOR_ERROR : on ? COLOR_HIGH : '#334155';
                ctx.strokeStyle = hasErr ? COLOR_ERROR : on ? '#86efac' : COLOR_STROKE;
                ctx.lineWidth = 1.2;
                ctx.beginPath();
                ctx.arc(0, 0, r, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();
                break;
            }

            const fx = (comp.fxMode && comp.fxMode !== 'inherit') ? comp.fxMode : (transistorFx || 'pulse');
            const pulse = (fx === 'pulse' && view)
                ? getSwitchPulse(transistorTracker, `${instancePath}/${comp.id}`, on, nowMs)
                : { alpha: 0, toActive: on };
            const leadW = Math.max(1.3, Math.min(2.1, r * 0.16));

            // Circle perimeter attachment points (exact 3-4-5 right triangles: 0.8r, 0.6r)
            const basePerimX = -r;
            const collPerimX = r * 0.8;
            const collPerimY = -r * 0.6;
            const emitPerimX = r * 0.6;
            const emitPerimY = r * 0.8;

            // External base lead
            ctx.lineWidth = leadW;
            ctx.strokeStyle = inInfo.color;
            ctx.beginPath();
            ctx.moveTo(-halfW, 0);
            ctx.lineTo(basePerimX, 0);
            ctx.stroke();

            if (useCompact) {
                // Compact-height / wide layout: horizontal pull-ups above + 90-degree rotated GND to the right!
                const topY = -Math.max(r * 0.68, halfH * 0.56);
                const tapMargin = Math.max(2.5, (halfW - r) * 0.14);
                const baseTapX = -(r + tapMargin);
                const collTapX = r + tapMargin;
                const availH = Math.max(6, halfH * 0.72);
                const dotR = Math.max(1.4, Math.min(2.0, r * 0.16));

                // Left (Base) horizontal pull-up: (+) at left -> resistor -> drop down to base wire
                drawMinimalPullUpHoriz(ctx, -halfW * 0.94, baseTapX, topY, availH, inInfo.color);
                ctx.strokeStyle = inInfo.color;
                ctx.lineWidth = Math.max(1.2, leadW * 0.85);
                ctx.beginPath();
                ctx.moveTo(baseTapX, topY);
                ctx.lineTo(baseTapX, 0);
                ctx.stroke();
                ctx.fillStyle = inInfo.color;
                ctx.beginPath();
                ctx.arc(baseTapX, 0, dotR, 0, Math.PI * 2);
                ctx.fill();

                // Right (Collector) output lead + horizontal pull-up: (+) at right -> resistor -> drop to collector
                ctx.lineWidth = leadW;
                ctx.strokeStyle = outInfo.color;
                ctx.beginPath();
                ctx.moveTo(collPerimX, collPerimY);
                ctx.lineTo(collTapX, collPerimY);
                ctx.lineTo(collTapX, 0);
                ctx.lineTo(halfW, 0);
                ctx.stroke();

                drawMinimalPullUpHoriz(ctx, halfW * 0.94, collTapX, topY, availH, outInfo.color);
                ctx.strokeStyle = outInfo.color;
                ctx.lineWidth = Math.max(1.2, leadW * 0.85);
                ctx.beginPath();
                ctx.moveTo(collTapX, topY);
                ctx.lineTo(collTapX, collPerimY);
                ctx.stroke();
                ctx.fillStyle = outInfo.color;
                ctx.beginPath();
                ctx.arc(collTapX, collPerimY, dotR, 0, Math.PI * 2);
                ctx.fill();

                // 90-degree rotated GND tucked cleanly in lower-right quadrant!
                const gndY = Math.min(halfH * 0.68, Math.max(emitPerimY, halfH * 0.52));
                const gndScale = Math.min(halfH * 1.1, (halfW - r) * 1.15);
                const gndX = Math.min(halfW * 0.72, Math.max(emitPerimX + 3, r + (halfW - r) * 0.38));

                ctx.strokeStyle = COLOR_LOW;
                ctx.lineWidth = leadW;
                ctx.beginPath();
                ctx.moveTo(emitPerimX, emitPerimY);
                if (gndY > emitPerimY + 0.5) {
                    ctx.lineTo(emitPerimX, gndY);
                }
                ctx.lineTo(gndX, gndY);
                ctx.stroke();
                drawMinimalGndRight(ctx, gndX, gndY, gndScale);
            } else {
                // Classic vertical layout (default 8x8.8 and tall/square inverters)
                const baseTapX = -(r + (halfW - r) * 0.46);
                const collTapX = r + (halfW - r) * 0.34;
                const dotR = Math.max(1.5, Math.min(2.1, r * 0.16));

                // Scale vertical pull-up cleanly to fit inside upper half
                const basePullU = Math.min((halfH * 0.90) / 1.06, Math.max(8, (halfW - r) * 1.45));
                const collPullU = Math.min(((halfH + collPerimY) * 0.92) / 1.06, Math.max(8, (halfW - r) * 1.45));

                drawMinimalPullUp(ctx, baseTapX, 0, basePullU, inInfo.color);
                ctx.fillStyle = inInfo.color;
                ctx.beginPath();
                ctx.arc(baseTapX, 0, dotR, 0, Math.PI * 2);
                ctx.fill();

                ctx.lineWidth = leadW;
                ctx.strokeStyle = outInfo.color;
                ctx.beginPath();
                ctx.moveTo(collPerimX, collPerimY);
                ctx.lineTo(collTapX, collPerimY);
                ctx.lineTo(collTapX, 0);
                ctx.lineTo(halfW, 0);
                ctx.stroke();

                drawMinimalPullUp(ctx, collTapX, collPerimY, collPullU, outInfo.color);
                ctx.fillStyle = outInfo.color;
                ctx.beginPath();
                ctx.arc(collTapX, collPerimY, dotR, 0, Math.PI * 2);
                ctx.fill();

                const gndY = Math.max(emitPerimY + r * 0.45, halfH * 0.66);
                const gndScale = Math.min(halfH * 0.92, halfW);
                ctx.strokeStyle = COLOR_LOW;
                ctx.lineWidth = leadW;
                ctx.beginPath();
                ctx.moveTo(emitPerimX, emitPerimY);
                ctx.lineTo(emitPerimX, gndY);
                ctx.stroke();

                drawMinimalGnd(ctx, emitPerimX, gndY, gndScale);
            }

            // Compact perimeter pulse ring on switch transition
            if (pulse.alpha > 0 && !hasErr) {
                const ringR = r * (1.05 + (1 - pulse.alpha) * 0.45);
                ctx.strokeStyle = pulse.toActive
                    ? `rgba(34, 197, 94, ${(pulse.alpha * 0.85).toFixed(3)})`
                    : `rgba(56, 189, 248, ${(pulse.alpha * 0.85).toFixed(3)})`;
                ctx.lineWidth = Math.max(1.5, Math.min(2.2, r * 0.16));
                ctx.beginPath();
                ctx.arc(0, 0, ringR, 0, Math.PI * 2);
                ctx.stroke();
            }

            // Transistor circle
            const bodyAlpha = fx === 'off' ? 0.14 : 0.22;
            ctx.fillStyle = pulse.alpha > 0 && !hasErr
                ? (pulse.toActive
                    ? `rgba(34, 197, 94, ${(0.24 + pulse.alpha * 0.34).toFixed(3)})`
                    : `rgba(56, 189, 248, ${(pulse.alpha * 0.32).toFixed(3)})`)
                : on
                    ? `rgba(34, 197, 94, ${bodyAlpha})`
                    : '#1e293b';
            ctx.strokeStyle = hasErr
                ? COLOR_ERROR
                : on
                    ? COLOR_HIGH
                    : COLOR_STROKE;
            ctx.lineWidth = on && fx !== 'off' ? Math.max(1.4, r * 0.15) : Math.max(1.2, r * 0.13);
            ctx.beginPath();
            ctx.arc(0, 0, r, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            // Subtle blue conduction hint along Collector -> Emitter path
            if ((fx === 'conduction' || fx === 'pulse') && on && !hasErr) {
                ctx.strokeStyle = 'rgba(56, 189, 248, 0.34)';
                ctx.lineWidth = Math.max(1.5, Math.min(2.6, r * 0.19));
                ctx.lineCap = 'round';
                ctx.beginPath();
                ctx.moveTo(r * 0.75, -r * 0.58);
                ctx.lineTo(-r * 0.38, 0);
                ctx.lineTo(r * 0.55, r * 0.75);
                ctx.stroke();
            }

            // Everything inside the transistor circle is crisp white (proportional to r)
            ctx.strokeStyle = '#e2e8f0';
            ctx.lineWidth = Math.max(1.5, Math.min(2.4, r * 0.17));
            ctx.beginPath();
            ctx.moveTo(-r * 0.45, -r * 0.52);
            ctx.lineTo(-r * 0.45, r * 0.52);
            ctx.stroke();

            ctx.lineWidth = Math.max(1.2, Math.min(2.0, r * 0.14));
            ctx.beginPath();
            ctx.moveTo(-r * 0.97, 0);
            ctx.lineTo(-r * 0.45, 0);
            ctx.moveTo(-r * 0.45, -r * 0.25);
            ctx.lineTo(r * 0.78, -r * 0.6);
            ctx.moveTo(-r * 0.45, r * 0.25);
            ctx.lineTo(r * 0.58, r * 0.78);
            ctx.stroke();
            break;
        }

        case 'INPUT_SWITCH':
        case 'CLOCK': {
            const info = pinInfos[0];
            const isClock = comp.moduleId === 'CLOCK';
            let closed = !!comp.props?.closed;
            if (isClock && view && compilation?.clocks?.length) {
                const liveClk = compilation.clocks.find(
                    (c) => c.instancePath === instancePath && c.compId === comp.id
                );
                if (liveClk) closed = !!liveClk.closed;
            }
            const leadPx = layout.lead * gs;
            const boxW = layout.boxW * gs;
            const boxH = layout.boxH * gs;
            const boxX = -(leadPx + boxW);
            const cx = boxX + boxW / 2;

            if (leadPx > 0) {
                ctx.lineWidth = 2.0;
                ctx.strokeStyle = info.color;
                ctx.beginPath();
                ctx.moveTo(-leadPx, 0);
                ctx.lineTo(0, 0);
                ctx.stroke();
            }

            const effInputXRay = resolveTriMode(comp.xrayMode, showSwitchInternals);
            const effInputBg = resolveTriMode(comp.bgMode, showInputBg);

            if (effInputXRay && isClock) {
                drawClockMotorXRay(ctx, { boxX, boxW, boxH, closed, info, effInputBg, clockAnim, sx, sy });
            } else if (effInputXRay) {
                // Real DTL switch internals: pull-up (+) -> node -> SPST switch -> GND
                ctx.fillStyle = 'rgba(30, 41, 59, 0.78)';
                ctx.strokeStyle = info.isError ? COLOR_ERROR : closed ? '#64748b' : COLOR_HIGH;
                ctx.lineWidth = 1.3;
                ctx.beginPath();
                ctx.roundRect(boxX, -boxH / 2, boxW, boxH, 4);
                if (effInputBg) ctx.fill();
                ctx.stroke();

                const isTall = boxH > boxW;
                const dotR = Math.max(1.6, Math.min(2.6, Math.min(boxW, boxH) * 0.055));
                const gndScale = Math.min(boxH * 0.42, boxW * 0.48);

                if (!isTall) {
                    // Horizontal pull-up for square & wide switches (scales proportionally with box size!)
                    const topY = -boxH * 0.26;
                    const swY = boxH * 0.15;
                    const nodeX = boxX + boxW * 0.82;
                    const swLeftX = boxX + boxW * 0.18;
                    const swRightX = boxX + boxW * 0.72;
                    const maxPullH = boxH * 0.44;

                    drawMinimalPullUpHoriz(ctx, boxX + boxW * 0.10, nodeX, topY, maxPullH, info.color);

                    ctx.strokeStyle = info.color;
                    ctx.lineWidth = 1.6;
                    ctx.beginPath();
                    ctx.moveTo(nodeX, topY);
                    ctx.lineTo(nodeX, swY);
                    ctx.lineTo(swRightX, swY);
                    ctx.moveTo(nodeX, 0);
                    ctx.lineTo(boxX + boxW, 0);
                    ctx.stroke();

                    ctx.fillStyle = info.color;
                    ctx.beginPath();
                    ctx.arc(nodeX, 0, dotR, 0, Math.PI * 2);
                    ctx.fill();

                    ctx.strokeStyle = COLOR_LOW;
                    ctx.lineWidth = 1.5;
                    ctx.beginPath();
                    ctx.moveTo(swLeftX, swY);
                    ctx.lineTo(swLeftX, boxH * 0.30);
                    ctx.stroke();
                    drawMinimalGnd(ctx, swLeftX, boxH * 0.30, gndScale);

                    ctx.strokeStyle = '#e2e8f0';
                    ctx.lineWidth = 1.8;
                    ctx.beginPath();
                    ctx.moveTo(swLeftX, swY);
                    if (closed) {
                        ctx.lineTo(swRightX, swY);
                    } else {
                        ctx.lineTo(swRightX - (swRightX - swLeftX) * 0.12, swY - boxH * 0.22);
                    }
                    ctx.stroke();

                    ctx.fillStyle = '#e2e8f0';
                    ctx.beginPath();
                    ctx.arc(swLeftX, swY, dotR, 0, Math.PI * 2);
                    ctx.arc(swRightX, swY, dotR, 0, Math.PI * 2);
                    ctx.fill();
                } else {
                    // Vertical pull-up ONLY when strictly taller than square (`boxH > boxW`)
                    const nodeX = boxX + boxW * 0.74;
                    const swLeftX = boxX + boxW * 0.18;
                    const swRightX = boxX + boxW * 0.62;
                    const swY = boxH * 0.14;
                    const pullU = Math.min((boxH * 0.44) / 1.05, (boxW * 0.42) / 0.32);

                    ctx.strokeStyle = info.color;
                    ctx.lineWidth = 1.6;
                    ctx.beginPath();
                    ctx.moveTo(nodeX, 0);
                    ctx.lineTo(boxX + boxW, 0);
                    ctx.moveTo(nodeX, 0);
                    ctx.lineTo(nodeX, swY);
                    ctx.lineTo(swRightX, swY);
                    ctx.stroke();

                    drawMinimalPullUp(ctx, nodeX, 0, pullU, info.color);
                    ctx.fillStyle = info.color;
                    ctx.beginPath();
                    ctx.arc(nodeX, 0, dotR, 0, Math.PI * 2);
                    ctx.fill();

                    ctx.strokeStyle = COLOR_LOW;
                    ctx.lineWidth = 1.5;
                    ctx.beginPath();
                    ctx.moveTo(swLeftX, swY);
                    ctx.lineTo(swLeftX, boxH * 0.30);
                    ctx.stroke();
                    drawMinimalGnd(ctx, swLeftX, boxH * 0.30, gndScale);

                    ctx.strokeStyle = '#e2e8f0';
                    ctx.lineWidth = 1.8;
                    ctx.beginPath();
                    ctx.moveTo(swLeftX, swY);
                    if (closed) {
                        ctx.lineTo(swRightX, swY);
                    } else {
                        ctx.lineTo(swRightX - (swRightX - swLeftX) * 0.12, swY - boxH * 0.22);
                    }
                    ctx.stroke();

                    ctx.fillStyle = '#e2e8f0';
                    ctx.beginPath();
                    ctx.arc(swLeftX, swY, dotR, 0, Math.PI * 2);
                    ctx.arc(swRightX, swY, dotR, 0, Math.PI * 2);
                    ctx.fill();
                }
            } else {
                ctx.fillStyle = info.isError
                    ? 'rgba(239, 68, 68, 0.2)'
                    : closed
                        ? '#1e293b'
                        : 'rgba(34, 197, 94, 0.2)';
                ctx.strokeStyle = info.isError ? COLOR_ERROR : closed ? '#64748b' : COLOR_HIGH;
                ctx.lineWidth = 1.7;
                ctx.beginPath();
                ctx.roundRect(boxX, -boxH / 2, boxW, boxH, 5);
                ctx.fill();
                ctx.stroke();

                if (effectiveGridPx >= 2) {
                    if (isClock) {
                        const waveW = Math.max(8, Math.min(boxW * 0.64, boxH * 1.15));
                        const waveH = Math.max(6, Math.min(boxH * 0.56, waveW * 0.72));
                        const waveColor = info.isError ? COLOR_ERROR : closed ? '#94a3b8' : '#4ade80';
                        drawClockWaveSymbol(ctx, cx, 0, waveW, waveH, waveColor);
                    } else {
                        const txt = closed ? '0' : '1';
                        const fontPx = Math.max(8, Math.min(boxH * 0.56, (boxW - 6) / 0.65));
                        ctx.fillStyle = closed ? '#94a3b8' : '#bbf7d0';
                        ctx.font = `bold ${Math.round(fontPx)}px monospace`;
                        drawUprightText(ctx, txt, cx, 0.5, sx, sy, 'center', 'middle');
                    }
                }
            }

            if (effectiveGridPx >= 2) {
                const hasHotkey = !isClock && !!comp.props?.hotkey;
                const kw = Math.min(boxH, gs * 2.2);
                const effShowLabel = resolveTriMode(comp.labelMode, showCompLabels);
                if (effShowLabel && comp.props?.label) {
                    const side = resolveCompLabelSide(comp, compLabelSide);
                    const fontPx = Math.max(7, Math.round(resolveLabelSizeUnits(comp, compLabelSize) * gs));
                    const labelOnHotkeySide = hasHotkey && ((sx === 1 && side === 'left') || (sx === -1 && side === 'right'));
                    const leftBound = labelOnHotkeySide ? boxX - kw - gs * 0.45 : boxX;
                    const rightBound = Math.max(boxX + boxW, 0);
                    drawExternalLabel(
                        ctx,
                        comp.props.label,
                        { left: leftBound, right: rightBound, top: -boxH / 2, bottom: boxH / 2 },
                        side,
                        gs,
                        sx,
                        sy,
                        { fontPx, color: '#cbd5e1', pad: gs * 0.55 }
                    );
                }

                if (!isClock && comp.props?.hotkey) {
                    const keyTxt = comp.props.hotkey.toUpperCase();
                    const kw = Math.min(boxH, gs * 2.2);
                    const kh = kw;
                    const kx = boxX - kw - gs * 0.45;
                    const ky = -kh / 2;
                    ctx.fillStyle = '#0f172a';
                    ctx.strokeStyle = COLOR_ACCENT;
                    ctx.lineWidth = 1;
                    ctx.beginPath();
                    ctx.roundRect(kx, ky, kw, kh, 3);
                    ctx.fill();
                    ctx.stroke();
                    ctx.fillStyle = '#bae6fd';
                    ctx.font = `bold ${Math.max(8, Math.round(kh * 0.64))}px monospace`;
                    drawUprightText(ctx, keyTxt, kx + kw / 2, 0.5, sx, sy, 'center', 'middle');
                }
            }
            break;
        }

        case 'BUTTON': {
            const info = pinInfos[0];
            const pressed = !!pressedButtons?.has(comp.id);
            const activeHigh = comp.props?.activeHigh !== false;
            const gndClosed = activeHigh ? !pressed : pressed;
            const leadPx = layout.lead * gs;
            const boxW = layout.boxW * gs;
            const boxH = layout.boxH * gs;
            const boxX = -(leadPx + boxW);
            const cx = boxX + boxW / 2;

            if (leadPx > 0) {
                ctx.lineWidth = 2.0;
                ctx.strokeStyle = info.color;
                ctx.beginPath();
                ctx.moveTo(-leadPx, 0);
                ctx.lineTo(0, 0);
                ctx.stroke();
            }

            const effBtnXRay = resolveTriMode(comp.xrayMode, showSwitchInternals);
            const effBtnBg = resolveTriMode(comp.bgMode, showInputBg);

            if (effBtnXRay) {
                // Real DTL push-button internals: pull-up (+) -> node -> pushbutton bridge -> GND
                ctx.fillStyle = 'rgba(30, 41, 59, 0.78)';
                ctx.strokeStyle = info.isError ? COLOR_ERROR : pressed ? COLOR_ACCENT : '#64748b';
                ctx.lineWidth = 1.3;
                ctx.beginPath();
                ctx.roundRect(boxX, -boxH / 2, boxW, boxH, 6);
                if (effBtnBg) ctx.fill();
                ctx.stroke();

                const isTall = boxH > boxW;
                const dotR = Math.max(1.6, Math.min(2.6, Math.min(boxW, boxH) * 0.055));
                const gndScale = Math.min(boxH * 0.42, boxW * 0.48);

                if (!isTall) {
                    const topY = -boxH * 0.26;
                    const swY = boxH * 0.16;
                    const nodeX = boxX + boxW * 0.82;
                    const swLeftX = boxX + boxW * 0.18;
                    const swRightX = boxX + boxW * 0.70;
                    const maxPullH = boxH * 0.44;

                    drawMinimalPullUpHoriz(ctx, boxX + boxW * 0.10, nodeX, topY, maxPullH, info.color);

                    ctx.strokeStyle = info.color;
                    ctx.lineWidth = 1.6;
                    ctx.beginPath();
                    ctx.moveTo(nodeX, topY);
                    ctx.lineTo(nodeX, swY);
                    ctx.lineTo(swRightX, swY);
                    ctx.moveTo(nodeX, 0);
                    ctx.lineTo(boxX + boxW, 0);
                    ctx.stroke();

                    ctx.fillStyle = info.color;
                    ctx.beginPath();
                    ctx.arc(nodeX, 0, dotR, 0, Math.PI * 2);
                    ctx.fill();

                    ctx.strokeStyle = COLOR_LOW;
                    ctx.lineWidth = 1.5;
                    ctx.beginPath();
                    ctx.moveTo(swLeftX, swY);
                    ctx.lineTo(swLeftX, boxH * 0.31);
                    ctx.stroke();
                    drawMinimalGnd(ctx, swLeftX, boxH * 0.31, gndScale);

                    const barY = gndClosed ? swY - 1.5 : swY - boxH * 0.16;
                    const midX = (swLeftX + swRightX) / 2;
                    ctx.strokeStyle = '#e2e8f0';
                    ctx.lineWidth = 1.8;
                    ctx.beginPath();
                    ctx.moveTo(swLeftX - 1, barY);
                    ctx.lineTo(swRightX + 1, barY);
                    ctx.moveTo(midX, barY);
                    ctx.lineTo(midX, barY - boxH * 0.13);
                    ctx.stroke();

                    ctx.fillStyle = '#e2e8f0';
                    ctx.beginPath();
                    ctx.arc(swLeftX, swY, dotR, 0, Math.PI * 2);
                    ctx.arc(swRightX, swY, dotR, 0, Math.PI * 2);
                    ctx.fill();
                } else {
                    const nodeX = boxX + boxW * 0.74;
                    const swLeftX = boxX + boxW * 0.18;
                    const swRightX = boxX + boxW * 0.60;
                    const swY = boxH * 0.14;
                    const pullU = Math.min((boxH * 0.44) / 1.05, (boxW * 0.42) / 0.32);

                    ctx.strokeStyle = info.color;
                    ctx.lineWidth = 1.6;
                    ctx.beginPath();
                    ctx.moveTo(nodeX, 0);
                    ctx.lineTo(boxX + boxW, 0);
                    ctx.moveTo(nodeX, 0);
                    ctx.lineTo(nodeX, swY);
                    ctx.lineTo(swRightX, swY);
                    ctx.stroke();

                    drawMinimalPullUp(ctx, nodeX, 0, pullU, info.color);
                    ctx.fillStyle = info.color;
                    ctx.beginPath();
                    ctx.arc(nodeX, 0, dotR, 0, Math.PI * 2);
                    ctx.fill();

                    ctx.strokeStyle = COLOR_LOW;
                    ctx.lineWidth = 1.5;
                    ctx.beginPath();
                    ctx.moveTo(swLeftX, swY);
                    ctx.lineTo(swLeftX, boxH * 0.30);
                    ctx.stroke();
                    drawMinimalGnd(ctx, swLeftX, boxH * 0.30, gndScale);

                    const barY = gndClosed ? swY - 1.5 : swY - boxH * 0.16;
                    const midX = (swLeftX + swRightX) / 2;
                    ctx.strokeStyle = '#e2e8f0';
                    ctx.lineWidth = 1.8;
                    ctx.beginPath();
                    ctx.moveTo(swLeftX - 1, barY);
                    ctx.lineTo(swRightX + 1, barY);
                    ctx.moveTo(midX, barY);
                    ctx.lineTo(midX, barY - boxH * 0.13);
                    ctx.stroke();

                    ctx.fillStyle = '#e2e8f0';
                    ctx.beginPath();
                    ctx.arc(swLeftX, swY, dotR, 0, Math.PI * 2);
                    ctx.arc(swRightX, swY, dotR, 0, Math.PI * 2);
                    ctx.fill();
                }
            } else {
                ctx.fillStyle = info.isError
                    ? 'rgba(239, 68, 68, 0.2)'
                    : pressed
                        ? 'rgba(56, 189, 248, 0.25)'
                        : '#1e293b';
                ctx.strokeStyle = info.isError ? COLOR_ERROR : pressed ? COLOR_ACCENT : '#64748b';
                ctx.lineWidth = 1.7;
                ctx.beginPath();
                ctx.roundRect(boxX, -boxH / 2, boxW, boxH, Math.min(11, boxH / 2));
                ctx.fill();
                ctx.stroke();

                const plungerR = Math.min(boxW, boxH) * (pressed ? 0.22 : 0.28);
                ctx.fillStyle = info.val === 1 ? COLOR_HIGH : '#475569';
                ctx.beginPath();
                ctx.arc(cx, 0, plungerR, 0, Math.PI * 2);
                ctx.fill();
            }

            if (effectiveGridPx >= 2) {
                const hasHotkey = !!comp.props?.hotkey;
                const kw = Math.min(boxH, gs * 2.2);
                const effShowLabel = resolveTriMode(comp.labelMode, showCompLabels);
                if (effShowLabel && comp.props?.label) {
                    const side = resolveCompLabelSide(comp, compLabelSide);
                    const fontPx = Math.max(7, Math.round(resolveLabelSizeUnits(comp, compLabelSize) * gs));
                    const labelOnHotkeySide = hasHotkey && ((sx === 1 && side === 'left') || (sx === -1 && side === 'right'));
                    const leftBound = labelOnHotkeySide ? boxX - kw - gs * 0.45 : boxX;
                    const rightBound = Math.max(boxX + boxW, 0);
                    drawExternalLabel(
                        ctx,
                        comp.props.label,
                        { left: leftBound, right: rightBound, top: -boxH / 2, bottom: boxH / 2 },
                        side,
                        gs,
                        sx,
                        sy,
                        { fontPx, color: '#cbd5e1', pad: gs * 0.55 }
                    );
                }
                if (comp.props?.hotkey) {
                    const keyTxt = comp.props.hotkey.toUpperCase();
                    const kw = Math.min(boxH, gs * 2.2);
                    const kh = kw;
                    const kx = boxX - kw - gs * 0.45;
                    const ky = -kh / 2;
                    ctx.fillStyle = '#0f172a';
                    ctx.strokeStyle = COLOR_ACCENT;
                    ctx.lineWidth = 1;
                    ctx.beginPath();
                    ctx.roundRect(kx, ky, kw, kh, 3);
                    ctx.fill();
                    ctx.stroke();
                    ctx.fillStyle = '#bae6fd';
                    ctx.font = `bold ${Math.max(8, Math.round(kh * 0.64))}px monospace`;
                    drawUprightText(ctx, keyTxt, kx + kw / 2, 0.5, sx, sy, 'center', 'middle');
                }
            }
            break;
        }

        case 'LED_PROBE': {
            const info = pinInfos[0];
            const cx = layout.centerX * gs;
            const r = layout.radiusUnits * gs;

            if (layout.lead > 0) {
                ctx.lineWidth = 2.0;
                ctx.strokeStyle = info.color;
                ctx.beginPath();
                ctx.moveTo(0, 0);
                ctx.lineTo(cx - r, 0);
                ctx.stroke();
            }

            const dc = getDisplayColor(comp.props?.color);
            if (info.val === 1 && !info.isError) {
                ctx.fillStyle = dc.glow;
                ctx.beginPath();
                ctx.arc(cx, 0, r * 1.45, 0, Math.PI * 2);
                ctx.fill();
            }

            ctx.fillStyle = info.isError ? 'rgba(239, 68, 68, 0.38)' : info.val === 1 ? dc.on : '#1e293b';
            ctx.strokeStyle = info.isError ? COLOR_ERROR : info.val === 1 ? dc.border : '#64748b';
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.arc(cx, 0, r, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            const effLedLabel = resolveTriMode(comp.labelMode, showCompLabels);
            if (effectiveGridPx >= 3 && effLedLabel && comp.props?.label) {
                const side = resolveCompLabelSide(comp, compLabelSide);
                const fontPx = Math.max(7, Math.round(resolveLabelSizeUnits(comp, compLabelSize) * gs));
                drawExternalLabel(
                    ctx,
                    comp.props.label,
                    { left: Math.min(cx - r, 0), right: cx + r, top: -r, bottom: r },
                    side,
                    gs,
                    sx,
                    sy,
                    { fontPx, color: '#cbd5e1', pad: 4 }
                );
            }
            break;
        }

        case 'SEVEN_SEG': {
            const bw = layout.width * gs;
            const bh = layout.height * gs;
            const hasErr = pinInfos.some((p) => p.isError);

            ctx.fillStyle = '#0f172a';
            ctx.strokeStyle = hasErr ? COLOR_ERROR : '#475569';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.roundRect(0, 0, bw, bh, 5);
            ctx.fill();
            ctx.stroke();

            // Leave clean margin on whichever side carries pin labels, then preserve 7-seg aspect ratio!
            const padL = layout.side === 'left' ? gs * 2.2 : gs * 1.2;
            const padR = layout.side === 'right' ? gs * 2.2 : gs * 1.2;
            const padT = layout.side === 'top' ? gs * 2.4 : gs * 1.2;
            const padB = layout.side === 'bottom' ? gs * 2.4 : gs * 1.2;

            const segVals = pinInfos.map((p) => (p.isError ? 0 : p.val));
            const dc = getDisplayColor(comp.props?.color);
            const glyphW = bw - padL - padR;
            const glyphH = bh - padT - padB;
            if (sx === 1 && sy === 1) {
                drawSevenSegmentGlyph(ctx, padL, padT, glyphW, glyphH, segVals, dc.on);
            } else {
                ctx.save();
                ctx.translate(padL + glyphW / 2, padT + glyphH / 2);
                ctx.scale(sx, sy);
                drawSevenSegmentGlyph(ctx, -glyphW / 2, -glyphH / 2, glyphW, glyphH, segVals, dc.on);
                ctx.restore();
            }

            if (effectiveGridPx >= 4) {
                ctx.fillStyle = '#94a3b8';
                ctx.font = `bold ${Math.max(7, Math.round(gs * 0.95))}px monospace`;
                for (let i = 0; i < layout.pins.length; i++) {
                    drawPinLabelInsideBox(ctx, layout.pins[i], gs, sx, sy);
                }
            }

            const eff7SegLabel = resolveTriMode(comp.labelMode, showCompLabels);
            if (effectiveGridPx >= 3 && eff7SegLabel && comp.props?.label) {
                const side = resolveCompLabelSide(comp, compLabelSide);
                const fontPx = Math.max(7, Math.round(resolveLabelSizeUnits(comp, compLabelSize) * gs));
                drawExternalLabel(
                    ctx,
                    comp.props.label,
                    { left: 0, right: bw, top: 0, bottom: bh },
                    side,
                    gs,
                    sx,
                    sy,
                    { fontPx, color: '#94a3b8', pad: 4 }
                );
            }
            break;
        }

        case 'BUS_DISPLAY': {
            const bw = layout.width * gs;
            const bh = layout.height * gs;
            const bits = Math.max(1, Math.min(16, Number(comp.props?.bits) || 5));
            const format = comp.props?.format || 'hex';
            const hasErr = pinInfos.some((p) => p.isError);

            let val = 0;
            for (let i = 0; i < pinInfos.length; i++) {
                if (!pinInfos[i].isError && pinInfos[i].val === 1) {
                    val |= 1 << i;
                }
            }

            ctx.fillStyle = '#0f172a';
            ctx.strokeStyle = hasErr ? COLOR_ERROR : '#475569';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.roundRect(0, 0, bw, bh, 4);
            ctx.fill();
            ctx.stroke();

            const text = hasErr ? 'ERR' : formatWord(val, bits, format);
            // Fit font cleanly into tight indicator box
            const maxFontByW = (bw - 8) / Math.max(1, text.length * 0.64);
            const maxFontByH = (bh - 6) * 0.72;
            const fontPx = Math.max(9, Math.min(22, Math.floor(Math.min(maxFontByW, maxFontByH))));

            const dc = getDisplayColor(comp.props?.color);
            ctx.fillStyle = hasErr ? COLOR_ERROR : dc.text;
            ctx.font = `bold ${fontPx}px monospace`;
            drawUprightText(ctx, text, bw / 2, bh / 2 + 0.5, sx, sy, 'center', 'middle');

            const effBusLabel = resolveTriMode(comp.labelMode, showCompLabels);
            if (effectiveGridPx >= 3 && effBusLabel && comp.props?.label) {
                const side = resolveCompLabelSide(comp, compLabelSide);
                const fontPx = Math.max(7, Math.round(resolveLabelSizeUnits(comp, compLabelSize) * gs));
                drawExternalLabel(
                    ctx,
                    comp.props.label,
                    { left: 0, right: bw, top: 0, bottom: bh },
                    side,
                    gs,
                    sx,
                    sy,
                    { fontPx, color: '#94a3b8', pad: 4 }
                );
            }
            break;
        }

        case 'ROM':
        case 'RAM': {
            const bw = layout.width * gs;
            const bh = layout.height * gs;
            const isRom = comp.moduleId === 'ROM';
            const addrBits = Number(comp.props?.addrBits) || (isRom ? 8 : 5);
            const dataBits = clampDataBits(comp.props?.dataBits ?? 5);
            const memState = view?.compToBehavioralState?.get(comp.id);
            const activeAddr = memState ? memState.lastAddr : 0;

            ctx.fillStyle = 'rgba(22, 32, 50, 0.96)';
            ctx.strokeStyle = isRom ? '#a78bfa' : '#38bdf8';
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.roundRect(0, 0, bw, bh, 5);
            ctx.fill();
            ctx.stroke();

            if (effectiveGridPx >= 3) {
                const effMemLabel = resolveTriMode(comp.labelMode, showCompLabels);
                if (effMemLabel) {
                    const title = comp.props?.label || comp.moduleId;
                    const fontPx = Math.max(7, Math.round(resolveLabelSizeUnits(comp, compLabelSize) * gs));
                    ctx.fillStyle = '#f8fafc';
                    ctx.font = `bold ${fontPx}px sans-serif`;
                    drawUprightText(ctx, title, bw / 2, bh / 2 - gs * 1.6, sx, sy, 'center', 'middle');
                }

                const sub = isRom
                    ? `${1 << addrBits}×${dataBits}`
                    : `${1 << addrBits}×${dataBits} ${comp.props?.trigger === 'level' ? 'LVL' : 'EDGE'}`;
                ctx.fillStyle = isRom ? '#c4b5fd' : '#7dd3fc';
                ctx.font = `bold ${Math.max(8, Math.round(gs * 1.15))}px monospace`;
                drawUprightText(ctx, sub, bw / 2, bh / 2 + gs * 0.2, sx, sy, 'center', 'middle');

                const addrHex = formatWord(activeAddr, addrBits, 'hex');
                ctx.fillStyle = '#4ade80';
                ctx.font = `bold ${Math.max(8, Math.round(gs * 1.15))}px monospace`;
                drawUprightText(ctx, `@${addrHex}`, bw / 2, bh / 2 + gs * 2.0, sx, sy, 'center', 'middle');
            }

            if (effectiveGridPx >= 4) {
                ctx.fillStyle = '#cbd5e1';
                ctx.font = `bold ${Math.max(7, Math.round(gs * 0.9))}px monospace`;
                for (let i = 0; i < layout.pins.length; i++) {
                    drawPinLabelInsideBox(ctx, layout.pins[i], gs, sx, sy);
                }
            }
            break;
        }

        case 'PORT': {
            const info = pinInfos[0];
            const isInteractiveInput =
                isSubmoduleStandalone && !!compilation?.standaloneInputPorts?.has(comp.id);

            ctx.fillStyle = info.isError
                ? 'rgba(239, 68, 68, 0.25)'
                : info.val === 1
                    ? 'rgba(34, 197, 94, 0.28)'
                    : '#1e293b';
            ctx.strokeStyle = info.isError
                ? COLOR_ERROR
                : info.val === 1
                    ? COLOR_HIGH
                    : COLOR_STROKE;
            ctx.lineWidth = isInteractiveInput ? 1.8 : 1.5;
            const r = gs * 0.72;
            ctx.beginPath();
            ctx.moveTo(0, -r);
            ctx.lineTo(r, 0);
            ctx.lineTo(0, r);
            ctx.lineTo(-r, 0);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            // Subtle center dot distinguishes clickable standalone input ports from read-only outputs
            if (isInteractiveInput && !info.isError && effectiveGridPx >= 4) {
                ctx.fillStyle = info.val === 1 ? '#bbf7d0' : '#94a3b8';
                ctx.beginPath();
                ctx.arc(0, 0, Math.max(1.4, r * 0.28), 0, Math.PI * 2);
                ctx.fill();
            }

            const effPortLabel = resolveTriMode(comp.labelMode, showCompLabels);
            if (effectiveGridPx >= 4 && effPortLabel) {
                const side = resolveCompLabelSide(comp, compLabelSide);
                const fontPx = Math.max(7, Math.round(resolveLabelSizeUnits(comp, compLabelSize) * gs));
                drawExternalLabel(
                    ctx,
                    comp.props?.label || 'P',
                    { left: -r, right: r, top: -r, bottom: r },
                    side,
                    gs,
                    sx,
                    sy,
                    { fontPx, color: '#e2e8f0', pad: 3, fontWeight: 'bold', fontFamily: 'monospace' }
                );
            }
            break;
        }

        case 'TEXT': {
            const text = String(comp.props?.text || 'LABEL');
            const textSize = Math.max(0.5, Math.min(64, Number(comp.props?.textSize) || 2));
            const fontPx = Math.max(6, Math.round(textSize * gs));
            ctx.fillStyle = '#cbd5e1';
            ctx.font = `700 ${fontPx}px sans-serif`;
            drawUprightText(ctx, text, 0, 2, sx, sy, 'left', 'top');
            break;
        }
    }

    // Pin terminal dots (skip center dot on flush lead=0 LED_PROBE so matrix pixel stays clean)
    const hideFlushLedDot = comp.moduleId === 'LED_PROBE' && layout.lead === 0;
    if (!hideFlushLedDot && effectiveGridPx >= 4 && layout.pins.length > 0) {
        for (let i = 0; i < layout.pins.length; i++) {
            const p = layout.pins[i];
            ctx.fillStyle = pinInfos[i].color;
            ctx.beginPath();
            ctx.arc(p.dx * gs, p.dy * gs, 2.3, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    ctx.restore();
}

function drawModuleInstance(ctx, comp, opts) {
    const {
        project,
        compilation,
        view,
        instancePath,
        gridSize: gs,
        effectiveGridPx,
        viewRect = null,
        metricsCache = null,
        visitingModIds = null,
        isSelected,
        showInternals,
        xrayMaxDepth = 0,
        xrayAutoLod = true,
        showModuleLabels,
        moduleLabelPos,
        moduleLabelPlacement,
        moduleLabelSize,
        showCompLabels,
        compLabelSide,
        compLabelSize,
        showModuleBg,
        showSwitchInternals,
        showInputBg,
        showScaleTags,
        transistorFx,
        transistorTracker,
        nowMs,
        pressedButtons,
        clockAnim,
        depth,
    } = opts;

    const mod = resolveModuleDef(project, comp.moduleId, STANDARD_MODULES);
    if (!mod) return;

    const metrics = getModuleMetrics(mod, project, comp.scaleShift, STANDARD_MODULES, new Set(), metricsCache);
    const childPath = `${instancePath}/${comp.id}`;
    const childView = compilation?.instanceViews.get(childPath);
    const isEmulated = !!(comp.useEmulation && mod.emulatorId);

    const effectiveXRay = resolveTriMode(comp.xrayMode, showInternals);
    const effectiveModuleBg = resolveTriMode(comp.bgMode, showModuleBg);
    const effectiveShowLabel = resolveTriMode(comp.labelMode, showModuleLabels);
    const effectiveShowScaleTag = resolveTriMode(comp.scaleTagMode, showScaleTags);

    const screenW = metrics.width * effectiveGridPx;
    const screenH = metrics.height * effectiveGridPx;
    const screenMax = Math.max(screenW, screenH);
    const screenMin = Math.min(screenW, screenH);

    // Depth check: 0 = unlimited (guarded by MAX_SAFE_XRAY_DEPTH + cycle guard)
    const depthLimit = xrayMaxDepth > 0
        ? Math.min(xrayMaxDepth, MAX_SAFE_XRAY_DEPTH)
        : MAX_SAFE_XRAY_DEPTH;
    const withinDepth = depth < depthLimit && !(visitingModIds && visitingModIds.has(mod.id));

    // Screen-space LOD: purely driven by rendered pixel size, never by nesting depth
    const lodAllowsXRay = !xrayAutoLod || (screenMax >= 16 && screenMin >= 8);
    const childViewRect = viewRect ? computeChildViewRect(viewRect, comp, metrics) : null;
    const boxInViewport = !viewRect || childViewRect !== null;
    const canXRay = effectiveXRay && !isEmulated && !!childView && withinDepth && lodAllowsXRay && boxInViewport;

    const sx = comp.flipX ? -1 : 1;
    const sy = comp.flipY ? -1 : 1;

    ctx.save();
    ctx.translate(comp.x * gs, comp.y * gs);
    ctx.rotate((comp.rotation * Math.PI) / 2);
    if (sx !== 1 || sy !== 1) ctx.scale(sx, sy);

    const bw = metrics.width * gs;
    const bh = metrics.height * gs;

    ctx.fillStyle = canXRay
        ? (effectiveModuleBg ? 'rgba(30, 41, 59, 0.72)' : 'transparent')
        : 'rgba(30, 41, 59, 0.92)';
    ctx.strokeStyle = isSelected
        ? COLOR_ACCENT
        : metrics.hasPinCollision
            ? COLOR_WARN
            : isEmulated
                ? '#a78bfa'
                : '#64748b';
    ctx.lineWidth = isSelected ? 2.2 : 1.5;

    if (xrayAutoLod && screenMax < 6) {
        if (ctx.fillStyle !== 'rgba(0, 0, 0, 0)') ctx.fillRect(0, 0, bw, bh);
        ctx.strokeRect(0, 0, bw, bh);
        ctx.restore();
        return;
    }

    ctx.beginPath();
    ctx.roundRect(0, 0, bw, bh, 5);
    if (ctx.fillStyle !== 'rgba(0, 0, 0, 0)') ctx.fill();
    ctx.stroke();

    if (canXRay) {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(1, 1, bw - 2, bh - 2, 4);
        ctx.clip();

        ctx.scale(metrics.scale, metrics.scale);
        ctx.translate(-metrics.originX * gs, -metrics.originY * gs);

        if (visitingModIds) visitingModIds.add(mod.id);
        drawSchematicContent(ctx, {
            moduleDef: mod,
            project,
            compilation,
            view: childView,
            instancePath: childPath,
            gridSize: gs,
            effectiveGridPx: effectiveGridPx * metrics.scale,
            viewRect: childViewRect,
            metricsCache,
            visitingModIds,
            selection: null,
            showInternals: effectiveXRay,
            xrayMaxDepth,
            xrayAutoLod,
            showModuleLabels,
            moduleLabelPos,
            moduleLabelPlacement,
            moduleLabelSize,
            showCompLabels,
            compLabelSide,
            compLabelSize,
            showModuleBg,
            showSwitchInternals,
            showInputBg,
            showScaleTags,
            transistorFx,
            transistorTracker,
            nowMs,
            pressedButtons,
            clockAnim,
            isRoot: false,
            isSubmoduleStandalone: false,
            standalonePortStates: null,
            depth: depth + 1,
        });
        if (visitingModIds) visitingModIds.delete(mod.id);
        ctx.restore();
    }

    if (effectiveGridPx >= 3) {
        let labelDrawnInfo = null;
        if (effectiveShowLabel) {
            const customLabel = (comp.props?.label || '').trim();
            const title = customLabel || mod.name;
            const effPos = (comp.labelPos && comp.labelPos !== 'inherit') ? comp.labelPos : moduleLabelPos;
            const effPlace = (comp.labelPlacement && comp.labelPlacement !== 'inherit') ? comp.labelPlacement : moduleLabelPlacement;
            const fontPx = Math.max(7, Math.round(resolveLabelSizeUnits(comp, moduleLabelSize) * gs));
            labelDrawnInfo = drawModuleLabel(ctx, title, bw, bh, effPos, effPlace, fontPx, gs, sx, sy, canXRay, isEmulated);
        }

        if (effectiveShowScaleTag && metrics.shift !== 0 && bw >= 22 && bh >= 16) {
            const scaleText = formatScaleMultiplier(metrics.scale);
            const tagFont = Math.max(7, Math.min(11, Math.round(gs * 0.95)));
            ctx.fillStyle = 'rgba(148, 163, 184, 0.8)';
            ctx.font = `600 ${tagFont}px monospace`;
            const labelBlocksBottomRight =
                labelDrawnInfo &&
                labelDrawnInfo.effPos === 'bottom-right' &&
                !labelDrawnInfo.isOutside;
            const vLeft = sx === -1 ? bw : 0;
            const vRight = sx === -1 ? 0 : bw;
            const vBottom = sy === -1 ? 0 : bh;
            const tagX = labelBlocksBottomRight ? vLeft + 4 * sx : vRight - 4 * sx;
            const tagY = vBottom - 3 * sy;
            const tagAlign = labelBlocksBottomRight ? 'left' : 'right';
            drawVisualText(ctx, scaleText, tagX, tagY, sx, sy, tagAlign, 'bottom');
        }

        if (isEmulated) {
            const emu = EMULATORS[mod.emulatorId];
            const expected = emu ? [...emu.inPorts, ...emu.outPorts] : [];
            const labels = new Set(metrics.pins.map((p) => p.name));
            const matched = expected.filter((l) => labels.has(l)).length;
            ctx.fillStyle = matched === expected.length ? '#c4b5fd' : COLOR_WARN;
            ctx.font = `bold ${Math.max(8, Math.round(gs * 1.1))}px monospace`;
            drawUprightText(ctx, `EMU ${mod.emulatorId} (${matched}/${expected.length})`, bw / 2, bh / 2 + 9 * sy, sx, sy, 'center', 'middle');
        }

        if (metrics.hasPinCollision) {
            ctx.fillStyle = COLOR_WARN;
            ctx.font = 'bold 10px sans-serif';
            drawUprightText(ctx, '! Pin overlap at this scale', bw / 2, sy === -1 ? 3 : bh - 3, sx, sy, 'center', sy === -1 ? 'top' : 'bottom');
        }
    }

    if (!xrayAutoLod || effectiveGridPx >= 2.2) {
        const drawPinStroke = !xrayAutoLod || effectiveGridPx >= 4;
        for (const pin of metrics.pins) {
            const [rx, ry] = transformOffset(pin.dx, pin.dy, comp.rotation, comp.flipX, comp.flipY);
            const info = getPointNetInfo(view, compilation, comp.x + rx, comp.y + ry);

            ctx.fillStyle = info.color;
            ctx.beginPath();
            ctx.arc(pin.dx * gs, pin.dy * gs, 3.0, 0, Math.PI * 2);
            ctx.fill();
            if (drawPinStroke) {
                ctx.strokeStyle = '#0f172a';
                ctx.lineWidth = 1.1;
                ctx.stroke();
            }

            if (!canXRay && effectiveGridPx >= 4) {
                ctx.fillStyle = '#cbd5e1';
                ctx.font = `bold ${Math.max(8, Math.round(gs * 1.1))}px monospace`;
                const onRight = pin.dx >= metrics.width;
                const onLeft = pin.dx <= 0;
                const align = onRight ? 'right' : onLeft ? 'left' : 'center';
                const padX = onRight ? -6 : onLeft ? 6 : 0;
                const padY = !onLeft && !onRight ? (pin.dy <= 0 ? 10 : -10) : 0;
                drawUprightText(ctx, pin.name, pin.dx * gs + padX, pin.dy * gs + padY, sx, sy, align, 'middle');
            }
        }
    }

    ctx.restore();
}

function drawWireDraft(ctx, draft, gs) {
    const segs = buildBusWireSegments(
        draft.x1,
        draft.y1,
        draft.x2,
        draft.y2,
        draft.lanes || 1,
        !!draft.flipCorner,
        draft.pitch || 1
    );
    if (segs.length === 0) return;

    ctx.save();
    ctx.strokeStyle = COLOR_ACCENT;
    ctx.lineWidth = 2.0;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    for (const s of segs) {
        ctx.moveTo(s.x1 * gs, s.y1 * gs);
        ctx.lineTo(s.x2 * gs, s.y2 * gs);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = COLOR_ACCENT;
    for (const s of segs) {
        ctx.beginPath();
        ctx.arc(s.x1 * gs, s.y1 * gs, 2.4, 0, Math.PI * 2);
        ctx.arc(s.x2 * gs, s.y2 * gs, 2.4, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.restore();
}

function drawDiodeDraft(ctx, draft, gs) {
    if (draft.x1 === draft.x2 && draft.y1 === draft.y2) return;
    const inX = (draft.reversed ? draft.x2 : draft.x1) * gs;
    const inY = (draft.reversed ? draft.y2 : draft.y1) * gs;
    const outX = (draft.reversed ? draft.x1 : draft.x2) * gs;
    const outY = (draft.reversed ? draft.y1 : draft.y2) * gs;
    const mx = (inX + outX) / 2;
    const my = (inY + outY) / 2;
    const halfLen = Math.hypot(outX - inX, outY - inY) / 2;
    const angle = Math.atan2(outY - inY, outX - inX);
    const b = Math.max(2.4, Math.min(2 * gs * 0.64, halfLen * 0.52));

    ctx.save();
    ctx.globalAlpha = 0.85;
    ctx.translate(mx, my);
    ctx.rotate(angle);

    ctx.strokeStyle = COLOR_ACCENT;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(-halfLen, 0);
    ctx.lineTo(-b, 0);
    ctx.moveTo(b, 0);
    ctx.lineTo(halfLen, 0);
    ctx.stroke();

    ctx.fillStyle = 'rgba(56, 189, 248, 0.2)';
    ctx.strokeStyle = COLOR_ACCENT;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(b, -b);
    ctx.lineTo(b, b);
    ctx.lineTo(-b * 0.94, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Cathode bar
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.moveTo(-b, -b * 1.08);
    ctx.lineTo(-b, b * 1.08);
    ctx.stroke();

    // Endpoint dots
    ctx.fillStyle = COLOR_ACCENT;
    ctx.beginPath();
    ctx.arc(-halfLen, 0, 2.8, 0, Math.PI * 2);
    ctx.arc(halfLen, 0, 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}
