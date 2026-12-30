export default {
    id: 'HALF_ADDER',
    name: 'Half Adder',
    inPorts: ['A', 'B'],
    outPorts: ['Q', 'CO'],
    createState: () => ({}),
    emulate(wires, inWires, outBuf) {
        const a = inWires[0] >= 0 ? wires[inWires[0]] : 1;
        const b = inWires[1] >= 0 ? wires[inWires[1]] : 1;
        outBuf[0] = a ^ b;
        outBuf[1] = a & b;
    },
};
