import { buildBusWireSegments } from '../geometry.js';
import { COLOR_ACCENT, COLOR_WARN } from './shared.js';

export function drawWireHygiene(ctx, hygiene, gs) {
    if (hygiene.overlaps.length > 0) {
        ctx.save();
        ctx.strokeStyle = COLOR_WARN;
        ctx.lineWidth = 4.2;
        ctx.globalAlpha = 0.72;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        for (const o of hygiene.overlaps) {
            ctx.moveTo(o.x1 * gs, o.y1 * gs);
            ctx.lineTo(o.x2 * gs, o.y2 * gs);
        }
        ctx.stroke();
        ctx.restore();
    }

    if (hygiene.redundantSplits.length > 0) {
        ctx.save();
        ctx.strokeStyle = COLOR_WARN;
        ctx.lineWidth = 1.5;
        for (const [sx, sy] of hygiene.redundantSplits) {
            ctx.beginPath();
            ctx.arc(sx * gs, sy * gs, 4.2, 0, Math.PI * 2);
            ctx.stroke();
        }
        ctx.restore();
    }
}

export function drawWireDraft(ctx, draft, gs) {
    const segs = buildBusWireSegments(
        draft.x1,
        draft.y1,
        draft.x2,
        draft.y2,
        draft.lanes || 1,
        !!draft.flipCorner,
        draft.pitch || 1
    );
    if (segs.length === 0) return;

    ctx.save();
    ctx.strokeStyle = COLOR_ACCENT;
    ctx.lineWidth = 2.0;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    for (const s of segs) {
        ctx.moveTo(s.x1 * gs, s.y1 * gs);
        ctx.lineTo(s.x2 * gs, s.y2 * gs);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = COLOR_ACCENT;
    for (const s of segs) {
        ctx.beginPath();
        ctx.arc(s.x1 * gs, s.y1 * gs, 2.4, 0, Math.PI * 2);
        ctx.arc(s.x2 * gs, s.y2 * gs, 2.4, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.restore();
}

export function drawDiodeDraft(ctx, draft, gs) {
    if (draft.x1 === draft.x2 && draft.y1 === draft.y2) return;
    const inX = (draft.reversed ? draft.x2 : draft.x1) * gs;
    const inY = (draft.reversed ? draft.y2 : draft.y1) * gs;
    const outX = (draft.reversed ? draft.x1 : draft.x2) * gs;
    const outY = (draft.reversed ? draft.y1 : draft.y2) * gs;
    const mx = (inX + outX) / 2;
    const my = (inY + outY) / 2;
    const halfLen = Math.hypot(outX - inX, outY - inY) / 2;
    const angle = Math.atan2(outY - inY, outX - inX);
    const b = Math.max(2.4, Math.min(2 * gs * 0.64, halfLen * 0.52));

    ctx.save();
    ctx.globalAlpha = 0.85;
    ctx.translate(mx, my);
    ctx.rotate(angle);

    ctx.strokeStyle = COLOR_ACCENT;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(-halfLen, 0);
    ctx.lineTo(-b, 0);
    ctx.moveTo(b, 0);
    ctx.lineTo(halfLen, 0);
    ctx.stroke();

    ctx.fillStyle = 'rgba(56, 189, 248, 0.2)';
    ctx.strokeStyle = COLOR_ACCENT;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(b, -b);
    ctx.lineTo(b, b);
    ctx.lineTo(-b * 0.94, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Cathode bar
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.moveTo(-b, -b * 1.08);
    ctx.lineTo(-b, b * 1.08);
    ctx.stroke();

    // Endpoint dots
    ctx.fillStyle = COLOR_ACCENT;
    ctx.beginPath();
    ctx.arc(-halfLen, 0, 2.8, 0, Math.PI * 2);
    ctx.arc(halfLen, 0, 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}
