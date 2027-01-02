import {
    resolveModuleDef,
    getModuleMetrics,
    transformOffset,
    formatScaleMultiplier,
} from '../geometry.js';
import { STANDARD_MODULES, EMULATORS } from '../../ics/index.js';
import {
    COLOR_ACCENT,
    COLOR_WARN,
    MAX_SAFE_XRAY_DEPTH,
    getPointNetColor,
    resolveTriMode,
    computeChildViewRect,
} from './shared.js';
import { drawDistinctiveGate } from './draw-gates.js';
import { drawFlipFlopSymbol } from './draw-flipflops.js';
import {
    drawUprightText,
    drawVisualText,
    resolveLabelSizeUnits,
    resolveModuleLabelConfig,
    drawModuleLabel,
} from './labels.js';

function countMatchedEmulatorPins(emu, pins) {
    if (!emu) return { matched: 0, total: 0 };
    const inPorts = emu.inPorts;
    const outPorts = emu.outPorts;
    let matched = 0;
    for (let i = 0; i < inPorts.length; i++) {
        const name = inPorts[i];
        for (let j = 0; j < pins.length; j++) {
            if (pins[j].name === name) {
                matched++;
                break;
            }
        }
    }
    for (let i = 0; i < outPorts.length; i++) {
        const name = outPorts[i];
        for (let j = 0; j < pins.length; j++) {
            if (pins[j].name === name) {
                matched++;
                break;
            }
        }
    }
    return { matched, total: inPorts.length + outPorts.length };
}

export function drawModuleInstance(ctx, comp, frameCtx, scope, isSelected, drawSchematicContentFn) {
    const {
        project,
        compilation,
        gridSize: gs,
        metricsCache,
        visitingModIds,
        xrayMaxDepth,
        xrayAutoLod,
        showModuleLabels,
        moduleLabelPosBox,
        moduleLabelPlacementBox,
        moduleLabelPosXray,
        moduleLabelPlacementXray,
        moduleLabelSize,
        showModuleBg,
        showFlipFlopBg,
        showFlipFlopSymbols,
        showGateBg,
        showGateSymbols,
        showScaleTags,
    } = frameCtx;
    const {
        view,
        instancePath,
        effectiveGridPx,
        viewRect,
        showInternals,
        showFlipFlopInternals,
        showGateInternals,
        depth,
    } = scope;

    const mod = resolveModuleDef(project, comp.moduleId, STANDARD_MODULES);
    if (!mod) return;

    const metrics = getModuleMetrics(mod, project, comp.scaleShift, STANDARD_MODULES, null, metricsCache);
    const childPath = `${instancePath}/${comp.id}`;
    const childView = compilation?.instanceViews.get(childPath);
    const isEmulated = !!(comp.useEmulation && mod.emulatorId);

    const isGate = !!mod.isGate;
    const isFlipFlop = !!mod.isFlipFlop;
    const isSymbolic = isGate || isFlipFlop;
    const defaultXRay = isGate
        ? showGateInternals
        : isFlipFlop
            ? showFlipFlopInternals
            : showInternals;
    const defaultBg = isGate
        ? showGateBg
        : isFlipFlop
            ? showFlipFlopBg
            : showModuleBg;
    const defaultSymbols = isGate
        ? !!showGateSymbols
        : isFlipFlop
            ? !!showFlipFlopSymbols
            : false;
    const effectiveXRay = resolveTriMode(comp.xrayMode, defaultXRay);
    const effectiveModuleBg = resolveTriMode(comp.bgMode, defaultBg);
    const effectiveShowLabel = resolveTriMode(comp.labelMode, showModuleLabels);
    const effectiveShowScaleTag = resolveTriMode(comp.scaleTagMode, showScaleTags);
    const effectiveSymbolMode = comp.symbolMode === 'symbol'
        ? true
        : comp.symbolMode === 'box'
            ? false
            : defaultSymbols;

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

    // Render schematic symbol for Logic Gates and Latches/Flip-Flops when not X-Rayed
    const renderGateSym = isGate && !!mod.gateSymbol && effectiveSymbolMode && !canXRay;
    const renderFfSym = isFlipFlop && !!mod.ffSymbol && effectiveSymbolMode && !canXRay;
    if (renderGateSym || renderFfSym) {
        if (xrayAutoLod && screenMax < 6) {
            ctx.fillStyle = 'rgba(30, 41, 59, 0.92)';
            ctx.strokeStyle = isSelected ? COLOR_ACCENT : '#94a3b8';
            ctx.lineWidth = isSelected ? 2.0 : 1.3;
            ctx.fillRect(0, 0, bw, bh);
            ctx.strokeRect(0, 0, bw, bh);
            ctx.restore();
            return;
        }
        const symOpts = {
            compilation,
            view,
            gridSize: gs,
            effectiveGridPx,
            xrayAutoLod,
            isSelected,
            isEmulated,
            effectiveShowLabel,
            effectiveShowScaleTag,
            moduleLabelPosBox,
            moduleLabelPlacementBox,
            moduleLabelPosXray,
            moduleLabelPlacementXray,
            moduleLabelSize,
            sx,
            sy,
        };
        if (renderGateSym) {
            drawDistinctiveGate(ctx, comp, mod, metrics, symOpts);
        } else {
            drawFlipFlopSymbol(ctx, comp, mod, metrics, symOpts);
        }
        ctx.restore();
        return;
    }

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
        drawSchematicContentFn(ctx, frameCtx, {
            moduleDef: mod,
            view: childView,
            instancePath: childPath,
            effectiveGridPx: effectiveGridPx * metrics.scale,
            viewRect: childViewRect,
            selection: null,
            showInternals: isSymbolic ? showInternals : effectiveXRay,
            showFlipFlopInternals: isFlipFlop ? effectiveXRay : showFlipFlopInternals,
            showGateInternals: isGate ? effectiveXRay : showGateInternals,
            isRoot: false,
            isSubmoduleStandalone: false,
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
            const { pos: effPos, placement: effPlace } = resolveModuleLabelConfig(comp, canXRay, {
                moduleLabelPosBox,
                moduleLabelPlacementBox,
                moduleLabelPosXray,
                moduleLabelPlacementXray,
            });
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
            const { matched, total } = countMatchedEmulatorPins(emu, metrics.pins);
            ctx.fillStyle = matched === total ? '#c4b5fd' : COLOR_WARN;
            ctx.font = `bold ${Math.max(8, Math.round(gs * 1.1))}px monospace`;
            drawUprightText(ctx, `EMU ${mod.emulatorId} (${matched}/${total})`, bw / 2, bh / 2 + 9 * sy, sx, sy, 'center', 'middle');
        }

        if (metrics.hasPinCollision) {
            ctx.fillStyle = COLOR_WARN;
            ctx.font = 'bold 10px sans-serif';
            drawUprightText(ctx, '! Pin overlap at this scale', bw / 2, sy === -1 ? 3 : bh - 3, sx, sy, 'center', sy === -1 ? 'top' : 'bottom');
        }
    }

    if (!xrayAutoLod || effectiveGridPx >= 2.2) {
        const drawPinStroke = !xrayAutoLod || effectiveGridPx >= 4;
        for (let i = 0; i < metrics.pins.length; i++) {
            const pin = metrics.pins[i];
            const [rx, ry] = transformOffset(pin.dx, pin.dy, comp.rotation, comp.flipX, comp.flipY);
            const pinColor = getPointNetColor(view, compilation, comp.x + rx, comp.y + ry);

            ctx.fillStyle = pinColor;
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
