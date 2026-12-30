import { getModuleMetrics } from '../core/geometry.js';
import { CircuitBuilder, ceilEven, ceilMult, oddBaseY } from './builder.js';

export function createRegister8Bit(lib) {
    const bits = 8;
    const b = new CircuitBuilder('std_reg_8bit', 'Register8bit', {
        category: 'Storage',
        emulatorId: 'REGISTER_8BIT',
        defaultScaleShift: 2,
        defaultEmulated: true,
    });
    const mm = getModuleMetrics(lib.std_mux_1bit, null, 1, lib);
    const mf = getModuleMetrics(lib.std_d_flip_flop, null, 1, lib);
    const mBase = oddBaseY(16, mm.pins[0].dy);
    const fBase = oddBaseY(16, mf.pins[0].dy);
    const rowH = ceilEven(Math.max(mm.height, mf.height) + 6);

    const pCLK = b.port('CLK', 0, 8);
    const pWE = b.port('WE', 0, 16);

    const weX = 4 + 2 * bits + 4;
    const fbX = weX + 2;
    const mx = fbX + 4;
    const clkX = mx + mm.width + 4;
    const fx = clkX + 4;
    const qBaseX = fx + mf.width + 4;
    const qx = ceilMult(qBaseX + 2 * bits + 4, 8);

    const muxes = [];
    const ffs = [];
    for (let i = 0; i < bits; i++) {
        muxes.push(b.inst(lib, 'std_mux_1bit', mx, mBase + i * rowH, 1, `M${i}`));
        ffs.push(b.inst(lib, 'std_d_flip_flop', fx, fBase + i * rowH, 1, `FF${i}`));
    }

    b.path(pCLK, [clkX, 8], [clkX, ffs[bits - 1].CLK[1]]);
    b.path(pWE, [weX, 16], [weX, muxes[bits - 1].S[1]]);

    for (let i = 0; i < bits; i++) {
        const uM = muxes[i];
        const uF = ffs[i];
        const dy = 24 + i * 8;
        const pD = b.port(`D${i}`, 0, dy);
        const pQ = b.port(`Q${i}`, qx, dy);
        const xd = 4 + 2 * i;
        const xq = qBaseX + 2 * i;
        let fbY = Math.min(mBase, fBase) + i * rowH - 1;
        if (fbY % 2 === 0) fbY -= 1;

        b.path([weX, uM.S[1]], uM.S);
        b.path([clkX, uF.CLK[1]], uF.CLK);
        b.path(pD, [xd, dy], [xd, uM.B[1]], uM.B);
        b.path(uM.Q, [clkX + 2, uM.Q[1]], [clkX + 2, uF.D[1]], uF.D);
        b.path(uF.Q, [xq, uF.Q[1]], [xq, dy], pQ);
        b.path(
            [fx + mf.width + 2, uF.Q[1]],
            [fx + mf.width + 2, fbY],
            [fbX, fbY],
            [fbX, uM.A[1]],
            uM.A
        );
    }
    return b.build(lib);
}
