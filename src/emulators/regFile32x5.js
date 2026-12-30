export default {
    id: 'REG_FILE_32x5',
    name: '32x5-bit Register File (5-bit CPU)',
    inPorts: [
        'CLK', 'WE',
        'RA0', 'RA1', 'RA2', 'RA3', 'RA4',
        'WA0', 'WA1', 'WA2', 'WA3', 'WA4',
        'DI0', 'DI1', 'DI2', 'DI3', 'DI4',
    ],
    outPorts: ['DO0', 'DO1', 'DO2', 'DO3', 'DO4'],
    createState: () => ({
        regs: new Uint8Array(32),
        prevClk: 0,
    }),
    emulate(wires, inWires, outBuf, state) {
        const clk = inWires[0] >= 0 ? wires[inWires[0]] : 0;
        const we = inWires[1] >= 0 ? wires[inWires[1]] : 0;

        let rAddr = 0;
        let wAddr = 0;
        let dIn = 0;
        for (let i = 0; i < 5; i++) {
            const rw = inWires[2 + i];
            const ww = inWires[7 + i];
            const dw = inWires[12 + i];
            if (rw >= 0 && wires[rw]) rAddr |= 1 << i;
            if (ww >= 0 && wires[ww]) wAddr |= 1 << i;
            if (dw >= 0 && wires[dw]) dIn |= 1 << i;
        }

        // Rising-edge write
        if (clk === 1 && state.prevClk === 0 && we === 1) {
            state.regs[wAddr] = dIn;
        }
        state.prevClk = clk;

        const val = state.regs[rAddr];
        for (let i = 0; i < 5; i++) {
            outBuf[i] = (val >> i) & 1;
        }
    },
};
