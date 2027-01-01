import { CircuitBuilder } from '../builder.js';

// Positive-edge-triggered T (Toggle) flip-flop: D = T ^ Q feeding 6-NAND edge DFF
export function create(lib) {
    const b = new CircuitBuilder('std_t_flip_flop', 'TFlipFlop', {
        category: 'FlipFlops',
        isFlipFlop: true,
        ffKind: 'ff',
        ffSymbol: 't',
        emulatorId: 'T_FLIP_FLOP',
        defaultScaleShift: 2,
    });
    const pT = b.port('T', 0, 8);
    const pCLK = b.port('CLK', 0, 24);
    const invT = b.inst(lib, 'std_not', 6, 36, 1, 'INVT');
    const uT1 = b.inst(lib, 'std_nand2', 18, 6, 1, 'NT1');
    const uT2 = b.inst(lib, 'std_nand2', 18, 34, 1, 'NT2');
    const uMux = b.inst(lib, 'std_nand2', 30, 22, 1, 'ND');
    const dff = b.inst(lib, 'std_d_ff_edge_asym', 44, 14, 2, 'DFF');
    const pQ = b.port('Q', 68, 8);
    const pQN = b.port('QN', 68, 40);

    b.path(pT, uT1.A);
    b.path([2, 8], [2, 40], invT.A);
    b.path(invT.Q, uT2.B);
    b.path(uT1.Q, [28, 10], [28, 24], uMux.A);
    b.path(uT2.Q, [28, 38], [28, 28], uMux.B);
    b.path(uMux.Q, dff.D);
    b.path(pCLK, [4, 24], [4, 18], dff.CLK);
    b.path(dff.Q, [62, 18], [62, 8], pQ);
    b.path(dff.QN, [64, 26], [64, 40], pQN);
    b.path([62, 18], [62, 46], [16, 46], [16, 36], uT2.A);
    b.path([64, 26], [64, 2], [16, 2], [16, 12], uT1.B);
    return b.build(lib);
}

export const emulator = {
    id: 'T_FLIP_FLOP',
    name: 'T-Flip-Flop (Toggle, Edge)',
    inPorts: ['T', 'CLK'],
    outPorts: ['Q', 'QN'],
    createState: () => ({ q: 0, prevClk: 0 }),
    emulate(wires, inWires, outBuf, state) {
        const t = inWires[0] >= 0 ? wires[inWires[0]] : 1;
        const clk = inWires[1] >= 0 ? wires[inWires[1]] : 1;
        if (clk === 1 && state.prevClk === 0 && t === 1) {
            state.q ^= 1;
        }
        state.prevClk = clk;
        outBuf[0] = state.q;
        outBuf[1] = state.q ^ 1;
    },
};
