import { Link } from 'react-router-dom';
import { Dumbbell, LayoutGrid, Sparkles } from 'lucide-react';
import { PageHeader } from '../../components/ui/PageHeader';
import { EmptyState } from '../../components/ui/EmptyState';
import './GymPage.css';

export function GymPage() {
  return (
    <div className="gym-page">
      <div className="gym-module-banner">
        <span className="gym-module-pill">
          <Dumbbell size={14} />
          Módulo MiGym
        </span>
      </div>

      <PageHeader
        eyebrow="Fitness y motivación"
        title="MiGym"
        subtitle="Espacio reservado para tu rutina deportiva, seguimiento de entrenamientos y metas diarias."
      />

      <EmptyState
        icon={
          <span className="gym-empty-icon">
            <Dumbbell size={26} />
          </span>
        }
        title="MiGym está listo para configurarse"
        description="Este módulo está preparado y vacío por ahora. Cuando quieras, aquí agregaremos tus rutinas por día, registro de entrenamientos, rachas de motivación y temporizador de descanso."
        action={
          <>
            <Link to="/generator" className="btn btn-gym btn-sm">
              <Sparkles size={15} />
              Ver outfit deportivo
            </Link>
            <Link to="/" className="btn btn-secondary btn-sm">
              <LayoutGrid size={15} />
              Volver a MiHub
            </Link>
          </>
        }
      />
    </div>
  );
}
