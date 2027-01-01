/**
 * Fast deep clone for plain project, module, clipboard, and simulation state data.
 * Prefers native structuredClone with a recursive fallback for plain objects,
 * arrays, and TypedArrays (e.g. if a reactive proxy or older runtime is encountered).
 */
function cloneFallback(value) {
    if (value === null || typeof value !== 'object') return value;
    if (ArrayBuffer.isView(value)) {
        return new value.constructor(value);
    }
    if (Array.isArray(value)) {
        const len = value.length;
        const out = new Array(len);
        for (let i = 0; i < len; i++) {
            out[i] = cloneFallback(value[i]);
        }
        return out;
    }
    const out = {};
    const keys = Object.keys(value);
    for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        out[k] = cloneFallback(value[k]);
    }
    return out;
}

export function deepClone(value) {
    if (value === null || typeof value !== 'object') return value;
    if (typeof globalThis.structuredClone === 'function') {
        try {
            return globalThis.structuredClone(value);
        } catch {
            // Fallback for non-cloneable wrappers such as Vue reactive proxies
        }
    }
    return cloneFallback(value);
}
