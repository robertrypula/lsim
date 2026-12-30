export default {
    id: 'ADDER_8BIT',
    name: '8-Bit Ripple-Carry Adder',
    inPorts: [
        'CI',
        'A0', 'A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7',
        'B0', 'B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'B7',
    ],
    outPorts: ['Q0', 'Q1', 'Q2', 'Q3', 'Q4', 'Q5', 'Q6', 'Q7', 'CO'],
    createState: () => ({}),
    emulate(wires, inWires, outBuf) {
        const ci = inWires[0] >= 0 ? wires[inWires[0]] : 1;
        let a = 0;
        let b = 0;
        for (let i = 0; i < 8; i++) {
            const wa = inWires[1 + i];
            const wb = inWires[9 + i];
            if (wa < 0 || wires[wa]) a |= 1 << i;
            if (wb < 0 || wires[wb]) b |= 1 << i;
        }
        const sum = a + b + ci;
        for (let i = 0; i < 8; i++) {
            outBuf[i] = (sum >> i) & 1;
        }
        outBuf[8] = (sum >> 8) & 1;
    },
};
