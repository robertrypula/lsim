import { CircuitBuilder } from '../builder.js';

// Symmetric 7-gate dual-latch positive-edge-triggered D flip-flop (1x Not + 4x Nand2 + 2x Nand3)
export function create(lib) {
    const b = new CircuitBuilder('std_d_ff_edge_sym', 'DFlipFlopEdgeSym', {
        category: 'FlipFlops',
        isFlipFlop: true,
        ffKind: 'ff',
        ffSymbol: 'dff-edge-sym',
        emulatorId: 'D_FF_EDGE_SYM',
        defaultScaleShift: 2,
    });
    const pCLK = b.port('CLK', 0, 16);
    const pD = b.port('D', 0, 48);
    const invD = b.inst(lib, 'std_not', 6, 4, 1, 'INVD');
    const g1 = b.inst(lib, 'std_nand2', 22, 6, 1, 'G1');
    const g2 = b.inst(lib, 'std_nand3', 22, 18, 1, 'G2');
    const g3 = b.inst(lib, 'std_nand3', 22, 34, 1, 'G3');
    const g4 = b.inst(lib, 'std_nand2', 22, 50, 1, 'G4');
    const g5 = b.inst(lib, 'std_nand2', 46, 22, 1, 'G5');
    const g6 = b.inst(lib, 'std_nand2', 46, 34, 1, 'G6');
    const pQ = b.port('Q', 64, 16);
    const pQN = b.port('QN', 64, 48);

    b.path(pD, [2, 48], [2, 56], g4.B);
    b.path([2, 48], [2, 8], invD.A);
    b.path(invD.Q, g1.A);
    b.path(pCLK, [4, 16], [4, 24], g2.B);
    b.path([4, 24], [4, 40], g3.B);
    b.path(g1.Q, [32, 10], [32, 16], [20, 16], [20, 20], g2.A);
    b.path(g4.Q, [32, 54], [32, 48], [20, 48], [20, 44], g3.C);
    b.path(g2.Q, g5.A);
    b.path([34, 24], [34, 14], [18, 14], [18, 12], g1.B);
    b.path([34, 24], [34, 33], [18, 33], [18, 36], g3.A);
    b.path(g3.Q, g6.B);
    b.path([36, 40], [36, 50], [18, 50], [18, 52], g4.A);
    b.path([36, 40], [36, 31], [16, 31], [16, 28], g2.C);
    b.path(g5.Q, [62, 26], [62, 16], pQ);
    b.path(g6.Q, [62, 38], [62, 48], pQN);
    b.path([58, 26], [58, 33], [44, 33], [44, 36], g6.A);
    b.path([60, 38], [60, 31], [42, 31], [42, 28], g5.B);
    return b.build(lib);
}

export const emulator = {
    id: 'D_FF_EDGE_SYM',
    name: 'D-Flip-Flop (Edge, Symmetric)',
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
