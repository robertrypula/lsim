import { CircuitBuilder } from '../builder.js';

export function create(lib) {
    const b = new CircuitBuilder('std_half_adder', 'HalfAdder', {
        category: 'Arithmetic',
        emulatorId: 'HALF_ADDER',
        defaultScaleShift: 1,
    });
    const pA = b.port('A', 0, 8);
    const pB = b.port('B', 0, 24);
    const uX = b.inst(lib, 'std_xor2', 12, 5, 1, 'XOR');
    const uN = b.inst(lib, 'std_nand2', 12, 24, 1, 'NAND');
    const uI = b.inst(lib, 'std_not', 34, 24, 1, 'INV');
    const pQ = b.port('Q', 56, 12);
    const pCO = b.port('CO', 56, 28);

    b.path(pA, [6, 8], [6, uX.A[1]], uX.A);
    b.path([6, 8], [6, uN.A[1]], uN.A);
    b.path(pB, [8, 24], [8, uX.B[1]], uX.B);
    b.path([8, 24], [8, uN.B[1]], uN.B);
    b.path(uX.Q, pQ);
    b.path(uN.Q, uI.A);
    b.path(uI.Q, pCO);
    return b.build(lib);
}

export const emulator = {
    id: 'HALF_ADDER',
    name: 'Half Adder',
    inPorts: ['A', 'B'],
    outPorts: ['Q', 'CO'],
    createState: () => ({}),
    emulate(wires, inWires, outBuf) {
        const a = inWires[0] >= 0 ? wires[inWires[0]] : 1;
        const b = inWires[1] >= 0 ? wires[inWires[1]] : 1;
        outBuf[0] = a ^ b;
        outBuf[1] = a & b;
    },
};
