import { formatScaleMultiplier } from '../geometry.js';
import { COLOR_WARN } from './shared.js';
import { drawUprightText, drawVisualText, resolveLabelSizeUnits, resolveModuleLabelConfig, drawModuleLabel } from './labels.js';

/**
 * Draws shared schematic-symbol overlays: module label (auto-placed cleanly outside top),
 * resized corner scale tag, optional EMU indicator, and pin-overlap warning.
 */
export function drawSymbolChrome(ctx, comp, mod, metrics, opts, layout = {}) {
    const {
        gridSize: gs,
        effectiveGridPx,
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
    } = opts;

    if (effectiveGridPx < 3) return;

    const bw = metrics.width * gs;
    const bh = metrics.height * gs;
    const {
        tagLeft = 0,
        tagRight = bw,
        tagTop = 0,
        tagBottom = bh,
        tagPadX = 2,
        tagPadY = 1,
        tagMinW = 22,
        tagMinH = 16,
        tagFontRatio = 0.85,
        tagColor = 'rgba(148, 163, 184, 0.72)',
        showEmuTag = false,
    } = layout;

    let labelDrawnInfo = null;
    if (effectiveShowLabel) {
        const customLabel = (comp.props?.label || '').trim();
        const title = customLabel || mod.name;
        const { pos: effPos, placement: effPlace } = resolveModuleLabelConfig(comp, true, {
            moduleLabelPosBox,
            moduleLabelPlacementBox,
            moduleLabelPosXray,
            moduleLabelPlacementXray,
        });
        const fontPx = Math.max(7, Math.round(resolveLabelSizeUnits(comp, moduleLabelSize) * gs));
        labelDrawnInfo = drawModuleLabel(ctx, title, bw, bh, effPos, effPlace, fontPx, gs, sx, sy, true, isEmulated);
    }

    if (effectiveShowScaleTag && metrics.shift !== mod.defaultScaleShift && bw >= tagMinW && bh >= tagMinH) {
        const scaleText = formatScaleMultiplier(metrics.scale);
        const tagFont = Math.max(7, Math.min(10, Math.round(gs * tagFontRatio)));
        ctx.fillStyle = tagColor;
        ctx.font = `600 ${tagFont}px monospace`;
        const labelBlocksBottomRight =
            labelDrawnInfo &&
            labelDrawnInfo.effPos === 'bottom-right' &&
            !labelDrawnInfo.isOutside;
        const vLeft = sx === -1 ? tagRight : tagLeft;
        const vRight = sx === -1 ? tagLeft : tagRight;
        const vBottom = sy === -1 ? tagTop : tagBottom;
        const tagX = labelBlocksBottomRight ? vLeft + tagPadX * sx : vRight - tagPadX * sx;
        const tagY = vBottom - tagPadY * sy;
        const tagAlign = labelBlocksBottomRight ? 'left' : 'right';
        drawVisualText(ctx, scaleText, tagX, tagY, sx, sy, tagAlign, 'bottom');
    }

    if (showEmuTag && isEmulated && (tagBottom - tagTop) >= 42) {
        ctx.fillStyle = '#c4b5fd';
        ctx.font = `bold ${Math.max(7, Math.round(gs * 0.85))}px monospace`;
        drawUprightText(ctx, 'EMU', (tagLeft + tagRight) / 2, tagBottom - 8 * sy, sx, sy, 'center', 'middle');
    }

    if (metrics.hasPinCollision) {
        ctx.fillStyle = COLOR_WARN;
        ctx.font = 'bold 10px sans-serif';
        drawUprightText(ctx, '! Pin overlap', bw / 2, sy === -1 ? 3 : bh - 3, sx, sy, 'center', sy === -1 ? 'top' : 'bottom');
    }
}

/**
 * Draws colored pin terminal dots for any schematic symbol using pre-resolved net colors.
 */
export function drawPinDots(ctx, pins, pinColors, gs, effectiveGridPx, xrayAutoLod, dotR) {
    if (xrayAutoLod && effectiveGridPx < 2.2) return;
    const drawPinStroke = !xrayAutoLod || effectiveGridPx >= 4;
    for (let i = 0; i < pins.length; i++) {
        const pin = pins[i];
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
