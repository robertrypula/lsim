/**
 * Registry of high-speed JS behavioral emulators for modules.
 *
 * Signature:
 *   emulate(wires, inWires, outBuf, state)
 *
 * - Read inputs via `wires[inWires[idx]]` (0 = HardLow, 1 = WeakHigh).
 * - Write outputs to `outBuf[idx] = 0` (pull HardLow) or `1` (release WeakHigh).
 * - Port order is matched by `inPorts` / `outPorts` labels defined below.
 */

export const EMULATORS = {
  DTL_NAND2: {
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
  },

  ROM_256x5: {
    id: 'ROM_256x5',
    name: '256x5-bit ROM (5-bit CPU)',
    inPorts: ['A0', 'A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7'],
    outPorts: ['D0', 'D1', 'D2', 'D3', 'D4'],
    createState: () => {
      // Pre-fill demo pattern (addr & 0x1f); replace with your assembled program bytes
      const mem = new Uint8Array(256);
      for (let i = 0; i < 256; i++) mem[i] = i & 0x1f;
      return { mem };
    },
    emulate(wires, inWires, outBuf, state) {
      let addr = 0;
      for (let i = 0; i < 8; i++) {
        const w = inWires[i];
        if (w >= 0 && wires[w]) addr |= 1 << i;
      }
      const val = state.mem[addr];
      for (let i = 0; i < 5; i++) {
        outBuf[i] = (val >> i) & 1;
      }
    },
  },

  REG_FILE_32x5: {
    id: 'REG_FILE_32x5',
    name: '32x5-bit Register File (5-bit CPU)',
    inPorts: [
      'CLK', 'WE',
      'RA0', 'RA1', 'RA2', 'RA3', 'RA4',
      'WA0', 'WA1', 'WA2', 'WA3', 'WA4',
      'DI0', 'DI1', 'DI2', 'DI3', 'DI4',
    ],
    outPorts: ['DO0', 'DO1', 'DO2', 'DO3', 'DO4'],
    createState: () => ({
      regs: new Uint8Array(32),
      prevClk: 0,
    }),
    emulate(wires, inWires, outBuf, state) {
      const clk = inWires[0] >= 0 ? wires[inWires[0]] : 0;
      const we = inWires[1] >= 0 ? wires[inWires[1]] : 0;

      let rAddr = 0;
      let wAddr = 0;
      let dIn = 0;
      for (let i = 0; i < 5; i++) {
        const rw = inWires[2 + i];
        const ww = inWires[7 + i];
        const dw = inWires[12 + i];
        if (rw >= 0 && wires[rw]) rAddr |= 1 << i;
        if (ww >= 0 && wires[ww]) wAddr |= 1 << i;
        if (dw >= 0 && wires[dw]) dIn |= 1 << i;
      }

      // Rising-edge write
      if (clk === 1 && state.prevClk === 0 && we === 1) {
        state.regs[wAddr] = dIn;
      }
      state.prevClk = clk;

      const val = state.regs[rAddr];
      for (let i = 0; i < 5; i++) {
        outBuf[i] = (val >> i) & 1;
      }
    },
  },
};

export function listEmulators() {
  return Object.values(EMULATORS);
}
