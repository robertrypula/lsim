import { createNot } from './not.js';
import { createNand2 } from './nand2.js';
import { createXor2 } from './xor2.js';
import { createMux1Bit } from './mux-1bit.js';
import { createDLatch } from './d-latch.js';
import { createDFlipFlop } from './d-flip-flop.js';
import { createHalfAdder } from './half-adder.js';
import { createFullAdder } from './full-adder.js';
import { createMux5Bit } from './mux-5bit.js';
import { createMux8Bit } from './mux-8bit.js';
import { createRegister5Bit } from './register-5bit.js';
import { createRegister8Bit } from './register-8bit.js';
import { createIncrementer5Bit } from './incrementer-5bit.js';
import { createIncrementer8Bit } from './incrementer-8bit.js';
import { createAdder5Bit } from './adder-5bit.js';
import { createAdder8Bit } from './adder-8bit.js';

function buildStandardLibrary() {
    const lib = {};
    lib.std_not = createNot(lib);
    lib.std_nand2 = createNand2(lib);
    lib.std_xor2 = createXor2(lib);
    lib.std_mux_1bit = createMux1Bit(lib);
    lib.std_d_latch = createDLatch(lib);
    lib.std_d_flip_flop = createDFlipFlop(lib);
    lib.std_half_adder = createHalfAdder(lib);
    lib.std_full_adder = createFullAdder(lib);
    lib.std_mux_5bit = createMux5Bit(lib);
    lib.std_mux_8bit = createMux8Bit(lib);
    lib.std_reg_5bit = createRegister5Bit(lib);
    lib.std_reg_8bit = createRegister8Bit(lib);
    lib.std_inc_5bit = createIncrementer5Bit(lib);
    lib.std_inc_8bit = createIncrementer8Bit(lib);
    lib.std_adder_5bit = createAdder5Bit(lib);
    lib.std_adder_8bit = createAdder8Bit(lib);
    return lib;
}

export const STANDARD_MODULES = buildStandardLibrary();

export const STANDARD_MODULE_LIST = [
    STANDARD_MODULES.std_not,
    STANDARD_MODULES.std_nand2,
    STANDARD_MODULES.std_xor2,
    STANDARD_MODULES.std_mux_1bit,
    STANDARD_MODULES.std_mux_5bit,
    STANDARD_MODULES.std_mux_8bit,
    STANDARD_MODULES.std_d_latch,
    STANDARD_MODULES.std_d_flip_flop,
    STANDARD_MODULES.std_reg_5bit,
    STANDARD_MODULES.std_reg_8bit,
    STANDARD_MODULES.std_half_adder,
    STANDARD_MODULES.std_full_adder,
    STANDARD_MODULES.std_inc_5bit,
    STANDARD_MODULES.std_inc_8bit,
    STANDARD_MODULES.std_adder_5bit,
    STANDARD_MODULES.std_adder_8bit,
];

export function isStandardModule(moduleId) {
    return Object.prototype.hasOwnProperty.call(STANDARD_MODULES, moduleId);
}
