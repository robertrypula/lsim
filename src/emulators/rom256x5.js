export default {
    id: 'ROM_256x5',
    name: '256x5-bit ROM (5-bit CPU)',
    inPorts: ['A0', 'A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7'],
    outPorts: ['D0', 'D1', 'D2', 'D3', 'D4'],
    createState: () => {
        // Demo pattern (addr & 0x1f); replace with your assembled 5-bit CPU program
        const mem = new Uint8Array(256);
        for (let i = 0; i < 256; i++) {
            mem[i] = i & 0x1f;
        }
        return { mem };
    },
    emulate(wires, inWires, outBuf, state) {
        let addr = 0;
        for (let i = 0; i < 8; i++) {
            const w = inWires[i];
            if (w >= 0 && wires[w]) addr |= 1 << i;
        }
        const val = state.mem[addr];
        for (let i = 0; i < 5; i++) {
            outBuf[i] = (val >> i) & 1;
        }
    },
};
