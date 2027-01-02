<script setup>
import { APP_VERSION } from '../version.js';

defineProps({
    hideVersionMobile: { type: Boolean, default: false },
});
</script>

<template>
    <div class="brand-links">
        <a
            class="brand"
            href="https://lsim.pl"
            target="_blank"
            rel="noopener noreferrer"
            title="Visit lsim.pl"
        >
            lsim<span class="brand-tld">.pl</span>
        </a>
        <span
            class="version-pill"
            :class="{ 'hide-mobile': hideVersionMobile }"
            :title="`lsim v${APP_VERSION}`"
        >
            v{{ APP_VERSION }}
        </span>
        <a
            class="github-link"
            href="https://github.com/robertrypula/lsim"
            target="_blank"
            rel="noopener noreferrer"
            title="GitHub Repository (robertrypula/lsim)"
            aria-label="GitHub Repository"
        >
            <svg viewBox="0 0 16 16" style="width: 0.9375rem; height: 0.9375rem" fill="currentColor" aria-hidden="true">
                <path
                    d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8Z"
                />
            </svg>
        </a>
    </div>
</template>

<style scoped>
.brand-links {
    display: flex;
    align-items: center;
    gap: 0.3125rem;
    flex-shrink: 0;
}
.brand {
    font-family: 'Space Grotesk', 'JetBrains Mono', Inter, sans-serif;
    font-weight: 700;
    font-size: 1rem;
    color: #f8fafc;
    text-decoration: none;
    letter-spacing: -0.3px;
    padding: 1px 0.25rem;
    border-radius: 0.3125rem;
    transition: color 0.14s, background 0.14s;
}
.brand-tld {
    color: var(--accent);
}
.brand:hover {
    color: #ffffff;
    background: rgba(56, 189, 248, 0.12);
}
.version-pill {
    font-family: 'JetBrains Mono', monospace;
    font-size: 0.625rem;
    font-weight: 700;
    color: var(--muted);
    background: rgba(148, 163, 184, 0.1);
    border: 1px solid var(--border);
    border-radius: 0.25rem;
    padding: 1px 0.3125rem;
    white-space: nowrap;
}
.github-link {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 1.5rem;
    height: 1.5rem;
    border-radius: 0.3125rem;
    color: var(--muted);
    text-decoration: none;
    transition: color 0.14s, background 0.14s;
}
.github-link:hover {
    color: #f8fafc;
    background: rgba(56, 189, 248, 0.14);
}

@media (max-width: 960px) {
    .version-pill {
        font-size: 0.59375rem;
        padding: 1px 0.25rem;
    }
}

@media (max-width: 640px) {
    .version-pill.hide-mobile {
        display: none;
    }
    .github-link {
        width: 1.625rem;
        height: 1.625rem;
        color: #cbd5e1;
    }
}</style>
