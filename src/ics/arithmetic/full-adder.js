import { CircuitBuilder } from '../builder.js';

export function create(lib) {
    const b = new CircuitBuilder('std_full_adder', 'FullAdder', {
        category: 'Arithmetic',
        emulatorId: 'FULL_ADDER',
        defaultScaleShift: 1,
    });
    const pCI = b.port('CI', 0, 8);
    const pA = b.port('A', 0, 16);
    const pB = b.port('B', 0, 24);
    const ha1 = b.inst(lib, 'std_half_adder', 10, 11, 1, 'HA1');
    const ha2 = b.inst(lib, 'std_half_adder', 44, 5, 1, 'HA2');
    const ni1 = b.inst(lib, 'std_not', 78, 16, 1, 'N1');
    const ni2 = b.inst(lib, 'std_not', 78, 26, 1, 'N2');
    const orN = b.inst(lib, 'std_nand2', 96, 18, 1, 'OR');
    const pQ = b.port('Q', 120, 8);
    const pCO = b.port('CO', 120, 24);

    b.path(pA, [6, 16], [6, ha1.A[1]], ha1.A);
    b.path(pB, [4, 24], [4, ha1.B[1]], ha1.B);
    b.path(pCI, [40, 8], [40, ha2.A[1]], ha2.A);
    b.path(ha1.Q, ha2.B);
    b.path(ha2.Q, [75, ha2.Q[1]], [75, 8], pQ);
    b.path(ha2.CO, [75, ha2.CO[1]], [75, ni1.A[1]], ni1.A);
    b.path(ha1.CO, [75, ha1.CO[1]], [75, ni2.A[1]], ni2.A);
    b.path(ni1.Q, [92, ni1.Q[1]], [92, orN.A[1]], orN.A);
    b.path(ni2.Q, [92, ni2.Q[1]], [92, orN.B[1]], orN.B);
    b.path(orN.Q, [116, orN.Q[1]], [116, 24], pCO);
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
