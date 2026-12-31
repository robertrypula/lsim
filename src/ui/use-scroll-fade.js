import { ref, watch, onBeforeUnmount, nextTick } from 'vue';

/**
 * Tracks scroll overflow on an element along axis `'x'` or `'y'` and returns
 * reactive edge-fade flags (`fadeStart`, `fadeEnd`) plus a `scrollBy(delta)` helper.
 * Reactively rebinds whenever `elRef` mounts/unmounts (works cleanly with `v-if`).
 * For horizontal containers (`'x'`), also translates vertical mouse-wheel scrolling to horizontal.
 */
export function useScrollFade(elRef, axis = 'y') {
    const fadeStart = ref(false);
    const fadeEnd = ref(false);

    let boundEl = null;
    let ro = null;
    let mo = null;

    function update() {
        const el = elRef.value;
        if (!el) {
            fadeStart.value = false;
            fadeEnd.value = false;
            return;
        }
        if (axis === 'x') {
            fadeStart.value = el.scrollLeft > 2;
            fadeEnd.value = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
        } else {
            fadeStart.value = el.scrollTop > 2;
            fadeEnd.value = el.scrollTop + el.clientHeight < el.scrollHeight - 2;
        }
    }

    function scrollBy(delta) {
        const el = elRef.value;
        if (!el) return;
        if (axis === 'x') {
            el.scrollBy({ left: delta, behavior: 'smooth' });
        } else {
            el.scrollBy({ top: delta, behavior: 'smooth' });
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

    function unbind() {
        if (boundEl) {
            boundEl.removeEventListener('scroll', update);
            if (axis === 'x') boundEl.removeEventListener('wheel', onWheel);
            boundEl = null;
        }
        if (ro) {
            ro.disconnect();
            ro = null;
        }
        if (mo) {
            mo.disconnect();
            mo = null;
        }
    }

    function bind(el) {
        unbind();
        if (!el) {
            fadeStart.value = false;
            fadeEnd.value = false;
            return;
        }
        boundEl = el;
        el.addEventListener('scroll', update, { passive: true });
        if (axis === 'x') {
            el.addEventListener('wheel', onWheel, { passive: false });
        }
        ro = new ResizeObserver(update);
        ro.observe(el);
        mo = new MutationObserver(() => {
            nextTick(update);
        });
        mo.observe(el, { childList: true, subtree: true });
        nextTick(update);
    }

    watch(
        elRef,
        (el) => {
            bind(el);
        },
        { immediate: true, flush: 'post' }
    );

    onBeforeUnmount(unbind);

    return { fadeStart, fadeEnd, update, scrollBy };
}
