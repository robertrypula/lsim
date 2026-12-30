import { PRIMITIVES, isPrimitive } from './model.js';
import { getModuleMetrics, rotateOffset } from './geometry.js';
import { EMULATORS } from '../emulators/index.js';

const COLOR_HIGH = '#22c55e';
const COLOR_LOW = '#475569';
const COLOR_ERROR = '#ef4444';
const COLOR_ACCENT = '#38bdf8';
const COLOR_WARN = '#f59e0b';
const COLOR_STROKE = '#94a3b8';

export function renderCanvas(ctx, width, height, state) {
    const {
        project,
        activeModuleId,
        compilation,
        camera,
        selection,
        tool,
        wireDraft,
        marquee,
        ghost,
        showInternals,
        standalonePortStates,
    } = state;

    const moduleDef = project.modules[activeModuleId];
    if (!moduleDef) return;

    ctx.save();
    ctx.fillStyle = '#0b1120';
    ctx.fillRect(0, 0, width, height);

    const gridPx = camera.gridSize * camera.zoom;
    ctx.translate(camera.offsetX, camera.offsetY);

    drawGrid(ctx, width, height, camera);
    ctx.scale(camera.zoom, camera.zoom);

    const rootView = compilation.instanceViews.get('root');
    drawSchematicContent(ctx, {
        moduleDef,
        project,
        compilation,
        view: rootView,
        instancePath: 'root',
        gridSize: camera.gridSize,
        effectiveGridPx: gridPx,
        selection,
        showInternals,
        isRoot: true,
        isSubmoduleStandalone: activeModuleId !== project.rootModuleId,
        standalonePortStates,
        depth: 0,
    });

    if (wireDraft) {
        drawWireDraft(ctx, wireDraft, camera.gridSize);
    }

    if (marquee) {
        const gs = camera.gridSize;
        const x = Math.min(marquee.x1, marquee.x2) * gs;
        const y = Math.min(marquee.y1, marquee.y2) * gs;
        const w = Math.abs(marquee.x2 - marquee.x1) * gs;
        const h = Math.abs(marquee.y2 - marquee.y1) * gs;
        ctx.save();
        ctx.fillStyle = 'rgba(56, 189, 248, 0.12)';
        ctx.strokeStyle = COLOR_ACCENT;
        ctx.lineWidth = 1.4 / camera.zoom;
        ctx.setLineDash([5 / camera.zoom, 3 / camera.zoom]);
        ctx.fillRect(x, y, w, h);
        ctx.strokeRect(x, y, w, h);
        ctx.restore();
    }

    if (tool === 'place' && ghost) {
        ctx.save();
        ctx.globalAlpha = 0.65;
        drawComponent(ctx, ghost, {
            project,
            compilation,
            view: null,
            instancePath: 'ghost',
            gridSize: camera.gridSize,
            effectiveGridPx: gridPx,
            isSelected: false,
            showInternals: false,
            isRoot: true,
            isSubmoduleStandalone: false,
            standalonePortStates,
            depth: 0,
        });
        ctx.restore();
    }

    ctx.restore();
}

function drawGrid(ctx, width, height, camera) {
    const step = camera.gridSize * camera.zoom;
    if (step < 6) return;

    const startGx = Math.floor(-camera.offsetX / step) - 1;
    const endGx = Math.ceil((width - camera.offsetX) / step) + 1;
    const startGy = Math.floor(-camera.offsetY / step) - 1;
    const endGy = Math.ceil((height - camera.offsetY) / step) + 1;

    for (let gx = startGx; gx <= endGx; gx++) {
        const x = gx * step;
        if (gx === 0) {
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
            ctx.lineWidth = 1;
        } else if (gx % 4 === 0) {
            ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
            ctx.lineWidth = 1;
        } else if (gx % 2 === 0) {
            ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
            ctx.lineWidth = 1;
        } else if (step >= 14) {
            ctx.strokeStyle = 'rgba(148, 163, 184, 0.035)';
            ctx.lineWidth = 1;
        } else {
            continue;
        }
        ctx.beginPath();
        ctx.moveTo(x, -camera.offsetY);
        ctx.lineTo(x, height - camera.offsetY);
        ctx.stroke();
    }

    for (let gy = startGy; gy <= endGy; gy++) {
        const y = gy * step;
        if (gy === 0) {
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
            ctx.lineWidth = 1;
        } else if (gy % 4 === 0) {
            ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
            ctx.lineWidth = 1;
        } else if (gy % 2 === 0) {
            ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
            ctx.lineWidth = 1;
        } else if (step >= 14) {
            ctx.strokeStyle = 'rgba(148, 163, 184, 0.035)';
            ctx.lineWidth = 1;
        } else {
            continue;
        }
        ctx.beginPath();
        ctx.moveTo(-camera.offsetX, y);
        ctx.lineTo(width - camera.offsetX, y);
        ctx.stroke();
    }
}

function drawMinimalPullUp(ctx, x, y, gs, pinColor) {
    ctx.strokeStyle = pinColor;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y - gs * 0.2);
    ctx.stroke();

    const rw = gs * 0.22;
    const rh = gs * 0.42;
    const rTop = y - gs * 0.2 - rh;
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = COLOR_STROKE;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.rect(x - rw / 2, rTop, rw, rh);
    ctx.fill();
    ctx.stroke();

    const cRadius = gs * 0.16;
    const cY = rTop - gs * 0.13 - cRadius;
    ctx.strokeStyle = COLOR_HIGH;
    ctx.lineWidth = 1.4;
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
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x - plus, cY);
    ctx.lineTo(x + plus, cY);
    ctx.moveTo(x, cY - plus);
    ctx.lineTo(x, cY + plus);
    ctx.stroke();
}

function drawMinimalGnd(ctx, x, y, gs) {
    ctx.strokeStyle = COLOR_STROKE;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x - gs * 0.24, y);
    ctx.lineTo(x + gs * 0.24, y);
    ctx.moveTo(x - gs * 0.15, y + gs * 0.13);
    ctx.lineTo(x + gs * 0.15, y + gs * 0.13);
    ctx.moveTo(x - gs * 0.06, y + gs * 0.26);
    ctx.lineTo(x + gs * 0.06, y + gs * 0.26);
    ctx.stroke();
}

function getNetColor(wid, compilation) {
    if (wid === undefined || wid < 0 || !compilation) return COLOR_LOW;
    if (compilation.errorWires?.has(wid)) return COLOR_ERROR;
    return compilation.engine?.wireState?.[wid] === 1 ? COLOR_HIGH : COLOR_LOW;
}

function getPointNetInfo(view, compilation, gx, gy) {
    if (!view || !compilation?.engine?.wireState) {
        return { wid: -1, val: 0, isError: false, isFloating: true, color: COLOR_LOW };
    }
    const wid = view.pointToEngineId.get(`${gx},${gy}`);
    if (wid === undefined || wid < 0) {
        return { wid: -1, val: 0, isError: false, isFloating: true, color: COLOR_LOW };
    }
    const isError = !!compilation.errorWires?.has(wid);
    const isFloating = !!compilation.floatingWires?.has(wid);
    const val = compilation.engine.wireState[wid];
    const color = isError ? COLOR_ERROR : val === 1 ? COLOR_HIGH : COLOR_LOW;
    return { wid, val, isError, isFloating, color };
}

function drawSchematicContent(ctx, opts) {
    const {
        moduleDef,
        project,
        compilation,
        view,
        instancePath,
        gridSize,
        effectiveGridPx,
        selection,
        showInternals,
        isRoot,
        isSubmoduleStandalone,
        standalonePortStates,
        depth,
    } = opts;

    ctx.lineCap = 'round';
    for (const w of moduleDef.wires) {
        const wid = view?.wireToEngineId.get(w.id);
        const isErr = wid !== undefined && compilation?.errorWires?.has(wid);
        const isSel = isRoot && !!selection?.wires?.has(w.id);
        const end1Sel = isRoot && !!selection?.wireEnds?.has(`${w.id}:1`);
        const end2Sel = isRoot && !!selection?.wireEnds?.has(`${w.id}:2`);

        ctx.strokeStyle = isSel ? COLOR_ACCENT : getNetColor(wid, compilation);
        ctx.lineWidth = isSel ? 3.5 : isErr ? 3.0 : 2.4;
        ctx.beginPath();
        ctx.moveTo(w.x1 * gridSize, w.y1 * gridSize);
        ctx.lineTo(w.x2 * gridSize, w.y2 * gridSize);
        ctx.stroke();

        if (isSel || end1Sel) {
            ctx.fillStyle = COLOR_ACCENT;
            ctx.strokeStyle = '#0f172a';
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.arc(w.x1 * gridSize, w.y1 * gridSize, 5, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
        }
        if (isSel || end2Sel) {
            ctx.fillStyle = COLOR_ACCENT;
            ctx.strokeStyle = '#0f172a';
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.arc(w.x2 * gridSize, w.y2 * gridSize, 5, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
        }
    }

    for (const comp of moduleDef.components) {
        if (!isRoot && comp.moduleId === 'PORT') continue;

        const isSel = isRoot && !!selection?.components?.has(comp.id);
        drawComponent(ctx, comp, {
            project,
            compilation,
            view,
            instancePath,
            gridSize,
            effectiveGridPx,
            isSelected: isSel,
            showInternals,
            isRoot,
            isSubmoduleStandalone,
            standalonePortStates,
            depth,
        });
    }

    if (view?.junctionDots) {
        for (const [jx, jy] of view.junctionDots) {
            const info = getPointNetInfo(view, compilation, jx, jy);
            ctx.fillStyle = info.isError ? COLOR_ERROR : info.val === 1 ? COLOR_HIGH : COLOR_STROKE;
            ctx.beginPath();
            ctx.arc(jx * gridSize, jy * gridSize, 3.4, 0, Math.PI * 2);
            ctx.fill();
        }
    }
}

function drawComponent(ctx, comp, opts) {
    const {
        project,
        compilation,
        view,
        instancePath,
        gridSize,
        effectiveGridPx,
        isSelected,
        showInternals,
        isRoot,
        isSubmoduleStandalone,
        standalonePortStates,
        depth,
    } = opts;

    if (isPrimitive(comp.moduleId)) {
        drawPrimitive(ctx, comp, {
            compilation,
            view,
            gridSize,
            effectiveGridPx,
            isSelected,
            isSubmoduleStandalone,
            standalonePortStates,
        });
    } else {
        drawModuleInstance(ctx, comp, {
            project,
            compilation,
            view,
            instancePath,
            gridSize,
            effectiveGridPx,
            isSelected,
            showInternals,
            isRoot,
            depth,
        });
    }
}

function drawPrimitive(ctx, comp, opts) {
    const {
        compilation,
        view,
        gridSize: gs,
        effectiveGridPx,
        isSelected,
        isSubmoduleStandalone,
        standalonePortStates,
    } = opts;

    const prim = PRIMITIVES[comp.moduleId];
    const pinInfos = prim.pins.map((p) => {
        const [rx, ry] = rotateOffset(p.dx, p.dy, comp.rotation);
        return getPointNetInfo(view, compilation, comp.x + rx, comp.y + ry);
    });

    ctx.save();
    ctx.translate(comp.x * gs, comp.y * gs);
    ctx.rotate((comp.rotation * Math.PI) / 2);

    if (isSelected) {
        const b = prim.hitBox;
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

    switch (comp.moduleId) {
        case 'DIODE': {
            const inInfo = pinInfos[0];
            const outInfo = pinInfos[1];
            const hasErr = inInfo.isError || outInfo.isError;
            const bodyColor = hasErr ? COLOR_ERROR : '#cbd5e1';

            ctx.lineWidth = 2.2;
            ctx.strokeStyle = inInfo.color;
            ctx.beginPath();
            ctx.moveTo(-gs, 0);
            ctx.lineTo(-gs * 0.32, 0);
            ctx.stroke();

            ctx.strokeStyle = outInfo.color;
            ctx.beginPath();
            ctx.moveTo(gs * 0.32, 0);
            ctx.lineTo(gs, 0);
            ctx.stroke();

            // Cathode bar on LEFT + neutral triangle pointing LEFT (no misleading yellow fill)
            ctx.strokeStyle = bodyColor;
            ctx.fillStyle = hasErr ? 'rgba(239, 68, 68, 0.2)' : '#1e293b';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(-gs * 0.32, -gs * 0.34);
            ctx.lineTo(-gs * 0.32, gs * 0.34);
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(gs * 0.32, -gs * 0.32);
            ctx.lineTo(gs * 0.32, gs * 0.32);
            ctx.lineTo(-gs * 0.3, 0);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            break;
        }

        case 'INVERTER': {
            const inInfo = pinInfos[0];
            const outInfo = pinInfos[1];
            const on = inInfo.val === 1;

            ctx.lineWidth = 2.2;
            ctx.strokeStyle = inInfo.color;
            ctx.beginPath();
            ctx.moveTo(-gs, 0);
            ctx.lineTo(-gs * 0.25, 0);
            ctx.stroke();

            drawMinimalPullUp(ctx, -gs * 0.62, 0, gs * 0.85, inInfo.color);
            ctx.fillStyle = inInfo.color;
            ctx.beginPath();
            ctx.arc(-gs * 0.62, 0, 2.1, 0, Math.PI * 2);
            ctx.fill();

            ctx.lineWidth = 2.2;
            ctx.strokeStyle = outInfo.color;
            ctx.beginPath();
            ctx.moveTo(gs * 0.22, -gs * 0.24);
            ctx.lineTo(gs * 0.56, -gs * 0.24);
            ctx.lineTo(gs * 0.56, 0);
            ctx.lineTo(gs, 0);
            ctx.stroke();

            drawMinimalPullUp(ctx, gs * 0.56, -gs * 0.24, gs * 0.85, outInfo.color);
            ctx.fillStyle = outInfo.color;
            ctx.beginPath();
            ctx.arc(gs * 0.56, -gs * 0.24, 2.1, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = on ? 'rgba(34, 197, 94, 0.14)' : '#1e293b';
            ctx.strokeStyle = (inInfo.isError || outInfo.isError)
                ? COLOR_ERROR
                : on
                    ? COLOR_HIGH
                    : COLOR_STROKE;
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.arc(0, 0, gs * 0.4, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            ctx.strokeStyle = '#e2e8f0';
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.moveTo(-gs * 0.19, -gs * 0.21);
            ctx.lineTo(-gs * 0.19, gs * 0.21);
            ctx.stroke();

            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.moveTo(-gs * 0.19, -gs * 0.1);
            ctx.lineTo(gs * 0.22, -gs * 0.24);
            ctx.moveTo(-gs * 0.19, gs * 0.1);
            ctx.lineTo(gs * 0.15, gs * 0.34);
            ctx.lineTo(gs * 0.15, gs * 0.72);
            ctx.stroke();

            drawMinimalGnd(ctx, gs * 0.15, gs * 0.72, gs);
            break;
        }

        case 'INPUT_SWITCH':
        case 'CLOCK': {
            const info = pinInfos[0];
            const closed = !!comp.props?.closed;
            const isClock = comp.moduleId === 'CLOCK';

            ctx.lineWidth = 2.4;
            ctx.strokeStyle = info.color;
            ctx.beginPath();
            ctx.moveTo(-gs * 0.45, 0);
            ctx.lineTo(0, 0);
            ctx.stroke();

            ctx.fillStyle = info.isError
                ? 'rgba(239, 68, 68, 0.2)'
                : closed
                    ? '#1e293b'
                    : 'rgba(34, 197, 94, 0.2)';
            ctx.strokeStyle = info.isError ? COLOR_ERROR : closed ? '#64748b' : COLOR_HIGH;
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.roundRect(-gs * 2.0, -gs * 0.48, gs * 1.55, gs * 0.96, 5);
            ctx.fill();
            ctx.stroke();

            if (effectiveGridPx >= 10) {
                ctx.fillStyle = closed ? '#94a3b8' : '#bbf7d0';
                ctx.font = `bold ${Math.round(gs * 0.48)}px monospace`;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                const txt = isClock ? (closed ? 'CLK0' : 'CLK1') : (closed ? '0' : '1');
                ctx.fillText(txt, -gs * 1.22, 1);

                if (comp.props?.label && !isClock) {
                    ctx.fillStyle = '#cbd5e1';
                    ctx.font = `${Math.round(gs * 0.42)}px sans-serif`;
                    ctx.fillText(comp.props.label, -gs * 1.22, -gs * 0.78);
                }

                if (!isClock && comp.props?.hotkey) {
                    const keyTxt = comp.props.hotkey.toUpperCase();
                    ctx.fillStyle = '#0f172a';
                    ctx.strokeStyle = COLOR_ACCENT;
                    ctx.lineWidth = 1;
                    const kw = gs * 0.54;
                    const kh = gs * 0.46;
                    ctx.beginPath();
                    ctx.roundRect(-gs * 1.22 - kw / 2, gs * 0.58, kw, kh, 3);
                    ctx.fill();
                    ctx.stroke();
                    ctx.fillStyle = '#bae6fd';
                    ctx.font = `bold ${Math.round(gs * 0.34)}px monospace`;
                    ctx.fillText(keyTxt, -gs * 1.22, gs * 0.58 + kh / 2 + 0.5);
                }
            }
            break;
        }

        case 'LED_PROBE': {
            const info = pinInfos[0];
            ctx.lineWidth = 2.4;
            ctx.strokeStyle = info.color;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(gs * 0.55, 0);
            ctx.stroke();

            ctx.fillStyle = info.isError ? 'rgba(239, 68, 68, 0.35)' : info.val === 1 ? '#22c55e' : '#1e293b';
            ctx.strokeStyle = info.isError ? COLOR_ERROR : info.val === 1 ? '#86efac' : '#64748b';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(gs * 0.95, 0, gs * 0.4, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            if (info.val === 1 && !info.isError) {
                ctx.fillStyle = 'rgba(34, 197, 94, 0.25)';
                ctx.beginPath();
                ctx.arc(gs * 0.95, 0, gs * 0.62, 0, Math.PI * 2);
                ctx.fill();
            }

            if (effectiveGridPx >= 10 && comp.props?.label) {
                ctx.fillStyle = '#cbd5e1';
                ctx.font = `${Math.round(gs * 0.42)}px sans-serif`;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'bottom';
                ctx.fillText(comp.props.label, gs * 0.95, -gs * 0.58);
            }
            break;
        }

        case 'PORT': {
            const info = pinInfos[0];
            const closed = isSubmoduleStandalone && !!standalonePortStates?.get(comp.id);

            ctx.fillStyle = info.isError
                ? 'rgba(239, 68, 68, 0.25)'
                : info.val === 1
                    ? 'rgba(34, 197, 94, 0.25)'
                    : '#1e293b';
            ctx.strokeStyle = info.isError
                ? COLOR_ERROR
                : closed
                    ? COLOR_WARN
                    : info.val === 1
                        ? COLOR_HIGH
                        : COLOR_STROKE;
            ctx.lineWidth = 2;
            const r = gs * 0.32;
            ctx.beginPath();
            ctx.moveTo(0, -r);
            ctx.lineTo(r, 0);
            ctx.lineTo(0, r);
            ctx.lineTo(-r, 0);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            if (effectiveGridPx >= 10) {
                ctx.fillStyle = '#e2e8f0';
                ctx.font = `bold ${Math.round(gs * 0.44)}px monospace`;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'bottom';
                ctx.fillText(comp.props?.label || 'P', 0, -r - 3);
            }
            break;
        }
    }

    if (effectiveGridPx >= 12) {
        for (let i = 0; i < prim.pins.length; i++) {
            const p = prim.pins[i];
            ctx.fillStyle = pinInfos[i].color;
            ctx.beginPath();
            ctx.arc(p.dx * gs, p.dy * gs, 2.3, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    ctx.restore();
}

function drawModuleInstance(ctx, comp, opts) {
    const {
        project,
        compilation,
        view,
        instancePath,
        gridSize: gs,
        effectiveGridPx,
        isSelected,
        showInternals,
        depth,
    } = opts;

    const mod = project.modules[comp.moduleId];
    if (!mod) return;

    const metrics = getModuleMetrics(mod, project, comp.scaleShift);
    const childPath = `${instancePath}/${comp.id}`;
    const childView = compilation?.instanceViews.get(childPath);
    const isEmulated = !!(comp.useEmulation && mod.emulatorId);
    const canXRay = showInternals && !isEmulated && childView && depth < 5;

    ctx.save();
    ctx.translate(comp.x * gs, comp.y * gs);
    ctx.rotate((comp.rotation * Math.PI) / 2);

    const bw = metrics.width * gs;
    const bh = metrics.height * gs;

    ctx.fillStyle = canXRay ? 'rgba(15, 23, 42, 0.72)' : 'rgba(30, 41, 59, 0.92)';
    ctx.strokeStyle = isSelected
        ? COLOR_ACCENT
        : metrics.hasPinCollision
            ? COLOR_WARN
            : isEmulated
                ? '#a78bfa'
                : '#64748b';
    ctx.lineWidth = isSelected ? 2.4 : 1.6;
    ctx.beginPath();
    ctx.roundRect(0, 0, bw, bh, 5);
    ctx.fill();
    ctx.stroke();

    if (canXRay) {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(1, 1, bw - 2, bh - 2, 4);
        ctx.clip();

        ctx.scale(1 / metrics.div, 1 / metrics.div);
        ctx.translate(-metrics.originX * gs, -metrics.originY * gs);

        drawSchematicContent(ctx, {
            moduleDef: mod,
            project,
            compilation,
            view: childView,
            instancePath: childPath,
            gridSize: gs,
            effectiveGridPx: effectiveGridPx / metrics.div,
            selection: null,
            showInternals,
            isRoot: false,
            isSubmoduleStandalone: false,
            standalonePortStates: null,
            depth: depth + 1,
        });
        ctx.restore();
    }

    if (effectiveGridPx >= 9) {
        const title = comp.props?.label ? `${mod.name} (${comp.props.label})` : mod.name;
        const scaleTag = metrics.div > 1 ? ` 1/${metrics.div}x` : '';
        ctx.fillStyle = canXRay ? 'rgba(226, 232, 240, 0.78)' : '#f8fafc';
        ctx.font = `bold ${Math.max(9, Math.min(13, Math.round(gs * 0.5)))}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = canXRay ? 'top' : 'middle';
        ctx.fillText(title + scaleTag, bw / 2, canXRay ? 4 : bh / 2 - (isEmulated ? 7 : 0));

        if (isEmulated) {
            const emu = EMULATORS[mod.emulatorId];
            const expected = emu ? [...emu.inPorts, ...emu.outPorts] : [];
            const labels = new Set(metrics.pins.map((p) => p.name));
            const matched = expected.filter((l) => labels.has(l)).length;
            ctx.fillStyle = matched === expected.length ? '#c4b5fd' : COLOR_WARN;
            ctx.font = `bold ${Math.max(8, Math.round(gs * 0.36))}px monospace`;
            ctx.fillText(`EMU ${mod.emulatorId} (${matched}/${expected.length})`, bw / 2, bh / 2 + 8);
        }

        if (metrics.hasPinCollision) {
            ctx.fillStyle = COLOR_WARN;
            ctx.font = 'bold 10px sans-serif';
            ctx.textBaseline = 'bottom';
            ctx.fillText('! Pin overlap at this scale', bw / 2, bh - 3);
        }
    }

    for (const pin of metrics.pins) {
        const [rx, ry] = rotateOffset(pin.dx, pin.dy, comp.rotation);
        const info = getPointNetInfo(view, compilation, comp.x + rx, comp.y + ry);

        ctx.fillStyle = info.color;
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(pin.dx * gs, pin.dy * gs, 3.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        if (!canXRay && effectiveGridPx >= 11) {
            ctx.fillStyle = '#cbd5e1';
            ctx.font = `bold ${Math.max(8, Math.round(gs * 0.4))}px monospace`;
            const onRight = pin.dx >= metrics.width;
            const onLeft = pin.dx <= 0;
            ctx.textAlign = onRight ? 'right' : onLeft ? 'left' : 'center';
            ctx.textBaseline = 'middle';
            const padX = onRight ? -6 : onLeft ? 6 : 0;
            const padY = !onLeft && !onRight ? (pin.dy <= 0 ? 10 : -10) : 0;
            ctx.fillText(pin.name, pin.dx * gs + padX, pin.dy * gs + padY);
        }
    }

    ctx.restore();
}

function drawWireDraft(ctx, draft, gs) {
    ctx.save();
    ctx.strokeStyle = COLOR_ACCENT;
    ctx.lineWidth = 2.6;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(draft.x1 * gs, draft.y1 * gs);
    if (draft.midX !== undefined) {
        ctx.lineTo(draft.midX * gs, draft.midY * gs);
    }
    ctx.lineTo(draft.x2 * gs, draft.y2 * gs);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = COLOR_ACCENT;
    ctx.beginPath();
    ctx.arc(draft.x1 * gs, draft.y1 * gs, 3.5, 0, Math.PI * 2);
    ctx.arc(draft.x2 * gs, draft.y2 * gs, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}
