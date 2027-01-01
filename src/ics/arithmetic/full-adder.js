import { CircuitBuilder } from '../builder.js';

export function create(lib) {
    const b = new CircuitBuilder('std_full_adder', 'FullAdder', {
        category: 'Arithmetic',
        emulatorId: 'FULL_ADDER',
        defaultScaleShift: 1,
    });
    const pCI = b.port('CI', 0, 6);
    const pA = b.port('A', 0, 16);
    const pB = b.port('B', 0, 26);
    const ha1 = b.inst(lib, 'std_half_adder', 8, 12, 1, 'HA1');
    const ha2 = b.inst(lib, 'std_half_adder', 32, 4, 1, 'HA2');
    const uOr = b.inst(lib, 'std_or2', 56, 15, 2, 'OR');
    const pQ = b.port('Q', 70, 8);
    const pCO = b.port('CO', 70, 19);

    b.path(pA, [4, 16], [4, ha1.A[1]], ha1.A);
    b.path(pB, [6, 26], [6, ha1.B[1]], ha1.B);
    b.path(pCI, [28, 6], [28, ha2.A[1]], ha2.A);
    b.path(ha1.Q, [29, ha1.Q[1]], [29, ha2.B[1]], ha2.B);
    b.path(ha2.Q, [53, ha2.Q[1]], [53, 8], pQ);
    b.path(ha2.CO, [53, ha2.CO[1]], [53, uOr.A[1]], uOr.A);
    b.path(ha1.CO, [53, ha1.CO[1]], [53, uOr.B[1]], uOr.B);
    b.path(uOr.Q, pCO);
    return b.build(lib);
}

export const emulator = {
    id: 'FULL_ADDER',
    name: 'Full Adder',
    inPorts: ['CI', 'A', 'B'],
    outPorts: ['Q', 'CO'],
    createState: () => ({}),
    emulate(wires, inWires, outBuf) {
        const ci = inWires[0] >= 0 ? wires[inWires[0]] : 1;
        const a = inWires[1] >= 0 ? wires[inWires[1]] : 1;
        const b = inWires[2] >= 0 ? wires[inWires[2]] : 1;
        const sum = ci + a + b;
        outBuf[0] = sum & 1;
        outBuf[1] = (sum >> 1) & 1;
    },
};
