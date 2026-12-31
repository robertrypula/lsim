import { CircuitBuilder } from '../builder.js';

export function create(lib) {
    const b = new CircuitBuilder('std_d_latch', 'DLatch', {
        category: 'Storage',
        emulatorId: 'D_LATCH',
        defaultScaleShift: 1,
    });
    const pEN = b.port('EN', 0, 8);
    const pD = b.port('D', 0, 24);
    const invD = b.inst(lib, 'std_not', 10, 20, 1, 'INV');
    const uS = b.inst(lib, 'std_nand2', 28, 4, 1, 'NS');
    const uR = b.inst(lib, 'std_nand2', 28, 20, 1, 'NR');
    const uQ = b.inst(lib, 'std_nand2', 54, 4, 1, 'NQ');
    const uQN = b.inst(lib, 'std_nand2', 54, 24, 1, 'NQN');
    const pQ = b.port('Q', 80, 8);
    const pQN = b.port('QN', 80, 28);

    b.path(pEN, [25, 8], uS.A);
    b.path([25, 8], [25, 28], uR.B);
    b.path(pD, [6, 24], invD.A);
    b.path([6, 24], [6, 12], uS.B);
    b.path(invD.Q, uR.A);
    b.path(uS.Q, uQ.A);
    b.path(uR.Q, [46, 24], [46, 32], uQN.B);
    b.path(uQ.Q, pQ);
    b.path([74, 8], [74, 18], [50, 18], [50, 28], uQN.A);
    b.path(uQN.Q, pQN);
    b.path([76, 28], [76, 21], [48, 21], [48, 12], uQ.B);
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
