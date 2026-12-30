export default {
    id: 'MUX_5BIT',
    name: '5-Bit 2:1 MUX',
    inPorts: ['S', 'A0', 'A1', 'A2', 'A3', 'A4', 'B0', 'B1', 'B2', 'B3', 'B4'],
    outPorts: ['Q0', 'Q1', 'Q2', 'Q3', 'Q4'],
    createState: () => ({}),
    emulate(wires, inWires, outBuf) {
        const s = inWires[0] >= 0 ? wires[inWires[0]] : 1;
        const offset = s ? 6 : 1;
        for (let i = 0; i < 5; i++) {
            const w = inWires[offset + i];
            outBuf[i] = w >= 0 ? wires[w] : 1;
        }
    },
};
