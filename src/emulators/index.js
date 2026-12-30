/**
 * Auto-discovers all behavioral emulators placed in `src/emulators/*.js`.
 * Drop any new kebab-case file exporting `{ id, name, inPorts, outPorts, createState, emulate }`.
 */
const modules = import.meta.glob(['./*.js', '!./index.js'], { eager: true });

export const EMULATORS = {};

for (const mod of Object.values(modules)) {
    const def = mod?.default;
    if (def && def.id && typeof def.emulate === 'function') {
        EMULATORS[def.id] = def;
    }
}

export function listEmulators() {
    return Object.values(EMULATORS).sort((a, b) => a.name.localeCompare(b.name));
}
