import { CircuitBuilder } from '../builder.js';

export function create(lib) {
    const b = new CircuitBuilder('std_and2', 'And2', {
        category: 'Gates',
        isGate: true,
        gateSymbol: 'and',
        emulatorId: 'AND2',
        defaultScaleShift: 1,
    });
    const pA = b.port('A', 0, 4);
    const pB = b.port('B', 0, 12);
    const d1 = b.diode(4, 4);
    const d2 = b.diode(4, 12);
    const q1 = b.inverter(12, 8);
    const d3 = b.diode(20, 8);
    const q2 = b.inverter(28, 8);
    const pQ = b.port('Q', 32, 8);
    b.path(pA, d1.in);
    b.path(pB, d2.in);
    b.path(d1.out, q1.in, d2.out);
    b.path(q1.out, d3.in);
    b.path(d3.out, q2.in);
    b.path(q2.out, pQ);
    return b.build(lib);
}

export const emulator = {
    id: 'AND2',
    name: '2-Input And',
    inPorts: ['A', 'B'],
    outPorts: ['Q'],
    createState: () => ({}),
    emulate(wires, inWires, outBuf) {
        const a = inWires[0] >= 0 ? wires[inWires[0]] : 1;
        const b = inWires[1] >= 0 ? wires[inWires[1]] : 1;
        outBuf[0] = a & b;
    },
};
