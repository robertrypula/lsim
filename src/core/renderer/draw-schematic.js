import { COLOR_HIGH, COLOR_ERROR, COLOR_STROKE, resolveTriMode } from './shared.js';
import {
    drawUprightText,
    resolveCompLabelSide,
    resolveLabelSizeUnits,
    drawExternalLabel,
} from './labels.js';

export function drawPort(ctx, comp, env) {
    const {
        compilation,
        gs,
        effectiveGridPx,
        pinInfos,
        sx,
        sy,
        showCompLabels,
        compLabelSide,
        compLabelSize,
        isSubmoduleStandalone,
    } = env;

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
}

export function drawTextNote(ctx, comp, env) {
    const { gs, sx, sy } = env;

    const text = String(comp.props?.text || 'LABEL');
    const textSize = Math.max(0.5, Math.min(64, Number(comp.props?.textSize) || 2));
    const fontPx = Math.max(6, Math.round(textSize * gs));
    ctx.fillStyle = '#cbd5e1';
    ctx.font = `700 ${fontPx}px sans-serif`;
    drawUprightText(ctx, text, 0, 2, sx, sy, 'left', 'top');
}
