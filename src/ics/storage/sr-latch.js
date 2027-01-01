import { CircuitBuilder } from '../builder.js';

export function create(lib) {
    const b = new CircuitBuilder('std_sr_latch', 'SRLatch', {
        category: 'FlipFlops',
        isFlipFlop: true,
        ffKind: 'latch',
        ffSymbol: 'sr',
        emulatorId: 'SR_LATCH',
        defaultScaleShift: 1,
    });
    const pSN = b.port('SN', 0, 4);
    const pRN = b.port('RN', 0, 20);
    const uQ = b.inst(lib, 'std_nand2', 8, 2, 1, 'NQ');
    const uQN = b.inst(lib, 'std_nand2', 8, 14, 1, 'NQN');
    const pQ = b.port('Q', 24, 4);
    const pQN = b.port('QN', 24, 20);

    b.path(pSN, uQ.A);
    b.path(pRN, uQN.B);
    b.path(uQ.Q, [20, 6], [20, 4], pQ);
    b.path(uQN.Q, [20, 18], [20, 20], pQN);
    b.path([18, 6], [18, 13], [6, 13], [6, 16], uQN.A);
    b.path([20, 18], [20, 11], [4, 11], [4, 8], uQ.B);
    return b.build(lib);
}

export const emulator = {
    id: 'SR_LATCH',
    name: 'SR-Latch (NAND Active-Low)',
    inPorts: ['SN', 'RN'],
    outPorts: ['Q', 'QN'],
    createState: () => ({ q: 0, qn: 1 }),
    emulate(wires, inWires, outBuf, state) {
        const sn = inWires[0] >= 0 ? wires[inWires[0]] : 1;
        const rn = inWires[1] >= 0 ? wires[inWires[1]] : 1;
        if (sn === 0 && rn === 0) {
            state.q = 1;
            state.qn = 1;
        } else if (sn === 0) {
            state.q = 1;
            state.qn = 0;
        } else if (rn === 0) {
            state.q = 0;
            state.qn = 1;
        } else if (state.q === 1 && state.qn === 1) {
            state.q = 0;
            state.qn = 1;
        }
        outBuf[0] = state.q;
        outBuf[1] = state.qn;
    },
};
