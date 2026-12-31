import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

export default defineConfig({
    plugins: [vue()],
    define: {
        __IS_NETLIFY__: JSON.stringify(process.env.NETLIFY === 'true'),
    },
});
