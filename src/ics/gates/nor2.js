import { CircuitBuilder } from '../builder.js';

export function create(lib) {
    const b = new CircuitBuilder('std_nor2', 'Nor2', {
        category: 'Gates',
        isGate: true,
        gateSymbol: 'nor',
        emulatorId: 'NOR2',
        defaultScaleShift: 2,
    });
    const pA = b.port('A', 0, 8);
    const pB = b.port('B', 0, 24);
    const d1 = b.diode(4, 8);
    const q1 = b.inverter(12, 8);
    const d2 = b.diode(4, 24);
    const q2 = b.inverter(12, 24);
    const d3 = b.diode(20, 8);
    const d4 = b.diode(20, 24);
    const q3 = b.inverter(28, 16);
    const d5 = b.diode(36, 16);
    const q4 = b.inverter(44, 16);
    const pQ = b.port('Q', 48, 16);
    b.path(pA, d1.in);
    b.path(d1.out, q1.in);
    b.path(q1.out, d3.in);
    b.path(pB, d2.in);
    b.path(d2.out, q2.in);
    b.path(q2.out, d4.in);
    b.path(d3.out, q3.in, d4.out);
    b.path(q3.out, d5.in);
    b.path(d5.out, q4.in);
    b.path(q4.out, pQ);
    return b.build(lib);
}

export const emulator = {
    id: 'NOR2',
    name: '2-Input Nor',
    inPorts: ['A', 'B'],
    outPorts: ['Q'],
    createState: () => ({}),
    emulate(wires, inWires, outBuf) {
        const a = inWires[0] >= 0 ? wires[inWires[0]] : 1;
        const b = inWires[1] >= 0 ? wires[inWires[1]] : 1;
        outBuf[0] = (a | b) ^ 1;
    },
};
