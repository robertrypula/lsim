import { CircuitBuilder } from '../builder.js';

// Classic 7474 asymmetric 6-NAND positive-edge-triggered D flip-flop (5x Nand2 + 1x Nand3)
export function create(lib) {
    const b = new CircuitBuilder('std_d_ff_edge_asym', 'DFlipFlopEdgeAsym', {
        category: 'FlipFlops',
        isFlipFlop: true,
        ffKind: 'ff',
        ffSymbol: 'dff-edge-asym',
        emulatorId: 'D_FF_EDGE_ASYM',
        defaultScaleShift: 2,
    });
    const pCLK = b.port('CLK', 0, 16);
    const pD = b.port('D', 0, 48);
    const g1 = b.inst(lib, 'std_nand2', 14, 4, 1, 'G1');
    const g2 = b.inst(lib, 'std_nand2', 14, 16, 1, 'G2');
    const g3 = b.inst(lib, 'std_nand3', 14, 28, 1, 'G3');
    const g4 = b.inst(lib, 'std_nand2', 14, 44, 1, 'G4');
    const g5 = b.inst(lib, 'std_nand2', 36, 18, 1, 'G5');
    const g6 = b.inst(lib, 'std_nand2', 36, 30, 1, 'G6');
    const pQ = b.port('Q', 56, 16);
    const pQN = b.port('QN', 56, 48);

    b.path(pCLK, [4, 16], [4, 22], g2.B);
    b.path([4, 22], [4, 34], g3.B);
    b.path(pD, [4, 48], [4, 50], g4.B);
    b.path(g1.Q, [24, 8], [24, 14], [12, 14], [12, 18], g2.A);
    b.path(g2.Q, g5.A);
    b.path([26, 20], [26, 12], [10, 12], [10, 10], g1.B);
    b.path([26, 20], [26, 26], [10, 26], [10, 30], g3.A);
    b.path(g3.Q, [28, 34], [28, 36], g6.B);
    b.path([26, 34], [26, 42], [10, 42], [10, 46], g4.A);
    b.path(g4.Q, [24, 48], [24, 40], [8, 40], [8, 38], g3.C);
    b.path([24, 48], [30, 48], [30, 2], [6, 2], [6, 6], g1.A);
    b.path(g5.Q, [52, 22], [52, 16], pQ);
    b.path(g6.Q, [52, 34], [52, 48], pQN);
    b.path([48, 22], [48, 29], [34, 29], [34, 32], g6.A);
    b.path([50, 34], [50, 27], [32, 27], [32, 24], g5.B);
    return b.build(lib);
}

export const emulator = {
    id: 'D_FF_EDGE_ASYM',
    name: 'D-Flip-Flop (Edge, 6-NAND)',
    inPorts: ['CLK', 'D'],
    outPorts: ['Q', 'QN'],
    createState: () => ({ q: 0, prevClk: 0 }),
    emulate(wires, inWires, outBuf, state) {
        const clk = inWires[0] >= 0 ? wires[inWires[0]] : 1;
        const d = inWires[1] >= 0 ? wires[inWires[1]] : 1;
        if (clk === 1 && state.prevClk === 0) {
            state.q = d;
        }
        state.prevClk = clk;
        outBuf[0] = state.q;
        outBuf[1] = state.q ^ 1;
    },
};
