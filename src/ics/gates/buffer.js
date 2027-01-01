import { CircuitBuilder } from '../builder.js';

export function create(lib) {
    const b = new CircuitBuilder('std_buffer', 'Buffer', {
        category: 'Gates',
        isGate: true,
        gateSymbol: 'buffer',
        emulatorId: 'BUFFER',
        defaultScaleShift: 1,
    });
    const pA = b.port('A', 0, 8);
    const d1 = b.diode(4, 8);
    const q1 = b.inverter(12, 8);
    const d2 = b.diode(20, 8);
    const q2 = b.inverter(28, 8);
    const pQ = b.port('Q', 32, 8);
    b.path(pA, d1.in);
    b.path(d1.out, q1.in);
    b.path(q1.out, d2.in);
    b.path(d2.out, q2.in);
    b.path(q2.out, pQ);
    return b.build(lib);
}

export const emulator = {
    id: 'BUFFER',
    name: 'Buffer Gate',
    inPorts: ['A'],
    outPorts: ['Q'],
    createState: () => ({}),
    emulate(wires, inWires, outBuf) {
        const a = inWires[0] >= 0 ? wires[inWires[0]] : 1;
        outBuf[0] = a & 1;
    },
};
