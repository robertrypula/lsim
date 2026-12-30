/**
 * Formatting and Falstad/Logisim hex parsing helpers for ROM & RAM.
 * Always preserves leading zeros according to the exact bit width.
 */

export function maskForBits(bits) {
    const b = Math.max(1, Math.min(16, bits | 0));
    return (1 << b) - 1;
}

export function hexDigitsForBits(bits) {
    return Math.max(1, Math.ceil(bits / 4));
}

export function decDigitsForBits(bits) {
    const maxVal = maskForBits(bits);
    return String(maxVal).length;
}

export function formatWord(value, bits, radix = 'hex') {
    const masked = (Number(value) || 0) & maskForBits(bits);
    if (radix === 'bin') {
        return masked.toString(2).padStart(bits, '0');
    }
    if (radix === 'dec') {
        return masked.toString(10).padStart(decDigitsForBits(bits), '0');
    }
    return masked.toString(16).toUpperCase().padStart(hexDigitsForBits(bits), '0');
}

export function parseWord(str, bits, radix = 'hex') {
    const clean = String(str || '').trim().replace(/^0x/i, '').replace(/^0b/i, '');
    if (!clean) return 0;
    const base = radix === 'bin' ? 2 : radix === 'dec' ? 10 : 16;
    const parsed = parseInt(clean, base);
    if (Number.isNaN(parsed)) return null;
    return parsed & maskForBits(bits);
}

/**
 * Parses Falstad / Logisim style hex memory dumps:
 * - Supports whitespace/comma/newline separated hex tokens (`00 1f 0a`)
 * - Supports `0x` prefixes
 * - Supports repeat counts (`4*0a` -> four copies of 0x0a)
 * - Supports address jumps (`10: 05 06` -> starts writing at hex address 0x10)
 * - Strips `#` and `//` line comments and ignores Logisim `v2.0 raw` header
 */
export function parseFalstadHex(text, maxWords, dataBits) {
    const mask = maskForBits(dataBits);
    const out = new Uint16Array(maxWords);
    const lines = String(text || '').split(/\r?\n/);
    let cursor = 0;
    let count = 0;

    for (const rawLine of lines) {
        const line = rawLine.replace(/(#|\/\/).*$/, '').trim();
        if (!line) continue;
        if (/^v2\.0\s+raw/i.test(line)) continue;

        const tokens = line.split(/[\s,]+/).filter(Boolean);
        for (const tok of tokens) {
            // Address prefix like `10:` or `0x10:`
            if (tok.endsWith(':')) {
                const addrStr = tok.slice(0, -1).replace(/^0x/i, '');
                const jump = parseInt(addrStr, 16);
                if (!Number.isNaN(jump) && jump >= 0) {
                    cursor = jump;
                }
                continue;
            }

            // Repeat syntax like `4*0a`
            if (tok.includes('*')) {
                const [repStr, valStr] = tok.split('*');
                const reps = parseInt(repStr, 10);
                const val = parseInt(String(valStr || '').replace(/^0x/i, ''), 16);
                if (!Number.isNaN(reps) && reps > 0 && !Number.isNaN(val)) {
                    for (let r = 0; r < reps && cursor < maxWords; r++) {
                        out[cursor++] = val & mask;
                        count++;
                    }
                }
                continue;
            }

            const val = parseInt(tok.replace(/^0x/i, ''), 16);
            if (!Number.isNaN(val) && cursor < maxWords) {
                out[cursor++] = val & mask;
                count++;
            }
        }
    }

    return { data: Array.from(out), writtenCount: count };
}

export function exportFalstadHex(memArray, dataBits, perLine = 8) {
    const lines = [];
    for (let i = 0; i < memArray.length; i += perLine) {
        const slice = [];
        for (let j = i; j < Math.min(memArray.length, i + perLine); j++) {
            slice.push(formatWord(memArray[j], dataBits, 'hex'));
        }
        lines.push(slice.join(' '));
    }
    return lines.join('\n');
}
