import { getModuleMetrics } from '../../core/geometry.js';
import { CircuitBuilder, ceilEven, ceilMult, oddBaseY } from '../builder.js';

export function create(lib) {
    const bits = 8;
    const b = new CircuitBuilder('std_mux_8bit', 'MUX8bit', {
        category: 'Mux',
        emulatorId: 'MUX_8BIT',
        defaultScaleShift: 2,
        defaultEmulated: true,
    });
    const m1 = getModuleMetrics(lib.std_mux_1bit, null, 1, lib);
    const baseY = oddBaseY(8, m1.pins[0].dy);
    const rowH = ceilEven(m1.height + 2);

    const pS = b.port('S', 0, 8);
    const sX = 4 + 4 * bits + 4;
    const ux = sX + 4;
    const qBaseX = ux + m1.width + 4;
    const qx = ceilMult(qBaseX + 2 * bits + 4, 8);

    const muxes = [];
    for (let i = 0; i < bits; i++) {
        muxes.push(b.inst(lib, 'std_mux_1bit', ux, baseY + i * rowH, 1, `M${i}`));
    }

    b.path(pS, [sX, 8], [sX, muxes[bits - 1].S[1]]);
    for (let i = 0; i < bits; i++) {
        const u = muxes[i];
        const ay = 16 + i * 8;
        const by = 16 + (bits + 1) * 8 + i * 8;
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

export const emulator = {
    id: 'MUX_8BIT',
    name: '8-Bit 2:1 MUX',
    inPorts: ['S', 'A0', 'A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'B0', 'B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'B7'],
    outPorts: ['Q0', 'Q1', 'Q2', 'Q3', 'Q4', 'Q5', 'Q6', 'Q7'],
    createState: () => ({}),
    emulate(wires, inWires, outBuf) {
        const s = inWires[0] >= 0 ? wires[inWires[0]] : 1;
        const offset = s ? 9 : 1;
        for (let i = 0; i < 8; i++) {
            const w = inWires[offset + i];
            outBuf[i] = w >= 0 ? wires[w] : 1;
        }
    },
};
