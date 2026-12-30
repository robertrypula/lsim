import { DtlNodeType } from './dtlEngine.js';

let _uidCounter = 1;
export function nextId(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${(_uidCounter++).toString(36)}`;
}

/**
 * Built-in DTL primitives.
 * - `pins` use local integer grid offsets before rotation.
 *   A pin with `isPullUp: true` marks its attached net as pulled up at compile time (zero runtime cost).
 * - `gridBounds` reflects visual symbol extents inside submodules so X-Ray rendering never clips.
 * - `hitBox` defines local selection/drag rectangle in grid units.
 */
export const PRIMITIVES = {
  DIODE: {
    id: 'DIODE',
    name: 'Diode (DTL)',
    short: 'D',
    shortcut: '1',
    dtlNodeType: DtlNodeType.DIODE,
    pins: [
      { name: 'in', dir: 'in', dx: -1, dy: 0 },
      { name: 'out', dir: 'out', dx: 1, dy: 0 },
    ],
    gridBounds: { minX: -1, minY: -0.5, maxX: 1, maxY: 0.5 },
    hitBox: { minX: -1.1, minY: -0.5, maxX: 1.1, maxY: 0.5 },
  },

  INVERTER_GND: {
    id: 'INVERTER_GND',
    name: 'Inverter (Pull-Up + GND)',
    short: 'INV',
    shortcut: '2',
    dtlNodeType: DtlNodeType.INVERTER,
    pins: [
      { name: 'in', dir: 'in', dx: -1, dy: 0 },
      { name: 'out', dir: 'out', dx: 1, dy: 0, isPullUp: true },
    ],
    gridBounds: { minX: -1, minY: -1.15, maxX: 1, maxY: 1.15 },
    hitBox: { minX: -1.1, minY: -1.15, maxX: 1.1, maxY: 1.15 },
  },

  VCC_PULLUP: {
    id: 'VCC_PULLUP',
    name: 'VCC Pull-Up',
    short: 'VCC',
    shortcut: '3',
    visualOnly: true,
    pins: [{ name: 'out', dir: 'out', dx: 0, dy: 0, isPullUp: true }],
    gridBounds: { minX: -0.35, minY: -1.15, maxX: 0.35, maxY: 0.15 },
    hitBox: { minX: -0.42, minY: -1.2, maxX: 0.42, maxY: 0.2 },
  },

  INPUT_SWITCH: {
    id: 'INPUT_SWITCH',
    name: 'Input Switch',
    short: 'SW',
    shortcut: '4',
    isExternalDriver: true,
    pins: [{ name: 'out', dir: 'out', dx: 0, dy: 0, isPullUp: true }],
    gridBounds: { minX: -2, minY: -0.55, maxX: 0, maxY: 0.55 },
    hitBox: { minX: -2.1, minY: -0.55, maxX: 0.2, maxY: 0.55 },
    defaultProps: () => ({ label: 'IN', closed: false }),
  },

  CLOCK: {
    id: 'CLOCK',
    name: 'Clock Source',
    short: 'CLK',
    shortcut: '5',
    isExternalDriver: true,
    isClock: true,
    pins: [{ name: 'out', dir: 'out', dx: 0, dy: 0, isPullUp: true }],
    gridBounds: { minX: -2, minY: -0.55, maxX: 0, maxY: 0.55 },
    hitBox: { minX: -2.1, minY: -0.55, maxX: 0.2, maxY: 0.55 },
    defaultProps: () => ({ label: 'CLK', closed: false }),
  },

  LED_PROBE: {
    id: 'LED_PROBE',
    name: 'LED Probe',
    short: 'LED',
    shortcut: '6',
    visualOnly: true,
    pins: [{ name: 'in', dir: 'in', dx: 0, dy: 0 }],
    gridBounds: { minX: 0, minY: -0.55, maxX: 1.4, maxY: 0.55 },
    hitBox: { minX: -0.2, minY: -0.55, maxX: 1.55, maxY: 0.55 },
    defaultProps: () => ({ label: 'OUT' }),
  },

  PORT: {
    id: 'PORT',
    name: 'Module Port',
    short: 'PORT',
    shortcut: '7',
    isPort: true,
    pins: [{ name: 'pin', dir: 'inout', dx: 0, dy: 0 }],
    gridBounds: { minX: 0, minY: 0, maxX: 0, maxY: 0 },
    hitBox: { minX: -0.6, minY: -0.55, maxX: 0.6, maxY: 0.55 },
    defaultProps: () => ({ portId: nextId('port'), label: 'P', dir: 'inout' }),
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
 * Starter project:
 * - Submodule `NAND2`: authentic 2-input DTL NAND gate (2 diodes, 1 pull-up on the
 *   diode wired-AND junction, 1 inverter with integrated collector pull-up + GND,
 *   and 3 ports on even coordinates for clean 1/2x scaling).
 * - Root `main`: Two switches feeding a 1x `NAND2` (output -> NAND LED) chained into a
 *   1/2x `NAND2` wired as an inverter (output -> AND LED).
 */
export function createStarterProject() {
  const nandMod = {
    id: 'mod_nand2',
    name: 'NAND2',
    defaultScaleShift: 0,
    emulatorId: 'DTL_NAND2',
    wires: [
      { id: 'nw1', x1: 0, y1: 2, x2: 1, y2: 2 },
      { id: 'nw2', x1: 0, y1: 4, x2: 1, y2: 4 },
      { id: 'nw3', x1: 3, y1: 2, x2: 4, y2: 2 },
      { id: 'nw4', x1: 3, y1: 4, x2: 4, y2: 4 },
      { id: 'nw5', x1: 4, y1: 4, x2: 4, y2: 2 },
      { id: 'nw6', x1: 4, y1: 2, x2: 5, y2: 2 },
      { id: 'nw7', x1: 7, y1: 2, x2: 8, y2: 2 },
    ],
    components: [
      { id: 'nc_pa', moduleId: 'PORT', x: 0, y: 2, rotation: 0, props: { portId: 'p_a', label: 'A', dir: 'in' } },
      { id: 'nc_pb', moduleId: 'PORT', x: 0, y: 4, rotation: 0, props: { portId: 'p_b', label: 'B', dir: 'in' } },
      { id: 'nc_d1', moduleId: 'DIODE', x: 2, y: 2, rotation: 0, props: {} },
      { id: 'nc_d2', moduleId: 'DIODE', x: 2, y: 4, rotation: 0, props: {} },
      { id: 'nc_r1', moduleId: 'VCC_PULLUP', x: 4, y: 2, rotation: 0, props: {} },
      { id: 'nc_q1', moduleId: 'INVERTER_GND', x: 6, y: 2, rotation: 0, props: {} },
      { id: 'nc_pq', moduleId: 'PORT', x: 8, y: 2, rotation: 0, props: { portId: 'p_q', label: 'Q', dir: 'out' } },
    ],
  };

  const mainMod = {
    id: 'main',
    name: 'main',
    defaultScaleShift: 0,
    emulatorId: '',
    wires: [
      // Switches -> NAND2 #1 (1x)
      { id: 'mw1', x1: 2, y1: 4, x2: 4, y2: 4 },
      { id: 'mw2', x1: 2, y1: 6, x2: 4, y2: 6 },
      // NAND2 #1 output -> junction at (14,4)
      { id: 'mw3', x1: 12, y1: 4, x2: 14, y2: 4 },
      // Junction -> NAND LED
      { id: 'mw4', x1: 14, y1: 4, x2: 14, y2: 2 },
      { id: 'mw5', x1: 14, y1: 2, x2: 16, y2: 2 },
      // Junction -> both inputs of NAND2 #2 (1/2x inverter)
      { id: 'mw6', x1: 14, y1: 4, x2: 16, y2: 4 },
      { id: 'mw7', x1: 14, y1: 4, x2: 14, y2: 5 },
      { id: 'mw8', x1: 14, y1: 5, x2: 16, y2: 5 },
      // NAND2 #2 output -> AND LED
      { id: 'mw9', x1: 20, y1: 4, x2: 22, y2: 4 },
    ],
    components: [
      { id: 'mc_swA', moduleId: 'INPUT_SWITCH', x: 2, y: 4, rotation: 0, props: { label: 'A', closed: false } },
      { id: 'mc_swB', moduleId: 'INPUT_SWITCH', x: 2, y: 6, rotation: 0, props: { label: 'B', closed: false } },
      {
        id: 'mc_n1',
        moduleId: 'mod_nand2',
        x: 4,
        y: 2,
        rotation: 0,
        scaleShift: 0,
        useEmulation: false,
        props: { label: 'U1' },
      },
      { id: 'mc_led1', moduleId: 'LED_PROBE', x: 16, y: 2, rotation: 0, props: { label: 'NAND' } },
      {
        id: 'mc_n2',
        moduleId: 'mod_nand2',
        x: 16,
        y: 3,
        rotation: 0,
        scaleShift: 1,
        useEmulation: false,
        props: { label: 'U2' },
      },
      { id: 'mc_led2', moduleId: 'LED_PROBE', x: 22, y: 4, rotation: 0, props: { label: 'AND' } },
    ],
  };

  return {
    version: 1,
    rootModuleId: 'main',
    modules: {
      main: mainMod,
      mod_nand2: nandMod,
    },
  };
}
