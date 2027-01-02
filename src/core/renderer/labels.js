/**
 * Draws text upright even inside a flipped (`sx = -1` / `sy = -1`) component transform,
 * automatically mirroring text alignment so inside-box labels stay tucked inside the box.
 */
export function drawUprightText(ctx, text, x, y, sx = 1, sy = 1, align = 'center', baseline = 'middle') {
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

export function drawVisualText(ctx, text, x, y, sx = 1, sy = 1, visAlign = 'center', visBaseline = 'middle') {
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

export function resolveCompLabelSide(comp, globalSide) {
    const raw = (comp.labelSide && comp.labelSide !== 'inherit')
        ? comp.labelSide
        : (globalSide || 'auto');
    if (raw === 'auto') {
        const id = comp.moduleId;
        if (id === 'INPUT_SWITCH' || id === 'BUTTON' || id === 'CLOCK') {
            return comp.flipX ? 'right' : 'left';
        }
        if (id === 'LED_PROBE') {
            return comp.flipX ? 'left' : 'right';
        }
        return 'top';
    }
    return ['top', 'bottom', 'left', 'right'].includes(raw) ? raw : 'top';
}

export function resolveHotkeyPlacement(comp, globalPlacement) {
    if (comp.hotkeyPlacement === 'outside' || comp.hotkeyPlacement === 'inside') {
        return comp.hotkeyPlacement;
    }
    return globalPlacement === 'inside' ? 'inside' : 'outside';
}

export function resolveHotkeyPosition(comp, placement, globalSide, sx = 1) {
    const raw = (comp.hotkeySide && comp.hotkeySide !== 'inherit')
        ? comp.hotkeySide
        : (globalSide || 'auto');

    if (placement === 'inside') {
        if (['top-left', 'top-right', 'bottom-left', 'bottom-right'].includes(raw)) {
            return raw;
        }
        if (raw === 'right') return 'top-right';
        if (raw === 'bottom') return 'bottom-left';
        if (raw === 'left' || raw === 'top') return 'top-left';
        return sx === -1 ? 'top-right' : 'top-left';
    }

    if (['top', 'bottom', 'left', 'right'].includes(raw)) {
        return raw;
    }
    if (raw === 'top-right' || raw === 'bottom-right') return 'right';
    if (raw === 'top-left' || raw === 'bottom-left') return 'left';
    return sx === -1 ? 'right' : 'left';
}

export function resolveModuleLabelConfig(comp, isXRayOrSymbol, globals = {}) {
    if (isXRayOrSymbol) {
        let pos;
        if (comp.labelPosXray && comp.labelPosXray !== 'inherit') {
            pos = comp.labelPosXray;
        } else if (comp.labelPos && comp.labelPos !== 'inherit') {
            pos = comp.labelPos === 'auto' ? 'top' : comp.labelPos;
        } else {
            pos = globals.moduleLabelPosXray || 'top';
        }

        let placement;
        if (comp.labelPlacementXray === 'inside' || comp.labelPlacementXray === 'outside') {
            placement = comp.labelPlacementXray;
        } else if (comp.labelPlacement === 'inside' || comp.labelPlacement === 'outside') {
            placement = comp.labelPlacement;
        } else {
            placement = globals.moduleLabelPlacementXray || 'outside';
        }
        return { pos, placement };
    }

    let pos;
    if (comp.labelPosBox && comp.labelPosBox !== 'inherit') {
        pos = comp.labelPosBox;
    } else if (comp.labelPos && comp.labelPos !== 'inherit') {
        pos = comp.labelPos === 'auto' ? 'center' : comp.labelPos;
    } else {
        pos = globals.moduleLabelPosBox || 'center';
    }

    let placement;
    if (comp.labelPlacementBox === 'inside' || comp.labelPlacementBox === 'outside') {
        placement = comp.labelPlacementBox;
    } else if (comp.labelPlacement === 'inside' || comp.labelPlacement === 'outside') {
        placement = comp.labelPlacement;
    } else {
        placement = globals.moduleLabelPlacementBox || 'inside';
    }
    return { pos, placement };
}

export function resolveLabelSizeUnits(comp, globalUnits) {
    const ov = Number(comp.labelSize);
    if (Number.isFinite(ov) && ov > 0) return Math.max(0.5, Math.min(16, ov));
    const gl = Number(globalUnits);
    return Number.isFinite(gl) && gl > 0 ? Math.max(0.5, Math.min(16, gl)) : 1.5;
}

export function drawExternalLabel(ctx, text, bounds, side, gs, sx = 1, sy = 1, opts = {}) {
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

export function drawModuleLabel(ctx, text, bw, bh, pos, placement, fontPx, gs, sx, sy, canXRay, isEmulated) {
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

export function drawPinLabelInsideBox(ctx, pin, gs, sx = 1, sy = 1) {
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
