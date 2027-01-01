import { NodeType } from './engine.js';
import { hexDigitsForBits, decDigitsForBits, clampDataBits } from './memory-format.js';

let _uidCounter = 1;
export function nextId(prefix = 'id') {
    return `${prefix}_${Date.now().toString(36)}_${(_uidCounter++).toString(36)}`;
}

/**
 * Pin electrical roles used by the compile-time Two-Net-Class ERC:
 * - SIGNAL_DRIVER: Powered logic output (Inverter out, Switch, Button, Clock, ROM/RAM/Emulated out)
 * - SIGNAL_LOAD:   Logic input (Diode cathode, LED, 7-Seg, Bus Display, ROM/RAM/Emulated in)
 * - BASE_DRIVER:   Diode anode
 * - BASE_LOAD:     Powered Inverter base
 * - PORT:          Module boundary port (must remain on a clean Signal net)
 */
export const DISPLAY_COLORS = Object.freeze({
    green: { id: 'green', label: 'Green', on: '#22c55e', border: '#86efac', glow: 'rgba(34, 197, 94, 0.28)', text: '#4ade80' },
    red:   { id: 'red',   label: 'Red',   on: '#ef4444', border: '#fca5a5', glow: 'rgba(239, 68, 68, 0.28)', text: '#f87171' },
    amber: { id: 'amber', label: 'Amber', on: '#f59e0b', border: '#fde68a', glow: 'rgba(245, 158, 11, 0.28)', text: '#fbbf24' },
    cyan:  { id: 'cyan',  label: 'Cyan',  on: '#06b6d4', border: '#a5f3fc', glow: 'rgba(6, 182, 212, 0.28)', text: '#22d3ee' },
    blue:  { id: 'blue',  label: 'Blue',  on: '#3b82f6', border: '#93c5fd', glow: 'rgba(59, 130, 246, 0.30)', text: '#60a5fa' },
    white: { id: 'white', label: 'White', on: '#f8fafc', border: '#e2e8f0', glow: 'rgba(248, 250, 252, 0.24)', text: '#f8fafc' },
});

export const DISPLAY_COLOR_LIST = Object.values(DISPLAY_COLORS);

export function getDisplayColor(colorId) {
    return DISPLAY_COLORS[colorId] || DISPLAY_COLORS.green;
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
        nodeType: NodeType.DIODE,
        dynamicLayout: true,
        defaultProps: () => ({ scale: 1, customWidth: 0, customHeight: 0 }),
    },

    INVERTER: {
        id: 'INVERTER',
        group: 'logic',
        name: 'Inverter (DTL)',
        short: 'INV',
        shortcut: '2',
        nodeType: NodeType.INVERTER,
        dynamicLayout: true,
        defaultProps: () => ({ scale: 1, customWidth: 0, customHeight: 0 }),
    },

    INPUT_SWITCH: {
        id: 'INPUT_SWITCH',
        group: 'inputs',
        name: 'Input Switch',
        short: 'SW',
        shortcut: '3',
        isExternalDriver: true,
        dynamicLayout: true,
        defaultProps: () => ({ label: 'IN', closed: false, hotkey: '', lead: 1, customWidth: 0, customHeight: 0 }),
    },

    BUTTON: {
        id: 'BUTTON',
        group: 'inputs',
        name: 'Push Button',
        short: 'BTN',
        shortcut: '4',
        isExternalDriver: true,
        isMomentary: true,
        dynamicLayout: true,
        defaultProps: () => ({ label: 'RST', activeHigh: true, hotkey: '', lead: 1, customWidth: 0, customHeight: 0 }),
    },

    CLOCK: {
        id: 'CLOCK',
        group: 'inputs',
        name: 'Clock Source',
        short: 'CLK',
        shortcut: '5',
        isExternalDriver: true,
        isClock: true,
        dynamicLayout: true,
        defaultProps: () => ({ label: '', closed: false, lead: 1, customWidth: 0, customHeight: 0 }),
    },

    LED_PROBE: {
        id: 'LED_PROBE',
        group: 'outputs',
        name: 'LED Probe',
        short: 'LED',
        shortcut: '6',
        dynamicLayout: true,
        defaultProps: () => ({ label: 'OUT', lead: 1, radius: 1.5, color: 'green' }),
    },

    SEVEN_SEG: {
        id: 'SEVEN_SEG',
        group: 'outputs',
        name: '7-Segment Display',
        short: '7SEG',
        shortcut: '7',
        dynamicLayout: true,
        defaultProps: () => ({
            label: '7SEG',
            pinPitch: 2,
            pinSide: 'left',
            color: 'green',
            customWidth: 0,
            customHeight: 0,
        }),
    },

    BUS_DISPLAY: {
        id: 'BUS_DISPLAY',
        group: 'outputs',
        name: 'Bus Display',
        short: 'HEX',
        shortcut: '8',
        dynamicLayout: true,
        defaultProps: () => ({
            label: 'BUS',
            bits: 5,
            format: 'hex',
            pinPitch: 1,
            pinSide: 'left',
            color: 'green',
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
        group: 'schematic',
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
        group: 'schematic',
        name: 'Text Note',
        short: 'TXT',
        shortcut: 't',
        dynamicLayout: true,
        defaultProps: () => ({ text: 'LABEL', textSize: 2 }),
    },
};

export const PRIMITIVE_LIST = Object.values(PRIMITIVES);

export function isPrimitive(moduleId) {
    return Object.prototype.hasOwnProperty.call(PRIMITIVES, moduleId);
}

function normalizePitch(p, fallback = 2) {
    const n = Math.round(Number(p));
    if (!Number.isFinite(n) || n < 1) return fallback;
    return Math.max(1, Math.min(32, n));
}

export const MIN_PRIM_SCALE = 0.25;
export const MAX_PRIM_SCALE = 64;

export function normalizePrimScale(raw) {
    const n = Number(raw);
    if (!Number.isFinite(n) || n <= 0) return 1;
    const exp = Math.round(Math.log2(n));
    const clampedExp = Math.max(-2, Math.min(6, exp));
    return Math.pow(2, clampedExp);
}

function formatPinName(prefix, index, totalCount) {
    const digits = totalCount > 10 ? 2 : 1;
    return `${prefix}${String(index).padStart(digits, '0')}`;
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

const FALLBACK_PRIMITIVE_LAYOUT = Object.freeze({
    pins: Object.freeze([]),
    gridBounds: Object.freeze({ minX: 0, minY: 0, maxX: 2, maxY: 2 }),
    hitBox: Object.freeze({ minX: 0, minY: 0, maxX: 2, maxY: 2 }),
    width: 2,
    height: 2,
});

const STATIC_PRIMITIVE_LAYOUTS = new Map();
for (const prim of PRIMITIVE_LIST) {
    if (!prim.dynamicLayout) {
        STATIC_PRIMITIVE_LAYOUTS.set(prim.id, Object.freeze({
            pins: prim.pins,
            gridBounds: prim.gridBounds,
            hitBox: prim.hitBox,
            width: prim.gridBounds.maxX - prim.gridBounds.minX,
            height: prim.gridBounds.maxY - prim.gridBounds.minY,
        }));
    }
}

const DIODE_SCALED_LAYOUTS = new Map();
const INVERTER_SCALED_LAYOUTS = new Map();

export function getPrimitiveLayout(comp) {
    const prim = PRIMITIVES[comp.moduleId];
    if (!prim) return FALLBACK_PRIMITIVE_LAYOUT;

    if (!prim.dynamicLayout) {
        return STATIC_PRIMITIVE_LAYOUTS.get(prim.id) || FALLBACK_PRIMITIVE_LAYOUT;
    }

    const props = comp.props || {};

    if (comp.moduleId === 'DIODE') {
        const scale = normalizePrimScale(props.scale);
        const hasCustomW = Number(props.customWidth) > 0;
        const hasCustomH = Number(props.customHeight) > 0;
        if (!hasCustomW && !hasCustomH) {
            const cached = DIODE_SCALED_LAYOUTS.get(scale);
            if (cached) return cached;
        }
        const rawW = hasCustomW ? Number(props.customWidth) : Math.max(2, Math.round(8 * scale));
        const width = Math.max(2, Math.min(512, Math.round(rawW / 2) * 2));
        const halfX = width / 2;
        const height = hasCustomH
            ? Math.max(1, Math.min(512, Math.round(Number(props.customHeight))))
            : Math.max(1, Math.min(512, Math.round(4 * scale)));
        const halfY = hasCustomH ? height / 2 : Math.max(0.5, Math.min(256, 2 * scale));
        const layout = {
            pins: [
                { name: 'in', dx: -halfX, dy: 0, role: PinRole.SIGNAL_LOAD },
                { name: 'out', dx: halfX, dy: 0, role: PinRole.BASE_DRIVER },
            ],
            scale,
            isCustomBox: hasCustomW || hasCustomH,
            width,
            height,
            halfX,
            halfY,
            minW: 2,
            minH: 1,
            gridBounds: { minX: -halfX, minY: -halfY, maxX: halfX, maxY: halfY },
            hitBox: { minX: -halfX - 0.4, minY: -halfY - 0.2, maxX: halfX + 0.4, maxY: halfY + 0.2 },
        };
        if (!hasCustomW && !hasCustomH) DIODE_SCALED_LAYOUTS.set(scale, layout);
        return layout;
    }

    if (comp.moduleId === 'INVERTER') {
        const scale = normalizePrimScale(props.scale);
        const hasCustomW = Number(props.customWidth) > 0;
        const hasCustomH = Number(props.customHeight) > 0;
        if (!hasCustomW && !hasCustomH) {
            const cached = INVERTER_SCALED_LAYOUTS.get(scale);
            if (cached) return cached;
        }
        const rawW = hasCustomW ? Number(props.customWidth) : Math.max(2, Math.round(8 * scale));
        const width = Math.max(2, Math.min(512, Math.round(rawW / 2) * 2));
        const halfX = width / 2;
        // Preserve exact 4.4 * scale default vertical bounds so Standard ICs & starter demo stay bit-identical
        const halfY = hasCustomH
            ? Math.max(1, Math.min(256, Number(props.customHeight) / 2))
            : Math.min(256, 4.4 * scale);
        const height = hasCustomH
            ? Math.max(2, Math.min(512, Math.round(Number(props.customHeight))))
            : Math.max(2, Math.min(512, Math.round(halfY * 2)));
        const layout = {
            pins: [
                { name: 'in', dx: -halfX, dy: 0, role: PinRole.BASE_LOAD },
                { name: 'out', dx: halfX, dy: 0, role: PinRole.SIGNAL_DRIVER },
            ],
            scale,
            isCustomBox: hasCustomW || hasCustomH,
            width,
            height,
            halfX,
            halfY,
            minW: 2,
            minH: 2,
            gridBounds: { minX: -halfX, minY: -halfY, maxX: halfX, maxY: halfY },
            hitBox: { minX: -halfX - 0.4, minY: -halfY - 0.2, maxX: halfX + 0.4, maxY: halfY + 0.2 },
        };
        if (!hasCustomW && !hasCustomH) INVERTER_SCALED_LAYOUTS.set(scale, layout);
        return layout;
    }

    if (comp.moduleId === 'INPUT_SWITCH' || comp.moduleId === 'BUTTON' || comp.moduleId === 'CLOCK') {
        const lead = Math.max(0, Math.min(64, props.lead ?? 1));
        const minW = 2;
        const minH = 2;
        const boxW = Math.max(minW, Number(props.customWidth) || 5);
        const boxH = Math.max(minH, Number(props.customHeight) || 3);
        const halfH = boxH / 2;
        const minX = -(lead + boxW);
        return {
            pins: [{ name: 'out', dx: 0, dy: 0, role: PinRole.SIGNAL_DRIVER }],
            lead,
            boxW,
            boxH,
            width: boxW,
            height: boxH,
            minW,
            minH,
            gridBounds: { minX, minY: -halfH, maxX: 0, maxY: halfH },
            hitBox: { minX: minX - 0.4, minY: -halfH - 0.3, maxX: 0.6, maxY: halfH + 0.3 },
        };
    }

    if (comp.moduleId === 'LED_PROBE') {
        const lead = Math.max(0, Math.min(64, props.lead ?? 1));
        const rawRadius = Number(props.radius);
        const radiusUnits = Number.isFinite(rawRadius)
            ? Math.max(0.5, Math.min(64, rawRadius))
            : 1.5;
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

        const names = Array.from({ length: bits }, (_, i) => formatPinName('B', i, bits));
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

    // ROM: Address (A) strictly on Left, Data Output (Q) strictly on Right, zero-padded when >10 pins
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
            Array.from({ length: addrBits }, (_, i) => formatPinName('A', i, addrBits)),
            () => ({ kind: 'addr', role: PinRole.SIGNAL_LOAD })
        );
        const dataPins = distributePinsOnSide(
            dataBits,
            'right',
            width,
            height,
            pitch,
            Array.from({ length: dataBits }, (_, i) => formatPinName('Q', i, dataBits)),
            () => ({ kind: 'dataOut', role: PinRole.SIGNAL_DRIVER })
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

    // RAM: Left has [CLK, WE] -- divider -- [A] -- divider -- [D];
    //      Right has [Q] horizontally aligned row-for-row with [D]!
    if (comp.moduleId === 'RAM') {
        const addrBits = Math.max(1, Math.min(10, Number(props.addrBits) || 5));
        const dataBits = clampDataBits(props.dataBits ?? 5);
        const pitch = normalizePitch(props.pinPitch, 2);
        const trigger = props.trigger === 'level' ? 'level' : 'rising';

        const ctrlGroup = [];
        if (trigger === 'rising') ctrlGroup.push({ name: 'CLK', kind: 'clk' });
        ctrlGroup.push({ name: 'WE', kind: 'we' });

        const addrGroup = Array.from({ length: addrBits }, (_, i) => ({
            name: formatPinName('A', i, addrBits),
            kind: 'addr',
        }));
        const dataInGroup = Array.from({ length: dataBits }, (_, i) => ({
            name: formatPinName('D', i, dataBits),
            kind: 'dataIn',
        }));

        const groups = [ctrlGroup, addrGroup, dataInGroup];
        // Clean 1-pin empty gap between groups (step = 2 * pitch from last pin of group to first pin of next)
        const groupGap = pitch;

        let leftSpan = 0;
        for (let g = 0; g < groups.length; g++) {
            const cnt = groups[g].length;
            leftSpan += Math.max(0, (cnt - 1) * pitch);
            if (g < groups.length - 1) {
                leftSpan += pitch + groupGap;
            }
        }

        const minW = 16;
        const minH = Math.max(12, leftSpan + 4);
        const defW = 18;
        const defH = minH;

        const width = Math.max(minW, Number(props.customWidth) || defW);
        const height = Math.max(minH, Number(props.customHeight) || defH);

        const leftStart = Math.max(2, Math.floor((height - leftSpan) / 2));
        let y = leftStart;
        const inPins = [];
        const dataInYs = [];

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
                if (g === 2) dataInYs.push(y);
                if (i < grp.length - 1) y += pitch;
            }
            if (g < groups.length - 1) {
                y += pitch + groupGap;
            }
        }

        // Align every Q output pin on the Right to the EXACT same row (dy) as its matching D input pin!
        const outPins = dataInYs.map((dy, i) => ({
            name: formatPinName('Q', i, dataBits),
            kind: 'dataOut',
            dx: width,
            dy,
            side: 'right',
            role: PinRole.SIGNAL_DRIVER,
        }));

        return {
            pins: [...inPins, ...outPins],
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
        const textSize = Math.max(0.5, Math.min(64, Number(props.textSize) || 2));
        const width = Math.max(2, Math.ceil(text.length * textSize * 0.65));
        const height = Math.max(1, Math.ceil(textSize * 1.4));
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
        version: 10,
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

/**
 * Starter demo showcasing compact Logic Gate `Nand2` at 1x and 1/2x (IEEE symbol & Gate X-Ray ready).
 */
export function createStarterProject() {
    const mainMod = {
        id: 'main',
        name: 'main',
        defaultScaleShift: 0,
        emulatorId: '',
        wires: [
            { id: 'mw1', x1: 8, y1: 12, x2: 16, y2: 12 },
            { id: 'mw2', x1: 8, y1: 20, x2: 16, y2: 20 },
            { id: 'mw3', x1: 32, y1: 16, x2: 38, y2: 16 },
            { id: 'mw4', x1: 38, y1: 16, x2: 38, y2: 8 },
            { id: 'mw5', x1: 38, y1: 8, x2: 44, y2: 8 },
            { id: 'mw6', x1: 38, y1: 16, x2: 44, y2: 16 },
            { id: 'mw7', x1: 38, y1: 16, x2: 38, y2: 20 },
            { id: 'mw8', x1: 38, y1: 20, x2: 44, y2: 20 },
            { id: 'mw9', x1: 52, y1: 18, x2: 58, y2: 18 },
        ],
        components: [
            { id: 'mc_swA', moduleId: 'INPUT_SWITCH', x: 8, y: 12, rotation: 0, props: { label: 'A', closed: false, hotkey: 'a', lead: 1 } },
            { id: 'mc_swB', moduleId: 'INPUT_SWITCH', x: 8, y: 20, rotation: 0, props: { label: 'B', closed: false, hotkey: 'b', lead: 1 } },
            {
                id: 'mc_n1',
                moduleId: 'std_nand2',
                x: 16,
                y: 8,
                rotation: 0,
                scaleShift: 0,
                useEmulation: false,
                xrayMode: 'inherit',
                labelMode: 'inherit',
                props: { label: 'U1' },
            },
            { id: 'mc_led1', moduleId: 'LED_PROBE', x: 44, y: 8, rotation: 0, props: { label: 'NAND', lead: 1, radius: 1.5 } },
            {
                id: 'mc_n2',
                moduleId: 'std_nand2',
                x: 44,
                y: 14,
                rotation: 0,
                scaleShift: 1,
                useEmulation: false,
                xrayMode: 'inherit',
                labelMode: 'inherit',
                props: { label: 'U2' },
            },
            { id: 'mc_led2', moduleId: 'LED_PROBE', x: 58, y: 18, rotation: 0, props: { label: 'AND', lead: 1, radius: 1.5 } },
        ],
    };

    return {
        version: 10,
        rootModuleId: 'main',
        modules: {
            main: mainMod,
        },
    };
}
