import { CircuitBuilder } from './builder.js';

export function createDFlipFlop(lib) {
    const b = new CircuitBuilder('std_d_flip_flop', 'DFlipFlop', {
        category: 'Storage',
        emulatorId: 'D_FLIP_FLOP',
        defaultScaleShift: 1,
    });
    const pCLK = b.port('CLK', 0, 8);
    const pD = b.port('D', 0, 20);
    const invC = b.inst(lib, 'std_not', 8, 4, 1, 'INVC');
    const uM = b.inst(lib, 'std_d_latch', 24, 5, 1, 'MASTER');
    const uS = b.inst(lib, 'std_d_latch', 72, 5, 1, 'SLAVE');
    const pQ = b.port('Q', 120, 8);
    const pQN = b.port('QN', 120, 20);

    b.path(pCLK, [4, 8], invC.A);
    b.path([4, 8], [4, 2], [68, 2], [68, uS.EN[1]], uS.EN);
    b.path(invC.Q, [22, 8], [22, uM.EN[1]], uM.EN);
    b.path(pD, [20, 20], [20, uM.D[1]], uM.D);
    b.path(uM.Q, [66, uM.Q[1]], [66, uS.D[1]], uS.D);
    b.path(uS.Q, pQ);
    b.path(uS.QN, [116, uS.QN[1]], [116, 20], pQN);
    return b.build(lib);
}
