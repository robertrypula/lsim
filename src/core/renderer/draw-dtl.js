import {
    COLOR_HIGH,
    COLOR_LOW,
    COLOR_ERROR,
    COLOR_ACCENT,
    COLOR_STROKE,
    getPointNetInfo,
    getSwitchPulse,
} from './shared.js';

export function drawMinimalPullUp(ctx, x, y, u, pinColor) {
    ctx.strokeStyle = pinColor;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y - u * 0.2);
    ctx.stroke();

    const rw = u * 0.22;
    const rh = u * 0.42;
    const rTop = y - u * 0.2 - rh;
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = COLOR_STROKE;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.rect(x - rw / 2, rTop, rw, rh);
    ctx.fill();
    ctx.stroke();

    const cRadius = u * 0.16;
    const cY = rTop - u * 0.13 - cRadius;
    ctx.strokeStyle = COLOR_HIGH;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(x, rTop);
    ctx.lineTo(x, cY + cRadius);
    ctx.stroke();

    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(x, cY, cRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const plus = cRadius * 0.55;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(x - plus, cY);
    ctx.lineTo(x + plus, cY);
    ctx.moveTo(x, cY - plus);
    ctx.lineTo(x, cY + plus);
    ctx.stroke();
}

/**
 * Bidirectional horizontal pull-up: (+) near `vccX` -> IEC resistor -> lead to `nodeX`.
 * Works left-to-right (`nodeX > vccX`) and right-to-left (`nodeX < vccX`) with clean ~2.1:1 proportions.
 */
export function drawMinimalPullUpHoriz(ctx, vccX, nodeX, y, maxH, pinColor) {
    const span = Math.abs(nodeX - vccX);
    if (span < 6) return;
    const dir = nodeX >= vccX ? 1 : -1;

    const rH = Math.max(2.6, Math.min(maxH * 0.58, span * 0.28));
    const cR = Math.max(1.8, Math.min(rH * 0.64, maxH * 0.36, span * 0.16));
    const gap1 = Math.max(1.6, rH * 0.34);
    const gap2 = Math.max(1.8, rH * 0.42);
    const availForR = Math.max(3.4, span - cR * 2 - gap1 - gap2);
    const rW = Math.min(availForR, rH * 2.25);

    const totalLen = cR * 2 + gap1 + rW + gap2;
    const startShift = Math.max(0, (span - totalLen) * 0.38);

    const cX = vccX + dir * (startShift + cR);
    const rStart = cX + dir * (cR + gap1);
    const rEnd = rStart + dir * rW;
    const strokeW = Math.max(1.1, Math.min(1.6, rH * 0.2));

    // (+) circle
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = COLOR_HIGH;
    ctx.lineWidth = strokeW;
    ctx.beginPath();
    ctx.arc(cX, y, cR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const plus = cR * 0.55;
    ctx.lineWidth = Math.max(1.0, strokeW * 0.85);
    ctx.beginPath();
    ctx.moveTo(cX - plus, y);
    ctx.lineTo(cX + plus, y);
    ctx.moveTo(cX, y - plus);
    ctx.lineTo(cX, y + plus);
    ctx.stroke();

    // High-side lead into resistor
    ctx.strokeStyle = COLOR_HIGH;
    ctx.lineWidth = strokeW;
    ctx.beginPath();
    ctx.moveTo(cX + dir * cR, y);
    ctx.lineTo(rStart, y);
    ctx.stroke();

    // Horizontal European rectangular resistor
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = COLOR_STROKE;
    ctx.lineWidth = strokeW;
    ctx.beginPath();
    ctx.rect(Math.min(rStart, rEnd), y - rH / 2, Math.abs(rEnd - rStart), rH);
    ctx.fill();
    ctx.stroke();

    // Output-side lead from resistor to nodeX
    ctx.strokeStyle = pinColor;
    ctx.lineWidth = Math.max(1.2, strokeW * 1.08);
    ctx.beginPath();
    ctx.moveTo(rEnd, y);
    ctx.lineTo(nodeX, y);
    ctx.stroke();
}

export function drawMinimalGnd(ctx, x, y, u) {
    ctx.strokeStyle = COLOR_LOW;
    ctx.lineWidth = Math.max(1.2, Math.min(1.8, u * 0.055));
    ctx.beginPath();
    ctx.moveTo(x - u * 0.24, y);
    ctx.lineTo(x + u * 0.24, y);
    ctx.moveTo(x - u * 0.15, y + u * 0.13);
    ctx.lineTo(x + u * 0.15, y + u * 0.13);
    ctx.moveTo(x - u * 0.06, y + u * 0.26);
    ctx.lineTo(x + u * 0.06, y + u * 0.26);
    ctx.stroke();
}

/**
 * 90-degree rotated GND symbol pointing to the right (used on compact-height inverters).
 */
export function drawMinimalGndRight(ctx, x, y, u) {
    ctx.strokeStyle = COLOR_LOW;
    ctx.lineWidth = Math.max(1.2, Math.min(1.8, u * 0.055));
    ctx.beginPath();
    ctx.moveTo(x, y - u * 0.24);
    ctx.lineTo(x, y + u * 0.24);
    ctx.moveTo(x + u * 0.13, y - u * 0.15);
    ctx.lineTo(x + u * 0.13, y + u * 0.15);
    ctx.moveTo(x + u * 0.26, y - u * 0.06);
    ctx.lineTo(x + u * 0.26, y + u * 0.06);
    ctx.stroke();
}

function getNodeConductionVisual(view, compilation, comp, fallbackOn) {
    const engine = compilation?.engine;
    const nid = view?.compToPrimNodeId?.get(comp.id);
    if (!engine || nid === undefined) {
        return { stateOn: fallbackOn, level: fallbackOn ? 1 : 0, transitioning: false };
    }
    return engine.getPrimitiveConductionLevel(nid);
}

export function drawFreeDiode(ctx, comp, opts) {
    const {
        compilation,
        view,
        gridSize: gs,
        effectiveGridPx,
        isSelected,
        instancePath,
        transistorFx,
        transistorTracker,
        nowMs,
        animState,
    } = opts;

    const inInfo = getPointNetInfo(view, compilation, comp.x, comp.y);
    const outInfo = getPointNetInfo(view, compilation, comp.x2, comp.y2);
    const hasErr = inInfo.isError || outInfo.isError;
    const rawConducting = !hasErr && !inInfo.isFloating && inInfo.val === 0 && !outInfo.isFloating;
    const cond = hasErr
        ? { stateOn: false, level: 0, transitioning: false }
        : getNodeConductionVisual(view, compilation, comp, rawConducting);
    const conducting = cond.stateOn;
    const condLevel = cond.level;
    const transitioning = cond.transitioning;
    if (transitioning && animState) animState.active = true;
    const fx = (comp.fxMode && comp.fxMode !== 'inherit') ? comp.fxMode : (transistorFx || 'pulse');

    const pulse = (fx === 'pulse' && view)
        ? getSwitchPulse(transistorTracker, `${instancePath}/${comp.id}`, conducting, nowMs, animState)
        : { alpha: 0, toActive: conducting };

    const x0 = comp.x * gs;
    const y0 = comp.y * gs;
    const x1 = comp.x2 * gs;
    const y1 = comp.y2 * gs;
    const mx = (x0 + x1) / 2;
    const my = (y0 + y1) / 2;
    const halfLen = Math.hypot(x1 - x0, y1 - y0) / 2;
    const angle = Math.atan2(y1 - y0, x1 - x0);
    const scaleFactor = Number(comp.props?.scale) || 1;
    const maxB = Math.max(2.4, 2 * scaleFactor * gs * 0.64);
    const b = Math.max(2.2, Math.min(maxB, halfLen * 0.52));

    ctx.save();
    ctx.translate(mx, my);
    ctx.rotate(angle);

    if (isSelected) {
        ctx.strokeStyle = COLOR_ACCENT;
        ctx.fillStyle = 'rgba(56, 189, 248, 0.1)';
        ctx.lineWidth = 1.4;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.roundRect(-halfLen - 3, -b - 3, (halfLen + 3) * 2, (b + 3) * 2, 4);
        ctx.fill();
        ctx.stroke();
        ctx.setLineDash([]);
    }

    const lw = Math.max(1.3, Math.min(2.2, b * 0.2));
    ctx.lineWidth = lw;
    ctx.strokeStyle = inInfo.color;
    ctx.beginPath();
    ctx.moveTo(-halfLen, 0);
    ctx.lineTo(-b, 0);
    ctx.stroke();

    ctx.strokeStyle = outInfo.color;
    ctx.beginPath();
    ctx.moveTo(b, 0);
    ctx.lineTo(halfLen, 0);
    ctx.stroke();

    const bodyAlpha = fx === 'off' ? 0.14 : 0.22;
    const strokeColor = hasErr
        ? COLOR_ERROR
        : transitioning
            ? COLOR_ACCENT
            : conducting
                ? (fx === 'off' ? '#cbd5e1' : COLOR_HIGH)
                : '#cbd5e1';

    ctx.beginPath();
    ctx.moveTo(b, -b);
    ctx.lineTo(b, b);
    ctx.lineTo(-b * 0.94, 0);
    ctx.closePath();
    ctx.fillStyle = '#1e293b';
    ctx.fill();

    if (hasErr) {
        ctx.fillStyle = 'rgba(239, 68, 68, 0.2)';
        ctx.fill();
    } else if (pulse.alpha > 0) {
        ctx.fillStyle = pulse.toActive
            ? `rgba(34, 197, 94, ${(0.24 + pulse.alpha * 0.34).toFixed(3)})`
            : `rgba(148, 163, 184, ${(pulse.alpha * 0.30).toFixed(3)})`;
        ctx.fill();
    } else if (transitioning) {
        ctx.fillStyle = `rgba(34, 197, 94, ${(condLevel * bodyAlpha).toFixed(3)})`;
        ctx.fill();
    } else if (conducting) {
        ctx.fillStyle = `rgba(34, 197, 94, ${bodyAlpha})`;
        ctx.fill();
    }

    // Physically aligned Anode -> Cathode conduction channel glow (matches NPN Inverter pattern)
    if (transitioning && !hasErr) {
        const lvl = Math.max(0.05, condLevel);
        ctx.save();
        ctx.clip();
        ctx.lineCap = 'round';

        ctx.strokeStyle = `rgba(56, 189, 248, ${(0.14 + lvl * 0.36).toFixed(3)})`;
        ctx.lineWidth = Math.max(2.0, Math.min(7.5, b * (0.22 + lvl * 0.56)));
        ctx.beginPath();
        ctx.moveTo(b * 0.96, 0);
        ctx.lineTo(-b * 0.88, 0);
        ctx.stroke();

        ctx.strokeStyle = `rgba(125, 211, 252, ${(0.32 + lvl * 0.56).toFixed(3)})`;
        ctx.lineWidth = Math.max(1.0, Math.min(3.4, b * (0.10 + lvl * 0.24)));
        ctx.beginPath();
        ctx.moveTo(b * 0.86, 0);
        ctx.lineTo(-b * 0.72, 0);
        ctx.stroke();
        ctx.restore();
    } else if ((fx === 'conduction' || fx === 'pulse') && conducting && !hasErr) {
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.36)';
        ctx.lineWidth = Math.max(1.2, Math.min(2.8, b * 0.2));
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(b * 0.78, 0);
        ctx.lineTo(-b * 0.62, 0);
        ctx.stroke();
    }

    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = Math.max(1.3, Math.min(2.0, b * 0.19));
    ctx.beginPath();
    ctx.moveTo(b, -b);
    ctx.lineTo(b, b);
    ctx.lineTo(-b * 0.94, 0);
    ctx.closePath();
    ctx.stroke();

    // Cathode bar + symmetric junction charge glow while transitioning
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(-b, -b * 1.06);
    ctx.lineTo(-b, b * 1.06);
    ctx.stroke();

    if (transitioning && !hasErr) {
        const lvl = Math.max(0.05, condLevel);
        const barHalf = b * 1.06 * lvl;
        ctx.strokeStyle = `rgba(56, 189, 248, ${(0.45 + lvl * 0.5).toFixed(3)})`;
        ctx.lineWidth = Math.max(2.0, Math.min(4.0, b * (0.2 + lvl * 0.2)));
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-b, -barHalf);
        ctx.lineTo(-b, barHalf);
        ctx.stroke();
    }

    if (pulse.alpha > 0 && !hasErr) {
        ctx.strokeStyle = pulse.toActive
            ? `rgba(34, 197, 94, ${(pulse.alpha * 0.85).toFixed(3)})`
            : `rgba(148, 163, 184, ${(pulse.alpha * 0.80).toFixed(3)})`;
        ctx.lineWidth = Math.max(1.7, Math.min(2.4, b * 0.22));
        const s = 1.12 + (1 - pulse.alpha) * 0.62;
        const cx = b * 0.35;
        ctx.beginPath();
        ctx.moveTo(cx + (b - cx) * s, -b * s);
        ctx.lineTo(cx + (b - cx) * s, b * s);
        ctx.lineTo(cx + (-b * 0.94 - cx) * s, 0);
        ctx.closePath();
        ctx.stroke();
    }

    if (effectiveGridPx >= 4) {
        ctx.fillStyle = inInfo.color;
        ctx.beginPath();
        ctx.arc(-halfLen, 0, 2.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = outInfo.color;
        ctx.beginPath();
        ctx.arc(halfLen, 0, 2.3, 0, Math.PI * 2);
        ctx.fill();
    }

    ctx.restore();
}

export function drawDiode(ctx, comp, env) {
    const {
        compilation,
        view,
        gs,
        effectiveGridPx,
        xrayAutoLod,
        layout,
        pinInfos,
        instancePath,
        transistorFx,
        transistorTracker,
        nowMs,
        animState,
    } = env;

    const inInfo = pinInfos[0];
    const outInfo = pinInfos[1];
    const hasErr = inInfo.isError || outInfo.isError;
    const rawConducting = !hasErr && !inInfo.isFloating && inInfo.val === 0 && !outInfo.isFloating;
    const cond = hasErr
        ? { stateOn: false, level: 0, transitioning: false }
        : getNodeConductionVisual(view, compilation, comp, rawConducting);
    const conducting = cond.stateOn;
    const condLevel = cond.level;
    const transitioning = cond.transitioning;
    if (transitioning && animState) animState.active = true;

    const halfW = (layout.halfX || 4) * gs;
    const halfH = (layout.halfY || 2) * gs;
    const b = Math.min(halfW * 0.32, halfH * 0.64);

    // Fast screen-space LOD silhouette when diode spans < 12px on screen
    if (xrayAutoLod && (layout.width * effectiveGridPx) < 12) {
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = hasErr ? COLOR_ERROR : conducting ? COLOR_HIGH : inInfo.color;
        ctx.beginPath();
        ctx.moveTo(-halfW, 0);
        ctx.lineTo(halfW, 0);
        ctx.stroke();

        ctx.fillStyle = hasErr ? COLOR_ERROR : conducting ? COLOR_HIGH : '#94a3b8';
        ctx.beginPath();
        ctx.moveTo(b, -b);
        ctx.lineTo(b, b);
        ctx.lineTo(-b * 0.94, 0);
        ctx.closePath();
        ctx.fill();
        return;
    }

    const fx = (comp.fxMode && comp.fxMode !== 'inherit') ? comp.fxMode : (transistorFx || 'pulse');
    const pulse = (fx === 'pulse' && view)
        ? getSwitchPulse(transistorTracker, `${instancePath}/${comp.id}`, conducting, nowMs, animState)
        : { alpha: 0, toActive: conducting };

    ctx.lineWidth = Math.max(1.4, Math.min(2.2, b * 0.2));
    ctx.strokeStyle = inInfo.color;
    ctx.beginPath();
    ctx.moveTo(-halfW, 0);
    ctx.lineTo(-b, 0);
    ctx.stroke();

    ctx.strokeStyle = outInfo.color;
    ctx.beginPath();
    ctx.moveTo(b, 0);
    ctx.lineTo(halfW, 0);
    ctx.stroke();

    const bodyAlpha = fx === 'off' ? 0.14 : 0.22;
    const strokeColor = hasErr
        ? COLOR_ERROR
        : transitioning
            ? COLOR_ACCENT
            : conducting
                ? (fx === 'off' ? '#cbd5e1' : COLOR_HIGH)
                : '#cbd5e1';

    ctx.beginPath();
    ctx.moveTo(b, -b);
    ctx.lineTo(b, b);
    ctx.lineTo(-b * 0.94, 0);
    ctx.closePath();
    ctx.fillStyle = '#1e293b';
    ctx.fill();

    if (hasErr) {
        ctx.fillStyle = 'rgba(239, 68, 68, 0.2)';
        ctx.fill();
    } else if (pulse.alpha > 0) {
        ctx.fillStyle = pulse.toActive
            ? `rgba(34, 197, 94, ${(0.24 + pulse.alpha * 0.34).toFixed(3)})`
            : `rgba(148, 163, 184, ${(pulse.alpha * 0.30).toFixed(3)})`;
        ctx.fill();
    } else if (transitioning) {
        ctx.fillStyle = `rgba(34, 197, 94, ${(condLevel * bodyAlpha).toFixed(3)})`;
        ctx.fill();
    } else if (conducting) {
        ctx.fillStyle = `rgba(34, 197, 94, ${bodyAlpha})`;
        ctx.fill();
    }

    // Physically aligned Anode -> Cathode conduction channel glow (matches NPN Inverter pattern)
    if (transitioning && !hasErr) {
        const lvl = Math.max(0.05, condLevel);
        ctx.save();
        ctx.clip();
        ctx.lineCap = 'round';

        ctx.strokeStyle = `rgba(56, 189, 248, ${(0.14 + lvl * 0.36).toFixed(3)})`;
        ctx.lineWidth = Math.max(2.0, Math.min(7.5, b * (0.22 + lvl * 0.56)));
        ctx.beginPath();
        ctx.moveTo(b * 0.96, 0);
        ctx.lineTo(-b * 0.88, 0);
        ctx.stroke();

        ctx.strokeStyle = `rgba(125, 211, 252, ${(0.32 + lvl * 0.56).toFixed(3)})`;
        ctx.lineWidth = Math.max(1.0, Math.min(3.4, b * (0.10 + lvl * 0.24)));
        ctx.beginPath();
        ctx.moveTo(b * 0.86, 0);
        ctx.lineTo(-b * 0.72, 0);
        ctx.stroke();
        ctx.restore();
    } else if ((fx === 'conduction' || fx === 'pulse') && conducting && !hasErr) {
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.36)';
        ctx.lineWidth = Math.max(1.2, Math.min(2.8, b * 0.2));
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(b * 0.78, 0);
        ctx.lineTo(-b * 0.62, 0);
        ctx.stroke();
    }

    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = Math.max(1.4, Math.min(2.0, b * 0.19));
    ctx.beginPath();
    ctx.moveTo(b, -b);
    ctx.lineTo(b, b);
    ctx.lineTo(-b * 0.94, 0);
    ctx.closePath();
    ctx.stroke();

    // Cathode bar + symmetric junction charge glow while transitioning
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = Math.max(1.4, Math.min(2.2, b * 0.2));
    ctx.beginPath();
    ctx.moveTo(-b, -b * 1.06);
    ctx.lineTo(-b, b * 1.06);
    ctx.stroke();

    if (transitioning && !hasErr) {
        const lvl = Math.max(0.05, condLevel);
        const barHalf = b * 1.06 * lvl;
        ctx.strokeStyle = `rgba(56, 189, 248, ${(0.45 + lvl * 0.5).toFixed(3)})`;
        ctx.lineWidth = Math.max(2.0, Math.min(4.0, b * (0.2 + lvl * 0.2)));
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-b, -barHalf);
        ctx.lineTo(-b, barHalf);
        ctx.stroke();
    }

    if (pulse.alpha > 0 && !hasErr) {
        ctx.strokeStyle = pulse.toActive
            ? `rgba(34, 197, 94, ${(pulse.alpha * 0.85).toFixed(3)})`
            : `rgba(148, 163, 184, ${(pulse.alpha * 0.80).toFixed(3)})`;
        ctx.lineWidth = Math.max(1.7, Math.min(2.4, b * 0.22));
        const s = 1.12 + (1 - pulse.alpha) * 0.62;
        const cx = b * 0.35;
        ctx.beginPath();
        ctx.moveTo(cx + (b - cx) * s, -b * s);
        ctx.lineTo(cx + (b - cx) * s, b * s);
        ctx.lineTo(cx + (-b * 0.94 - cx) * s, 0);
        ctx.closePath();
        ctx.stroke();
    }
}

export function drawInverter(ctx, comp, env) {
    const {
        compilation,
        view,
        gs,
        effectiveGridPx,
        xrayAutoLod,
        layout,
        pinInfos,
        instancePath,
        transistorFx,
        transistorTracker,
        nowMs,
        animState,
    } = env;

    const inInfo = pinInfos[0];
    const outInfo = pinInfos[1];
    const hasErr = inInfo.isError || outInfo.isError;
    const cond = hasErr
        ? { stateOn: false, level: 0, transitioning: false }
        : getNodeConductionVisual(view, compilation, comp, inInfo.val === 1);
    const on = cond.stateOn;
    const condLevel = cond.level;
    const transitioning = cond.transitioning;
    if (transitioning && animState) animState.active = true;

    const halfW = (layout.halfX || 4) * gs;
    const halfH = (layout.halfY || 4.4) * gs;
    const useCompact = halfH < halfW * 0.85;

    // Transistor circle radius (keeps classic 0.40 * u at default 8x8.8)
    const r = useCompact
        ? Math.min(halfH * 0.45, halfW * 0.34)
        : Math.min(halfH * (0.4 / 1.1), halfW * 0.4);

    // Fast screen-space LOD silhouette when inverter spans < 14px on screen
    if (xrayAutoLod && (layout.width * effectiveGridPx) < 14) {
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = inInfo.color;
        ctx.beginPath();
        ctx.moveTo(-halfW, 0);
        ctx.lineTo(-r, 0);
        ctx.stroke();

        ctx.strokeStyle = outInfo.color;
        ctx.beginPath();
        ctx.moveTo(r, 0);
        ctx.lineTo(halfW, 0);
        ctx.stroke();

        ctx.fillStyle = hasErr ? COLOR_ERROR : on ? COLOR_HIGH : '#334155';
        ctx.strokeStyle = hasErr ? COLOR_ERROR : on ? '#86efac' : COLOR_STROKE;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        return;
    }

    const fx = (comp.fxMode && comp.fxMode !== 'inherit') ? comp.fxMode : (transistorFx || 'pulse');
    const pulse = (fx === 'pulse' && view)
        ? getSwitchPulse(transistorTracker, `${instancePath}/${comp.id}`, on, nowMs, animState)
        : { alpha: 0, toActive: on };
    const leadW = Math.max(1.3, Math.min(2.1, r * 0.16));

    // Circle perimeter attachment points (exact 3-4-5 right triangles: 0.8r, 0.6r)
    const basePerimX = -r;
    const collPerimX = r * 0.8;
    const collPerimY = -r * 0.6;
    const emitPerimX = r * 0.6;
    const emitPerimY = r * 0.8;

    // External base lead
    ctx.lineWidth = leadW;
    ctx.strokeStyle = inInfo.color;
    ctx.beginPath();
    ctx.moveTo(-halfW, 0);
    ctx.lineTo(basePerimX, 0);
    ctx.stroke();

    if (useCompact) {
        // Compact-height / wide layout: horizontal pull-ups above + 90-degree rotated GND to the right!
        const topY = -Math.max(r * 0.68, halfH * 0.56);
        const tapMargin = Math.max(2.5, (halfW - r) * 0.14);
        const baseTapX = -(r + tapMargin);
        const collTapX = r + tapMargin;
        const availH = Math.max(6, halfH * 0.72);
        const dotR = Math.max(1.4, Math.min(2.0, r * 0.16));

        // Left (Base) horizontal pull-up: (+) at left -> resistor -> drop down to base wire
        drawMinimalPullUpHoriz(ctx, -halfW * 0.94, baseTapX, topY, availH, inInfo.color);
        ctx.strokeStyle = inInfo.color;
        ctx.lineWidth = Math.max(1.2, leadW * 0.85);
        ctx.beginPath();
        ctx.moveTo(baseTapX, topY);
        ctx.lineTo(baseTapX, 0);
        ctx.stroke();
        ctx.fillStyle = inInfo.color;
        ctx.beginPath();
        ctx.arc(baseTapX, 0, dotR, 0, Math.PI * 2);
        ctx.fill();

        // Right (Collector) output lead + horizontal pull-up: (+) at right -> resistor -> drop to collector
        ctx.lineWidth = leadW;
        ctx.strokeStyle = outInfo.color;
        ctx.beginPath();
        ctx.moveTo(collPerimX, collPerimY);
        ctx.lineTo(collTapX, collPerimY);
        ctx.lineTo(collTapX, 0);
        ctx.lineTo(halfW, 0);
        ctx.stroke();

        drawMinimalPullUpHoriz(ctx, halfW * 0.94, collTapX, topY, availH, outInfo.color);
        ctx.strokeStyle = outInfo.color;
        ctx.lineWidth = Math.max(1.2, leadW * 0.85);
        ctx.beginPath();
        ctx.moveTo(collTapX, topY);
        ctx.lineTo(collTapX, collPerimY);
        ctx.stroke();
        ctx.fillStyle = outInfo.color;
        ctx.beginPath();
        ctx.arc(collTapX, collPerimY, dotR, 0, Math.PI * 2);
        ctx.fill();

        // 90-degree rotated GND tucked cleanly in lower-right quadrant!
        const gndY = Math.min(halfH * 0.68, Math.max(emitPerimY, halfH * 0.52));
        const gndScale = Math.min(halfH * 1.1, (halfW - r) * 1.15);
        const gndX = Math.min(halfW * 0.72, Math.max(emitPerimX + 3, r + (halfW - r) * 0.38));

        ctx.strokeStyle = COLOR_LOW;
        ctx.lineWidth = leadW;
        ctx.beginPath();
        ctx.moveTo(emitPerimX, emitPerimY);
        if (gndY > emitPerimY + 0.5) {
            ctx.lineTo(emitPerimX, gndY);
        }
        ctx.lineTo(gndX, gndY);
        ctx.stroke();
        drawMinimalGndRight(ctx, gndX, gndY, gndScale);
    } else {
        // Classic vertical layout (default 8x8.8 and tall/square inverters)
        const baseTapX = -(r + (halfW - r) * 0.46);
        const collTapX = r + (halfW - r) * 0.34;
        const dotR = Math.max(1.5, Math.min(2.1, r * 0.16));

        // Scale vertical pull-up cleanly to fit inside upper half
        const basePullU = Math.min((halfH * 0.90) / 1.06, Math.max(8, (halfW - r) * 1.45));
        const collPullU = Math.min(((halfH + collPerimY) * 0.92) / 1.06, Math.max(8, (halfW - r) * 1.45));

        drawMinimalPullUp(ctx, baseTapX, 0, basePullU, inInfo.color);
        ctx.fillStyle = inInfo.color;
        ctx.beginPath();
        ctx.arc(baseTapX, 0, dotR, 0, Math.PI * 2);
        ctx.fill();

        ctx.lineWidth = leadW;
        ctx.strokeStyle = outInfo.color;
        ctx.beginPath();
        ctx.moveTo(collPerimX, collPerimY);
        ctx.lineTo(collTapX, collPerimY);
        ctx.lineTo(collTapX, 0);
        ctx.lineTo(halfW, 0);
        ctx.stroke();

        drawMinimalPullUp(ctx, collTapX, collPerimY, collPullU, outInfo.color);
        ctx.fillStyle = outInfo.color;
        ctx.beginPath();
        ctx.arc(collTapX, collPerimY, dotR, 0, Math.PI * 2);
        ctx.fill();

        const gndY = Math.max(emitPerimY + r * 0.45, halfH * 0.66);
        const gndScale = Math.min(halfH * 0.92, halfW);
        ctx.strokeStyle = COLOR_LOW;
        ctx.lineWidth = leadW;
        ctx.beginPath();
        ctx.moveTo(emitPerimX, emitPerimY);
        ctx.lineTo(emitPerimX, gndY);
        ctx.stroke();

        drawMinimalGnd(ctx, emitPerimX, gndY, gndScale);
    }

    // Compact perimeter pulse ring on switch transition
    if (pulse.alpha > 0 && !hasErr) {
        const ringR = r * (1.05 + (1 - pulse.alpha) * 0.45);
        ctx.strokeStyle = pulse.toActive
            ? `rgba(34, 197, 94, ${(pulse.alpha * 0.85).toFixed(3)})`
            : `rgba(148, 163, 184, ${(pulse.alpha * 0.80).toFixed(3)})`;
        ctx.lineWidth = Math.max(1.5, Math.min(2.2, r * 0.16));
        ctx.beginPath();
        ctx.arc(0, 0, ringR, 0, Math.PI * 2);
        ctx.stroke();
    }

    // Transistor circle
    const bodyAlpha = fx === 'off' ? 0.14 : 0.22;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = '#1e293b';
    ctx.fill();

    if (pulse.alpha > 0 && !hasErr) {
        ctx.fillStyle = pulse.toActive
            ? `rgba(34, 197, 94, ${(0.24 + pulse.alpha * 0.34).toFixed(3)})`
            : `rgba(148, 163, 184, ${(pulse.alpha * 0.30).toFixed(3)})`;
        ctx.fill();
    } else if (transitioning && !hasErr) {
        ctx.fillStyle = `rgba(34, 197, 94, ${(condLevel * bodyAlpha).toFixed(3)})`;
        ctx.fill();
    } else if (on && !hasErr) {
        ctx.fillStyle = `rgba(34, 197, 94, ${bodyAlpha})`;
        ctx.fill();
    }

    ctx.strokeStyle = hasErr
        ? COLOR_ERROR
        : transitioning
            ? COLOR_ACCENT
            : on
                ? COLOR_HIGH
                : COLOR_STROKE;
    ctx.lineWidth = (on || transitioning) && fx !== 'off' ? Math.max(1.4, r * 0.15) : Math.max(1.2, r * 0.13);
    ctx.stroke();

    // Physically aligned C -> Base-bar -> E conduction channel glow (swells/pinches in place, no scissors)
    if (transitioning && !hasErr) {
        const lvl = Math.max(0.05, condLevel);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        // Outer soft conduction halo along exact Collector -> Base -> Emitter path
        ctx.strokeStyle = `rgba(56, 189, 248, ${(0.14 + lvl * 0.36).toFixed(3)})`;
        ctx.lineWidth = Math.max(2.0, Math.min(7.5, r * (0.14 + lvl * 0.38)));
        ctx.beginPath();
        ctx.moveTo(r * 0.76, -r * 0.58);
        ctx.lineTo(-r * 0.44, -r * 0.24);
        ctx.lineTo(-r * 0.44, r * 0.24);
        ctx.lineTo(r * 0.56, r * 0.76);
        ctx.stroke();

        // Crisp inner conduction core along the same C -> B -> E channel
        ctx.strokeStyle = `rgba(125, 211, 252, ${(0.32 + lvl * 0.56).toFixed(3)})`;
        ctx.lineWidth = Math.max(1.0, Math.min(3.4, r * (0.07 + lvl * 0.18)));
        ctx.beginPath();
        ctx.moveTo(r * 0.76, -r * 0.58);
        ctx.lineTo(-r * 0.44, -r * 0.24);
        ctx.lineTo(-r * 0.44, r * 0.24);
        ctx.lineTo(r * 0.56, r * 0.76);
        ctx.stroke();

        // Symmetric base-junction charge indicator along the vertical base plate
        const barHalf = r * 0.52 * lvl;
        ctx.strokeStyle = `rgba(56, 189, 248, ${(0.45 + lvl * 0.5).toFixed(3)})`;
        ctx.lineWidth = Math.max(2.0, Math.min(4.2, r * (0.16 + lvl * 0.16)));
        ctx.beginPath();
        ctx.moveTo(-r * 0.45, -barHalf);
        ctx.lineTo(-r * 0.45, barHalf);
        ctx.stroke();
    } else if ((fx === 'conduction' || fx === 'pulse') && on && !hasErr) {
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.36)';
        ctx.lineWidth = Math.max(1.6, Math.min(3.0, r * 0.22));
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(r * 0.76, -r * 0.58);
        ctx.lineTo(-r * 0.44, -r * 0.24);
        ctx.lineTo(-r * 0.44, r * 0.24);
        ctx.lineTo(r * 0.56, r * 0.76);
        ctx.stroke();
    }

    // Everything inside the transistor circle is crisp white (proportional to r)
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = Math.max(1.5, Math.min(2.4, r * 0.17));
    ctx.beginPath();
    ctx.moveTo(-r * 0.45, -r * 0.52);
    ctx.lineTo(-r * 0.45, r * 0.52);
    ctx.stroke();

    ctx.lineWidth = Math.max(1.2, Math.min(2.0, r * 0.14));
    ctx.beginPath();
    ctx.moveTo(-r * 0.97, 0);
    ctx.lineTo(-r * 0.45, 0);
    ctx.moveTo(-r * 0.45, -r * 0.25);
    ctx.lineTo(r * 0.78, -r * 0.6);
    ctx.moveTo(-r * 0.45, r * 0.25);
    ctx.lineTo(r * 0.58, r * 0.78);
    ctx.stroke();
}
