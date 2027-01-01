import { CircuitBuilder } from '../builder.js';

// Positive-edge-triggered JK flip-flop: D = (J & QN) | (~K & Q) feeding 6-NAND edge DFF
export function create(lib) {
    const b = new CircuitBuilder('std_jk_flip_flop', 'JKFlipFlop', {
        category: 'FlipFlops',
        isFlipFlop: true,
        ffKind: 'ff',
        ffSymbol: 'jk',
        emulatorId: 'JK_FLIP_FLOP',
        defaultScaleShift: 2,
    });
    const pJ = b.port('J', 0, 8);
    const pCLK = b.port('CLK', 0, 24);
    const pK = b.port('K', 0, 40);
    const invK = b.inst(lib, 'std_not', 6, 36, 1, 'INVK');
    const uJ = b.inst(lib, 'std_nand2', 18, 6, 1, 'NJ');
    const uK = b.inst(lib, 'std_nand2', 18, 34, 1, 'NK');
    const uMux = b.inst(lib, 'std_nand2', 30, 22, 1, 'ND');
    const dff = b.inst(lib, 'std_d_ff_edge_asym', 44, 14, 2, 'DFF');
    const pQ = b.port('Q', 68, 8);
    const pQN = b.port('QN', 68, 40);

    b.path(pJ, uJ.A);
    b.path(pK, invK.A);
    b.path(invK.Q, uK.B);
    b.path(uJ.Q, [28, 10], [28, 24], uMux.A);
    b.path(uK.Q, [28, 38], [28, 28], uMux.B);
    b.path(uMux.Q, dff.D);
    b.path(pCLK, [4, 24], [4, 18], dff.CLK);
    b.path(dff.Q, [62, 18], [62, 8], pQ);
    b.path(dff.QN, [64, 26], [64, 40], pQN);
    b.path([62, 18], [62, 46], [16, 46], [16, 36], uK.A);
    b.path([64, 26], [64, 2], [16, 2], [16, 12], uJ.B);
    return b.build(lib);
}

export const emulator = {
    id: 'JK_FLIP_FLOP',
    name: 'JK-Flip-Flop (Edge Triggered)',
    inPorts: ['J', 'CLK', 'K'],
    outPorts: ['Q', 'QN'],
    createState: () => ({ q: 0, prevClk: 0 }),
    emulate(wires, inWires, outBuf, state) {
        const j = inWires[0] >= 0 ? wires[inWires[0]] : 1;
        const clk = inWires[1] >= 0 ? wires[inWires[1]] : 1;
        const k = inWires[2] >= 0 ? wires[inWires[2]] : 1;
        if (clk === 1 && state.prevClk === 0) {
            if (j === 1 && k === 1) state.q ^= 1;
            else if (j === 1) state.q = 1;
            else if (k === 1) state.q = 0;
        }
        state.prevClk = clk;
        outBuf[0] = state.q;
        outBuf[1] = state.q ^ 1;
    },
};
