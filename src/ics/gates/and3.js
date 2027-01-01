import { CircuitBuilder } from '../builder.js';

export function create(lib) {
    const b = new CircuitBuilder('std_and3', 'And3', {
        category: 'Gates',
        isGate: true,
        gateSymbol: 'and',
        emulatorId: 'AND3',
        defaultScaleShift: 1,
    });
    const pA = b.port('A', 0, 4);
    const pB = b.port('B', 0, 12);
    const pC = b.port('C', 0, 20);
    const d1 = b.diode(4, 4);
    const d2 = b.diode(4, 12);
    const d3 = b.diode(4, 20);
    const q1 = b.inverter(12, 12);
    const d4 = b.diode(20, 12);
    const q2 = b.inverter(28, 12);
    const pQ = b.port('Q', 32, 12);
    b.path(pA, d1.in);
    b.path(pB, d2.in);
    b.path(pC, d3.in);
    b.path(d1.out, q1.in, d3.out);
    b.path(d2.out, q1.in);
    b.path(q1.out, d4.in);
    b.path(d4.out, q2.in);
    b.path(q2.out, pQ);
    return b.build(lib);
}

export const emulator = {
    id: 'AND3',
    name: '3-Input And',
    inPorts: ['A', 'B', 'C'],
    outPorts: ['Q'],
    createState: () => ({}),
    emulate(wires, inWires, outBuf) {
        const a = inWires[0] >= 0 ? wires[inWires[0]] : 1;
        const b = inWires[1] >= 0 ? wires[inWires[1]] : 1;
        const c = inWires[2] >= 0 ? wires[inWires[2]] : 1;
        outBuf[0] = a & b & c;
    },
};
