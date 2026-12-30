export default {
    id: 'REGISTER_8BIT',
    name: '8-Bit Register (CLK + WE)',
    inPorts: ['CLK', 'WE', 'D0', 'D1', 'D2', 'D3', 'D4', 'D5', 'D6', 'D7'],
    outPorts: ['Q0', 'Q1', 'Q2', 'Q3', 'Q4', 'Q5', 'Q6', 'Q7'],
    createState: () => ({ master: 0, q: 0, prevClk: 0 }),
    emulate(wires, inWires, outBuf, state) {
        const clk = inWires[0] >= 0 ? wires[inWires[0]] : 1;
        const we = inWires[1] >= 0 ? wires[inWires[1]] : 1;
        if (clk === 0) {
            if (we === 1) {
                let val = 0;
                for (let i = 0; i < 8; i++) {
                    const w = inWires[2 + i];
                    if (w < 0 || wires[w]) val |= 1 << i;
                }
                state.master = val;
            } else {
                state.master = state.q;
            }
        } else if (state.prevClk === 0) {
            state.q = state.master;
        }
        state.prevClk = clk;
        const q = state.q;
        for (let i = 0; i < 8; i++) {
            outBuf[i] = (q >> i) & 1;
        }
    },
};
