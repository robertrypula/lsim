import { DtlNodeType } from './dtlEngine.js';

let _uidCounter = 1;
export function nextId(prefix = 'id') {
    return `${prefix}_${Date.now().toString(36)}_${(_uidCounter++).toString(36)}`;
}

/**
 * Pin electrical roles used by the compile-time Two-Net-Class ERC:
 * - SIGNAL_DRIVER: Inverter collector, Switch, Clock, Emulated module output
 * - SIGNAL_LOAD:   Diode cathode (in), LED probe, Emulated module input
 * - BASE_DRIVER:   Diode anode (out)
 * - BASE_LOAD:     Inverter base (in)
 * - PORT:          Module boundary port (Option B: must stay on a Signal net)
 */
export const PinRole = Object.freeze({
    SIGNAL_DRIVER: 'signal_driver',
    SIGNAL_LOAD: 'signal_load',
    BASE_DRIVER: 'base_driver',
    BASE_LOAD: 'base_load',
    PORT: 'port',
});

/**
 * Built-in DTL primitives on the power-of-2 fine grid (1 unit = 16px at 100% zoom).
 * Standard gates span 4 grid units (64px), allowing 5-bit buses to pack 1 unit (16px) apart.
 */
export const PRIMITIVES = {
    DIODE: {
        id: 'DIODE',
        name: 'Diode (DTL)',
        short: 'D',
        shortcut: '1',
        dtlNodeType: DtlNodeType.DIODE,
        pins: [
            { name: 'in', dx: -2, dy: 0, role: PinRole.SIGNAL_LOAD },
            { name: 'out', dx: 2, dy: 0, role: PinRole.BASE_DRIVER },
        ],
        gridBounds: { minX: -2, minY: -1, maxX: 2, maxY: 1 },
        hitBox: { minX: -2.2, minY: -1.0, maxX: 2.2, maxY: 1.0 },
    },

    INVERTER: {
        id: 'INVERTER',
        name: 'Inverter (DTL)',
        short: 'INV',
        shortcut: '2',
        dtlNodeType: DtlNodeType.INVERTER,
        pins: [
            { name: 'in', dx: -2, dy: 0, role: PinRole.BASE_LOAD, isPullUp: true },
            { name: 'out', dx: 2, dy: 0, role: PinRole.SIGNAL_DRIVER, isPullUp: true },
        ],
        gridBounds: { minX: -2, minY: -2.2, maxX: 2, maxY: 2.2 },
        hitBox: { minX: -2.2, minY: -2.2, maxX: 2.2, maxY: 2.2 },
    },

    INPUT_SWITCH: {
        id: 'INPUT_SWITCH',
        name: 'Input Switch',
        short: 'SW',
        shortcut: '3',
        isExternalDriver: true,
        pins: [
            { name: 'out', dx: 0, dy: 0, role: PinRole.SIGNAL_DRIVER, isPullUp: true },
        ],
        gridBounds: { minX: -4, minY: -1.1, maxX: 0, maxY: 1.1 },
        hitBox: { minX: -4.2, minY: -1.1, maxX: 0.4, maxY: 1.1 },
        defaultProps: () => ({ label: 'IN', closed: false, hotkey: '' }),
    },

    CLOCK: {
        id: 'CLOCK',
        name: 'Clock Source',
        short: 'CLK',
        shortcut: '4',
        isExternalDriver: true,
        isClock: true,
        pins: [
            { name: 'out', dx: 0, dy: 0, role: PinRole.SIGNAL_DRIVER, isPullUp: true },
        ],
        gridBounds: { minX: -4, minY: -1.1, maxX: 0, maxY: 1.1 },
        hitBox: { minX: -4.2, minY: -1.1, maxX: 0.4, maxY: 1.1 },
        defaultProps: () => ({ label: 'CLK', closed: false }),
    },

    LED_PROBE: {
        id: 'LED_PROBE',
        name: 'LED Probe',
        short: 'LED',
        shortcut: '5',
        visualOnly: true,
        pins: [
            { name: 'in', dx: 0, dy: 0, role: PinRole.SIGNAL_LOAD },
        ],
        gridBounds: { minX: 0, minY: -1.1, maxX: 2.8, maxY: 1.1 },
        hitBox: { minX: -0.4, minY: -1.1, maxX: 3.1, maxY: 1.1 },
        defaultProps: () => ({ label: 'OUT' }),
    },

    PORT: {
        id: 'PORT',
        name: 'Module Port',
        short: 'PORT',
        shortcut: '6',
        isPort: true,
        pins: [
            { name: 'pin', dx: 0, dy: 0, role: PinRole.PORT },
        ],
        gridBounds: { minX: 0, minY: 0, maxX: 0, maxY: 0 },
        hitBox: { minX: -0.8, minY: -0.7, maxX: 0.8, maxY: 0.7 },
        defaultProps: () => ({ portId: nextId('port'), label: 'P' }),
    },
};

export const PRIMITIVE_LIST = Object.values(PRIMITIVES);

export function isPrimitive(moduleId) {
    return Object.prototype.hasOwnProperty.call(PRIMITIVES, moduleId);
}

export function createEmptyModule(name, { defaultScaleShift = 0, emulatorId = '' } = {}) {
    const id = nextId('mod');
    return {
        id,
        name,
        defaultScaleShift,
        emulatorId,
        wires: [],
        components: [],
    };
}

/**
 * Starter project on the 16px power-of-2 grid:
 * - Submodule `NAND2`: 2 diodes + 1 dual-pull-up inverter, ports on multiples of 4
 *   so it scales cleanly to 1x (16x10), 1/2x (8x5), and 1/4x (4x3).
 * - Root `main`: Switches A (hotkey 'A') & B (hotkey 'B') -> 1x NAND2 -> 1/2x NAND2 inverter.
 */
export function createStarterProject() {
    const nandMod = {
        id: 'mod_nand2',
        name: 'NAND2',
        defaultScaleShift: 0,
        emulatorId: 'DTL_NAND2',
        wires: [
            { id: 'nw1', x1: 0, y1: 4, x2: 2, y2: 4 },
            { id: 'nw2', x1: 0, y1: 8, x2: 2, y2: 8 },
            { id: 'nw3', x1: 6, y1: 4, x2: 8, y2: 4 },
            { id: 'nw4', x1: 6, y1: 8, x2: 8, y2: 8 },
            { id: 'nw5', x1: 8, y1: 8, x2: 8, y2: 4 },
            { id: 'nw6', x1: 8, y1: 4, x2: 10, y2: 4 },
            { id: 'nw7', x1: 14, y1: 4, x2: 16, y2: 4 },
        ],
        components: [
            { id: 'nc_pa', moduleId: 'PORT', x: 0, y: 4, rotation: 0, props: { portId: 'p_a', label: 'A' } },
            { id: 'nc_pb', moduleId: 'PORT', x: 0, y: 8, rotation: 0, props: { portId: 'p_b', label: 'B' } },
            { id: 'nc_d1', moduleId: 'DIODE', x: 4, y: 4, rotation: 0, props: {} },
            { id: 'nc_d2', moduleId: 'DIODE', x: 4, y: 8, rotation: 0, props: {} },
            { id: 'nc_q1', moduleId: 'INVERTER', x: 12, y: 4, rotation: 0, props: {} },
            { id: 'nc_pq', moduleId: 'PORT', x: 16, y: 4, rotation: 0, props: { portId: 'p_q', label: 'Q' } },
        ],
    };

    const mainMod = {
        id: 'main',
        name: 'main',
        defaultScaleShift: 0,
        emulatorId: '',
        wires: [
            { id: 'mw1', x1: 4, y1: 8, x2: 8, y2: 8 },
            { id: 'mw2', x1: 4, y1: 12, x2: 8, y2: 12 },
            { id: 'mw3', x1: 24, y1: 8, x2: 28, y2: 8 },
            { id: 'mw4', x1: 28, y1: 8, x2: 28, y2: 4 },
            { id: 'mw5', x1: 28, y1: 4, x2: 32, y2: 4 },
            { id: 'mw6', x1: 28, y1: 8, x2: 32, y2: 8 },
            { id: 'mw7', x1: 28, y1: 8, x2: 28, y2: 10 },
            { id: 'mw8', x1: 28, y1: 10, x2: 32, y2: 10 },
            { id: 'mw9', x1: 40, y1: 8, x2: 44, y2: 8 },
        ],
        components: [
            { id: 'mc_swA', moduleId: 'INPUT_SWITCH', x: 4, y: 8, rotation: 0, props: { label: 'A', closed: false, hotkey: 'a' } },
            { id: 'mc_swB', moduleId: 'INPUT_SWITCH', x: 4, y: 12, rotation: 0, props: { label: 'B', closed: false, hotkey: 'b' } },
            {
                id: 'mc_n1',
                moduleId: 'mod_nand2',
                x: 8,
                y: 4,
                rotation: 0,
                scaleShift: 0,
                useEmulation: false,
                props: { label: 'U1' },
            },
            { id: 'mc_led1', moduleId: 'LED_PROBE', x: 32, y: 4, rotation: 0, props: { label: 'NAND' } },
            {
                id: 'mc_n2',
                moduleId: 'mod_nand2',
                x: 32,
                y: 6,
                rotation: 0,
                scaleShift: 1,
                useEmulation: false,
                props: { label: 'U2' },
            },
            { id: 'mc_led2', moduleId: 'LED_PROBE', x: 44, y: 8, rotation: 0, props: { label: 'AND' } },
        ],
    };

    return {
        version: 5,
        rootModuleId: 'main',
        modules: {
            main: mainMod,
            mod_nand2: nandMod,
        },
    };
}
