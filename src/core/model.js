import { DtlNodeType } from './dtlEngine.js';

let _uidCounter = 1;
export function nextId(prefix = 'id') {
    return `${prefix}_${Date.now().toString(36)}_${(_uidCounter++).toString(36)}`;
}

/**
 * Pin electrical roles used by the compile-time Two-Net-Class ERC:
 * - SIGNAL_DRIVER: Inverter collector, Switch, Button, Clock, ROM/RAM/Emulated output
 * - SIGNAL_LOAD:   Diode cathode, LED, 7-Seg, Bus Display, ROM/RAM/Emulated input
 * - BASE_DRIVER:   Diode anode
 * - BASE_LOAD:     Inverter base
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
 * Built-in primitives on the ultra-dense 8px power-of-2 grid (1 unit = 8px at 100% zoom).
 * Standard DTL gates span 8 units (64px) so 5-bit buses pack cleanly at 1-unit (8px) spacing.
 */
export const PRIMITIVES = {
    DIODE: {
        id: 'DIODE',
        group: 'logic',
        name: 'Diode (DTL)',
        short: 'D',
        shortcut: '1',
        dtlNodeType: DtlNodeType.DIODE,
        pins: [
            { name: 'in', dx: -4, dy: 0, role: PinRole.SIGNAL_LOAD },
            { name: 'out', dx: 4, dy: 0, role: PinRole.BASE_DRIVER },
        ],
        gridBounds: { minX: -4, minY: -2, maxX: 4, maxY: 2 },
        hitBox: { minX: -4.4, minY: -2.0, maxX: 4.4, maxY: 2.0 },
    },

    INVERTER: {
        id: 'INVERTER',
        group: 'logic',
        name: 'Inverter (DTL)',
        short: 'INV',
        shortcut: '2',
        dtlNodeType: DtlNodeType.INVERTER,
        pins: [
            { name: 'in', dx: -4, dy: 0, role: PinRole.BASE_LOAD, isPullUp: true },
            { name: 'out', dx: 4, dy: 0, role: PinRole.SIGNAL_DRIVER, isPullUp: true },
        ],
        gridBounds: { minX: -4, minY: -4.4, maxX: 4, maxY: 4.4 },
        hitBox: { minX: -4.4, minY: -4.4, maxX: 4.4, maxY: 4.4 },
    },

    INPUT_SWITCH: {
        id: 'INPUT_SWITCH',
        group: 'io',
        name: 'Input Switch',
        short: 'SW',
        shortcut: '3',
        isExternalDriver: true,
        pins: [
            { name: 'out', dx: 0, dy: 0, role: PinRole.SIGNAL_DRIVER, isPullUp: true },
        ],
        gridBounds: { minX: -8, minY: -2.2, maxX: 0, maxY: 2.2 },
        hitBox: { minX: -8.4, minY: -2.2, maxX: 0.8, maxY: 2.2 },
        defaultProps: () => ({ label: 'IN', closed: false, hotkey: '' }),
    },

    BUTTON: {
        id: 'BUTTON',
        group: 'io',
        name: 'Push Button',
        short: 'BTN',
        shortcut: '4',
        isExternalDriver: true,
        isMomentary: true,
        pins: [
            { name: 'out', dx: 0, dy: 0, role: PinRole.SIGNAL_DRIVER, isPullUp: true },
        ],
        gridBounds: { minX: -8, minY: -2.2, maxX: 0, maxY: 2.2 },
        hitBox: { minX: -8.4, minY: -2.2, maxX: 0.8, maxY: 2.2 },
        defaultProps: () => ({ label: 'RST', activeHigh: true, hotkey: '' }),
    },

    CLOCK: {
        id: 'CLOCK',
        group: 'io',
        name: 'Clock Source',
        short: 'CLK',
        shortcut: '5',
        isExternalDriver: true,
        isClock: true,
        pins: [
            { name: 'out', dx: 0, dy: 0, role: PinRole.SIGNAL_DRIVER, isPullUp: true },
        ],
        gridBounds: { minX: -8, minY: -2.2, maxX: 0, maxY: 2.2 },
        hitBox: { minX: -8.4, minY: -2.2, maxX: 0.8, maxY: 2.2 },
        defaultProps: () => ({ label: 'CLK', closed: false }),
    },

    LED_PROBE: {
        id: 'LED_PROBE',
        group: 'io',
        name: 'LED Probe',
        short: 'LED',
        shortcut: '6',
        visualOnly: true,
        pins: [
            { name: 'in', dx: 0, dy: 0, role: PinRole.SIGNAL_LOAD },
        ],
        gridBounds: { minX: 0, minY: -2.2, maxX: 5.6, maxY: 2.2 },
        hitBox: { minX: -0.8, minY: -2.2, maxX: 6.0, maxY: 2.2 },
        defaultProps: () => ({ label: 'OUT' }),
    },

    SEVEN_SEG: {
        id: 'SEVEN_SEG',
        group: 'io',
        name: '7-Segment Display',
        short: '7SEG',
        shortcut: '7',
        visualOnly: true,
        dynamicLayout: true,
        defaultProps: () => ({ label: '7SEG', pinPitch: 2 }),
    },

    BUS_DISPLAY: {
        id: 'BUS_DISPLAY',
        group: 'io',
        name: 'Bus Display',
        short: 'HEX',
        shortcut: '8',
        visualOnly: true,
        dynamicLayout: true,
        defaultProps: () => ({ label: 'BUS', bits: 5, format: 'hex', pinPitch: 1 }),
    },

    ROM: {
        id: 'ROM',
        group: 'mem',
        name: 'ROM (Live Edit)',
        short: 'ROM',
        shortcut: '9',
        isMemory: true,
        dynamicLayout: true,
        defaultProps: () => {
            // Prefill a small demo pattern on the first 16 words
            const data = new Array(256).fill(0);
            for (let i = 0; i < 16; i++) data[i] = i;
            return { label: 'ROM', addrBits: 8, dataBits: 5, pinPitch: 2, data };
        },
    },

    RAM: {
        id: 'RAM',
        group: 'mem',
        name: 'RAM / RegFile',
        short: 'RAM',
        shortcut: '0',
        isMemory: true,
        dynamicLayout: true,
        defaultProps: () => ({
            label: 'RAM',
            addrBits: 5,
            dataBits: 5,
            pinPitch: 2,
            trigger: 'rising', // 'rising' | 'level'
            data: new Array(32).fill(0),
        }),
    },

    PORT: {
        id: 'PORT',
        group: 'struct',
        name: 'Module Port',
        short: 'PORT',
        shortcut: 'p',
        isPort: true,
        pins: [
            { name: 'pin', dx: 0, dy: 0, role: PinRole.PORT },
        ],
        gridBounds: { minX: 0, minY: 0, maxX: 0, maxY: 0 },
        hitBox: { minX: -1.4, minY: -1.4, maxX: 1.4, maxY: 1.4 },
        defaultProps: () => ({ portId: nextId('port'), label: 'P' }),
    },

    TEXT: {
        id: 'TEXT',
        group: 'struct',
        name: 'Text Note',
        short: 'TXT',
        shortcut: 't',
        visualOnly: true,
        dynamicLayout: true,
        defaultProps: () => ({ text: 'LABEL', fontSize: 16 }),
    },
};

export const PRIMITIVE_LIST = Object.values(PRIMITIVES);

export function isPrimitive(moduleId) {
    return Object.prototype.hasOwnProperty.call(PRIMITIVES, moduleId);
}

/**
 * Computes local pins, gridBounds, hitBox, and visual box dimensions for ANY primitive
 * (both static and dynamic-pin components like SEVEN_SEG, BUS_DISPLAY, ROM, RAM, TEXT).
 */
export function getPrimitiveLayout(comp) {
    const prim = PRIMITIVES[comp.moduleId];
    if (!prim) {
        return {
            pins: [],
            gridBounds: { minX: 0, minY: 0, maxX: 2, maxY: 2 },
            hitBox: { minX: 0, minY: 0, maxX: 2, maxY: 2 },
            width: 2,
            height: 2,
        };
    }

    if (!prim.dynamicLayout) {
        return {
            pins: prim.pins,
            gridBounds: prim.gridBounds,
            hitBox: prim.hitBox,
            width: prim.gridBounds.maxX - prim.gridBounds.minX,
            height: prim.gridBounds.maxY - prim.gridBounds.minY,
        };
    }

    const props = comp.props || {};

    if (comp.moduleId === 'SEVEN_SEG') {
        const pitch = props.pinPitch === 1 ? 1 : 2;
        const names = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
        const pins = names.map((name, i) => ({
            name,
            dx: 0,
            dy: 2 + i * pitch,
            role: PinRole.SIGNAL_LOAD,
        }));
        const width = 12;
        const height = Math.max(12, 4 + 6 * pitch);
        return {
            pins,
            width,
            height,
            gridBounds: { minX: 0, minY: 0, maxX: width, maxY: height },
            hitBox: { minX: -0.6, minY: -0.4, maxX: width + 0.4, maxY: height + 0.4 },
        };
    }

    if (comp.moduleId === 'BUS_DISPLAY') {
        const bits = Math.max(1, Math.min(16, Number(props.bits) || 5));
        const pitch = props.pinPitch === 2 ? 2 : 1;
        const format = props.format || 'hex';
        const pins = [];
        for (let i = 0; i < bits; i++) {
            pins.push({
                name: `B${i}`,
                dx: 0,
                dy: 2 + i * pitch,
                role: PinRole.SIGNAL_LOAD,
            });
        }
        const width = format === 'bin' ? Math.max(14, bits * 2 + 6) : 14;
        const height = Math.max(6, 4 + (bits - 1) * pitch);
        return {
            pins,
            width,
            height,
            gridBounds: { minX: 0, minY: 0, maxX: width, maxY: height },
            hitBox: { minX: -0.6, minY: -0.4, maxX: width + 0.4, maxY: height + 0.4 },
        };
    }

    if (comp.moduleId === 'ROM') {
        const addrBits = Math.max(1, Math.min(10, Number(props.addrBits) || 8));
        const dataBits = Math.max(1, Math.min(16, Number(props.dataBits) || 5));
        const pitch = props.pinPitch === 1 ? 1 : 2;
        const width = 16;
        const pins = [];
        for (let i = 0; i < addrBits; i++) {
            pins.push({
                name: `A${i}`,
                kind: 'addr',
                bit: i,
                dx: 0,
                dy: 2 + i * pitch,
                role: PinRole.SIGNAL_LOAD,
            });
        }
        for (let i = 0; i < dataBits; i++) {
            pins.push({
                name: `D${i}`,
                kind: 'dataOut',
                bit: i,
                dx: width,
                dy: 2 + i * pitch,
                role: PinRole.SIGNAL_DRIVER,
                isPullUp: true,
            });
        }
        const maxSide = Math.max(addrBits, dataBits);
        const height = Math.max(8, 4 + (maxSide - 1) * pitch);
        return {
            pins,
            width,
            height,
            gridBounds: { minX: 0, minY: 0, maxX: width, maxY: height },
            hitBox: { minX: -0.6, minY: -0.4, maxX: width + 0.6, maxY: height + 0.4 },
        };
    }

    if (comp.moduleId === 'RAM') {
        const addrBits = Math.max(1, Math.min(10, Number(props.addrBits) || 5));
        const dataBits = Math.max(1, Math.min(16, Number(props.dataBits) || 5));
        const pitch = props.pinPitch === 1 ? 1 : 2;
        const trigger = props.trigger === 'level' ? 'level' : 'rising';
        const width = 18;
        const pins = [];

        let leftY = 2;
        if (trigger === 'rising') {
            pins.push({ name: 'CLK', kind: 'clk', dx: 0, dy: leftY, role: PinRole.SIGNAL_LOAD });
            leftY += pitch;
        }
        pins.push({ name: 'WE', kind: 'we', dx: 0, dy: leftY, role: PinRole.SIGNAL_LOAD });
        leftY += pitch * 2;

        for (let i = 0; i < addrBits; i++) {
            pins.push({ name: `A${i}`, kind: 'addr', bit: i, dx: 0, dy: leftY, role: PinRole.SIGNAL_LOAD });
            leftY += pitch;
        }
        leftY += pitch;

        for (let i = 0; i < dataBits; i++) {
            pins.push({ name: `DI${i}`, kind: 'dataIn', bit: i, dx: 0, dy: leftY, role: PinRole.SIGNAL_LOAD });
            leftY += pitch;
        }

        let rightY = 2;
        for (let i = 0; i < dataBits; i++) {
            pins.push({
                name: `DO${i}`,
                kind: 'dataOut',
                bit: i,
                dx: width,
                dy: rightY,
                role: PinRole.SIGNAL_DRIVER,
                isPullUp: true,
            });
            rightY += pitch;
        }

        const height = Math.max(10, Math.max(leftY, rightY) + 2 - pitch);
        return {
            pins,
            width,
            height,
            gridBounds: { minX: 0, minY: 0, maxX: width, maxY: height },
            hitBox: { minX: -0.6, minY: -0.4, maxX: width + 0.6, maxY: height + 0.4 },
        };
    }

    if (comp.moduleId === 'TEXT') {
        const text = String(props.text || 'NOTE');
        const fontSize = Math.max(10, Math.min(48, Number(props.fontSize) || 16));
        const width = Math.max(4, Math.ceil((text.length * fontSize * 0.65) / 8));
        const height = Math.max(2, Math.ceil((fontSize * 1.4) / 8));
        return {
            pins: [],
            width,
            height,
            gridBounds: { minX: 0, minY: 0, maxX: width, maxY: height },
            hitBox: { minX: -0.4, minY: -0.4, maxX: width + 0.4, maxY: height + 0.4 },
        };
    }

    return {
        pins: [],
        width: 4,
        height: 4,
        gridBounds: { minX: 0, minY: 0, maxX: 4, maxY: 4 },
        hitBox: { minX: 0, minY: 0, maxX: 4, maxY: 4 },
    };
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
 * Starter project on the 8px power-of-2 grid:
 * - Submodule `NAND2`: 2 diodes + 1 dual-pull-up inverter, ports on multiples of 8
 *   so it scales cleanly across 1x (32x20), 1/2x (16x10), 1/4x (8x5), and 1/8x (4x3).
 * - Root `main`: Switches A (key 'A') & B (key 'B') -> 1x NAND2 -> 1/2x NAND2 inverter.
 */
export function createStarterProject() {
    const nandMod = {
        id: 'mod_nand2',
        name: 'NAND2',
        defaultScaleShift: 0,
        emulatorId: 'DTL_NAND2',
        wires: [
            { id: 'nw1', x1: 0, y1: 8, x2: 4, y2: 8 },
            { id: 'nw2', x1: 0, y1: 16, x2: 4, y2: 16 },
            { id: 'nw3', x1: 12, y1: 8, x2: 16, y2: 8 },
            { id: 'nw4', x1: 12, y1: 16, x2: 16, y2: 16 },
            { id: 'nw5', x1: 16, y1: 16, x2: 16, y2: 8 },
            { id: 'nw6', x1: 16, y1: 8, x2: 20, y2: 8 },
            { id: 'nw7', x1: 28, y1: 8, x2: 32, y2: 8 },
        ],
        components: [
            { id: 'nc_pa', moduleId: 'PORT', x: 0, y: 8, rotation: 0, props: { portId: 'p_a', label: 'A' } },
            { id: 'nc_pb', moduleId: 'PORT', x: 0, y: 16, rotation: 0, props: { portId: 'p_b', label: 'B' } },
            { id: 'nc_d1', moduleId: 'DIODE', x: 8, y: 8, rotation: 0, props: {} },
            { id: 'nc_d2', moduleId: 'DIODE', x: 8, y: 16, rotation: 0, props: {} },
            { id: 'nc_q1', moduleId: 'INVERTER', x: 24, y: 8, rotation: 0, props: {} },
            { id: 'nc_pq', moduleId: 'PORT', x: 32, y: 8, rotation: 0, props: { portId: 'p_q', label: 'Q' } },
        ],
    };

    const mainMod = {
        id: 'main',
        name: 'main',
        defaultScaleShift: 0,
        emulatorId: '',
        wires: [
            { id: 'mw1', x1: 8, y1: 16, x2: 16, y2: 16 },
            { id: 'mw2', x1: 8, y1: 24, x2: 16, y2: 24 },
            { id: 'mw3', x1: 48, y1: 16, x2: 56, y2: 16 },
            { id: 'mw4', x1: 56, y1: 16, x2: 56, y2: 8 },
            { id: 'mw5', x1: 56, y1: 8, x2: 64, y2: 8 },
            { id: 'mw6', x1: 56, y1: 16, x2: 64, y2: 16 },
            { id: 'mw7', x1: 56, y1: 16, x2: 56, y2: 20 },
            { id: 'mw8', x1: 56, y1: 20, x2: 64, y2: 20 },
            { id: 'mw9', x1: 80, y1: 16, x2: 88, y2: 16 },
        ],
        components: [
            { id: 'mc_swA', moduleId: 'INPUT_SWITCH', x: 8, y: 16, rotation: 0, props: { label: 'A', closed: false, hotkey: 'a' } },
            { id: 'mc_swB', moduleId: 'INPUT_SWITCH', x: 8, y: 24, rotation: 0, props: { label: 'B', closed: false, hotkey: 'b' } },
            {
                id: 'mc_n1',
                moduleId: 'mod_nand2',
                x: 16,
                y: 8,
                rotation: 0,
                scaleShift: 0,
                useEmulation: false,
                xrayMode: 'inherit',
                labelMode: 'inherit',
                props: { label: 'U1' },
            },
            { id: 'mc_led1', moduleId: 'LED_PROBE', x: 64, y: 8, rotation: 0, props: { label: 'NAND' } },
            {
                id: 'mc_n2',
                moduleId: 'mod_nand2',
                x: 64,
                y: 12,
                rotation: 0,
                scaleShift: 1,
                useEmulation: false,
                xrayMode: 'inherit',
                labelMode: 'inherit',
                props: { label: 'U2' },
            },
            { id: 'mc_led2', moduleId: 'LED_PROBE', x: 88, y: 16, rotation: 0, props: { label: 'AND' } },
        ],
    };

    return {
        version: 6,
        rootModuleId: 'main',
        modules: {
            main: mainMod,
            mod_nand2: nandMod,
        },
    };
}
