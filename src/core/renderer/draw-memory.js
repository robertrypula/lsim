import { formatWord, clampDataBits } from '../memory-format.js';
import { resolveTriMode } from './shared.js';
import {
    drawUprightText,
    resolveLabelSizeUnits,
    drawPinLabelInsideBox,
} from './labels.js';

export function drawMemoryBlock(ctx, comp, env) {
    const {
        view,
        gs,
        effectiveGridPx,
        layout,
        sx,
        sy,
        showCompLabels,
        compLabelSize,
    } = env;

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
}
