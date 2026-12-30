export default {
    id: 'NOT',
    name: 'NOT Gate',
    inPorts: ['A'],
    outPorts: ['Q'],
    createState: () => ({}),
    emulate(wires, inWires, outBuf) {
        const a = inWires[0] >= 0 ? wires[inWires[0]] : 1;
        outBuf[0] = a ^ 1;
    },
};
