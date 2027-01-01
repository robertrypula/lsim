function gridLevelAlpha(px) {
    if (px <= 10) return 0;
    if (px <= 20) return ((px - 10) / 10) * 0.035;
    if (px <= 40) return 0.035 + ((px - 20) / 20) * 0.03;
    if (px <= 80) return 0.065 + ((px - 40) / 40) * 0.045;
    if (px <= 160) return 0.11 + ((px - 80) / 80) * 0.065;
    return 0.175;
}

export function drawGrid(ctx, width, height, camera, gridSnap = 2) {
    const step = camera.gridSize * camera.zoom;
    if (!Number.isFinite(step) || step <= 0) return;

    const minX = -camera.offsetX;
    const maxX = width - camera.offsetX;
    const minY = -camera.offsetY;
    const maxY = height - camera.offsetY;

    const startGx = Math.floor(minX / step) - 1;
    const endGx = Math.ceil(maxX / step) + 1;
    const startGy = Math.floor(minY / step) - 1;
    const endGy = Math.ceil(maxY / step) + 1;

    // Smallest power-of-2 unit stride whose screen spacing is > 10px (smooth C0 fade across every 2x octave)
    const minExp = Math.max(0, Math.floor(Math.log2(10 / step)));
    const OCTAVE_COUNT = 5;

    ctx.lineWidth = 1;

    for (let lvl = 0; lvl < OCTAVE_COUNT; lvl++) {
        const stride = Math.pow(2, minExp + lvl);
        const alpha = gridLevelAlpha(stride * step);
        if (alpha <= 0.002) continue;

        const nextStride = lvl < OCTAVE_COUNT - 1 ? stride * 2 : 0;
        const firstX = Math.floor(startGx / stride) * stride;
        const firstY = Math.floor(startGy / stride) * stride;

        ctx.strokeStyle = `rgba(148, 163, 184, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        for (let gx = firstX; gx <= endGx; gx += stride) {
            if (gx === 0) continue;
            if (nextStride && gx % nextStride === 0) continue;
            const x = gx * step;
            ctx.moveTo(x, minY);
            ctx.lineTo(x, maxY);
        }
        for (let gy = firstY; gy <= endGy; gy += stride) {
            if (gy === 0) continue;
            if (nextStride && gy % nextStride === 0) continue;
            const y = gy * step;
            ctx.moveTo(minX, y);
            ctx.lineTo(maxX, y);
        }
        ctx.stroke();
    }

    // Origin axes (x = 0, y = 0)
    const showOriginX = startGx <= 0 && endGx >= 0;
    const showOriginY = startGy <= 0 && endGy >= 0;
    if (showOriginX || showOriginY) {
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.24)';
        ctx.beginPath();
        if (showOriginX) {
            ctx.moveTo(0, minY);
            ctx.lineTo(0, maxY);
        }
        if (showOriginY) {
            ctx.moveTo(minX, 0);
            ctx.lineTo(maxX, 0);
        }
        ctx.stroke();
    }

    // Subtle dots highlighting the active Grid Snap interval
    const snap = Math.max(1, gridSnap | 0);
    const snapPx = snap * step;
    if (snapPx >= 12) {
        const sGx = Math.floor(startGx / snap) * snap;
        const sGy = Math.floor(startGy / snap) * snap;
        ctx.fillStyle = snapPx >= 22 ? 'rgba(148, 163, 184, 0.28)' : 'rgba(148, 163, 184, 0.18)';
        const dotSize = snapPx >= 24 ? 2 : 1.5;
        const half = dotSize / 2;
        for (let gx = sGx; gx <= endGx; gx += snap) {
            const x = gx * step - half;
            for (let gy = sGy; gy <= endGy; gy += snap) {
                ctx.fillRect(x, gy * step - half, dotSize, dotSize);
            }
        }
    }
}
