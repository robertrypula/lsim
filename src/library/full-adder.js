import { CircuitBuilder } from './builder.js';

export function createFullAdder(lib) {
    const b = new CircuitBuilder('std_full_adder', 'FullAdder', {
        category: 'Arithmetic',
        emulatorId: 'FULL_ADDER',
        defaultScaleShift: 1,
    });
    const pCI = b.port('CI', 0, 8);
    const pA = b.port('A', 0, 16);
    const pB = b.port('B', 0, 24);
    const ha1 = b.inst(lib, 'std_half_adder', 10, 10, 1, 'HA1');
    const ha2 = b.inst(lib, 'std_half_adder', 44, 4, 1, 'HA2');
    const ni1 = b.inst(lib, 'std_not', 78, 16, 1, 'N1');
    const ni2 = b.inst(lib, 'std_not', 78, 26, 1, 'N2');
    const orN = b.inst(lib, 'std_nand2', 96, 18, 1, 'OR');
    const pQ = b.port('Q', 118, ha2.Q[1]);
    const pCO = b.port('CO', 118, orN.Q[1]);

    b.path(pA, [6, 16], [6, ha1.A[1]], ha1.A);
    b.path(pB, [4, 24], [4, ha1.B[1]], ha1.B);
    b.path(pCI, [40, 8], [40, ha2.A[1]], ha2.A);
    b.path(ha1.Q, [41, ha1.Q[1]], [41, ha2.B[1]], ha2.B);
    b.path(ha2.Q, pQ);
    b.path(ha2.CO, [75, ha2.CO[1]], [75, ni1.A[1]], ni1.A);
    b.path(ha1.CO, [75, ha1.CO[1]], [75, ni2.A[1]], ni2.A);
    b.path(ni1.Q, [92, ni1.Q[1]], [92, orN.A[1]], orN.A);
    b.path(ni2.Q, [92, ni2.Q[1]], [92, orN.B[1]], orN.B);
    b.path(orN.Q, pCO);
    return b.build(lib);
}
