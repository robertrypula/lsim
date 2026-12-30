import { getModuleMetrics } from '../core/geometry.js';
import { CircuitBuilder, ceilEven, oddBaseY } from './builder.js';

export function createMux8Bit(lib) {
    const bits = 8;
    const b = new CircuitBuilder('std_mux_8bit', 'MUX8bit', {
        category: 'Mux',
        emulatorId: 'MUX_8BIT',
        defaultScaleShift: 2,
        defaultEmulated: true,
    });
    const m1 = getModuleMetrics(lib.std_mux_1bit, null, 1, lib);
    const baseY = oddBaseY(6, m1.pins[0].dy);
    const rowH = ceilEven(m1.height + 2);

    const pS = b.port('S', 0, 4);
    const sX = 4 + 4 * bits + 4;
    const ux = sX + 4;
    const qBaseX = ux + m1.width + 4;
    const qx = qBaseX + 2 * bits + 4;

    const muxes = [];
    for (let i = 0; i < bits; i++) {
        muxes.push(b.inst(lib, 'std_mux_1bit', ux, baseY + i * rowH, 1, `M${i}`));
    }

    b.path(pS, [sX, 4], [sX, muxes[bits - 1].S[1]]);
    for (let i = 0; i < bits; i++) {
        const u = muxes[i];
        const ay = 12 + i * 4;
        const by = 12 + (bits + 1) * 4 + i * 4;
        const pA = b.port(`A${i}`, 0, ay);
        const pB = b.port(`B${i}`, 0, by);
        const pQ = b.port(`Q${i}`, qx, ay);
        const xa = 4 + 2 * i;
        const xb = 4 + 2 * bits + 2 + 2 * i;
        const xq = qBaseX + 2 * i;
        b.path([sX, u.S[1]], u.S);
        b.path(pA, [xa, ay], [xa, u.A[1]], u.A);
        b.path(pB, [xb, by], [xb, u.B[1]], u.B);
        b.path(u.Q, [xq, u.Q[1]], [xq, ay], pQ);
    }
    return b.build(lib);
}
