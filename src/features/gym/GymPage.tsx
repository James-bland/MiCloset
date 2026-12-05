import { Link } from 'react-router-dom';
import { Dumbbell, Sparkles, Tablet } from 'lucide-react';
import { PageHeader } from '../../components/ui/PageHeader';
import { EmptyState } from '../../components/ui/EmptyState';
import './GymPage.css';

export function GymPage() {
  return (
    <div className="gym-page">
      <PageHeader
        eyebrow="Fitness y motivación"
        title="MiGym"
        subtitle="Espacio reservado para tu rutina deportiva, seguimiento de entrenamientos y metas diarias."
      />

      <EmptyState
        icon={<Dumbbell size={26} />}
        title="MiGym está listo para configurarse"
        description="Este apartado está preparado y vacío por ahora. Cuando quieras, aquí podremos agregar tus rutinas por día, registro de entrenamientos, rachas de motivación y temporizador de descanso."
        action={
          <>
            <Link to="/generator" className="btn btn-primary btn-sm">
              <Sparkles size={15} />
              Ver outfit deportivo
            </Link>
            <Link to="/hub" className="btn btn-secondary btn-sm">
              <Tablet size={15} />
              Ir al Panel iPad
            </Link>
          </>
        }
      />
    </div>
  );
}
