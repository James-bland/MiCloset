import { CheckCircle2, Clock, CloudOff, Cloud, ShieldCheck, Smartphone } from 'lucide-react';
import { env } from './lib/env';
import { DEFAULT_CLOSET_CATEGORIES, GENERATOR_SCORE_WEIGHTS } from './utils/constants';
import './App.css';

interface RoadmapStage {
  number: number;
  title: string;
  status: 'done' | 'next' | 'pending';
}

const ROADMAP: RoadmapStage[] = [
  { number: 1, title: 'Repositorio y estructura base del proyecto', status: 'done' },
  { number: 2, title: 'Pantallas principales y navegación responsive', status: 'next' },
  { number: 3, title: 'Supabase, base de datos RLS y perfiles multiusuario', status: 'pending' },
  { number: 4, title: 'Registro de prendas, cámara y optimización de fotografías', status: 'pending' },
  { number: 5, title: 'Creación, edición y gestión de outfits', status: 'pending' },
  { number: 6, title: 'Registro de uso y control de limpieza', status: 'pending' },
  { number: 7, title: 'Generador inteligente "¿Qué me pongo hoy?"', status: 'pending' },
  { number: 8, title: 'Estadísticas visuales y dashboard principal', status: 'pending' },
  { number: 9, title: 'PWA avanzada, iconos iOS/Android y GitHub Pages', status: 'pending' },
  { number: 10, title: 'Pruebas generales y validación final', status: 'pending' },
];

export default function App() {
  const totalSubcategories = DEFAULT_CLOSET_CATEGORIES.reduce(
    (acc, cat) => acc + cat.subcategories.length,
    0
  );

  return (
    <main className="stage1-shell">
      <div className="stage1-container">
        <header className="stage1-hero">
          <div className="stage1-badge">Etapa 1 completada · Digital Closet V1.0</div>
          <h1 className="stage1-title">MiCloset</h1>
          <p className="stage1-subtitle">
            Arquitectura base creada con React, TypeScript, Vite, Supabase y soporte PWA
            listo para GitHub Pages.
          </p>
        </header>

        <section className="stage1-grid" aria-label="Estado técnico del entorno">
          <article className="stage1-card">
            <div className="stage1-card-header">
              <Smartphone size={20} strokeWidth={1.75} />
              <h2>Base PWA &amp; Responsive</h2>
            </div>
            <p className="stage1-card-text">
              Configurado con <code>manifest.webmanifest</code>, soporte iOS (
              <code>viewport-fit=cover</code>), Service Worker y tokens visuales estilo
              minimalista.
            </p>
            <div className="stage1-meta">Ruta base activa: <code>{env.baseUrl}</code></div>
          </article>

          <article className="stage1-card">
            <div className="stage1-card-header">
              {env.isSupabaseConfigured ? (
                <Cloud size={20} strokeWidth={1.75} />
              ) : (
                <CloudOff size={20} strokeWidth={1.75} />
              )}
              <h2>Conexión Supabase</h2>
            </div>
            <p className="stage1-card-text">
              {env.isSupabaseConfigured
                ? 'Variables públicas de entorno detectadas. Listo para conectar tablas y RLS en Etapa 3.'
                : 'Pendiente de configurar en Etapa 3 (.env.local / GitHub Secrets).'}
            </p>
            <div className="stage1-meta">
              Estado:{' '}
              <span className={env.isSupabaseConfigured ? 'status-ok' : 'status-wait'}>
                {env.isSupabaseConfigured ? 'Configurado' : 'Sin credenciales aún'}
              </span>
            </div>
          </article>

          <article className="stage1-card">
            <div className="stage1-card-header">
              <ShieldCheck size={20} strokeWidth={1.75} />
              <h2>Dominio &amp; Motor de Reglas</h2>
            </div>
            <p className="stage1-card-text">
              Tipado estricto de las 8 tablas, {DEFAULT_CLOSET_CATEGORIES.length} grupos
              iniciales ({totalSubcategories} subcategorías) y pesos del generador (
              {GENERATOR_SCORE_WEIGHTS.occasion}/{GENERATOR_SCORE_WEIGHTS.weather}/
              {GENERATOR_SCORE_WEIGHTS.color}/{GENERATOR_SCORE_WEIGHTS.availability}/
              {GENERATOR_SCORE_WEIGHTS.recency}%).
            </p>
            <div className="stage1-meta">TypeScript strict mode activo</div>
          </article>
        </section>

        <section className="stage1-roadmap" aria-label="Plan incremental">
          <h2>Plan de desarrollo por etapas</h2>
          <ol className="roadmap-list">
            {ROADMAP.map((stage) => (
              <li key={stage.number} className={`roadmap-item roadmap-${stage.status}`}>
                <span className="roadmap-icon" aria-hidden="true">
                  {stage.status === 'done' ? (
                    <CheckCircle2 size={18} strokeWidth={2} />
                  ) : (
                    <Clock size={18} strokeWidth={1.75} />
                  )}
                </span>
                <span className="roadmap-label">
                  <strong>Etapa {stage.number}:</strong> {stage.title}
                </span>
                <span className="roadmap-pill">
                  {stage.status === 'done'
                    ? 'Lista'
                    : stage.status === 'next'
                      ? 'Siguiente'
                      : 'Pendiente'}
                </span>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </main>
  );
}
