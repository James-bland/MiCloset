import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// En GitHub Pages la app vive en https://<usuario>.github.io/<nombre-repo>/
// Se configura automáticamente mediante VITE_BASE_PATH en GitHub Actions,
// o usa '/micloset/' por defecto en compilación de producción.
export default defineConfig(({ command }) => {
  const base =
    process.env.VITE_BASE_PATH ||
    (command === 'build' ? '/MiCloset/' : '/');

  return {
    base,
    plugins: [react()],
    build: {
      outDir: 'dist',
      sourcemap: false,
      target: 'es2020',
    },
    server: {
      host: true,
      port: 5173,
    },
  };
});
