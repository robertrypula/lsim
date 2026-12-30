export default {
    id: 'INCREMENTER_5BIT',
    name: '5-Bit Incrementer',
    inPorts: ['A0', 'A1', 'A2', 'A3', 'A4'],
    outPorts: ['Q0', 'Q1', 'Q2', 'Q3', 'Q4', 'CO'],
    createState: () => ({}),
    emulate(wires, inWires, outBuf) {
        let a = 0;
        for (let i = 0; i < 5; i++) {
            const w = inWires[i];
            if (w < 0 || wires[w]) a |= 1 << i;
        }
        const sum = a + 1;
        for (let i = 0; i < 5; i++) {
            outBuf[i] = (sum >> i) & 1;
        }
        outBuf[5] = (sum > 31) ? 1 : 0;
    },
};
