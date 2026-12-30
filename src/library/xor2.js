import { CircuitBuilder } from './builder.js';

export function createXor2(lib) {
    const b = new CircuitBuilder('std_xor2', 'XOR2', {
        category: 'Gates',
        emulatorId: 'XOR2',
        defaultScaleShift: 1,
    });
    const pA = b.port('A', 0, 8);
    const pB = b.port('B', 0, 28);
    const u1 = b.inst(lib, 'std_nand2', 12, 12, 1, 'N1');
    const u2 = b.inst(lib, 'std_nand2', 34, 4, 1, 'N2');
    const u3 = b.inst(lib, 'std_nand2', 34, 20, 1, 'N3');
    const u4 = b.inst(lib, 'std_nand2', 56, 12, 1, 'N4');
    const pQ = b.port('Q', 80, 16);

    b.path(pA, [6, 8], u2.A);
    b.path([6, 8], [6, 16], u1.A);
    b.path(pB, [6, 28], u3.B);
    b.path([6, 28], [6, 20], u1.B);
    b.path(u1.Q, [31, 16], [31, 12], u2.B);
    b.path([31, 16], [31, 24], u3.A);
    b.path(u2.Q, [53, 8], [53, 16], u4.A);
    b.path(u3.Q, [53, 24], [53, 20], u4.B);
    b.path(u4.Q, pQ);
    return b.build(lib);
}
