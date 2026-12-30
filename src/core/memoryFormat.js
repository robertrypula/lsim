/**
 * Formatting and hex-dump parsing helpers for ROM, RAM, and Bus Displays.
 * Supports 1..64 bit widths with exact leading zeros across HEX, DEC, and BIN.
 * (BigInt is used strictly in UI formatting/parsing — never in the simulation hot loop.)
 */

export function clampDataBits(bits) {
    return Math.max(1, Math.min(64, Number(bits) || 5));
}

export function bigMaskForBits(bits) {
    const b = clampDataBits(bits);
    return (1n << BigInt(b)) - 1n;
}

export function hexDigitsForBits(bits) {
    return Math.max(1, Math.ceil(clampDataBits(bits) / 4));
}

export function decDigitsForBits(bits) {
    return bigMaskForBits(bits).toString(10).length;
}

export function toBigIntWord(value, bits = 64) {
    const mask = bigMaskForBits(bits);
    if (typeof value === 'bigint') return value & mask;
    if (typeof value === 'number') {
        if (!Number.isFinite(value) || value <= 0) return 0n;
        return BigInt(Math.floor(value)) & mask;
    }
    if (typeof value === 'string') {
        const clean = value.trim().replace(/^0x/i, '');
        if (!clean) return 0n;
        try {
            return BigInt(`0x${clean}`) & mask;
        } catch {
            return 0n;
        }
    }
    return 0n;
}

export function loHiToBigInt(lo, hi = 0) {
    return (BigInt(hi >>> 0) << 32n) | BigInt(lo >>> 0);
}

export function bigIntToLoHi(bigVal, bits = 64) {
    const masked = toBigIntWord(bigVal, bits);
    return {
        lo: Number(masked & 0xffffffffn) >>> 0,
        hi: Number((masked >> 32n) & 0xffffffffn) >>> 0,
    };
}

export function formatWord(value, bits, radix = 'hex') {
    const b = clampDataBits(bits);
    const masked = toBigIntWord(value, b);
    if (radix === 'bin') {
        return masked.toString(2).padStart(b, '0');
    }
    if (radix === 'dec') {
        return masked.toString(10).padStart(decDigitsForBits(b), '0');
    }
    return masked.toString(16).toUpperCase().padStart(hexDigitsForBits(b), '0');
}

export function parseWord(str, bits, radix = 'hex') {
    const b = clampDataBits(bits);
    const clean = String(str || '').trim().replace(/^0x/i, '').replace(/^0b/i, '').replace(/[_\s]/g, '');
    if (!clean) return 0n;
    try {
        let parsed;
        if (radix === 'bin') {
            if (!/^[01]+$/.test(clean)) return null;
            parsed = BigInt(`0b${clean}`);
        } else if (radix === 'dec') {
            if (!/^[0-9]+$/.test(clean)) return null;
            parsed = BigInt(clean);
        } else {
            if (!/^[0-9a-fA-F]+$/.test(clean)) return null;
            parsed = BigInt(`0x${clean}`);
        }
        return parsed & bigMaskForBits(b);
    } catch {
        return null;
    }
}

/**
 * Parses a pasted hex dump into normalized uppercase zero-padded hex strings.
 * - Supports space/comma/newline separated hex words (`00 1f 0a`)
 * - Supports optional `0x` prefixes
 * - Supports repeat counts (`4*0a` -> four copies of 0x0a)
 * - Supports address jumps (`10: 05 06` -> starts writing at hex address 0x10)
 * - Ignores `#` and `//` line comments
 */
export function parseHexDump(text, maxWords, dataBits) {
    const b = clampDataBits(dataBits);
    const mask = bigMaskForBits(b);
    const hexLen = hexDigitsForBits(b);
    const zeroHex = '0'.repeat(hexLen);
    const out = new Array(maxWords).fill(zeroHex);
    const lines = String(text || '').split(/\r?\n/);
    let cursor = 0;
    let count = 0;

    for (const rawLine of lines) {
        const line = rawLine.replace(/(#|\/\/).*$/, '').trim();
        if (!line) continue;

        const tokens = line.split(/[\s,]+/).filter(Boolean);
        for (const tok of tokens) {
            if (tok.endsWith(':')) {
                const addrStr = tok.slice(0, -1).replace(/^0x/i, '');
                const jump = parseInt(addrStr, 16);
                if (!Number.isNaN(jump) && jump >= 0) {
                    cursor = jump;
                }
                continue;
            }

            if (tok.includes('*')) {
                const [repStr, valStr] = tok.split('*');
                const reps = parseInt(repStr, 10);
                const parsed = parseWord(valStr, b, 'hex');
                if (!Number.isNaN(reps) && reps > 0 && parsed !== null) {
                    const hexStr = (parsed & mask).toString(16).toUpperCase().padStart(hexLen, '0');
                    for (let r = 0; r < reps && cursor < maxWords; r++) {
                        out[cursor++] = hexStr;
                        count++;
                    }
                }
                continue;
            }

            const parsed = parseWord(tok, b, 'hex');
            if (parsed !== null && cursor < maxWords) {
                out[cursor++] = (parsed & mask).toString(16).toUpperCase().padStart(hexLen, '0');
                count++;
            }
        }
    }

    return { data: out, writtenCount: count };
}

export function exportHexDump(words, dataBits, perLine = 8) {
    const lines = [];
    for (let i = 0; i < words.length; i += perLine) {
        const slice = [];
        for (let j = i; j < Math.min(words.length, i + perLine); j++) {
            slice.push(formatWord(words[j], dataBits, 'hex'));
        }
        lines.push(slice.join(' '));
    }
    return lines.join('\n');
}
