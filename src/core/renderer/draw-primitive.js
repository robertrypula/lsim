import { getPrimitiveLayout } from '../model.js';
import { isFreeEndpointComp, transformOffset } from '../geometry.js';
import { COLOR_ACCENT, getPointNetInfo } from './shared.js';
import { drawFreeDiode, drawDiode, drawInverter } from './draw-dtl.js';
import { drawSwitchOrClock, drawButton } from './draw-inputs.js';
import { drawLedProbe, drawSevenSeg, drawBusDisplay } from './draw-outputs.js';
import { drawMemoryBlock } from './draw-memory.js';
import { drawPort, drawTextNote } from './draw-schematic.js';

export function createPrimitiveEnv(frameCtx, scope) {
    return {
        compilation: frameCtx.compilation,
        view: scope.view,
        gs: frameCtx.gridSize,
        effectiveGridPx: scope.effectiveGridPx,
        xrayAutoLod: frameCtx.xrayAutoLod,
        layout: null,
        pinInfos: null,
        sx: 1,
        sy: 1,
        instancePath: scope.instancePath,
        showCompLabels: frameCtx.showCompLabels,
        compLabelSide: frameCtx.compLabelSide,
        compLabelSize: frameCtx.compLabelSize,
        showHotkeys: frameCtx.showHotkeys,
        hotkeyPlacement: frameCtx.hotkeyPlacement,
        hotkeySide: frameCtx.hotkeySide,
        showSwitchInternals: frameCtx.showSwitchInternals,
        showInputBg: frameCtx.showInputBg,
        transistorFx: frameCtx.transistorFx,
        transistorTracker: frameCtx.transistorTracker,
        nowMs: frameCtx.nowMs,
        pressedButtons: frameCtx.pressedButtons,
        clockAnim: frameCtx.clockAnim,
        animState: frameCtx.animState,
        isSubmoduleStandalone: scope.isSubmoduleStandalone,
        standalonePortStates: frameCtx.standalonePortStates,
    };
}

export function drawPrimitive(ctx, comp, frameCtx, scope, isSelected = false, reusableEnv = null) {
    if (isFreeEndpointComp(comp)) {
        drawFreeDiode(ctx, comp, frameCtx, scope, isSelected);
        return;
    }

    const { compilation, gridSize: gs } = frameCtx;
    const { view, effectiveGridPx } = scope;
    const layout = getPrimitiveLayout(comp);
    const sx = comp.flipX ? -1 : 1;
    const sy = comp.flipY ? -1 : 1;

    const pins = layout.pins;
    const pinCount = pins.length;
    const pinInfos = new Array(pinCount);
    for (let i = 0; i < pinCount; i++) {
        const p = pins[i];
        const [rx, ry] = transformOffset(p.dx, p.dy, comp.rotation, comp.flipX, comp.flipY);
        pinInfos[i] = getPointNetInfo(view, compilation, comp.x + rx, comp.y + ry);
    }

    ctx.save();
    ctx.translate(comp.x * gs, comp.y * gs);
    ctx.rotate((comp.rotation * Math.PI) / 2);
    if (sx !== 1 || sy !== 1) ctx.scale(sx, sy);

    if (isSelected) {
        const b = layout.hitBox;
        ctx.strokeStyle = COLOR_ACCENT;
        ctx.fillStyle = 'rgba(56, 189, 248, 0.1)';
        ctx.lineWidth = 1.4;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.roundRect(
            b.minX * gs,
            b.minY * gs,
            (b.maxX - b.minX) * gs,
            (b.maxY - b.minY) * gs,
            4
        );
        ctx.fill();
        ctx.stroke();
        ctx.setLineDash([]);
    }

    const env = reusableEnv || createPrimitiveEnv(frameCtx, scope);
    env.layout = layout;
    env.pinInfos = pinInfos;
    env.sx = sx;
    env.sy = sy;

    switch (comp.moduleId) {
        case 'DIODE':
            drawDiode(ctx, comp, env);
            break;
        case 'INVERTER':
            drawInverter(ctx, comp, env);
            break;
        case 'INPUT_SWITCH':
        case 'CLOCK':
            drawSwitchOrClock(ctx, comp, env);
            break;
        case 'BUTTON':
            drawButton(ctx, comp, env);
            break;
        case 'LED_PROBE':
            drawLedProbe(ctx, comp, env);
            break;
        case 'SEVEN_SEG':
            drawSevenSeg(ctx, comp, env);
            break;
        case 'BUS_DISPLAY':
            drawBusDisplay(ctx, comp, env);
            break;
        case 'ROM':
        case 'RAM':
            drawMemoryBlock(ctx, comp, env);
            break;
        case 'PORT':
            drawPort(ctx, comp, env);
            break;
        case 'TEXT':
            drawTextNote(ctx, comp, env);
            break;
        default:
            break;
    }

    // Pin terminal dots (skip center dot on flush lead=0 LED_PROBE so matrix pixel stays clean)
    const hideFlushLedDot = comp.moduleId === 'LED_PROBE' && layout.lead === 0;
    if (!hideFlushLedDot && effectiveGridPx >= 4 && pinCount > 0) {
        for (let i = 0; i < pinCount; i++) {
            const p = pins[i];
            ctx.fillStyle = pinInfos[i].color;
            ctx.beginPath();
            ctx.arc(p.dx * gs, p.dy * gs, 2.3, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    ctx.restore();
}
