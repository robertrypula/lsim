export default {
    id: 'DTL_NAND2',
    name: '2-Input NAND (Example)',
    inPorts: ['A', 'B'],
    outPorts: ['Q'],
    createState: () => ({}),
    emulate(wires, inWires, outBuf) {
        const a = inWires[0] >= 0 ? wires[inWires[0]] : 1;
        const b = inWires[1] >= 0 ? wires[inWires[1]] : 1;
        outBuf[0] = (a & b) ^ 1;
    },
};
