import { getDisplayColor } from '../model.js';
import { formatWord } from '../memory-format.js';
import { COLOR_HIGH, COLOR_ERROR, resolveTriMode } from './shared.js';
import {
    drawUprightText,
    resolveCompLabelSide,
    resolveLabelSizeUnits,
    drawExternalLabel,
    drawPinLabelInsideBox,
} from './labels.js';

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

export function drawLedProbe(ctx, comp, env) {
    const {
        gs,
        effectiveGridPx,
        layout,
        pinInfos,
        sx,
        sy,
        showCompLabels,
        compLabelSide,
        compLabelSize,
    } = env;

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
        const labelOnPinSide = (sx === 1 && side === 'left') || (sx === -1 && side === 'right');
        const leftBound = labelOnPinSide ? Math.min(cx - r, 0) : cx - r;
        drawExternalLabel(
            ctx,
            comp.props.label,
            { left: leftBound, right: cx + r, top: -r, bottom: r },
            side,
            gs,
            sx,
            sy,
            { fontPx, color: '#cbd5e1', pad: 4 }
        );
    }
}

export function drawSevenSeg(ctx, comp, env) {
    const {
        gs,
        effectiveGridPx,
        layout,
        pinInfos,
        sx,
        sy,
        showCompLabels,
        compLabelSide,
        compLabelSize,
    } = env;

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
}

export function drawBusDisplay(ctx, comp, env) {
    const {
        gs,
        effectiveGridPx,
        layout,
        pinInfos,
        sx,
        sy,
        showCompLabels,
        compLabelSide,
        compLabelSize,
    } = env;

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
}
