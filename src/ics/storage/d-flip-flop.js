import { CircuitBuilder } from '../builder.js';

export function create(lib) {
    const b = new CircuitBuilder('std_d_flip_flop', 'DFlipFlopMS', {
        category: 'FlipFlops',
        isFlipFlop: true,
        ffKind: 'ff',
        ffSymbol: 'dff-ms',
        emulatorId: 'D_FLIP_FLOP',
        defaultScaleShift: 1,
    });
    const pCLK = b.port('CLK', 0, 8);
    const pD = b.port('D', 0, 16);
    const invC = b.inst(lib, 'std_not', 6, 4, 1, 'INVC');
    const uM = b.inst(lib, 'std_d_latch', 20, 6, 1, 'MASTER');
    const uS = b.inst(lib, 'std_d_latch', 56, 6, 1, 'SLAVE');
    const pQ = b.port('Q', 90, 11);
    const pQN = b.port('QN', 90, 18);

    b.path(pCLK, invC.A);
    b.path([4, 8], [4, 2], [52, 2], [52, uS.EN[1]], uS.EN);
    b.path(invC.Q, [17, 8], [17, uM.EN[1]], uM.EN);
    b.path(pD, uM.D);
    b.path(uM.Q, [50, uM.Q[1]], [50, uS.D[1]], uS.D);
    b.path(uS.Q, pQ);
    b.path(uS.QN, pQN);
    return b.build(lib);
}

export const emulator = {
    id: 'D_FLIP_FLOP',
    name: 'D-Flip-Flop (Master-Slave)',
    inPorts: ['CLK', 'D'],
    outPorts: ['Q', 'QN'],
    createState: () => ({ master: 0, q: 0, prevClk: 0 }),
    emulate(wires, inWires, outBuf, state) {
        const clk = inWires[0] >= 0 ? wires[inWires[0]] : 1;
        const d = inWires[1] >= 0 ? wires[inWires[1]] : 1;
        if (clk === 0) {
            state.master = d;
        } else if (state.prevClk === 0) {
            state.q = state.master;
        }
        state.prevClk = clk;
        outBuf[0] = state.q;
        outBuf[1] = state.q ^ 1;
    },
};
