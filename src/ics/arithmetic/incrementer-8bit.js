import { getModuleMetrics } from '../../core/geometry.js';
import { CircuitBuilder, ceilEven, ceilMult, oddBaseY } from '../builder.js';

export function create(lib) {
    const bits = 8;
    const b = new CircuitBuilder('std_inc_8bit', 'Incrementer8bit', {
        category: 'Arithmetic',
        emulatorId: 'INCREMENTER_8BIT',
        defaultScaleShift: 2,
        defaultEmulated: true,
    });
    const mn = getModuleMetrics(lib.std_not, null, 1, lib);
    const mh = getModuleMetrics(lib.std_half_adder, null, 1, lib);
    const nBase = oddBaseY(8, mn.pins[0].dy);
    const hBase = oddBaseY(8, mh.pins[0].dy);
    const rowH = ceilEven(Math.max(mn.height, mh.height) + 6);

    const cX = 4 + 2 * bits + 4;
    const ux = cX + 4;
    const qBaseX = ux + mh.width + 6;
    const qx = ceilMult(qBaseX + 2 * bits + 4, 8);

    const u0 = b.inst(lib, 'std_not', ux, nBase, 1, 'INV0');
    const has = [u0];
    for (let i = 1; i < bits; i++) {
        has.push(b.inst(lib, 'std_half_adder', ux, hBase + i * rowH, 1, `HA${i}`));
    }

    const y0 = 8;
    const pA0 = b.port('A0', 0, y0);
    const pQ0 = b.port('Q0', qx, y0);
    b.path(pA0, [4, y0], [4, u0.A[1]], u0.A);
    b.path([cX, u0.A[1]], [cX, has[1].B[1]], has[1].B);
    b.path(u0.Q, [qBaseX, u0.Q[1]], [qBaseX, y0], pQ0);

    for (let i = 1; i < bits; i++) {
        const u = has[i];
        const yi = 8 + i * 8;
        const pAi = b.port(`A${i}`, 0, yi);
        const pQi = b.port(`Q${i}`, qx, yi);
        const xa = 4 + 2 * i;
        const xq = qBaseX + 2 * i;
        b.path(pAi, [xa, yi], [xa, u.A[1]], u.A);
        b.path(u.Q, [xq, u.Q[1]], [xq, yi], pQi);
        if (i < bits - 1) {
            const nxt = has[i + 1];
            let midY = hBase + (i + 1) * rowH - 1;
            if (midY % 2 === 0) midY -= 1;
            b.path(u.CO, [ux + mh.width + 2, u.CO[1]], [ux + mh.width + 2, midY], [cX, midY], [cX, nxt.B[1]], nxt.B);
        } else {
            const coY = 8 + (bits + 1) * 8;
            const pCO = b.port('CO', qx, coY);
            b.path(u.CO, [qx - 2, u.CO[1]], [qx - 2, coY], pCO);
        }
    }
    return b.build(lib);
}

export const emulator = {
    id: 'INCREMENTER_8BIT',
    name: '8-Bit Incrementer',
    inPorts: ['A0', 'A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7'],
    outPorts: ['Q0', 'Q1', 'Q2', 'Q3', 'Q4', 'Q5', 'Q6', 'Q7', 'CO'],
    createState: () => ({}),
    emulate(wires, inWires, outBuf) {
        let a = 0;
        for (let i = 0; i < 8; i++) {
            const w = inWires[i];
            if (w < 0 || wires[w]) a |= 1 << i;
        }
        const sum = a + 1;
        for (let i = 0; i < 8; i++) {
            outBuf[i] = (sum >> i) & 1;
        }
        outBuf[8] = (sum > 255) ? 1 : 0;
    },
};
