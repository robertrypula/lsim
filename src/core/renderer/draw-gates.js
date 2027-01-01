import { transformOffset, formatScaleMultiplier } from '../geometry.js';
import { COLOR_ACCENT, COLOR_WARN, getPointNetColor } from './shared.js';
import { drawUprightText, drawVisualText, resolveLabelSizeUnits, drawModuleLabel } from './labels.js';

/**
 * Draws an IEEE Std 91/91a-1991 distinctive-shape logic gate inside [0, bw] x [0, bh].
 * Input leads connect cleanly to the exact flat or curved concave back edge;
 * inverted gates render a tangent negation bubble leading to the centered Q pin.
 */
export function drawDistinctiveGate(ctx, comp, mod, metrics, opts) {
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
    const cy = bh / 2;
    const sym = mod.gateSymbol;
    const isInverted = sym === 'not' || sym === 'nand' || sym === 'nor' || sym === 'xnor';
    const isTri = sym === 'not' || sym === 'buffer';
    const isCurved = sym === 'or' || sym === 'nor' || sym === 'xor' || sym === 'xnor';
    const isXor = sym === 'xor' || sym === 'xnor';

    const strokeColor = isSelected
        ? COLOR_ACCENT
        : metrics.hasPinCollision
            ? COLOR_WARN
            : isEmulated
                ? '#a78bfa'
                : '#94a3b8';

    // Partition pins into left inputs and right output
    const inputPins = [];
    let outputPin = null;
    for (const pin of metrics.pins) {
        if (pin.dx >= metrics.width - 0.01) {
            outputPin = pin;
        } else {
            inputPins.push(pin);
        }
    }

    // Determine body vertical bounds covering all input pins with crisp IEEE margin
    let minPinY = bh * 0.25;
    let maxPinY = bh * 0.75;
    if (inputPins.length > 0) {
        minPinY = Infinity;
        maxPinY = -Infinity;
        for (const p of inputPins) {
            const py = p.dy * gs;
            if (py < minPinY) minPinY = py;
            if (py > maxPinY) maxPinY = py;
        }
    }
    const minMargin = Math.min(minPinY, bh - maxPinY);
    const padY = isTri
        ? Math.max(gs * 0.45, bh * 0.14)
        : Math.max(gs * 0.25, Math.min(bh * 0.1, minMargin * 0.42));
    const topY = padY;
    const botY = bh - padY;
    const bodyH = Math.max(4, botY - topY);

    // Bubble radius proportional to gate height and capped cleanly by width
    const bubbleR = isInverted
        ? Math.max(2.2, Math.min(bodyH * 0.135, bw * 0.095, gs * 1.15))
        : 0;
    const bubbleDiam = bubbleR * 2;

    // Horizontal layout: maintain balanced IEEE aspect ratio centered inside [0, bw]
    const minLeadL = Math.max(2.5, Math.min(bw * 0.13, gs * 1.1));
    const minLeadR = Math.max(2.5, Math.min(bw * 0.11, gs * 1.0));
    const xorGap = isXor ? Math.max(2.2, Math.min(bodyH * 0.11, bw * 0.075)) : 0;
    const availW = Math.max(4, bw - minLeadL - minLeadR - bubbleDiam - xorGap);

    const idealAspect = isTri ? 0.96 : isCurved ? 1.24 : 1.18;
    const bodyW = Math.max(4, Math.min(availW, bodyH * idealAspect));
    const totalShapeW = xorGap + bodyW + bubbleDiam;
    const shapeLeft = Math.max(minLeadL, (bw - totalShapeW) / 2);

    const bodyL = shapeLeft + xorGap;
    const bodyR = bodyL + bodyW;
    const curveDepth = isCurved ? Math.min(bodyW * 0.34, bodyH * 0.28) : 0;
    const leadW = Math.max(1.2, Math.min(2.2, gs * 0.22));
    const bodyLw = isSelected ? 2.2 : Math.max(1.4, Math.min(2.1, gs * 0.22));

    // Selection bounding frame (subtle dashed outline)
    if (isSelected) {
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
        ctx.fillStyle = 'rgba(56, 189, 248, 0.07)';
        ctx.lineWidth = 1.1;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.roundRect(0, 0, bw, bh, 4);
        ctx.fill();
        ctx.stroke();
        ctx.setLineDash([]);
    }

    // 1. Input signal leads terminating precisely on flat or curved back edge (cache colors for terminal dots)
    const inputColors = new Array(inputPins.length);
    ctx.lineWidth = leadW;
    ctx.lineCap = 'round';
    for (let i = 0; i < inputPins.length; i++) {
        const pin = inputPins[i];
        const [rx, ry] = transformOffset(pin.dx, pin.dy, comp.rotation, comp.flipX, comp.flipY);
        const color = getPointNetColor(view, compilation, comp.x + rx, comp.y + ry);
        inputColors[i] = color;
        const py = pin.dy * gs;
        let stopX = bodyL;
        if (isCurved) {
            const t = Math.max(0, Math.min(1, (py - topY) / bodyH));
            // Exact quadratic Bezier X at py (since control point Y === exact midpoint cy)
            const backBase = isXor ? (bodyL - xorGap) : bodyL;
            stopX = backBase + 2 * t * (1 - t) * curveDepth;
        }
        ctx.strokeStyle = color;
        ctx.beginPath();
        ctx.moveTo(pin.dx * gs, py);
        ctx.lineTo(stopX, py);
        ctx.stroke();
    }

    // 2. Output signal lead from tip/bubble to right edge Q
    const outPin = outputPin || { dx: metrics.width, dy: metrics.height / 2 };
    const [orx, ory] = transformOffset(outPin.dx, outPin.dy, comp.rotation, comp.flipX, comp.flipY);
    const outColor = getPointNetColor(view, compilation, comp.x + orx, comp.y + ory);
    const outStartX = isInverted ? bodyR + bubbleDiam : bodyR;
    ctx.strokeStyle = outColor;
    ctx.lineWidth = leadW;
    ctx.beginPath();
    ctx.moveTo(outStartX, cy);
    ctx.lineTo(outPin.dx * gs, outPin.dy * gs);
    ctx.stroke();

    // 3. Distinctive IEEE Gate Body
    ctx.fillStyle = 'rgba(30, 41, 59, 0.94)';
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = bodyLw;
    ctx.lineJoin = 'round';

    ctx.beginPath();
    if (isTri) {
        // NOT / BUFFER triangle
        ctx.moveTo(bodyL, topY);
        ctx.lineTo(bodyR, cy);
        ctx.lineTo(bodyL, botY);
        ctx.closePath();
    } else if (sym === 'and' || sym === 'nand') {
        // AND / NAND: flat back + straight sides + semicircular D-nose
        const noseR = Math.min(bodyH / 2, bodyW * 0.56);
        const arcCx = bodyR - noseR;
        ctx.moveTo(bodyL, topY);
        ctx.lineTo(arcCx, topY);
        ctx.bezierCurveTo(
            arcCx + noseR * 0.56, topY,
            bodyR, cy - bodyH * 0.28,
            bodyR, cy
        );
        ctx.bezierCurveTo(
            bodyR, cy + bodyH * 0.28,
            arcCx + noseR * 0.56, botY,
            arcCx, botY
        );
        ctx.lineTo(bodyL, botY);
        ctx.closePath();
    } else {
        // OR / NOR / XOR / XNOR: concave back + pointed curved nose
        ctx.moveTo(bodyL, topY);
        ctx.bezierCurveTo(
            bodyL + bodyW * 0.44, topY,
            bodyL + bodyW * 0.80, topY + bodyH * 0.14,
            bodyR, cy
        );
        ctx.bezierCurveTo(
            bodyL + bodyW * 0.80, botY - bodyH * 0.14,
            bodyL + bodyW * 0.44, botY,
            bodyL, botY
        );
        ctx.quadraticCurveTo(bodyL + curveDepth, cy, bodyL, topY);
        ctx.closePath();
    }
    ctx.fill();
    ctx.stroke();

    // 4. Extra detached concave arc for XOR / XNOR
    if (isXor) {
        const arcX = bodyL - xorGap;
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = bodyLw;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(arcX, topY);
        ctx.quadraticCurveTo(arcX + curveDepth, cy, arcX, botY);
        ctx.stroke();
    }

    // 5. Inversion bubble for NOT / NAND / NOR / XNOR
    if (isInverted) {
        ctx.fillStyle = '#0f172a';
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = Math.max(1.2, bodyLw * 0.92);
        ctx.beginPath();
        ctx.arc(bodyR + bubbleR, cy, bubbleR, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
    }

    // 6. Optional Label, Scale Tag, and Emulation indicator
    if (effectiveGridPx >= 3) {
        let labelDrawnInfo = null;
        if (effectiveShowLabel) {
            const customLabel = (comp.props?.label || '').trim();
            const title = customLabel || mod.name;
            const effPos = (comp.labelPos && comp.labelPos !== 'inherit') ? comp.labelPos : moduleLabelPos;
            const effPlace = (comp.labelPlacement && comp.labelPlacement !== 'inherit') ? comp.labelPlacement : moduleLabelPlacement;
            const fontPx = Math.max(7, Math.round(resolveLabelSizeUnits(comp, moduleLabelSize) * gs));
            // In Auto mode on a distinctive symbol, place label cleanly outside top (like X-Ray) so it never clutters the symbol body
            labelDrawnInfo = drawModuleLabel(ctx, title, bw, bh, effPos, effPlace, fontPx, gs, sx, sy, true, isEmulated);
        }

        if (effectiveShowScaleTag && metrics.shift !== mod.defaultScaleShift && bw >= 22 && bh >= 16) {
            const scaleText = formatScaleMultiplier(metrics.scale);
            const tagFont = Math.max(7, Math.min(10, Math.round(gs * 0.85)));
            ctx.fillStyle = 'rgba(148, 163, 184, 0.72)';
            ctx.font = `600 ${tagFont}px monospace`;
            const labelBlocksBottomRight =
                labelDrawnInfo &&
                labelDrawnInfo.effPos === 'bottom-right' &&
                !labelDrawnInfo.isOutside;
            const vLeft = sx === -1 ? bw : 0;
            const vRight = sx === -1 ? 0 : bw;
            const vBottom = sy === -1 ? 0 : bh;
            const tagX = labelBlocksBottomRight ? vLeft + 2 * sx : vRight - 2 * sx;
            const tagY = vBottom - 1 * sy;
            const tagAlign = labelBlocksBottomRight ? 'left' : 'right';
            drawVisualText(ctx, scaleText, tagX, tagY, sx, sy, tagAlign, 'bottom');
        }

        if (metrics.hasPinCollision) {
            ctx.fillStyle = COLOR_WARN;
            ctx.font = 'bold 10px sans-serif';
            drawUprightText(ctx, '! Pin overlap', bw / 2, sy === -1 ? 3 : bh - 3, sx, sy, 'center', sy === -1 ? 'top' : 'bottom');
        }
    }

    // 7. Pin terminal dots (reusing already-resolved pin colors)
    if (!xrayAutoLod || effectiveGridPx >= 2.2) {
        const drawPinStroke = !xrayAutoLod || effectiveGridPx >= 4;
        const dotR = Math.max(1.8, Math.min(2.8, gs * 0.34));
        const drawDot = (pin, color) => {
            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.arc(pin.dx * gs, pin.dy * gs, dotR, 0, Math.PI * 2);
            ctx.fill();
            if (drawPinStroke) {
                ctx.strokeStyle = '#0f172a';
                ctx.lineWidth = 1.0;
                ctx.stroke();
            }
        };
        for (let i = 0; i < inputPins.length; i++) {
            drawDot(inputPins[i], inputColors[i]);
        }
        if (outputPin) {
            drawDot(outputPin, outColor);
        }
    }
}
