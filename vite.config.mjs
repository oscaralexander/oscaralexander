// import { defineConfig } from 'vite';
import manifestSRI from 'vite-plugin-manifest-sri';
import path from 'path';
import viteCompression from 'vite-plugin-compression';

export default ({ command }) => ({
    base: command === 'serve' ? '' : '/dist/',
    build: {
        commonjsOptions: {
            transformMixedEsModules: true,
        },
        manifest: true,
        outDir: path.resolve(import.meta.dirname, 'web/dist/'),
        rollupOptions: {
            input: {
                app: path.resolve(import.meta.dirname, 'src/js/index.js'),
            },
        },
        sourcemap: true,
    },
    plugins: [
        manifestSRI(),
        viteCompression({
            filter: /\.(js|mjs|json|css|map)$/i,
        }),
        {
            name: 'reload-templates',
            apply: 'serve',
            configureServer(server) {
                server.watcher.add(path.resolve(import.meta.dirname, 'templates'));
                server.watcher.on('change', file => {
                    if (file.includes('/templates/')) {
                        server.hot.send({ type: 'full-reload', path: '*' });
                    }
                });
            },
        },
    ],
    publicDir: path.resolve(import.meta.dirname, 'src/public'),
    resolve: {
        alias: {
            '@': path.resolve(import.meta.dirname, 'src'),
            '@css': path.resolve(import.meta.dirname, 'src/css'),
            '@fonts': path.resolve(import.meta.dirname, 'src/fonts'),
            '@js': path.resolve(import.meta.dirname, 'src/js'),
            '@npm': path.resolve(import.meta.dirname, 'node_modules'),
            '@web': path.resolve(import.meta.dirname, 'web'),
        },
    },
    server: {
        allowedHosts: true,
        cors: {
            origin: /https?:\/\/([A-Za-z0-9\-\.]+)?(\.ddev\.site)(?::\d+)?$/,
        },
        fs: {
            strict: false,
        },
        headers: {
            'Access-Control-Allow-Private-Network': 'true',
        },
        host: '0.0.0.0',
        origin: `${process.env.DDEV_PRIMARY_URL.replace(/:\d+$/, '')}:5173`,
        port: 5173,
        strictPort: true,
    },
});
