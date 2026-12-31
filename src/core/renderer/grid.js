export function drawGrid(ctx, width, height, camera, gridSnap = 2) {
    const step = camera.gridSize * camera.zoom;
    if (step < 2) return;

    const startGx = Math.floor(-camera.offsetX / step) - 1;
    const endGx = Math.ceil((width - camera.offsetX) / step) + 1;
    const startGy = Math.floor(-camera.offsetY / step) - 1;
    const endGy = Math.ceil((height - camera.offsetY) / step) + 1;

    const lineStyle = (g) => {
        if (g === 0) return 'rgba(56, 189, 248, 0.24)';
        if (g % 16 === 0) return 'rgba(148, 163, 184, 0.18)';
        if (g % 8 === 0) return 'rgba(148, 163, 184, 0.11)';
        if (g % 4 === 0 && step >= 4) return 'rgba(148, 163, 184, 0.065)';
        if (g % 2 === 0 && step >= 7) return 'rgba(148, 163, 184, 0.038)';
        if (step >= 12) return 'rgba(148, 163, 184, 0.025)';
        return null;
    };

    ctx.lineWidth = 1;
    for (let gx = startGx; gx <= endGx; gx++) {
        const stroke = lineStyle(gx);
        if (!stroke) continue;
        const x = gx * step;
        ctx.strokeStyle = stroke;
        ctx.beginPath();
        ctx.moveTo(x, -camera.offsetY);
        ctx.lineTo(x, height - camera.offsetY);
        ctx.stroke();
    }

    for (let gy = startGy; gy <= endGy; gy++) {
        const stroke = lineStyle(gy);
        if (!stroke) continue;
        const y = gy * step;
        ctx.strokeStyle = stroke;
        ctx.beginPath();
        ctx.moveTo(-camera.offsetX, y);
        ctx.lineTo(width - camera.offsetX, y);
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
