import { CircuitBuilder } from '../builder.js';

export function create(lib) {
    const b = new CircuitBuilder('std_mux_1bit', 'MUX1bit', {
        category: 'Mux',
        emulatorId: 'MUX_1BIT',
        defaultScaleShift: 1,
    });
    const pS = b.port('S', 0, 8);
    const pA = b.port('A', 0, 20);
    const pB = b.port('B', 0, 32);
    const invS = b.inst(lib, 'std_not', 12, 4, 1, 'INV');
    const uA = b.inst(lib, 'std_nand2', 32, 16, 1, 'NA');
    const uB = b.inst(lib, 'std_nand2', 32, 28, 1, 'NB');
    const uOut = b.inst(lib, 'std_nand2', 56, 20, 1, 'NO');
    const pQ = b.port('Q', 80, 24);

    b.path(pS, [6, 8], invS.A);
    b.path([6, 8], [6, 36], uB.B);
    b.path(invS.Q, [28, 8], [28, 24], uA.B);
    b.path(pA, uA.A);
    b.path(pB, uB.A);
    b.path(uA.Q, [52, 20], [52, 24], uOut.A);
    b.path(uB.Q, [52, 32], [52, 28], uOut.B);
    b.path(uOut.Q, pQ);
    return b.build(lib);
}

export const emulator = {
    id: 'MUX_1BIT',
    name: '1-Bit 2:1 MUX',
    inPorts: ['S', 'A', 'B'],
    outPorts: ['Q'],
    createState: () => ({}),
    emulate(wires, inWires, outBuf) {
        const s = inWires[0] >= 0 ? wires[inWires[0]] : 1;
        const a = inWires[1] >= 0 ? wires[inWires[1]] : 1;
        const b = inWires[2] >= 0 ? wires[inWires[2]] : 1;
        outBuf[0] = s ? b : a;
    },
};
