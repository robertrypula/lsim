import { CircuitBuilder } from '../builder.js';

export function create(lib) {
    const b = new CircuitBuilder('std_xnor2', 'Xnor2', {
        category: 'Gates',
        isGate: true,
        gateSymbol: 'xnor',
        emulatorId: 'XNOR2',
        defaultScaleShift: 1,
    });
    const pA = b.port('A', 0, 4);
    const pB = b.port('B', 0, 20);
    const u1 = b.inst(lib, 'std_nand2', 6, 8, 1, 'N1');
    const u2 = b.inst(lib, 'std_nand2', 18, 2, 1, 'N2');
    const u3 = b.inst(lib, 'std_nand2', 18, 14, 1, 'N3');
    const u4 = b.inst(lib, 'std_nand2', 30, 8, 1, 'N4');
    const u5 = b.inst(lib, 'std_not', 40, 8, 1, 'INV');
    const pQ = b.port('Q', 48, 12);

    b.path(pA, u2.A);
    b.path([4, 4], [4, 10], u1.A);
    b.path(pB, u3.B);
    b.path([4, 20], [4, 14], u1.B);
    b.path(u1.Q, [16, 12], [16, 8], u2.B);
    b.path([16, 12], [16, 16], u3.A);
    b.path(u2.Q, [28, 6], [28, 10], u4.A);
    b.path(u3.Q, [28, 18], [28, 14], u4.B);
    b.path(u4.Q, u5.A);
    b.path(u5.Q, pQ);
    return b.build(lib);
}

export const emulator = {
    id: 'XNOR2',
    name: '2-Input Xnor',
    inPorts: ['A', 'B'],
    outPorts: ['Q'],
    createState: () => ({}),
    emulate(wires, inWires, outBuf) {
        const a = inWires[0] >= 0 ? wires[inWires[0]] : 1;
        const b = inWires[1] >= 0 ? wires[inWires[1]] : 1;
        outBuf[0] = (a ^ b) ^ 1;
    },
};
