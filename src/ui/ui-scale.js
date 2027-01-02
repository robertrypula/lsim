/**
 * Device-local non-canvas UI scaling helpers.
 * Drives `html { font-size }` so all rem-based chrome (ribbons, sidebars,
 * inspector, popovers, dialogs, SVG icons) scales cleanly while the schematic
 * canvas remains strictly 1:1 in physical CSS pixels.
 */
export const UI_SCALE_STORAGE_KEY = 'lsim_ui_scale_v1';
export const MIN_UI_SCALE = 0.8;
export const MAX_UI_SCALE = 1.6;
export const UI_SCALE_PRESETS = [0.9, 1.0, 1.1, 1.2, 1.3, 1.4, 1.5];

export function clampUiScale(val) {
    const n = Number(val);
    if (!Number.isFinite(n)) return 1.0;
    const rounded = Math.round(n * 20) / 20; // 5% steps
    return Math.max(MIN_UI_SCALE, Math.min(MAX_UI_SCALE, rounded));
}

export function loadUiScaleSetting() {
    try {
        const raw = localStorage.getItem(UI_SCALE_STORAGE_KEY);
        if (!raw || raw === 'auto') return 'auto';
        const n = Number(raw);
        if (Number.isFinite(n) && n >= MIN_UI_SCALE && n <= MAX_UI_SCALE) {
            return clampUiScale(n);
        }
    } catch {
        // Ignore storage errors
    }
    return 'auto';
}

export function saveUiScaleSetting(setting) {
    try {
        localStorage.setItem(UI_SCALE_STORAGE_KEY, setting === 'auto' ? 'auto' : String(clampUiScale(setting)));
    } catch {
        // Ignore storage quota errors
    }
}

export function computeAutoUiScale() {
    if (typeof window === 'undefined') return 1.0;
    const w = window.innerWidth || 1280;
    const dpr = window.devicePixelRatio || 1;
    const isCoarse = window.matchMedia?.('(pointer: coarse)').matches || false;
    if (w <= 380) return 0.95;
    if (w <= 768 || (isCoarse && w <= 1024)) return 1.0;
    if (w < 1440) return 1.0;
    if (w < 2200) return dpr < 1.5 ? 1.15 : 1.05;
    if (w < 3200) return dpr < 1.5 ? 1.25 : 1.15;
    return dpr < 1.5 ? 1.35 : 1.2;
}

export function resolveUiScale(setting) {
    return setting === 'auto' ? computeAutoUiScale() : clampUiScale(setting);
}

export function applyRootUiScale(scale) {
    if (typeof document === 'undefined') return;
    const clamped = clampUiScale(scale);
    document.documentElement.style.fontSize = `${(clamped * 16).toFixed(3)}px`;
}

export function getRootUiScale() {
    if (typeof window === 'undefined' || typeof document === 'undefined') return 1.0;
    const px = parseFloat(window.getComputedStyle(document.documentElement).fontSize);
    return Number.isFinite(px) && px > 0 ? px / 16 : 1.0;
}

export function formatUiScalePercent(scale) {
    return `${Math.round(clampUiScale(scale) * 100)}%`;
}
