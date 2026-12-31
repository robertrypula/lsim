import { getModuleMetrics } from '../../core/geometry.js';
import { CircuitBuilder, ceilEven, ceilMult, oddBaseY } from '../builder.js';

export function create(lib) {
    const bits = 8;
    const b = new CircuitBuilder('std_adder_8bit', 'Adder8bit', {
        category: 'Arithmetic',
        emulatorId: 'ADDER_8BIT',
        defaultScaleShift: 2,
        defaultEmulated: true,
    });
    const mf = getModuleMetrics(lib.std_full_adder, null, 1, lib);
    const fBase = oddBaseY(8, mf.pins[0].dy);
    const rowH = ceilEven(mf.height + 6);

    const cX = 4 + 4 * bits + 4;
    const ux = cX + 4;
    const qBaseX = ux + mf.width + 6;
    const qx = ceilMult(qBaseX + 2 * bits + 4, 8);

    const pCI = b.port('CI', 0, 8);
    const fas = [];
    for (let i = 0; i < bits; i++) {
        fas.push(b.inst(lib, 'std_full_adder', ux, fBase + i * rowH, 1, `FA${i}`));
    }
    b.path(pCI, [cX, 8], [cX, fas[0].CI[1]], fas[0].CI);

    for (let i = 0; i < bits; i++) {
        const u = fas[i];
        const ay = 16 + i * 8;
        const by = 16 + (bits + 1) * 8 + i * 8;
        const pA = b.port(`A${i}`, 0, ay);
        const pB = b.port(`B${i}`, 0, by);
        const pQ = b.port(`Q${i}`, qx, ay);
        const xa = 4 + 2 * i;
        const xb = 4 + 2 * bits + 2 + 2 * i;
        const xq = qBaseX + 2 * i;
        b.path(pA, [xa, ay], [xa, u.A[1]], u.A);
        b.path(pB, [xb, by], [xb, u.B[1]], u.B);
        b.path(u.Q, [xq, u.Q[1]], [xq, ay], pQ);
        if (i < bits - 1) {
            const nxt = fas[i + 1];
            let midY = fBase + (i + 1) * rowH - 1;
            if (midY % 2 === 0) midY -= 1;
            b.path(u.CO, [ux + mf.width + 2, u.CO[1]], [ux + mf.width + 2, midY], [cX, midY], [cX, nxt.CI[1]], nxt.CI);
        } else {
            const coY = 16 + (bits + 1) * 8;
            const pCO = b.port('CO', qx, coY);
            b.path(u.CO, [qx - 2, u.CO[1]], [qx - 2, coY], pCO);
        }
    }
    return b.build(lib);
}

export const emulator = {
    id: 'ADDER_8BIT',
    name: '8-Bit Ripple-Carry Adder',
    inPorts: [
        'CI',
        'A0', 'A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7',
        'B0', 'B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'B7',
    ],
    outPorts: ['Q0', 'Q1', 'Q2', 'Q3', 'Q4', 'Q5', 'Q6', 'Q7', 'CO'],
    createState: () => ({}),
    emulate(wires, inWires, outBuf) {
        const ci = inWires[0] >= 0 ? wires[inWires[0]] : 1;
        let a = 0;
        let b = 0;
        for (let i = 0; i < 8; i++) {
            const wa = inWires[1 + i];
            const wb = inWires[9 + i];
            if (wa < 0 || wires[wa]) a |= 1 << i;
            if (wb < 0 || wires[wb]) b |= 1 << i;
        }
        const sum = a + b + ci;
        for (let i = 0; i < 8; i++) {
            outBuf[i] = (sum >> i) & 1;
        }
        outBuf[8] = (sum >> 8) & 1;
    },
};
