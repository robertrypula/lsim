import * as notIc from './gates/not.js';
import * as nand2Ic from './gates/nand2.js';
import * as xor2Ic from './gates/xor2.js';
import * as mux1BitIc from './mux/mux-1bit.js';
import * as mux5BitIc from './mux/mux-5bit.js';
import * as mux8BitIc from './mux/mux-8bit.js';
import * as dLatchIc from './storage/d-latch.js';
import * as dFlipFlopIc from './storage/d-flip-flop.js';
import * as register5BitIc from './storage/register-5bit.js';
import * as register8BitIc from './storage/register-8bit.js';
import * as halfAdderIc from './arithmetic/half-adder.js';
import * as fullAdderIc from './arithmetic/full-adder.js';
import * as incrementer5BitIc from './arithmetic/incrementer-5bit.js';
import * as incrementer8BitIc from './arithmetic/incrementer-8bit.js';
import * as adder5BitIc from './arithmetic/adder-5bit.js';
import * as adder8BitIc from './arithmetic/adder-8bit.js';

// Dependency-ordered IC build table (lower-level gates first)
const BUILD_ORDER = [
    ['std_not', notIc],
    ['std_nand2', nand2Ic],
    ['std_xor2', xor2Ic],
    ['std_mux_1bit', mux1BitIc],
    ['std_d_latch', dLatchIc],
    ['std_d_flip_flop', dFlipFlopIc],
    ['std_half_adder', halfAdderIc],
    ['std_full_adder', fullAdderIc],
    ['std_mux_5bit', mux5BitIc],
    ['std_mux_8bit', mux8BitIc],
    ['std_reg_5bit', register5BitIc],
    ['std_reg_8bit', register8BitIc],
    ['std_inc_5bit', incrementer5BitIc],
    ['std_inc_8bit', incrementer8BitIc],
    ['std_adder_5bit', adder5BitIc],
    ['std_adder_8bit', adder8BitIc],
];

const STANDARD_MODULES = {};
const EMULATORS = {};

for (const [id, ic] of BUILD_ORDER) {
    STANDARD_MODULES[id] = ic.create(STANDARD_MODULES);
    if (ic.emulator && ic.emulator.id && typeof ic.emulator.emulate === 'function') {
        EMULATORS[ic.emulator.id] = ic.emulator;
    }
}

export { STANDARD_MODULES, EMULATORS };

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

export function listEmulators() {
    return Object.values(EMULATORS).sort((a, b) => a.name.localeCompare(b.name));
}
