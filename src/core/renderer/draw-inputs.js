import {
    COLOR_HIGH,
    COLOR_LOW,
    COLOR_ERROR,
    COLOR_ACCENT,
    resolveTriMode,
} from './shared.js';
import {
    drawUprightText,
    resolveCompLabelSide,
    resolveHotkeyPlacement,
    resolveHotkeyPosition,
    resolveLabelSizeUnits,
    drawExternalLabel,
} from './labels.js';
import {
    drawMinimalPullUp,
    drawMinimalPullUpHoriz,
    drawMinimalGnd,
    drawMinimalGndRight,
} from './draw-dtl.js';

function drawClockWaveSymbol(ctx, cx, cy, w, h, color) {
    const x0 = cx - w / 2;
    const yLo = cy + h * 0.34;
    const yHi = cy - h * 0.34;
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1.4, Math.min(2.4, Math.min(w, h) * 0.13));
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x0, yLo);
    ctx.lineTo(x0 + w * 0.2, yLo);
    ctx.lineTo(x0 + w * 0.2, yHi);
    ctx.lineTo(x0 + w * 0.52, yHi);
    ctx.lineTo(x0 + w * 0.52, yLo);
    ctx.lineTo(x0 + w * 0.8, yLo);
    ctx.lineTo(x0 + w * 0.8, yHi);
    ctx.lineTo(x0 + w, yHi);
    ctx.stroke();
}

function drawClockMotorXRay(ctx, opts) {
    const { boxX, boxW, boxH, closed, info, effInputBg, clockAnim, animState = null, sx = 1, sy = 1 } = opts;
    if (clockAnim?.running && clockAnim.clockHz !== 0 && animState) {
        animState.active = true;
    }

    // Outer translucent X-Ray enclosure
    ctx.fillStyle = 'rgba(30, 41, 59, 0.78)';
    ctx.strokeStyle = info.isError ? COLOR_ERROR : closed ? '#64748b' : COLOR_HIGH;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.roundRect(boxX, -boxH / 2, boxW, boxH, 4);
    if (effInputBg) ctx.fill();
    ctx.stroke();

    const isTall = boxH > boxW;
    const minSide = Math.min(boxW, boxH);
    const dotR = Math.max(1.4, Math.min(2.4, minSide * 0.055));
    const gndScale = Math.min(boxH * 0.40, boxW * 0.46);

    // Phase-locked cam angle: 0 rad points directly at the push-button plunger
    let relAngle;
    if (clockAnim?.highSpeed) {
        relAngle = clockAnim.spinAngle || 0;
    } else if (clockAnim?.running && clockAnim.clockHz > 0) {
        const frac = Math.max(0, Math.min(1, clockAnim.accum || 0));
        relAngle = closed
            ? -Math.PI / 2 + frac * Math.PI
            : Math.PI / 2 + frac * Math.PI;
    } else {
        relAngle = closed ? 0 : Math.PI;
    }

    const drawMotorAndCam = (mx, my, mr, armL, camAngle) => {
        // Subtle speed blur arc when running fast (>= 60 Hz or MAX)
        if (clockAnim?.highSpeed) {
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.36)';
            ctx.lineWidth = Math.max(1.1, mr * 0.22);
            ctx.beginPath();
            ctx.arc(mx, my, armL, camAngle - 1.35, camAngle - 0.15);
            ctx.stroke();
        }

        // Rotating cam arm + roller tip hitting the push button
        const tipX = mx + Math.cos(camAngle) * armL;
        const tipY = my + Math.sin(camAngle) * armL;
        const rollerR = Math.max(1.3, Math.min(2.8, mr * 0.36));

        ctx.strokeStyle = closed ? '#38bdf8' : '#94a3b8';
        ctx.lineWidth = Math.max(1.5, Math.min(3.2, mr * 0.44));
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(mx, my);
        ctx.lineTo(tipX, tipY);
        ctx.stroke();

        ctx.fillStyle = closed ? '#7dd3fc' : '#e2e8f0';
        ctx.beginPath();
        ctx.arc(tipX, tipY, rollerR, 0, Math.PI * 2);
        ctx.fill();

        // Motor housing circle
        ctx.fillStyle = '#0f172a';
        ctx.strokeStyle = clockAnim?.running && clockAnim.clockHz !== 0 ? '#38bdf8' : '#94a3b8';
        ctx.lineWidth = Math.max(1.1, Math.min(1.8, mr * 0.22));
        ctx.beginPath();
        ctx.arc(mx, my, mr, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        if (mr >= 4.2) {
            ctx.fillStyle = '#e2e8f0';
            ctx.font = `700 ${Math.max(6, Math.round(mr * 1.15))}px sans-serif`;
            drawUprightText(ctx, 'M', mx, my + 0.3, sx, sy, 'center', 'middle');
        } else {
            ctx.fillStyle = '#cbd5e1';
            ctx.beginPath();
            ctx.arc(mx, my, Math.max(1.0, mr * 0.3), 0, Math.PI * 2);
            ctx.fill();
        }
    };

    if (!isTall) {
        // Horizontal layout: top pull-up, left spinning motor+cam hitting vertical push-button -> GND
        const topY = -boxH * 0.29;
        const swCy = boxH * 0.14;
        const swHalf = Math.max(2.6, boxH * 0.18);
        const swTopY = swCy - swHalf;
        const swBotY = swCy + swHalf;
        const nodeX = boxX + boxW * 0.85;
        const contactX = boxX + boxW * 0.63;
        const maxPullH = boxH * 0.38;

        drawMinimalPullUpHoriz(ctx, boxX + boxW * 0.08, nodeX, topY, maxPullH, info.color);

        // Pull-up drop -> output node -> top push-button terminal
        ctx.strokeStyle = info.color;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(nodeX, topY);
        ctx.lineTo(nodeX, swTopY);
        ctx.lineTo(contactX, swTopY);
        ctx.moveTo(nodeX, 0);
        ctx.lineTo(boxX + boxW, 0);
        ctx.stroke();

        ctx.fillStyle = info.color;
        ctx.beginPath();
        ctx.arc(nodeX, 0, dotR, 0, Math.PI * 2);
        ctx.fill();

        // Bottom push-button terminal -> right-pointing GND
        const gndX = boxX + boxW * 0.82;
        ctx.strokeStyle = COLOR_LOW;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(contactX, swBotY);
        ctx.lineTo(gndX, swBotY);
        ctx.stroke();
        drawMinimalGndRight(ctx, gndX, swBotY, gndScale * 0.85);

        // Vertical push-button contact bar + left plunger hit by cam
        const openGap = Math.max(2.2, boxW * 0.075);
        const barX = closed ? contactX - dotR * 0.2 : contactX - openGap;
        const stemLen = Math.max(2.4, boxW * 0.09);

        ctx.strokeStyle = closed ? '#7dd3fc' : '#e2e8f0';
        ctx.lineWidth = 1.7;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(barX, swTopY - 1.0);
        ctx.lineTo(barX, swBotY + 1.0);
        ctx.moveTo(barX, swCy);
        ctx.lineTo(barX - stemLen, swCy);
        ctx.stroke();

        ctx.fillStyle = '#e2e8f0';
        ctx.beginPath();
        ctx.arc(contactX, swTopY, dotR, 0, Math.PI * 2);
        ctx.arc(contactX, swBotY, dotR, 0, Math.PI * 2);
        ctx.fill();

        // Spinning motor + cam positioned so roller meets plunger when camAngle == 0
        const mx = boxX + boxW * 0.23;
        const mr = Math.max(2.8, Math.min(boxW * 0.135, boxH * 0.24));
        const armL = Math.max(mr + 1.6, (contactX - dotR * 0.2 - stemLen) - mx);
        drawMotorAndCam(mx, swCy, mr, armL, relAngle);
    } else {
        // Tall layout: vertical pull-up on right, motor+cam on upper-left pushing downward onto push-button -> GND
        const nodeX = boxX + boxW * 0.78;
        const swLeftX = boxX + boxW * 0.20;
        const swRightX = boxX + boxW * 0.62;
        const swCx = (swLeftX + swRightX) / 2;
        const swY = boxH * 0.20;
        const pullU = Math.min((boxH * 0.44) / 1.05, (boxW * 0.42) / 0.32);

        ctx.strokeStyle = info.color;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(nodeX, 0);
        ctx.lineTo(boxX + boxW, 0);
        ctx.moveTo(nodeX, 0);
        ctx.lineTo(nodeX, swY);
        ctx.lineTo(swRightX, swY);
        ctx.stroke();

        drawMinimalPullUp(ctx, nodeX, 0, pullU, info.color);
        ctx.fillStyle = info.color;
        ctx.beginPath();
        ctx.arc(nodeX, 0, dotR, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = COLOR_LOW;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(swLeftX, swY);
        ctx.lineTo(swLeftX, boxH * 0.33);
        ctx.stroke();
        drawMinimalGnd(ctx, swLeftX, boxH * 0.33, gndScale);

        const openGap = Math.max(2.4, boxH * 0.065);
        const barY = closed ? swY - dotR * 0.2 : swY - openGap;
        const stemLen = Math.max(2.6, boxH * 0.075);

        ctx.strokeStyle = closed ? '#7dd3fc' : '#e2e8f0';
        ctx.lineWidth = 1.7;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(swLeftX - 1.0, barY);
        ctx.lineTo(swRightX + 1.0, barY);
        ctx.moveTo(swCx, barY);
        ctx.lineTo(swCx, barY - stemLen);
        ctx.stroke();

        ctx.fillStyle = '#e2e8f0';
        ctx.beginPath();
        ctx.arc(swLeftX, swY, dotR, 0, Math.PI * 2);
        ctx.arc(swRightX, swY, dotR, 0, Math.PI * 2);
        ctx.fill();

        const my = -boxH * 0.16;
        const mr = Math.max(2.8, Math.min(boxW * 0.20, boxH * 0.13));
        const armL = Math.max(mr + 1.6, (swY - dotR * 0.2 - stemLen) - my);
        drawMotorAndCam(swCx, my, mr, armL, relAngle + Math.PI / 2);
    }
}

function drawInputLabelAndHotkey(ctx, comp, opts) {
    const {
        boxX,
        boxW,
        boxH,
        gs,
        sx,
        sy,
        isClock,
        showCompLabels,
        compLabelSide,
        compLabelSize,
        showHotkeys,
        hotkeyPlacement,
        hotkeySide,
    } = opts;

    const rawHotkey = !isClock ? comp.props?.hotkey : '';
    const effShowHotkey = !!rawHotkey && resolveTriMode(comp.hotkeyMode, showHotkeys);
    const effPlacement = effShowHotkey ? resolveHotkeyPlacement(comp, hotkeyPlacement) : 'outside';
    const effHotkeyPos = effShowHotkey ? resolveHotkeyPosition(comp, effPlacement, hotkeySide, sx) : null;

    const extKw = Math.min(boxH, gs * 2.2);
    const extGap = gs * 0.45;
    const pinRight = Math.max(boxX + boxW, 0);

    const effShowLabel = resolveTriMode(comp.labelMode, showCompLabels);
    if (effShowLabel && comp.props?.label) {
        const side = resolveCompLabelSide(comp, compLabelSide);
        const fontPx = Math.max(7, Math.round(resolveLabelSizeUnits(comp, compLabelSize) * gs));

        // Center top/bottom labels strictly over the component body (excluding pin lead).
        // Only clear the pin tip when the label is explicitly placed on the pin-lead side.
        let leftBound = boxX;
        let rightBound = boxX + boxW;
        let topBound = -boxH / 2;
        let bottomBound = boxH / 2;

        const labelOnPinSide = (sx === 1 && side === 'right') || (sx === -1 && side === 'left');
        if (labelOnPinSide) {
            rightBound = pinRight;
        }

        if (effShowHotkey && effPlacement === 'outside' && effHotkeyPos === side) {
            const shift = extKw + extGap;
            if (side === 'left') {
                if (sx === 1) leftBound -= shift;
                else rightBound += shift;
            } else if (side === 'right') {
                if (sx === 1) rightBound += shift;
                else leftBound -= shift;
            } else if (side === 'top') {
                if (sy === 1) topBound -= shift;
                else bottomBound += shift;
            } else if (side === 'bottom') {
                if (sy === 1) bottomBound += shift;
                else topBound -= shift;
            }
        }

        drawExternalLabel(
            ctx,
            comp.props.label,
            { left: leftBound, right: rightBound, top: topBound, bottom: bottomBound },
            side,
            gs,
            sx,
            sy,
            { fontPx, color: '#cbd5e1', pad: gs * 0.55 }
        );
    }

    if (effShowHotkey) {
        const keyTxt = rawHotkey.toUpperCase();
        const bodyCx = boxX + boxW / 2;
        const vLeft = sx === -1 ? boxX + boxW : boxX;
        const vRight = sx === -1 ? boxX : boxX + boxW;
        const vTop = sy === -1 ? boxH / 2 : -boxH / 2;
        const vBottom = sy === -1 ? -boxH / 2 : boxH / 2;

        if (effPlacement === 'inside') {
            const kw = Math.max(7, Math.min(boxH * 0.54, boxW * 0.34, gs * 1.45));
            const kh = kw;
            const inset = Math.max(1.5, Math.min(3, gs * 0.25));
            const isRight = effHotkeyPos.endsWith('right');
            const isBottom = effHotkeyPos.startsWith('bottom');
            const hkCx = isRight ? vRight - (inset + kw / 2) * sx : vLeft + (inset + kw / 2) * sx;
            const hkCy = isBottom ? vBottom - (inset + kh / 2) * sy : vTop + (inset + kh / 2) * sy;

            ctx.fillStyle = 'rgba(15, 23, 42, 0.90)';
            ctx.strokeStyle = COLOR_ACCENT;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.roundRect(hkCx - kw / 2, hkCy - kh / 2, kw, kh, 2.5);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = '#bae6fd';
            ctx.font = `bold ${Math.max(6.5, Math.round(kh * 0.7))}px monospace`;
            drawUprightText(ctx, keyTxt, hkCx, hkCy + 0.4 * sy, sx, sy, 'center', 'middle');
        } else {
            const kw = extKw;
            const kh = extKw;
            const outerLeft = sx === -1 ? pinRight : boxX;
            const outerRight = sx === -1 ? boxX : pinRight;
            let hkCx = bodyCx;
            let hkCy = 0;

            if (effHotkeyPos === 'left') {
                hkCx = outerLeft - (extGap + kw / 2) * sx;
                hkCy = 0;
            } else if (effHotkeyPos === 'right') {
                hkCx = outerRight + (extGap + kw / 2) * sx;
                hkCy = 0;
            } else if (effHotkeyPos === 'top') {
                hkCx = bodyCx;
                hkCy = vTop - (extGap + kh / 2) * sy;
            } else {
                hkCx = bodyCx;
                hkCy = vBottom + (extGap + kh / 2) * sy;
            }

            ctx.fillStyle = '#0f172a';
            ctx.strokeStyle = COLOR_ACCENT;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.roundRect(hkCx - kw / 2, hkCy - kh / 2, kw, kh, 3);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = '#bae6fd';
            ctx.font = `bold ${Math.max(8, Math.round(kh * 0.64))}px monospace`;
            drawUprightText(ctx, keyTxt, hkCx, hkCy + 0.5 * sy, sx, sy, 'center', 'middle');
        }
    }
}

export function drawSwitchOrClock(ctx, comp, env) {
    const {
        compilation,
        view,
        gs,
        effectiveGridPx,
        layout,
        pinInfos,
        sx,
        sy,
        instancePath,
        showCompLabels,
        compLabelSide,
        compLabelSize,
        showHotkeys,
        hotkeyPlacement,
        hotkeySide,
        showSwitchInternals,
        showInputBg,
        clockAnim,
        animState,
    } = env;

    const info = pinInfos[0];
    const isClock = comp.moduleId === 'CLOCK';
    let closed = !!comp.props?.closed;
    if (isClock && view && compilation?.clocks?.length) {
        const liveClk = compilation.clocks.find(
            (c) => c.instancePath === instancePath && c.compId === comp.id
        );
        if (liveClk) closed = !!liveClk.closed;
    }
    const leadPx = layout.lead * gs;
    const boxW = layout.boxW * gs;
    const boxH = layout.boxH * gs;
    const boxX = -(leadPx + boxW);
    const cx = boxX + boxW / 2;

    if (leadPx > 0) {
        ctx.lineWidth = 2.0;
        ctx.strokeStyle = info.color;
        ctx.beginPath();
        ctx.moveTo(-leadPx, 0);
        ctx.lineTo(0, 0);
        ctx.stroke();
    }

    const effInputXRay = resolveTriMode(comp.xrayMode, showSwitchInternals);
    const effInputBg = resolveTriMode(comp.bgMode, showInputBg);

    if (effInputXRay && isClock) {
        drawClockMotorXRay(ctx, { boxX, boxW, boxH, closed, info, effInputBg, clockAnim, animState, sx, sy });
    } else if (effInputXRay) {
        // Real DTL switch internals: pull-up (+) -> node -> SPST switch -> GND
        ctx.fillStyle = 'rgba(30, 41, 59, 0.78)';
        ctx.strokeStyle = info.isError ? COLOR_ERROR : closed ? '#64748b' : COLOR_HIGH;
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.roundRect(boxX, -boxH / 2, boxW, boxH, 4);
        if (effInputBg) ctx.fill();
        ctx.stroke();

        const isTall = boxH > boxW;
        const dotR = Math.max(1.6, Math.min(2.6, Math.min(boxW, boxH) * 0.055));
        const gndScale = Math.min(boxH * 0.42, boxW * 0.48);

        if (!isTall) {
            // Horizontal pull-up for square & wide switches (scales proportionally with box size!)
            const topY = -boxH * 0.26;
            const swY = boxH * 0.15;
            const nodeX = boxX + boxW * 0.82;
            const swLeftX = boxX + boxW * 0.18;
            const swRightX = boxX + boxW * 0.72;
            const maxPullH = boxH * 0.44;

            drawMinimalPullUpHoriz(ctx, boxX + boxW * 0.10, nodeX, topY, maxPullH, info.color);

            ctx.strokeStyle = info.color;
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(nodeX, topY);
            ctx.lineTo(nodeX, swY);
            ctx.lineTo(swRightX, swY);
            ctx.moveTo(nodeX, 0);
            ctx.lineTo(boxX + boxW, 0);
            ctx.stroke();

            ctx.fillStyle = info.color;
            ctx.beginPath();
            ctx.arc(nodeX, 0, dotR, 0, Math.PI * 2);
            ctx.fill();

            ctx.strokeStyle = COLOR_LOW;
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(swLeftX, swY);
            ctx.lineTo(swLeftX, boxH * 0.30);
            ctx.stroke();
            drawMinimalGnd(ctx, swLeftX, boxH * 0.30, gndScale);

            ctx.strokeStyle = '#e2e8f0';
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.moveTo(swLeftX, swY);
            if (closed) {
                ctx.lineTo(swRightX, swY);
            } else {
                ctx.lineTo(swRightX - (swRightX - swLeftX) * 0.12, swY - boxH * 0.22);
            }
            ctx.stroke();

            ctx.fillStyle = '#e2e8f0';
            ctx.beginPath();
            ctx.arc(swLeftX, swY, dotR, 0, Math.PI * 2);
            ctx.arc(swRightX, swY, dotR, 0, Math.PI * 2);
            ctx.fill();
        } else {
            // Vertical pull-up ONLY when strictly taller than square (`boxH > boxW`)
            const nodeX = boxX + boxW * 0.74;
            const swLeftX = boxX + boxW * 0.18;
            const swRightX = boxX + boxW * 0.62;
            const swY = boxH * 0.14;
            const pullU = Math.min((boxH * 0.44) / 1.05, (boxW * 0.42) / 0.32);

            ctx.strokeStyle = info.color;
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(nodeX, 0);
            ctx.lineTo(boxX + boxW, 0);
            ctx.moveTo(nodeX, 0);
            ctx.lineTo(nodeX, swY);
            ctx.lineTo(swRightX, swY);
            ctx.stroke();

            drawMinimalPullUp(ctx, nodeX, 0, pullU, info.color);
            ctx.fillStyle = info.color;
            ctx.beginPath();
            ctx.arc(nodeX, 0, dotR, 0, Math.PI * 2);
            ctx.fill();

            ctx.strokeStyle = COLOR_LOW;
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(swLeftX, swY);
            ctx.lineTo(swLeftX, boxH * 0.30);
            ctx.stroke();
            drawMinimalGnd(ctx, swLeftX, boxH * 0.30, gndScale);

            ctx.strokeStyle = '#e2e8f0';
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.moveTo(swLeftX, swY);
            if (closed) {
                ctx.lineTo(swRightX, swY);
            } else {
                ctx.lineTo(swRightX - (swRightX - swLeftX) * 0.12, swY - boxH * 0.22);
            }
            ctx.stroke();

            ctx.fillStyle = '#e2e8f0';
            ctx.beginPath();
            ctx.arc(swLeftX, swY, dotR, 0, Math.PI * 2);
            ctx.arc(swRightX, swY, dotR, 0, Math.PI * 2);
            ctx.fill();
        }
    } else {
        ctx.fillStyle = info.isError
            ? 'rgba(239, 68, 68, 0.2)'
            : closed
                ? '#1e293b'
                : 'rgba(34, 197, 94, 0.2)';
        ctx.strokeStyle = info.isError ? COLOR_ERROR : closed ? '#64748b' : COLOR_HIGH;
        ctx.lineWidth = 1.7;
        ctx.beginPath();
        ctx.roundRect(boxX, -boxH / 2, boxW, boxH, 5);
        ctx.fill();
        ctx.stroke();

        if (effectiveGridPx >= 2) {
            if (isClock) {
                const waveW = Math.max(8, Math.min(boxW * 0.64, boxH * 1.15));
                const waveH = Math.max(6, Math.min(boxH * 0.56, waveW * 0.72));
                const waveColor = info.isError ? COLOR_ERROR : closed ? '#94a3b8' : '#4ade80';
                drawClockWaveSymbol(ctx, cx, 0, waveW, waveH, waveColor);
            } else {
                const txt = closed ? '0' : '1';
                const fontPx = Math.max(8, Math.min(boxH * 0.56, (boxW - 6) / 0.65));
                ctx.fillStyle = closed ? '#94a3b8' : '#bbf7d0';
                ctx.font = `bold ${Math.round(fontPx)}px monospace`;
                drawUprightText(ctx, txt, cx, 0.5, sx, sy, 'center', 'middle');
            }
        }
    }

    if (effectiveGridPx >= 2) {
        drawInputLabelAndHotkey(ctx, comp, {
            boxX,
            boxW,
            boxH,
            gs,
            sx,
            sy,
            isClock,
            showCompLabels,
            compLabelSide,
            compLabelSize,
            showHotkeys,
            hotkeyPlacement,
            hotkeySide,
        });
    }
}

export function drawButton(ctx, comp, env) {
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
        showHotkeys,
        hotkeyPlacement,
        hotkeySide,
        showSwitchInternals,
        showInputBg,
        pressedButtons,
    } = env;

    const info = pinInfos[0];
    const pressed = !!pressedButtons?.has(comp.id);
    const activeHigh = comp.props?.activeHigh !== false;
    const gndClosed = activeHigh ? !pressed : pressed;
    const leadPx = layout.lead * gs;
    const boxW = layout.boxW * gs;
    const boxH = layout.boxH * gs;
    const boxX = -(leadPx + boxW);
    const cx = boxX + boxW / 2;

    if (leadPx > 0) {
        ctx.lineWidth = 2.0;
        ctx.strokeStyle = info.color;
        ctx.beginPath();
        ctx.moveTo(-leadPx, 0);
        ctx.lineTo(0, 0);
        ctx.stroke();
    }

    const effBtnXRay = resolveTriMode(comp.xrayMode, showSwitchInternals);
    const effBtnBg = resolveTriMode(comp.bgMode, showInputBg);

    if (effBtnXRay) {
        // Real DTL push-button internals: pull-up (+) -> node -> pushbutton bridge -> GND
        ctx.fillStyle = 'rgba(30, 41, 59, 0.78)';
        ctx.strokeStyle = info.isError ? COLOR_ERROR : pressed ? COLOR_ACCENT : '#64748b';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.roundRect(boxX, -boxH / 2, boxW, boxH, 6);
        if (effBtnBg) ctx.fill();
        ctx.stroke();

        const isTall = boxH > boxW;
        const dotR = Math.max(1.6, Math.min(2.6, Math.min(boxW, boxH) * 0.055));
        const gndScale = Math.min(boxH * 0.42, boxW * 0.48);

        if (!isTall) {
            const topY = -boxH * 0.26;
            const swY = boxH * 0.16;
            const nodeX = boxX + boxW * 0.82;
            const swLeftX = boxX + boxW * 0.18;
            const swRightX = boxX + boxW * 0.70;
            const maxPullH = boxH * 0.44;

            drawMinimalPullUpHoriz(ctx, boxX + boxW * 0.10, nodeX, topY, maxPullH, info.color);

            ctx.strokeStyle = info.color;
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(nodeX, topY);
            ctx.lineTo(nodeX, swY);
            ctx.lineTo(swRightX, swY);
            ctx.moveTo(nodeX, 0);
            ctx.lineTo(boxX + boxW, 0);
            ctx.stroke();

            ctx.fillStyle = info.color;
            ctx.beginPath();
            ctx.arc(nodeX, 0, dotR, 0, Math.PI * 2);
            ctx.fill();

            ctx.strokeStyle = COLOR_LOW;
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(swLeftX, swY);
            ctx.lineTo(swLeftX, boxH * 0.31);
            ctx.stroke();
            drawMinimalGnd(ctx, swLeftX, boxH * 0.31, gndScale);

            const barY = gndClosed ? swY - 1.5 : swY - boxH * 0.16;
            const midX = (swLeftX + swRightX) / 2;
            ctx.strokeStyle = '#e2e8f0';
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.moveTo(swLeftX - 1, barY);
            ctx.lineTo(swRightX + 1, barY);
            ctx.moveTo(midX, barY);
            ctx.lineTo(midX, barY - boxH * 0.13);
            ctx.stroke();

            ctx.fillStyle = '#e2e8f0';
            ctx.beginPath();
            ctx.arc(swLeftX, swY, dotR, 0, Math.PI * 2);
            ctx.arc(swRightX, swY, dotR, 0, Math.PI * 2);
            ctx.fill();
        } else {
            const nodeX = boxX + boxW * 0.74;
            const swLeftX = boxX + boxW * 0.18;
            const swRightX = boxX + boxW * 0.60;
            const swY = boxH * 0.14;
            const pullU = Math.min((boxH * 0.44) / 1.05, (boxW * 0.42) / 0.32);

            ctx.strokeStyle = info.color;
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(nodeX, 0);
            ctx.lineTo(boxX + boxW, 0);
            ctx.moveTo(nodeX, 0);
            ctx.lineTo(nodeX, swY);
            ctx.lineTo(swRightX, swY);
            ctx.stroke();

            drawMinimalPullUp(ctx, nodeX, 0, pullU, info.color);
            ctx.fillStyle = info.color;
            ctx.beginPath();
            ctx.arc(nodeX, 0, dotR, 0, Math.PI * 2);
            ctx.fill();

            ctx.strokeStyle = COLOR_LOW;
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(swLeftX, swY);
            ctx.lineTo(swLeftX, boxH * 0.30);
            ctx.stroke();
            drawMinimalGnd(ctx, swLeftX, boxH * 0.30, gndScale);

            const barY = gndClosed ? swY - 1.5 : swY - boxH * 0.16;
            const midX = (swLeftX + swRightX) / 2;
            ctx.strokeStyle = '#e2e8f0';
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.moveTo(swLeftX - 1, barY);
            ctx.lineTo(swRightX + 1, barY);
            ctx.moveTo(midX, barY);
            ctx.lineTo(midX, barY - boxH * 0.13);
            ctx.stroke();

            ctx.fillStyle = '#e2e8f0';
            ctx.beginPath();
            ctx.arc(swLeftX, swY, dotR, 0, Math.PI * 2);
            ctx.arc(swRightX, swY, dotR, 0, Math.PI * 2);
            ctx.fill();
        }
    } else {
        ctx.fillStyle = info.isError
            ? 'rgba(239, 68, 68, 0.2)'
            : pressed
                ? 'rgba(56, 189, 248, 0.25)'
                : '#1e293b';
        ctx.strokeStyle = info.isError ? COLOR_ERROR : pressed ? COLOR_ACCENT : '#64748b';
        ctx.lineWidth = 1.7;
        ctx.beginPath();
        ctx.roundRect(boxX, -boxH / 2, boxW, boxH, Math.min(11, boxH / 2));
        ctx.fill();
        ctx.stroke();

        const plungerR = Math.min(boxW, boxH) * (pressed ? 0.22 : 0.28);
        ctx.fillStyle = info.val === 1 ? COLOR_HIGH : '#475569';
        ctx.beginPath();
        ctx.arc(cx, 0, plungerR, 0, Math.PI * 2);
        ctx.fill();
    }

    if (effectiveGridPx >= 2) {
        drawInputLabelAndHotkey(ctx, comp, {
            boxX,
            boxW,
            boxH,
            gs,
            sx,
            sy,
            isClock: false,
            showCompLabels,
            compLabelSide,
            compLabelSize,
            showHotkeys,
            hotkeyPlacement,
            hotkeySide,
        });
    }
}
