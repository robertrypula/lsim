export default {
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
