import { PRIMITIVES } from '../core/model.js';

/**
 * Computes contextual bottom-left canvas hint pill content for the active tool,
 * lock/inspect mode, or current selection.
 */
export function buildCanvasHint(u) {
    if (!u) return { badge: 'Select', items: [] };

    if (u.projectLocked) {
        if (u.isSubmoduleView) {
            return {
                badge: 'Locked · Inspect',
                items: [
                    { text: 'Drag to pan' },
                    { text: 'Click PORT diamonds to test' },
                    { text: 'Double-click IC or ROM/RAM' },
                ],
            };
        }
        return {
            badge: 'Play Mode',
            items: [
                { text: 'Click switches / buttons or press hotkeys' },
                { text: 'Drag to pan' },
                { text: 'Double-click module or ROM/RAM to inspect' },
            ],
        };
    }

    if (u.isReadOnlyView && u.activeStandardModule) {
        return {
            badge: 'Inspect',
            items: [
                { text: 'Click PORT diamonds to toggle test inputs' },
                { text: 'Fork to customize' },
                { text: 'Wheel zoom · Right-drag pan' },
            ],
        };
    }

    if (u.tool === 'hand') {
        return {
            badge: 'Hand',
            items: [
                { text: 'Drag to pan' },
                { text: 'Click switch / button / PORT' },
                { text: 'Double-click ROM/RAM or IC' },
                { key: 'V', text: 'select' },
            ],
        };
    }

    if (u.tool === 'wire') {
        const laneLabel = u.busLanes > 1 ? `Wire ${u.busLanes}-bit · pitch ${u.busPitch}` : 'Wire';
        return {
            badge: laneLabel,
            items: [
                { text: 'Drag to route' },
                { key: 'R', text: 'flip corner' },
                { key: 'Alt', text: 'fine snap' },
                { key: 'Esc', text: 'done' },
            ],
        };
    }

    if (u.tool === 'place' && u.placeModuleId) {
        if (u.placeModuleId === 'DIODE') {
            return {
                badge: 'Diode',
                items: [
                    { text: 'Click to place' },
                    { text: 'Click-drag for diagonal' },
                    { key: 'R', text: 'polarity / rotate' },
                    { key: 'Esc', text: 'done' },
                ],
            };
        }
        const prim = PRIMITIVES[u.placeModuleId];
        const mod =
            u.modules.find((m) => m.id === u.placeModuleId) ||
            u.standardModules.find((m) => m.id === u.placeModuleId);
        const label = prim?.short || mod?.name || 'Place';
        return {
            badge: label,
            items: [
                { text: 'Click to place' },
                { key: 'R', text: 'rotate' },
                { keys: ['X', 'Y'], text: 'flip' },
                { key: 'Esc', text: 'done' },
            ],
        };
    }

    if (u.selectionSummary.total > 0) {
        if (u.selectedComponent?.moduleId === 'DIODE') {
            return {
                badge: 'Diode',
                items: [
                    { text: 'Drag blue pins to angle' },
                    { key: 'R', text: 'rotate' },
                    { keys: ['X', 'Y'], text: 'flip' },
                    { key: 'Arrows', text: `move (${u.gridSnap})` },
                    { key: 'Del', text: 'delete' },
                ],
            };
        }
        if (u.selectedComponent && (u.selectedComponent.moduleId === 'ROM' || u.selectedComponent.moduleId === 'RAM')) {
            return {
                badge: u.selectedComponent.moduleId,
                items: [
                    { text: 'Double-click for live memory editor' },
                    { key: 'Arrows', text: `move (${u.gridSnap})` },
                    { key: 'Ctrl+D', text: 'duplicate' },
                ],
            };
        }
        return {
            badge: 'Selected',
            items: [
                { key: 'Arrows', text: `move (${u.gridSnap})` },
                { key: 'R', text: 'rotate' },
                { keys: ['X', 'Y'], text: 'flip' },
                { key: 'Ctrl+D', text: 'duplicate' },
                { key: 'Del', text: 'delete' },
            ],
        };
    }

    if (u.isSubmoduleView) {
        return {
            badge: 'Submodule',
            items: [
                { text: 'Click PORT diamonds to test' },
                { text: 'Box-drag to select' },
                { key: '/', text: 'filter sidebar' },
            ],
        };
    }

    return {
        badge: 'Select',
        items: [
            { text: 'Click switch to toggle' },
            { text: 'Double-click ROM/RAM or IC' },
            { key: 'Ctrl+A', text: 'select all' },
            { key: '/', text: 'filter sidebar' },
        ],
    };
}
