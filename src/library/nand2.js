import { CircuitBuilder } from './builder.js';

export function createNand2(lib) {
    const b = new CircuitBuilder('std_nand2', 'NAND2', {
        category: 'Gates',
        emulatorId: 'NAND2',
        defaultScaleShift: 0,
    });
    const pA = b.port('A', 0, 8);
    const pB = b.port('B', 0, 16);
    const d1 = b.diode(8, 8);
    const d2 = b.diode(8, 16);
    const q1 = b.inverter(24, 8);
    const pQ = b.port('Q', 32, 8);
    b.path(pA, d1.in);
    b.path(pB, d2.in);
    b.path(d1.out, [16, 8], q1.in);
    b.path(d2.out, [16, 16], [16, 8]);
    b.path(q1.out, pQ);
    return b.build(lib);
}
