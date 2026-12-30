export default {
    id: 'D_LATCH',
    name: 'D-Latch (Level Triggered)',
    inPorts: ['EN', 'D'],
    outPorts: ['Q', 'QN'],
    createState: () => ({ q: 0 }),
    emulate(wires, inWires, outBuf, state) {
        const en = inWires[0] >= 0 ? wires[inWires[0]] : 1;
        const d = inWires[1] >= 0 ? wires[inWires[1]] : 1;
        if (en === 1) {
            state.q = d;
        }
        outBuf[0] = state.q;
        outBuf[1] = state.q ^ 1;
    },
};
