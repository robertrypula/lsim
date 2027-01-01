import { CircuitBuilder } from '../builder.js';

export function create(lib) {
    const b = new CircuitBuilder('std_nor3', 'Nor3', {
        category: 'Gates',
        isGate: true,
        gateSymbol: 'nor',
        emulatorId: 'NOR3',
        defaultScaleShift: 2,
    });
    const pA = b.port('A', 0, 8);
    const pB = b.port('B', 0, 20);
    const pC = b.port('C', 0, 32);
    const d1 = b.diode(4, 8);
    const q1 = b.inverter(12, 8);
    const d2 = b.diode(4, 20);
    const q2 = b.inverter(12, 20);
    const d3 = b.diode(4, 32);
    const q3 = b.inverter(12, 32);
    const d4 = b.diode(20, 8);
    const d5 = b.diode(20, 20);
    const d6 = b.diode(20, 32);
    const q4 = b.inverter(28, 20);
    const d7 = b.diode(36, 20);
    const q5 = b.inverter(44, 20);
    const pQ = b.port('Q', 48, 20);
    b.path(pA, d1.in);
    b.path(d1.out, q1.in);
    b.path(q1.out, d4.in);
    b.path(pB, d2.in);
    b.path(d2.out, q2.in);
    b.path(q2.out, d5.in);
    b.path(pC, d3.in);
    b.path(d3.out, q3.in);
    b.path(q3.out, d6.in);
    b.path(d4.out, q4.in, d6.out);
    b.path(d5.out, q4.in);
    b.path(q4.out, d7.in);
    b.path(d7.out, q5.in);
    b.path(q5.out, pQ);
    return b.build(lib);
}

export const emulator = {
    id: 'NOR3',
    name: '3-Input Nor',
    inPorts: ['A', 'B', 'C'],
    outPorts: ['Q'],
    createState: () => ({}),
    emulate(wires, inWires, outBuf) {
        const a = inWires[0] >= 0 ? wires[inWires[0]] : 1;
        const b = inWires[1] >= 0 ? wires[inWires[1]] : 1;
        const c = inWires[2] >= 0 ? wires[inWires[2]] : 1;
        outBuf[0] = (a | b | c) ^ 1;
    },
};
