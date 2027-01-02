import { isPrimitive } from '../model.js';
import {
    resolveModuleDef,
    getComponentWorldPins,
    getComponentWorldBounds,
} from '../geometry.js';
import { STANDARD_MODULES } from '../../ics/index.js';
import {
    COLOR_HIGH,
    COLOR_LOW,
    COLOR_ERROR,
    COLOR_ACCENT,
    COLOR_STROKE,
    getPointNetColor,
} from './shared.js';
import { drawGrid } from './grid.js';
import { drawWireHygiene, drawWireDraft, drawDiodeDraft } from './draw-drafts.js';
import { createPrimitiveEnv, drawPrimitive } from './draw-primitive.js';
import { drawModuleInstance } from './draw-module.js';

function strokeWireBatch(ctx, list, color, lineWidth, gridSize) {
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
}

function fillDotBatch(ctx, coords, color, radius, gridSize) {
    if (coords.length === 0) return;
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < coords.length; i += 2) {
        const x = coords[i] * gridSize;
        const y = coords[i + 1] * gridSize;
        ctx.moveTo(x + radius, y);
        ctx.arc(x, y, radius, 0, Math.PI * 2);
    }
    ctx.fill();
}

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
        moduleLabelPosBox = 'center',
        moduleLabelPlacementBox = 'inside',
        moduleLabelPosXray = 'top',
        moduleLabelPlacementXray = 'outside',
        moduleLabelSize = 1.5,
        showCompLabels = true,
        compLabelSide = 'auto',
        compLabelSize = 1.5,
        showHotkeys = true,
        hotkeyPlacement = 'outside',
        hotkeySide = 'auto',
        showModuleBg = true,
        showFlipFlopInternals = false,
        showFlipFlopBg = true,
        showFlipFlopSymbols = true,
        showGateInternals = false,
        showGateBg = true,
        showGateSymbols = true,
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
    if (!moduleDef) return { hasActiveAnimations: false };

    ctx.save();
    ctx.fillStyle = '#0b1120';
    ctx.fillRect(0, 0, width, height);

    const gridPx = camera.gridSize * camera.zoom;
    ctx.translate(camera.offsetX, camera.offsetY);

    drawGrid(ctx, width, height, camera, gridSnap);
    ctx.scale(camera.zoom, camera.zoom);

    const metricsCache = compilation?.metricsCache || new Map();
    const animState = { active: false };
    const rootViewRect = {
        minX: -camera.offsetX / gridPx,
        minY: -camera.offsetY / gridPx,
        maxX: (width - camera.offsetX) / gridPx,
        maxY: (height - camera.offsetY) / gridPx,
    };

    const frameCtx = {
        project,
        compilation,
        gridSize: camera.gridSize,
        metricsCache,
        visitingModIds: new Set([moduleDef.id]),
        xrayMaxDepth,
        xrayAutoLod,
        showModuleLabels,
        moduleLabelPosBox,
        moduleLabelPlacementBox,
        moduleLabelPosXray,
        moduleLabelPlacementXray,
        moduleLabelSize,
        showCompLabels,
        compLabelSide,
        compLabelSize,
        showHotkeys,
        hotkeyPlacement,
        hotkeySide,
        showModuleBg,
        showFlipFlopBg,
        showFlipFlopSymbols,
        showGateBg,
        showGateSymbols,
        showSwitchInternals,
        showInputBg,
        showScaleTags,
        transistorFx,
        transistorTracker,
        nowMs,
        pressedButtons,
        standalonePortStates,
        clockAnim,
        animState,
    };

    const rootScope = {
        moduleDef,
        view: compilation.instanceViews.get('root'),
        instancePath: 'root',
        effectiveGridPx: gridPx,
        viewRect: rootViewRect,
        selection,
        showInternals,
        showFlipFlopInternals,
        showGateInternals,
        isRoot: true,
        isSubmoduleStandalone: activeModuleId !== project.rootModuleId,
        depth: 0,
    };

    drawSchematicContent(ctx, frameCtx, rootScope);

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
        const px = snapPreview.x * camera.gridSize;
        const py = snapPreview.y * camera.gridSize;
        ctx.save();
        ctx.strokeStyle = COLOR_ACCENT;
        ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
        ctx.lineWidth = 1.6 / camera.zoom;
        const r = Math.max(4.5, 6 / camera.zoom);
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
    }

    if (marquee) {
        const x = Math.min(marquee.x1, marquee.x2) * camera.gridSize;
        const y = Math.min(marquee.y1, marquee.y2) * camera.gridSize;
        const w = Math.abs(marquee.x2 - marquee.x1) * camera.gridSize;
        const h = Math.abs(marquee.y2 - marquee.y1) * camera.gridSize;
        ctx.save();
        ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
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
        const ghostFrame = {
            ...frameCtx,
            visitingModIds: null,
            xrayMaxDepth: 0,
            transistorFx: 'off',
            transistorTracker: null,
            clockAnim: null,
            animState: null,
        };
        const ghostScope = {
            moduleDef: null,
            view: null,
            instancePath: 'ghost',
            effectiveGridPx: gridPx,
            viewRect: null,
            selection: null,
            showInternals: false,
            showFlipFlopInternals: false,
            showGateInternals: false,
            isRoot: true,
            isSubmoduleStandalone: false,
            depth: 0,
        };
        if (isPrimitive(ghost.moduleId)) {
            drawPrimitive(ctx, ghost, ghostFrame, ghostScope, false);
        } else {
            drawModuleInstance(ctx, ghost, ghostFrame, ghostScope, false, drawSchematicContent);
        }
        ctx.restore();
    }

    ctx.restore();
    return { hasActiveAnimations: animState.active };
}

function drawSchematicContent(ctx, frameCtx, scope) {
    const {
        project,
        compilation,
        gridSize,
        metricsCache,
        xrayAutoLod,
        moduleLabelSize,
        compLabelSize,
    } = frameCtx;
    const {
        moduleDef,
        view,
        effectiveGridPx,
        viewRect,
        selection,
        isRoot,
    } = scope;

    const wirePad = Math.max(1.5, 8 / Math.max(0.25, effectiveGridPx));
    const wMinX = viewRect ? viewRect.minX - wirePad : -Infinity;
    const wMinY = viewRect ? viewRect.minY - wirePad : -Infinity;
    const wMaxX = viewRect ? viewRect.maxX + wirePad : Infinity;
    const wMaxY = viewRect ? viewRect.maxY + wirePad : Infinity;

    // Frustum-culled & color-batched wire rendering (at most 4 strokes per schematic level)
    const lowWires = [];
    const highWires = [];
    const errWires = [];
    const hasRootSel = isRoot && !!selection;
    const selWireSet = hasRootSel && selection.wires?.size > 0 ? selection.wires : null;
    const selWireEndSet = hasRootSel && selection.wireEnds?.size > 0 ? selection.wireEnds : null;
    const selWires = selWireSet ? [] : null;
    const selEndpoints = (selWireSet || selWireEndSet) ? [] : null;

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

        if (selEndpoints) {
            const isSel = !!selWireSet?.has(w.id);
            const end1Sel = !!selWireEndSet?.has(`${w.id}:1`);
            const end2Sel = !!selWireEndSet?.has(`${w.id}:2`);
            if (isSel || end1Sel) selEndpoints.push(w.x1, w.y1);
            if (isSel || end2Sel) selEndpoints.push(w.x2, w.y2);
            if (isSel) {
                selWires.push(w);
                continue;
            }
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
    strokeWireBatch(ctx, lowWires, COLOR_LOW, 1.8, gridSize);
    strokeWireBatch(ctx, highWires, COLOR_HIGH, 1.8, gridSize);
    strokeWireBatch(ctx, errWires, COLOR_ERROR, 2.4, gridSize);
    if (selWires) strokeWireBatch(ctx, selWires, COLOR_ACCENT, 2.8, gridSize);

    if (selEndpoints && selEndpoints.length > 0) {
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

    const selCompSet = hasRootSel && selection.components?.size > 0 ? selection.components : null;
    const primEnv = createPrimitiveEnv(frameCtx, scope);

    for (let i = 0; i < moduleDef.components.length; i++) {
        const comp = moduleDef.components[i];
        if (!isRoot && comp.moduleId === 'PORT') continue;

        if (viewRect) {
            const b = getComponentWorldBounds(comp, project, STANDARD_MODULES, metricsCache);
            if (b.maxX < cMinX || b.minX > cMaxX || b.maxY < cMinY || b.minY > cMaxY) continue;
        }

        const isSel = !!selCompSet?.has(comp.id);
        if (isPrimitive(comp.moduleId)) {
            drawPrimitive(ctx, comp, frameCtx, scope, isSel, primEnv);
        } else {
            drawModuleInstance(ctx, comp, frameCtx, scope, isSel, drawSchematicContent);
        }
    }

    // Endpoint handles for selected DIODEs & selected diode endpoints (drag to angle freely)
    if (hasRootSel && (selCompSet || selection.compEnds?.size > 0)) {
        const selCompEndSet = selection.compEnds;
        for (let i = 0; i < moduleDef.components.length; i++) {
            const comp = moduleDef.components[i];
            if (comp.moduleId !== 'DIODE') continue;
            const isSelComp = !!selCompSet?.has(comp.id);
            const end0Sel = !!selCompEndSet?.has(`${comp.id}:0`);
            const end1Sel = !!selCompEndSet?.has(`${comp.id}:1`);
            if (!isSelComp && !end0Sel && !end1Sel) continue;

            const pins = getComponentWorldPins(comp, project, STANDARD_MODULES, metricsCache);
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

    // Screen-space LOD, frustum culling, and color batching for junction dots (at most 3 fills per level)
    if (view?.junctionDots && view.junctionDots.length > 0 && (!xrayAutoLod || effectiveGridPx >= 2.5)) {
        const lowDots = [];
        const highDots = [];
        const errDots = [];
        const dots = view.junctionDots;
        for (let i = 0; i < dots.length; i++) {
            const jx = dots[i][0];
            const jy = dots[i][1];
            if (viewRect && (jx < wMinX || jx > wMaxX || jy < wMinY || jy > wMaxY)) continue;
            const color = getPointNetColor(view, compilation, jx, jy, COLOR_STROKE);
            if (color === COLOR_ERROR) errDots.push(jx, jy);
            else if (color === COLOR_HIGH) highDots.push(jx, jy);
            else lowDots.push(jx, jy);
        }
        fillDotBatch(ctx, lowDots, COLOR_STROKE, 2.6, gridSize);
        fillDotBatch(ctx, highDots, COLOR_HIGH, 2.6, gridSize);
        fillDotBatch(ctx, errDots, COLOR_ERROR, 2.6, gridSize);
    }
}
