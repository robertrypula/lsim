import { CircuitBuilder } from '../builder.js';

export function create(lib) {
    const b = new CircuitBuilder('std_half_adder', 'HalfAdder', {
        category: 'Arithmetic',
        emulatorId: 'HALF_ADDER',
        defaultScaleShift: 1,
    });
    const pA = b.port('A', 0, 6);
    const pB = b.port('B', 0, 26);
    const uX = b.inst(lib, 'std_xor2', 10, 4, 1, 'XOR');
    const uA = b.inst(lib, 'std_and2', 10, 20, 1, 'AND');
    const pQ = b.port('Q', 36, 10);
    const pCO = b.port('CO', 36, 24);

    b.path(pA, uX.A);
    b.path([4, 6], [4, 22], uA.A);
    b.path(pB, uA.B);
    b.path([7, 26], [7, 14], uX.B);
    b.path(uX.Q, pQ);
    b.path(uA.Q, pCO);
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
