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
    getPointNetInfo,
} from './shared.js';
import { drawGrid } from './grid.js';
import { drawWireHygiene, drawWireDraft, drawDiodeDraft } from './draw-drafts.js';
import { drawPrimitive } from './draw-primitive.js';
import { drawModuleInstance } from './draw-module.js';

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

    const metricsCache = new Map();
    const animState = { active: false };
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
        showGateInternals,
        showGateBg,
        showGateSymbols,
        showSwitchInternals,
        showInputBg,
        showScaleTags,
        transistorFx,
        transistorTracker,
        nowMs,
        pressedButtons,
        clockAnim,
        animState,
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
            showGateInternals,
            showGateBg,
            showGateSymbols,
            showSwitchInternals,
            showInputBg,
            showScaleTags,
            transistorFx: 'off',
            transistorTracker: null,
            nowMs,
            pressedButtons,
            clockAnim: null,
            animState: null,
            isRoot: true,
            isSubmoduleStandalone: false,
            standalonePortStates,
            depth: 0,
        });
        ctx.restore();
    }

    ctx.restore();
    return { hasActiveAnimations: animState.active };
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
        showGateInternals,
        showGateBg,
        showGateSymbols,
        showSwitchInternals,
        showInputBg,
        showScaleTags,
        transistorFx,
        transistorTracker,
        nowMs,
        pressedButtons,
        clockAnim,
        animState,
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
            showGateInternals,
            showGateBg,
            showGateSymbols,
            showSwitchInternals,
            showInputBg,
            showScaleTags,
            transistorFx,
            transistorTracker,
            nowMs,
            pressedButtons,
            clockAnim,
            animState,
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
        showGateInternals,
        showGateBg,
        showGateSymbols,
        showSwitchInternals,
        showInputBg,
        showScaleTags,
        transistorFx,
        transistorTracker,
        nowMs,
        pressedButtons,
        clockAnim,
        animState,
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
            showGateInternals,
            showGateBg,
            showGateSymbols,
            showSwitchInternals,
            showInputBg,
            transistorFx,
            transistorTracker,
            nowMs,
            pressedButtons,
            clockAnim,
            animState,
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
            showGateInternals,
            showGateBg,
            showGateSymbols,
            showSwitchInternals,
            showInputBg,
            showScaleTags,
            transistorFx,
            transistorTracker,
            nowMs,
            pressedButtons,
            clockAnim,
            animState,
            isRoot,
            depth,
        }, drawSchematicContent);
    }
}
