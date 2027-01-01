import * as notIc from './gates/not.js';
import * as bufferIc from './gates/buffer.js';
import * as nand2Ic from './gates/nand2.js';
import * as and2Ic from './gates/and2.js';
import * as or2Ic from './gates/or2.js';
import * as nor2Ic from './gates/nor2.js';
import * as xor2Ic from './gates/xor2.js';
import * as xnor2Ic from './gates/xnor2.js';
import * as nand3Ic from './gates/nand3.js';
import * as and3Ic from './gates/and3.js';
import * as or3Ic from './gates/or3.js';
import * as nor3Ic from './gates/nor3.js';
import * as srLatchIc from './storage/sr-latch.js';
import * as dLatchIc from './storage/d-latch.js';
import * as dFlipFlopIc from './storage/d-flip-flop.js';
import * as dFlipFlopEdgeAsymIc from './storage/d-flip-flop-edge-asym.js';
import * as dFlipFlopEdgeSymIc from './storage/d-flip-flop-edge-sym.js';
import * as jkFlipFlopIc from './storage/jk-flip-flop.js';
import * as tFlipFlopIc from './storage/t-flip-flop.js';
import * as mux1BitIc from './mux/mux-1bit.js';
import * as mux5BitIc from './mux/mux-5bit.js';
import * as mux8BitIc from './mux/mux-8bit.js';
import * as register5BitIc from './storage/register-5bit.js';
import * as register8BitIc from './storage/register-8bit.js';
import * as halfAdderIc from './arithmetic/half-adder.js';
import * as fullAdderIc from './arithmetic/full-adder.js';
import * as incrementer5BitIc from './arithmetic/incrementer-5bit.js';
import * as incrementer8BitIc from './arithmetic/incrementer-8bit.js';
import * as adder5BitIc from './arithmetic/adder-5bit.js';
import * as adder8BitIc from './arithmetic/adder-8bit.js';

// Dependency-ordered IC build table (lower-level gates & latches first)
const BUILD_ORDER = [
    ['std_not', notIc],
    ['std_buffer', bufferIc],
    ['std_nand2', nand2Ic],
    ['std_and2', and2Ic],
    ['std_or2', or2Ic],
    ['std_nor2', nor2Ic],
    ['std_xor2', xor2Ic],
    ['std_xnor2', xnor2Ic],
    ['std_nand3', nand3Ic],
    ['std_and3', and3Ic],
    ['std_or3', or3Ic],
    ['std_nor3', nor3Ic],
    ['std_sr_latch', srLatchIc],
    ['std_d_latch', dLatchIc],
    ['std_d_flip_flop', dFlipFlopIc],
    ['std_d_ff_edge_asym', dFlipFlopEdgeAsymIc],
    ['std_d_ff_edge_sym', dFlipFlopEdgeSymIc],
    ['std_jk_flip_flop', jkFlipFlopIc],
    ['std_t_flip_flop', tFlipFlopIc],
    ['std_mux_1bit', mux1BitIc],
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

export const LOGIC_GATE_LIST = [
    STANDARD_MODULES.std_not,
    STANDARD_MODULES.std_buffer,
    STANDARD_MODULES.std_nand2,
    STANDARD_MODULES.std_and2,
    STANDARD_MODULES.std_or2,
    STANDARD_MODULES.std_nor2,
    STANDARD_MODULES.std_xor2,
    STANDARD_MODULES.std_xnor2,
    STANDARD_MODULES.std_nand3,
    STANDARD_MODULES.std_and3,
    STANDARD_MODULES.std_or3,
    STANDARD_MODULES.std_nor3,
];

export const FLIP_FLOP_LIST = [
    STANDARD_MODULES.std_sr_latch,
    STANDARD_MODULES.std_d_latch,
    STANDARD_MODULES.std_d_flip_flop,
    STANDARD_MODULES.std_d_ff_edge_asym,
    STANDARD_MODULES.std_d_ff_edge_sym,
    STANDARD_MODULES.std_jk_flip_flop,
    STANDARD_MODULES.std_t_flip_flop,
];

export const STANDARD_IC_LIST = [
    STANDARD_MODULES.std_mux_1bit,
    STANDARD_MODULES.std_mux_5bit,
    STANDARD_MODULES.std_mux_8bit,
    STANDARD_MODULES.std_reg_5bit,
    STANDARD_MODULES.std_reg_8bit,
    STANDARD_MODULES.std_half_adder,
    STANDARD_MODULES.std_full_adder,
    STANDARD_MODULES.std_inc_5bit,
    STANDARD_MODULES.std_inc_8bit,
    STANDARD_MODULES.std_adder_5bit,
    STANDARD_MODULES.std_adder_8bit,
];

export const STANDARD_MODULE_LIST = [...LOGIC_GATE_LIST, ...FLIP_FLOP_LIST, ...STANDARD_IC_LIST];

export function isStandardModule(moduleId) {
    return Object.prototype.hasOwnProperty.call(STANDARD_MODULES, moduleId);
}

export function listEmulatorGroups() {
    const groups = [
        { label: 'Latches & Flip-Flops', items: [] },
        { label: 'Storage', items: [] },
        { label: 'Arithmetic', items: [] },
        { label: 'Mux', items: [] },
        { label: 'Logic Gates (1-in)', items: [] },
        { label: 'Logic Gates (2-in)', items: [] },
        { label: 'Logic Gates (3-in)', items: [] },
    ];
    const byLabel = new Map(groups.map((g) => [g.label, g.items]));
    const seen = new Set();

    for (const mod of STANDARD_MODULE_LIST) {
        const emu = mod.emulatorId ? EMULATORS[mod.emulatorId] : null;
        if (!emu || seen.has(emu.id)) continue;
        seen.add(emu.id);

        let groupLabel = mod.category || 'Storage';
        if (mod.isGate) {
            const inCount = emu.inPorts?.length || 2;
            groupLabel = `Logic Gates (${inCount}-in)`;
        } else if (mod.isFlipFlop) {
            groupLabel = 'Latches & Flip-Flops';
        }
        let bucket = byLabel.get(groupLabel);
        if (!bucket) {
            bucket = [];
            groups.push({ label: groupLabel, items: bucket });
            byLabel.set(groupLabel, bucket);
        }
        bucket.push(emu);
    }

    return groups.filter((g) => g.items.length > 0);
}
