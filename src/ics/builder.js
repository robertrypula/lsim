import { getModuleMetrics, getComponentWorldPins, splitWiresAtPoints, cleanWires } from '../core/geometry.js';

export function ceilMult(v, m) {
    return Math.ceil(v / m) * m;
}

export function ceilEven(v) {
    const n = Math.ceil(v);
    return n % 2 === 0 ? n : n + 1;
}

export function oddBaseY(startY, samplePinDy) {
    return (startY + samplePinDy) % 2 === 1 ? startY : startY + 1;
}

export class CircuitBuilder {
    constructor(id, name, {
        category = 'Gates',
        emulatorId = '',
        defaultScaleShift = 0,
        defaultEmulated = false,
        isGate = false,
        gateSymbol = '',
        isFlipFlop = false,
        ffKind = '',
        ffSymbol = '',
    } = {}) {
        this.id = id;
        this.name = name;
        this.category = category;
        this.emulatorId = emulatorId;
        this.defaultScaleShift = defaultScaleShift;
        this.defaultEmulated = defaultEmulated;
        this.isGate = !!isGate;
        this.gateSymbol = gateSymbol || '';
        this.isFlipFlop = !!isFlipFlop;
        this.ffKind = ffKind || '';
        this.ffSymbol = ffSymbol || '';
        this.wires = [];
        this.components = [];
        this._seq = 1;
        this._metricsCache = new Map();
    }

    _nid(prefix) {
        return `${this.id}_${prefix}${this._seq++}`;
    }

    port(label, x, y) {
        this.components.push({
            id: this._nid('pt'),
            moduleId: 'PORT',
            x,
            y,
            rotation: 0,
            props: { portId: `p_${label.toLowerCase()}`, label },
        });
        return [x, y];
    }

    diode(x, y) {
        this.components.push({
            id: this._nid('d'),
            moduleId: 'DIODE',
            x,
            y,
            rotation: 0,
            props: {},
        });
        return { in: [x - 4, y], out: [x + 4, y] };
    }

    inverter(x, y) {
        this.components.push({
            id: this._nid('q'),
            moduleId: 'INVERTER',
            x,
            y,
            rotation: 0,
            props: {},
        });
        return { in: [x - 4, y], out: [x + 4, y] };
    }

    inst(lib, moduleId, x, y, scaleShift = 0, label = '') {
        this.components.push({
            id: this._nid('u'),
            moduleId,
            x,
            y,
            rotation: 0,
            scaleShift,
            useEmulation: false,
            xrayMode: 'inherit',
            labelMode: 'inherit',
            props: { label },
        });
        const m = getModuleMetrics(lib[moduleId], null, scaleShift, lib, null, this._metricsCache);
        const pinMap = {};
        for (const p of m.pins) {
            pinMap[p.name] = [x + p.dx, y + p.dy];
        }
        return pinMap;
    }

    wire(x1, y1, x2, y2) {
        if (x1 === x2 && y1 === y2) return;
        this.wires.push({ id: this._nid('w'), x1, y1, x2, y2 });
    }

    path(...pts) {
        for (let i = 0; i < pts.length - 1; i++) {
            const [x1, y1] = pts[i];
            const [x2, y2] = pts[i + 1];
            this.wire(x1, y1, x2, y2);
        }
    }

    build(lib) {
        const splitPts = [];
        for (const w of this.wires) {
            splitPts.push([w.x1, w.y1], [w.x2, w.y2]);
        }
        for (const comp of this.components) {
            for (const p of getComponentWorldPins(comp, null, lib, this._metricsCache)) {
                splitPts.push([p.wx, p.wy]);
            }
        }
        this.wires = splitWiresAtPoints(this.wires, splitPts);
        const cleaned = cleanWires(this.wires);
        for (let i = 0; i < cleaned.length; i++) {
            cleaned[i] = { ...cleaned[i], id: `${this.id}_w${i + 1}` };
        }
        return {
            id: this.id,
            name: this.name,
            category: this.category,
            isStandard: true,
            isGate: this.isGate,
            gateSymbol: this.gateSymbol,
            isFlipFlop: this.isFlipFlop,
            ffKind: this.ffKind,
            ffSymbol: this.ffSymbol,
            defaultScaleShift: this.defaultScaleShift,
            defaultEmulated: this.defaultEmulated,
            emulatorId: this.emulatorId,
            wires: cleaned,
            components: this.components,
        };
    }
}
