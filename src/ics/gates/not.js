import { CircuitBuilder } from '../builder.js';

export function create(lib) {
    const b = new CircuitBuilder('std_not', 'NOT', {
        category: 'Gates',
        emulatorId: 'NOT',
        defaultScaleShift: 0,
    });
    const pA = b.port('A', 0, 8);
    const d1 = b.diode(8, 8);
    const q1 = b.inverter(20, 8);
    const pQ = b.port('Q', 24, 8);
    b.path(pA, d1.in);
    b.path(d1.out, q1.in);
    b.path(q1.out, pQ);
    return b.build(lib);
}

export const emulator = {
    id: 'NOT',
    name: 'NOT Gate',
    inPorts: ['A'],
    outPorts: ['Q'],
    createState: () => ({}),
    emulate(wires, inWires, outBuf) {
        const a = inWires[0] >= 0 ? wires[inWires[0]] : 1;
        outBuf[0] = a ^ 1;
    },
};
