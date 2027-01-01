import { CircuitBuilder } from '../builder.js';

export function create(lib) {
    const b = new CircuitBuilder('std_mux_1bit', 'MUX1bit', {
        category: 'Mux',
        emulatorId: 'MUX_1BIT',
        defaultScaleShift: 1,
    });
    const pS = b.port('S', 0, 6);
    const pA = b.port('A', 0, 14);
    const pB = b.port('B', 0, 22);
    const invS = b.inst(lib, 'std_not', 8, 2, 1, 'INV');
    const uA = b.inst(lib, 'std_nand2', 22, 12, 1, 'NA');
    const uB = b.inst(lib, 'std_nand2', 22, 20, 1, 'NB');
    const uOut = b.inst(lib, 'std_nand2', 36, 16, 1, 'NO');
    const pQ = b.port('Q', 48, 20);

    b.path(pS, invS.A);
    b.path([4, 6], [4, 26], uB.B);
    b.path(invS.Q, [19, 6], [19, 18], uA.B);
    b.path(pA, uA.A);
    b.path(pB, uB.A);
    b.path(uA.Q, [33, 16], [33, 18], uOut.A);
    b.path(uB.Q, [33, 24], [33, 22], uOut.B);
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
