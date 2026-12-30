export default {
    id: 'INCREMENTER_8BIT',
    name: '8-Bit Incrementer',
    inPorts: ['A0', 'A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7'],
    outPorts: ['Q0', 'Q1', 'Q2', 'Q3', 'Q4', 'Q5', 'Q6', 'Q7', 'CO'],
    createState: () => ({}),
    emulate(wires, inWires, outBuf) {
        let a = 0;
        for (let i = 0; i < 8; i++) {
            const w = inWires[i];
            if (w < 0 || wires[w]) a |= 1 << i;
        }
        const sum = a + 1;
        for (let i = 0; i < 8; i++) {
            outBuf[i] = (sum >> i) & 1;
        }
        outBuf[8] = (sum > 255) ? 1 : 0;
    },
};
