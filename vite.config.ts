import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// En GitHub Pages la app vive en https://<usuario>.github.io/<nombre-repo>/
// Se configura automáticamente mediante VITE_BASE_PATH en GitHub Actions,
// o usa '/MiCloset/' por defecto en compilación de producción.
export default defineConfig(({ command, mode }) => {
  const loadedEnv = loadEnv(mode, '.', 'VITE_');
  const base =
    loadedEnv.VITE_BASE_PATH ||
    (command === 'build' ? '/MiCloset/' : '/');

  return {
    base,
    plugins: [react()],
    build: {
      outDir: 'dist',
      sourcemap: false,
      target: 'es2020',
      rollupOptions: {
        output: {
          manualChunks: {
            'vendor-react': ['react', 'react-dom', 'react-router-dom'],
            'vendor-supabase': ['@supabase/supabase-js'],
            'vendor-icons': ['lucide-react'],
          },
        },
      },
    },
    server: {
      host: true,
      port: 5173,
    },
  };
});
