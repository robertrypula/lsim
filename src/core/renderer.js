import { PRIMITIVES, isPrimitive } from './model.js';
import { getModuleMetrics, rotateOffset } from './geometry.js';
import { EMULATORS } from './emulators.js';

const COLOR_HIGH = '#22c55e';
const COLOR_LOW = '#475569';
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

  // 1. Grid with subtle major 2-cell & 4-cell lines (for clean power-of-2 module scaling)
  drawGrid(ctx, width, height, camera);

  ctx.scale(camera.zoom, camera.zoom);

  // 2. Main schematic content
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

  // 3. Active wire draft preview
  if (wireDraft) {
    drawWireDraft(ctx, wireDraft, camera.gridSize);
  }

  // 4. Component placement ghost preview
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

/**
 * Draws a minimal European (IEC rectangular) pull-up resistor + tiny (+) circle
 * extending upward from (x, y) by `height` pixels (compact, matching GND height).
 */
function drawMinimalPullUp(ctx, x, y, gs, pinColor) {
  // Lower lead
  ctx.strokeStyle = pinColor;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y - gs * 0.22);
  ctx.stroke();

  // Small European rectangular resistor body
  const rw = gs * 0.22;
  const rh = gs * 0.42;
  const rTop = y - gs * 0.22 - rh;
  ctx.fillStyle = '#0f172a';
  ctx.strokeStyle = COLOR_STROKE;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.rect(x - rw / 2, rTop, rw, rh);
  ctx.fill();
  ctx.stroke();

  // Upper lead to (+) circle
  const cRadius = gs * 0.16;
  const cY = rTop - gs * 0.14 - cRadius;
  ctx.strokeStyle = COLOR_HIGH;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x, rTop);
  ctx.lineTo(x, cY + cRadius);
  ctx.stroke();

  // Minimal (+) circle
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

  const wireState = compilation?.engine?.wireState;

  // 1. Wires
  ctx.lineCap = 'round';
  for (const w of moduleDef.wires) {
    const wid = view?.wireToEngineId.get(w.id);
    const val = wid !== undefined && wireState ? wireState[wid] : 1;
    const isSel = isRoot && selection?.type === 'wire' && selection.id === w.id;

    ctx.strokeStyle = isSel ? COLOR_ACCENT : val === 1 ? COLOR_HIGH : COLOR_LOW;
    ctx.lineWidth = isSel ? 3.5 : 2.4;
    ctx.beginPath();
    ctx.moveTo(w.x1 * gridSize, w.y1 * gridSize);
    ctx.lineTo(w.x2 * gridSize, w.y2 * gridSize);
    ctx.stroke();

    if (isSel) {
      ctx.fillStyle = COLOR_ACCENT;
      ctx.beginPath();
      ctx.arc(w.x1 * gridSize, w.y1 * gridSize, 4.5, 0, Math.PI * 2);
      ctx.arc(w.x2 * gridSize, w.y2 * gridSize, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 2. Components
  for (const comp of moduleDef.components) {
    // Inside X-Ray view, skip internal PORT diamonds because the parent draws pins on the border
    if (!isRoot && comp.moduleId === 'PORT') continue;

    const isSel = isRoot && selection?.type === 'component' && selection.id === comp.id;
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

  // 3. Falstad junction dots (3+ endpoints meeting)
  if (view?.junctionDots) {
    for (const [jx, jy] of view.junctionDots) {
      const wid = view.pointToEngineId.get(`${jx},${jy}`);
      const val = wid !== undefined && wireState ? wireState[wid] : 1;
      ctx.fillStyle = val === 1 ? COLOR_HIGH : COLOR_STROKE;
      ctx.beginPath();
      ctx.arc(jx * gridSize, jy * gridSize, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function getWireValAt(view, compilation, gx, gy) {
  if (!view || !compilation?.engine?.wireState) return 1;
  const wid = view.pointToEngineId.get(`${gx},${gy}`);
  return wid !== undefined ? compilation.engine.wireState[wid] : 1;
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
  const pinVals = prim.pins.map((p) => {
    const [rx, ry] = rotateOffset(p.dx, p.dy, comp.rotation);
    return getWireValAt(view, compilation, comp.x + rx, comp.y + ry);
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
      const inVal = pinVals[0];
      const outVal = pinVals[1];
      const conducting = inVal === 0;
      const bodyColor = conducting ? '#facc15' : '#cbd5e1';

      ctx.lineWidth = 2.2;
      ctx.strokeStyle = inVal === 1 ? COLOR_HIGH : COLOR_LOW;
      ctx.beginPath();
      ctx.moveTo(-gs, 0);
      ctx.lineTo(-gs * 0.32, 0);
      ctx.stroke();

      ctx.strokeStyle = outVal === 1 ? COLOR_HIGH : COLOR_LOW;
      ctx.beginPath();
      ctx.moveTo(gs * 0.32, 0);
      ctx.lineTo(gs, 0);
      ctx.stroke();

      // Cathode bar on LEFT (DTL input) + triangle pointing LEFT
      ctx.strokeStyle = bodyColor;
      ctx.fillStyle = conducting ? 'rgba(250, 204, 21, 0.25)' : '#1e293b';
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

    case 'INVERTER_GND': {
      const inVal = pinVals[0];
      const outVal = pinVals[1];
      const on = inVal === 1;
      const outColor = outVal === 1 ? COLOR_HIGH : COLOR_LOW;

      // Base lead
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = inVal === 1 ? COLOR_HIGH : COLOR_LOW;
      ctx.beginPath();
      ctx.moveTo(-gs, 0);
      ctx.lineTo(-gs * 0.25, 0);
      ctx.stroke();

      // Collector lead to output pin
      ctx.strokeStyle = outColor;
      ctx.beginPath();
      ctx.moveTo(gs * 0.22, -gs * 0.24);
      ctx.lineTo(gs * 0.48, -gs * 0.24);
      ctx.lineTo(gs * 0.48, 0);
      ctx.lineTo(gs, 0);
      ctx.stroke();

      // Integrated minimal European pull-up resistor + (+) on collector node
      drawMinimalPullUp(ctx, gs * 0.48, -gs * 0.24, gs * 0.85, outColor);

      // Collector junction dot
      ctx.fillStyle = outColor;
      ctx.beginPath();
      ctx.arc(gs * 0.48, -gs * 0.24, 2.2, 0, Math.PI * 2);
      ctx.fill();

      // Transistor circle
      ctx.fillStyle = on ? 'rgba(34, 197, 94, 0.14)' : '#1e293b';
      ctx.strokeStyle = on ? COLOR_HIGH : COLOR_STROKE;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, gs * 0.42, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Base bar + legs
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-gs * 0.2, -gs * 0.22);
      ctx.lineTo(-gs * 0.2, gs * 0.22);
      ctx.stroke();

      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-gs * 0.2, -gs * 0.1);
      ctx.lineTo(gs * 0.22, -gs * 0.24);
      ctx.moveTo(-gs * 0.2, gs * 0.1);
      ctx.lineTo(gs * 0.15, gs * 0.34);
      ctx.lineTo(gs * 0.15, gs * 0.72);
      ctx.stroke();

      // Integrated minimal GND on emitter
      drawMinimalGnd(ctx, gs * 0.15, gs * 0.72, gs);
      break;
    }

    case 'VCC_PULLUP': {
      const val = pinVals[0];
      const pinColor = val === 1 ? COLOR_HIGH : COLOR_LOW;
      drawMinimalPullUp(ctx, 0, 0, gs, pinColor);
      break;
    }

    case 'INPUT_SWITCH':
    case 'CLOCK': {
      const val = pinVals[0];
      const closed = !!comp.props?.closed;
      const isClock = comp.moduleId === 'CLOCK';

      ctx.lineWidth = 2.4;
      ctx.strokeStyle = val === 1 ? COLOR_HIGH : COLOR_LOW;
      ctx.beginPath();
      ctx.moveTo(-gs * 0.45, 0);
      ctx.lineTo(0, 0);
      ctx.stroke();

      ctx.fillStyle = closed ? '#1e293b' : 'rgba(34, 197, 94, 0.2)';
      ctx.strokeStyle = closed ? '#64748b' : COLOR_HIGH;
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
      }
      break;
    }

    case 'LED_PROBE': {
      const val = pinVals[0];
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = val === 1 ? COLOR_HIGH : COLOR_LOW;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(gs * 0.55, 0);
      ctx.stroke();

      ctx.fillStyle = val === 1 ? '#22c55e' : '#1e293b';
      ctx.strokeStyle = val === 1 ? '#86efac' : '#64748b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(gs * 0.95, 0, gs * 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      if (val === 1) {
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
      const val = pinVals[0];
      const closed = isSubmoduleStandalone && !!standalonePortStates?.get(comp.id);

      ctx.fillStyle = val === 1 ? 'rgba(34, 197, 94, 0.25)' : '#1e293b';
      ctx.strokeStyle = closed ? COLOR_WARN : val === 1 ? COLOR_HIGH : COLOR_STROKE;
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

  // Crisp pin terminals
  if (effectiveGridPx >= 12) {
    for (let i = 0; i < prim.pins.length; i++) {
      const p = prim.pins[i];
      ctx.fillStyle = pinVals[i] === 1 ? COLOR_HIGH : '#64748b';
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

  // Box background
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

  // Recursive X-Ray internals preview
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

  // Header label & badges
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

  // External pin terminals & labels
  for (const pin of metrics.pins) {
    const [rx, ry] = rotateOffset(pin.dx, pin.dy, comp.rotation);
    const val = getWireValAt(view, compilation, comp.x + rx, comp.y + ry);

    ctx.fillStyle = val === 1 ? COLOR_HIGH : '#64748b';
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
