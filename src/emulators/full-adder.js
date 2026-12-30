export default {
    id: 'FULL_ADDER',
    name: 'Full Adder',
    inPorts: ['CI', 'A', 'B'],
    outPorts: ['Q', 'CO'],
    createState: () => ({}),
    emulate(wires, inWires, outBuf) {
        const ci = inWires[0] >= 0 ? wires[inWires[0]] : 1;
        const a = inWires[1] >= 0 ? wires[inWires[1]] : 1;
        const b = inWires[2] >= 0 ? wires[inWires[2]] : 1;
        const sum = ci + a + b;
        outBuf[0] = sum & 1;
        outBuf[1] = (sum >> 1) & 1;
    },
};
