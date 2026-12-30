export default {
    id: 'MUX_1BIT',
    name: '1-Bit 2:1 MUX',
    inPorts: ['S', 'A', 'B'],
    outPorts: ['Q'],
    createState: () => ({}),
    emulate(wires, inWires, outBuf) {
        const s = inWires[0] >= 0 ? wires[inWires[0]] : 1;
        const a = inWires[1] >= 0 ? wires[inWires[1]] : 1;
        const b = inWires[2] >= 0 ? wires[inWires[2]] : 1;
        outBuf[0] = s ? b : a;
    },
};
