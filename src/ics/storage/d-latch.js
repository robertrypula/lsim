import { CircuitBuilder } from '../builder.js';

export function create(lib) {
    const b = new CircuitBuilder('std_d_latch', 'DLatch', {
        category: 'FlipFlops',
        isFlipFlop: true,
        ffKind: 'latch',
        ffSymbol: 'dlatch',
        emulatorId: 'D_LATCH',
        defaultScaleShift: 1,
    });
    const pEN = b.port('EN', 0, 6);
    const pD = b.port('D', 0, 20);
    const invD = b.inst(lib, 'std_not', 8, 16, 1, 'INV');
    const uS = b.inst(lib, 'std_nand2', 22, 4, 1, 'NS');
    const uR = b.inst(lib, 'std_nand2', 22, 18, 1, 'NR');
    const uQ = b.inst(lib, 'std_nand2', 38, 6, 1, 'NQ');
    const uQN = b.inst(lib, 'std_nand2', 38, 20, 1, 'NQN');
    const pQ = b.port('Q', 56, 10);
    const pQN = b.port('QN', 56, 24);

    b.path(pEN, uS.A);
    b.path([19, 6], [19, 24], uR.B);
    b.path(pD, invD.A);
    b.path([5, 20], [5, 10], uS.B);
    b.path(invD.Q, uR.A);
    b.path(uS.Q, uQ.A);
    b.path(uR.Q, [34, 22], [34, 26], uQN.B);
    b.path(uQ.Q, pQ);
    b.path([50, 10], [50, 16], [35, 16], [35, 22], uQN.A);
    b.path(uQN.Q, pQN);
    b.path([52, 24], [52, 18], [33, 18], [33, 12], uQ.B);
    return b.build(lib);
}

export const emulator = {
    id: 'D_LATCH',
    name: 'D-Latch (Level Triggered)',
    inPorts: ['EN', 'D'],
    outPorts: ['Q', 'QN'],
    createState: () => ({ q: 0 }),
    emulate(wires, inWires, outBuf, state) {
        const en = inWires[0] >= 0 ? wires[inWires[0]] : 1;
        const d = inWires[1] >= 0 ? wires[inWires[1]] : 1;
        if (en === 1) {
            state.q = d;
        }
        outBuf[0] = state.q;
        outBuf[1] = state.q ^ 1;
    },
};
