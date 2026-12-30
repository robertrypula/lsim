import { ref, onMounted, onBeforeUnmount, nextTick } from 'vue';

/**
 * Tracks scroll overflow on an element along axis `'x'` or `'y'` and returns
 * reactive edge-fade CSS classes (`fade-x-left`, `fade-x-right`, `fade-y-top`, `fade-y-bottom`).
 * For horizontal containers (`'x'`), also translates vertical mouse-wheel scrolling to horizontal.
 */
export function useScrollFade(elRef, axis = 'y') {
    const fadeStart = ref(false);
    const fadeEnd = ref(false);

    let ro = null;
    let mo = null;

    function update() {
        const el = elRef.value;
        if (!el) return;
        if (axis === 'x') {
            fadeStart.value = el.scrollLeft > 2;
            fadeEnd.value = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
        } else {
            fadeStart.value = el.scrollTop > 2;
            fadeEnd.value = el.scrollTop + el.clientHeight < el.scrollHeight - 2;
        }
    }

    function onWheel(e) {
        const el = elRef.value;
        if (!el || axis !== 'x') return;
        if (el.scrollWidth <= el.clientWidth) return;
        if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
            el.scrollLeft += e.deltaY;
            e.preventDefault();
        }
    }

    onMounted(() => {
        nextTick(() => {
            const el = elRef.value;
            if (!el) return;
            el.addEventListener('scroll', update, { passive: true });
            if (axis === 'x') {
                el.addEventListener('wheel', onWheel, { passive: false });
            }
            ro = new ResizeObserver(update);
            ro.observe(el);
            mo = new MutationObserver(update);
            mo.observe(el, { childList: true, subtree: true });
            update();
        });
    });

    onBeforeUnmount(() => {
        const el = elRef.value;
        if (el) {
            el.removeEventListener('scroll', update);
            if (axis === 'x') el.removeEventListener('wheel', onWheel);
        }
        if (ro) ro.disconnect();
        if (mo) mo.disconnect();
    });

    return { fadeStart, fadeEnd, update };
}
