/**
 * Helpers for inspecting root-module switch/button hotkeys that override built-in tool shortcuts.
 */

export function getHotkeyOverride(ui, key) {
    if (!ui || !key || !ui.hotkeyOverrides) return null;
    const list = ui.hotkeyOverrides[String(key).toLowerCase()];
    return list && list.length > 0 ? list : null;
}

export function formatHotkeyOverrideTitle(ui, key, fallback = '') {
    const list = getHotkeyOverride(ui, key);
    if (!list) return fallback;
    const names = list.map((item) => {
        const kind = item.moduleId === 'BUTTON' ? 'Button' : 'Switch';
        return item.label ? `${kind} "${item.label}"` : kind;
    });
    const suffix = list.length > 1 ? 'click keycap to cycle' : 'click keycap to locate';
    return `Shortcut "${String(key).toUpperCase()}" overridden by ${names.join(', ')} — ${suffix}`;
}
