import { DtlNodeType } from './dtlEngine.js';
import { hexDigitsForBits, decDigitsForBits, clampDataBits } from './memoryFormat.js';

let _uidCounter = 1;
export function nextId(prefix = 'id') {
    return `${prefix}_${Date.now().toString(36)}_${(_uidCounter++).toString(36)}`;
}

export const PinRole = Object.freeze({
    SIGNAL_DRIVER: 'signal_driver',
    SIGNAL_LOAD: 'signal_load',
    BASE_DRIVER: 'base_driver',
    BASE_LOAD: 'base_load',
    PORT: 'port',
});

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
        dynamicLayout: true,
        defaultProps: () => ({ label: 'IN', closed: false, hotkey: '', lead: 1 }),
    },

    BUTTON: {
        id: 'BUTTON',
        group: 'io',
        name: 'Push Button',
        short: 'BTN',
        shortcut: '4',
        isExternalDriver: true,
        isMomentary: true,
        dynamicLayout: true,
        defaultProps: () => ({ label: 'RST', activeHigh: true, hotkey: '', lead: 1 }),
    },

    CLOCK: {
        id: 'CLOCK',
        group: 'io',
        name: 'Clock Source',
        short: 'CLK',
        shortcut: '5',
        isExternalDriver: true,
        isClock: true,
        dynamicLayout: true,
        defaultProps: () => ({ label: 'CLK', closed: false, lead: 1 }),
    },

    LED_PROBE: {
        id: 'LED_PROBE',
        group: 'io',
        name: 'LED Probe',
        short: 'LED',
        shortcut: '6',
        visualOnly: true,
        dynamicLayout: true,
        defaultProps: () => ({ label: 'OUT', lead: 1, size: 'md' }),
    },

    SEVEN_SEG: {
        id: 'SEVEN_SEG',
        group: 'io',
        name: '7-Segment Display',
        short: '7SEG',
        shortcut: '7',
        visualOnly: true,
        dynamicLayout: true,
        defaultProps: () => ({
            label: '7SEG',
            pinPitch: 2,
            pinSide: 'left',
            customWidth: 0,
            customHeight: 0,
        }),
    },

    BUS_DISPLAY: {
        id: 'BUS_DISPLAY',
        group: 'io',
        name: 'Bus Display',
        short: 'HEX',
        shortcut: '8',
        visualOnly: true,
        dynamicLayout: true,
        defaultProps: () => ({
            label: 'BUS',
            bits: 5,
            format: 'hex',
            pinPitch: 1,
            pinSide: 'left',
            customWidth: 0,
            customHeight: 0,
        }),
    },

    ROM: {
        id: 'ROM',
        group: 'mem',
        name: 'ROM',
        short: 'ROM',
        shortcut: '9',
        isMemory: true,
        dynamicLayout: true,
        defaultProps: () => {
            const data = new Array(256).fill('00');
            for (let i = 0; i < 16; i++) data[i] = i.toString(16).toUpperCase().padStart(2, '0');
            return {
                label: 'ROM',
                addrBits: 8,
                dataBits: 5,
                pinPitch: 2,
                customWidth: 0,
                customHeight: 0,
                data,
            };
        },
    },

    RAM: {
        id: 'RAM',
        group: 'mem',
        name: 'RAM',
        short: 'RAM',
        shortcut: '0',
        isMemory: true,
        dynamicLayout: true,
        defaultProps: () => ({
            label: 'RAM',
            addrBits: 5,
            dataBits: 5,
            pinPitch: 2,
            customWidth: 0,
            customHeight: 0,
            trigger: 'rising',
            data: new Array(32).fill('00'),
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

export function normalizePitch(p, fallback = 2) {
    const n = Math.round(Number(p));
    if (!Number.isFinite(n) || n < 1) return fallback;
    return Math.max(1, Math.min(8, n));
}

function distributePinsOnSide(count, side, width, height, pitch, names, extraFn = null) {
    const span = Math.max(0, (count - 1) * pitch);
    const isVert = side === 'left' || side === 'right';
    const totalAxis = isVert ? height : width;
    const start = Math.max(1, Math.floor((totalAxis - span) / 2));
    const pins = [];

    for (let i = 0; i < count; i++) {
        const pos = start + i * pitch;
        const dx = side === 'left' ? 0 : side === 'right' ? width : pos;
        const dy = side === 'top' ? 0 : side === 'bottom' ? height : pos;
        const base = {
            name: names[i],
            dx,
            dy,
            side,
            role: PinRole.SIGNAL_LOAD,
        };
        pins.push(extraFn ? { ...base, ...extraFn(i) } : base);
    }
    return pins;
}

/**
 * Computes local pins, gridBounds, hitBox, and box dimensions for any primitive.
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

    if (comp.moduleId === 'INPUT_SWITCH' || comp.moduleId === 'BUTTON' || comp.moduleId === 'CLOCK') {
        const lead = Math.max(0, Math.min(4, props.lead ?? 1));
        const boxW = 6;
        const minX = -(lead + boxW);
        return {
            pins: [{ name: 'out', dx: 0, dy: 0, role: PinRole.SIGNAL_DRIVER, isPullUp: true }],
            lead,
            boxW,
            width: lead + boxW,
            height: 4,
            gridBounds: { minX, minY: -2, maxX: 0, maxY: 2 },
            hitBox: { minX: minX - 0.4, minY: -2.1, maxX: 0.6, maxY: 2.1 },
        };
    }

    if (comp.moduleId === 'LED_PROBE') {
        const lead = Math.max(0, Math.min(4, props.lead ?? 1));
        const sizeKey = props.size || 'md';
        const radiusUnits = sizeKey === 'sm' ? 1.0 : sizeKey === 'lg' ? 2.0 : 1.45;
        const centerX = lead === 0 ? 0 : lead + radiusUnits;
        const minX = lead === 0 ? -radiusUnits : 0;
        const maxX = centerX + radiusUnits;
        return {
            pins: [{ name: 'in', dx: 0, dy: 0, role: PinRole.SIGNAL_LOAD }],
            lead,
            radiusUnits,
            centerX,
            width: maxX - minX,
            height: radiusUnits * 2,
            gridBounds: { minX, minY: -radiusUnits, maxX, maxY: radiusUnits },
            hitBox: {
                minX: minX - 0.5,
                minY: -radiusUnits - 0.5,
                maxX: maxX + 0.5,
                maxY: radiusUnits + 0.5,
            },
        };
    }

    if (comp.moduleId === 'SEVEN_SEG') {
        const pitch = normalizePitch(props.pinPitch, 2);
        const side = ['left', 'right', 'top', 'bottom'].includes(props.pinSide) ? props.pinSide : 'left';
        const isVert = side === 'left' || side === 'right';
        const pinSpan = 6 * pitch + 2;

        const minW = isVert ? 10 : Math.max(10, pinSpan);
        const minH = isVert ? Math.max(14, pinSpan) : 14;
        const defW = isVert ? 12 : Math.max(12, pinSpan);
        const defH = isVert ? Math.max(16, pinSpan) : 16;

        const width = Math.max(minW, Number(props.customWidth) || defW);
        const height = Math.max(minH, Number(props.customHeight) || defH);

        const pins = distributePinsOnSide(7, side, width, height, pitch, ['a', 'b', 'c', 'd', 'e', 'f', 'g']);
        return {
            pins,
            side,
            pinPitch: pitch,
            width,
            height,
            minW,
            minH,
            gridBounds: { minX: 0, minY: 0, maxX: width, maxY: height },
            hitBox: { minX: -0.6, minY: -0.6, maxX: width + 0.6, maxY: height + 0.6 },
        };
    }

    if (comp.moduleId === 'BUS_DISPLAY') {
        const bits = Math.max(1, Math.min(16, Number(props.bits) || 5));
        const pitch = normalizePitch(props.pinPitch, 1);
        const format = props.format || 'hex';
        const side = ['left', 'right', 'top', 'bottom'].includes(props.pinSide) ? props.pinSide : 'left';
        const isVert = side === 'left' || side === 'right';

        const chars = format === 'bin'
            ? bits
            : format === 'dec'
                ? decDigitsForBits(bits)
                : hexDigitsForBits(bits);
        const textUnitsW = Math.max(4, Math.ceil(chars * 1.45) + 2);
        const pinSpan = (bits - 1) * pitch + 2;

        const minW = isVert ? textUnitsW : Math.max(textUnitsW, pinSpan);
        const minH = isVert ? Math.max(4, pinSpan) : 4;

        const width = Math.max(minW, Number(props.customWidth) || minW);
        const height = Math.max(minH, Number(props.customHeight) || minH);

        const names = Array.from({ length: bits }, (_, i) => `B${i}`);
        const pins = distributePinsOnSide(bits, side, width, height, pitch, names);
        return {
            pins,
            side,
            pinPitch: pitch,
            width,
            height,
            minW,
            minH,
            gridBounds: { minX: 0, minY: 0, maxX: width, maxY: height },
            hitBox: { minX: -0.6, minY: -0.6, maxX: width + 0.6, maxY: height + 0.6 },
        };
    }

    // ROM: Address (A) strictly on Left, Outputs (D) strictly on Right
    if (comp.moduleId === 'ROM') {
        const addrBits = Math.max(1, Math.min(10, Number(props.addrBits) || 8));
        const dataBits = clampDataBits(props.dataBits ?? 5);
        const pitch = normalizePitch(props.pinPitch, 2);

        const maxSide = Math.max(addrBits, dataBits);
        const pinSpan = (maxSide - 1) * pitch + 4;
        const minW = 14;
        const minH = Math.max(8, pinSpan);
        const defW = 16;
        const defH = Math.max(10, pinSpan);

        const width = Math.max(minW, Number(props.customWidth) || defW);
        const height = Math.max(minH, Number(props.customHeight) || defH);

        const addrPins = distributePinsOnSide(
            addrBits,
            'left',
            width,
            height,
            pitch,
            Array.from({ length: addrBits }, (_, i) => `A${i}`),
            (i) => ({ kind: 'addr', bit: i, role: PinRole.SIGNAL_LOAD })
        );
        const dataPins = distributePinsOnSide(
            dataBits,
            'right',
            width,
            height,
            pitch,
            Array.from({ length: dataBits }, (_, i) => `D${i}`),
            (i) => ({ kind: 'dataOut', bit: i, role: PinRole.SIGNAL_DRIVER, isPullUp: true })
        );

        return {
            pins: [...addrPins, ...dataPins],
            pinPitch: pitch,
            width,
            height,
            minW,
            minH,
            gridBounds: { minX: 0, minY: 0, maxX: width, maxY: height },
            hitBox: { minX: -0.6, minY: -0.6, maxX: width + 0.6, maxY: height + 0.6 },
        };
    }

    // RAM: Outputs (DO) strictly on Right; Left has 3 separated groups:
    //      [CLK, WE] -- gap -- [A0..An] -- gap -- [DI0..Dm]
    if (comp.moduleId === 'RAM') {
        const addrBits = Math.max(1, Math.min(10, Number(props.addrBits) || 5));
        const dataBits = clampDataBits(props.dataBits ?? 5);
        const pitch = normalizePitch(props.pinPitch, 2);
        const trigger = props.trigger === 'level' ? 'level' : 'rising';

        const ctrlGroup = [];
        if (trigger === 'rising') ctrlGroup.push({ name: 'CLK', kind: 'clk' });
        ctrlGroup.push({ name: 'WE', kind: 'we' });

        const addrGroup = Array.from({ length: addrBits }, (_, i) => ({
            name: `A${i}`,
            kind: 'addr',
            bit: i,
        }));
        const dataInGroup = Array.from({ length: dataBits }, (_, i) => ({
            name: `DI${i}`,
            kind: 'dataIn',
            bit: i,
        }));

        const groups = [ctrlGroup, addrGroup, dataInGroup];
        const groupGap = Math.max(2, pitch); // Extra empty grid units separating groups

        // Measure total left-side vertical span
        let leftSpan = 0;
        for (let g = 0; g < groups.length; g++) {
            const cnt = groups[g].length;
            leftSpan += Math.max(0, (cnt - 1) * pitch);
            if (g < groups.length - 1) {
                leftSpan += pitch + groupGap;
            }
        }

        const rightSpan = Math.max(0, (dataBits - 1) * pitch);
        const minW = 16;
        const minH = Math.max(12, Math.max(leftSpan, rightSpan) + 4);
        const defW = 18;
        const defH = minH;

        const width = Math.max(minW, Number(props.customWidth) || defW);
        const height = Math.max(minH, Number(props.customHeight) || defH);

        // Place left-side groups centered vertically with subtle divider Y positions
        const leftStart = Math.max(2, Math.floor((height - leftSpan) / 2));
        let y = leftStart;
        const inPins = [];
        const dividers = [];

        for (let g = 0; g < groups.length; g++) {
            const grp = groups[g];
            for (let i = 0; i < grp.length; i++) {
                inPins.push({
                    ...grp[i],
                    dx: 0,
                    dy: y,
                    side: 'left',
                    role: PinRole.SIGNAL_LOAD,
                });
                if (i < grp.length - 1) y += pitch;
            }
            if (g < groups.length - 1) {
                const nextY = y + pitch + groupGap;
                dividers.push((y + nextY) / 2);
                y = nextY;
            }
        }

        const outPins = distributePinsOnSide(
            dataBits,
            'right',
            width,
            height,
            pitch,
            Array.from({ length: dataBits }, (_, i) => `DO${i}`),
            (i) => ({ kind: 'dataOut', bit: i, role: PinRole.SIGNAL_DRIVER, isPullUp: true })
        );

        return {
            pins: [...inPins, ...outPins],
            dividers,
            pinPitch: pitch,
            width,
            height,
            minW,
            minH,
            gridBounds: { minX: 0, minY: 0, maxX: width, maxY: height },
            hitBox: { minX: -0.6, minY: -0.6, maxX: width + 0.6, maxY: height + 0.6 },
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

export function createBlankProject() {
    return {
        version: 8,
        rootModuleId: 'main',
        modules: {
            main: {
                id: 'main',
                name: 'main',
                defaultScaleShift: 0,
                emulatorId: '',
                wires: [],
                components: [],
            },
        },
    };
}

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
            { id: 'mc_swA', moduleId: 'INPUT_SWITCH', x: 8, y: 16, rotation: 0, props: { label: 'A', closed: false, hotkey: 'a', lead: 1 } },
            { id: 'mc_swB', moduleId: 'INPUT_SWITCH', x: 8, y: 24, rotation: 0, props: { label: 'B', closed: false, hotkey: 'b', lead: 1 } },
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
            { id: 'mc_led1', moduleId: 'LED_PROBE', x: 64, y: 8, rotation: 0, props: { label: 'NAND', lead: 1, size: 'md' } },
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
            { id: 'mc_led2', moduleId: 'LED_PROBE', x: 88, y: 16, rotation: 0, props: { label: 'AND', lead: 1, size: 'md' } },
        ],
    };

    return {
        version: 8,
        rootModuleId: 'main',
        modules: {
            main: mainMod,
            mod_nand2: nandMod,
        },
    };
}
