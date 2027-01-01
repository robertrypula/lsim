import { transformOffset, formatScaleMultiplier } from '../geometry.js';
import { COLOR_ACCENT, COLOR_WARN, getPointNetColor } from './shared.js';
import { drawUprightText, drawVisualText, resolveLabelSizeUnits, drawModuleLabel } from './labels.js';

const FF_BADGES = {
    sr: 'SR',
    dlatch: 'D',
    'dff-ms': 'D · MS',
    'dff-edge-asym': 'D · ASYM',
    'dff-edge-sym': 'D · SYM',
    jk: 'JK',
    t: 'T',
};

function drawOverbarPinLabel(ctx, text, x, y, sx, sy, align, fontPx, hasBar) {
    ctx.font = `bold ${fontPx}px monospace`;
    if (!hasBar) {
        drawUprightText(ctx, text, x, y, sx, sy, align, 'middle');
        return;
    }
    ctx.save();
    ctx.translate(x, y);
    if (sx !== 1 || sy !== 1) ctx.scale(sx, sy);
    let effAlign = align;
    if (sx === -1) {
        if (align === 'left') effAlign = 'right';
        else if (align === 'right') effAlign = 'left';
    }
    ctx.textAlign = effAlign;
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 0, 0);
    const w = ctx.measureText(text).width;
    const xStart = effAlign === 'left' ? 0 : effAlign === 'right' ? -w : -w / 2;
    const barY = -fontPx * 0.56;
    ctx.strokeStyle = ctx.fillStyle;
    ctx.lineWidth = Math.max(1.0, fontPx * 0.11);
    ctx.beginPath();
    ctx.moveTo(xStart, barY);
    ctx.lineTo(xStart + w, barY);
    ctx.stroke();
    ctx.restore();
}

/**
 * Draws standard schematic symbols for built-in Latches & Flip-Flops inside [0, bw] x [0, bh]:
 * crisp inset body, colored leads, edge-trigger `>` clock triangle, active-low bubbles on QN/SN/RN
 * with overbar labels, and a subtle architecture tag (`SR`, `D`, `D · MS`, `D · ASYM`, `D · SYM`, `JK`, `T`).
 */
export function drawFlipFlopSymbol(ctx, comp, mod, metrics, opts) {
    const {
        compilation,
        view,
        gridSize: gs,
        effectiveGridPx,
        xrayAutoLod,
        isSelected,
        isEmulated,
        effectiveShowLabel,
        effectiveShowScaleTag,
        moduleLabelPos,
        moduleLabelPlacement,
        moduleLabelSize,
        sx,
        sy,
    } = opts;

    const bw = metrics.width * gs;
    const bh = metrics.height * gs;
    const sym = mod.ffSymbol;

    const strokeColor = isSelected
        ? COLOR_ACCENT
        : metrics.hasPinCollision
            ? COLOR_WARN
            : isEmulated
                ? '#a78bfa'
                : '#94a3b8';

    const leadInset = Math.max(gs * 1.15, Math.min(bw * 0.16, gs * 2.0));
    const bodyL = leadInset;
    const bodyR = bw - leadInset;
    const bodyW = Math.max(8, bodyR - bodyL);
    const bodyTop = Math.max(2, gs * 0.25);
    const bodyBot = bh - bodyTop;
    const bodyH = Math.max(10, bodyBot - bodyTop);
    const bubbleR = Math.max(2.2, Math.min(4.0, leadInset * 0.34, gs * 0.45));
    const leadW = Math.max(1.4, Math.min(2.2, gs * 0.22));
    const bodyLw = isSelected ? 2.2 : 1.6;

    // Resolve pin colors once for both leads and terminal dots
    const pinColors = new Array(metrics.pins.length);
    for (let i = 0; i < metrics.pins.length; i++) {
        const pin = metrics.pins[i];
        const [rx, ry] = transformOffset(pin.dx, pin.dy, comp.rotation, comp.flipX, comp.flipY);
        pinColors[i] = getPointNetColor(view, compilation, comp.x + rx, comp.y + ry);
    }

    // 1. Signal leads connecting outer pins to body perimeter / bubbles
    ctx.lineWidth = leadW;
    ctx.lineCap = 'round';
    for (let i = 0; i < metrics.pins.length; i++) {
        const pin = metrics.pins[i];
        const px = pin.dx * gs;
        const py = pin.dy * gs;
        const onRight = pin.dx >= metrics.width - 0.01;
        const isInvertedPin = pin.name === 'QN' || pin.name === 'SN' || pin.name === 'RN';
        const stopX = onRight
            ? (isInvertedPin ? bodyR + bubbleR * 2 : bodyR)
            : (isInvertedPin ? bodyL - bubbleR * 2 : bodyL);

        ctx.strokeStyle = pinColors[i];
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(stopX, py);
        ctx.stroke();
    }

    // 2. Main Flip-Flop / Latch schematic body
    ctx.fillStyle = 'rgba(30, 41, 59, 0.94)';
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = bodyLw;
    ctx.beginPath();
    ctx.roundRect(bodyL, bodyTop, bodyW, bodyH, 3.5);
    ctx.fill();
    ctx.stroke();

    // 3. Edge-trigger clock triangle (`>`) & active-low inversion bubbles (`○`)
    const notchH = Math.max(3.2, Math.min(6.0, bh * 0.075));
    const notchW = Math.max(4.5, Math.min(8.5, bodyW * 0.14));

    for (let i = 0; i < metrics.pins.length; i++) {
        const pin = metrics.pins[i];
        const py = pin.dy * gs;
        const onRight = pin.dx >= metrics.width - 0.01;
        const isInvertedPin = pin.name === 'QN' || pin.name === 'SN' || pin.name === 'RN';

        if (!onRight && pin.name === 'CLK') {
            ctx.strokeStyle = strokeColor;
            ctx.lineWidth = Math.max(1.2, bodyLw * 0.85);
            ctx.beginPath();
            ctx.moveTo(bodyL, py - notchH);
            ctx.lineTo(bodyL + notchW, py);
            ctx.lineTo(bodyL, py + notchH);
            ctx.stroke();
        }

        if (isInvertedPin) {
            const bx = onRight ? bodyR + bubbleR : bodyL - bubbleR;
            ctx.fillStyle = '#0f172a';
            ctx.strokeStyle = strokeColor;
            ctx.lineWidth = Math.max(1.2, bodyLw * 0.85);
            ctx.beginPath();
            ctx.arc(bx, py, bubbleR, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
        }
    }

    // 4. Internal pin labels & subtle center type badge
    if (effectiveGridPx >= 3) {
        const pinFontPx = Math.max(7, Math.min(11, Math.round(gs * 1.08)));
        ctx.fillStyle = '#cbd5e1';

        for (let i = 0; i < metrics.pins.length; i++) {
            const pin = metrics.pins[i];
            const py = pin.dy * gs;
            const onRight = pin.dx >= metrics.width - 0.01;

            if (pin.name === 'CLK') {
                if (bodyW >= 46) {
                    ctx.fillStyle = '#94a3b8';
                    drawOverbarPinLabel(ctx, 'CLK', bodyL + notchW + 4, py, sx, sy, 'left', Math.max(7, pinFontPx - 1), false);
                    ctx.fillStyle = '#cbd5e1';
                }
                continue;
            }

            let disp = pin.name;
            let bar = false;
            if (pin.name === 'QN') {
                disp = 'Q';
                bar = true;
            } else if (pin.name === 'SN') {
                disp = 'S';
                bar = true;
            } else if (pin.name === 'RN') {
                disp = 'R';
                bar = true;
            }

            const tx = onRight ? bodyR - 5 : bodyL + 5;
            const align = onRight ? 'right' : 'left';
            drawOverbarPinLabel(ctx, disp, tx, py, sx, sy, align, pinFontPx, bar);
        }

        // Subtle center architecture badge
        const badge = FF_BADGES[sym] || '';
        if (badge && bodyW >= 34 && bodyH >= 28) {
            const badgeFont = Math.max(7, Math.min(10, Math.round(gs * 0.92)));
            ctx.fillStyle = isEmulated ? 'rgba(196, 181, 253, 0.82)' : 'rgba(148, 163, 184, 0.72)';
            ctx.font = `700 ${badgeFont}px monospace`;
            drawUprightText(ctx, badge, (bodyL + bodyR) / 2, (bodyTop + bodyBot) / 2, sx, sy, 'center', 'middle');
        }

        // Module label (matches draw-gates.js Auto-top & inside/outside placement behavior)
        let labelDrawnInfo = null;
        if (effectiveShowLabel) {
            const customLabel = (comp.props?.label || '').trim();
            const title = customLabel || mod.name;
            const effPos = (comp.labelPos && comp.labelPos !== 'inherit') ? comp.labelPos : moduleLabelPos;
            const effPlace = (comp.labelPlacement && comp.labelPlacement !== 'inherit') ? comp.labelPlacement : moduleLabelPlacement;
            const fontPx = Math.max(7, Math.round(resolveLabelSizeUnits(comp, moduleLabelSize) * gs));
            labelDrawnInfo = drawModuleLabel(ctx, title, bw, bh, effPos, effPlace, fontPx, gs, sx, sy, true, isEmulated);
        }

        // Corner scale tag (only shown when resized away from default scale, matching draw-gates.js)
        if (effectiveShowScaleTag && metrics.shift !== mod.defaultScaleShift && bw >= 28 && bh >= 18) {
            const scaleText = formatScaleMultiplier(metrics.scale);
            const tagFont = Math.max(7, Math.min(10, Math.round(gs * 0.9)));
            ctx.fillStyle = 'rgba(148, 163, 184, 0.78)';
            ctx.font = `600 ${tagFont}px monospace`;
            const labelBlocksBottomRight =
                labelDrawnInfo &&
                labelDrawnInfo.effPos === 'bottom-right' &&
                !labelDrawnInfo.isOutside;
            const vLeft = sx === -1 ? bodyR : bodyL;
            const vRight = sx === -1 ? bodyL : bodyR;
            const vBottom = sy === -1 ? bodyTop : bodyBot;
            const tagX = labelBlocksBottomRight ? vLeft + 4 * sx : vRight - 4 * sx;
            const tagY = vBottom - 3 * sy;
            const tagAlign = labelBlocksBottomRight ? 'left' : 'right';
            drawVisualText(ctx, scaleText, tagX, tagY, sx, sy, tagAlign, 'bottom');
        }

        if (isEmulated && bodyH >= 42) {
            ctx.fillStyle = '#c4b5fd';
            ctx.font = `bold ${Math.max(7, Math.round(gs * 0.85))}px monospace`;
            drawUprightText(ctx, 'EMU', (bodyL + bodyR) / 2, bodyBot - 8 * sy, sx, sy, 'center', 'middle');
        }

        if (metrics.hasPinCollision) {
            ctx.fillStyle = COLOR_WARN;
            ctx.font = 'bold 10px sans-serif';
            drawUprightText(ctx, '! Pin overlap', bw / 2, sy === -1 ? 3 : bh - 3, sx, sy, 'center', sy === -1 ? 'top' : 'bottom');
        }
    }

    // 5. Pin terminal dots
    if (!xrayAutoLod || effectiveGridPx >= 2.2) {
        const drawPinStroke = !xrayAutoLod || effectiveGridPx >= 4;
        const dotR = Math.max(2.0, Math.min(3.0, gs * 0.36));
        for (let i = 0; i < metrics.pins.length; i++) {
            const pin = metrics.pins[i];
            ctx.fillStyle = pinColors[i];
            ctx.beginPath();
            ctx.arc(pin.dx * gs, pin.dy * gs, dotR, 0, Math.PI * 2);
            ctx.fill();
            if (drawPinStroke) {
                ctx.strokeStyle = '#0f172a';
                ctx.lineWidth = 1.0;
                ctx.stroke();
            }
        }
    }
}
