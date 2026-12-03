import { useState } from 'react';
import {
  CalendarCheck2,
  CheckCircle2,
  Droplets,
  WashingMachine,
} from 'lucide-react';
import { PageHeader } from '../../components/ui/PageHeader';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { StatCard } from '../../components/ui/StatCard';
import { EmptyState } from '../../components/ui/EmptyState';
import './UsagePage.css';

type UsageTab = 'history' | 'laundry';

export function UsagePage() {
  const [activeTab, setActiveTab] = useState<UsageTab>('history');

  return (
    <div className="usage-page">
      <PageHeader
        eyebrow="Actividad y cuidado"
        title="Registro"
        subtitle="Lleva el historial cronológico de outfits utilizados y controla el ciclo de limpieza de cada prenda."
        actions={
          <SegmentedControl
            ariaLabel="Sección de registro"
            value={activeTab}
            onChange={setActiveTab}
            options={[
              { value: 'history', label: 'Historial de uso' },
              { value: 'laundry', label: 'Control de limpieza' },
            ]}
          />
        }
      />

      {activeTab === 'history' ? (
        <EmptyState
          icon={<CalendarCheck2 size={24} />}
          title="Sin registros de uso todavía"
          description="En la Etapa 6 podrás presionar «Registrar uso» en cualquier outfit para guardar fecha, hora, actualizar contadores individuales por prenda y marcarlas como sucias si lo deseas."
        />
      ) : (
        <div className="laundry-panel">
          <section className="laundry-status-grid" aria-label="Estados de limpieza">
            <StatCard
              label="Limpias"
              value={0}
              icon={<CheckCircle2 size={18} />}
              tone="clean"
              hint="Disponibles para el generador"
            />
            <StatCard
              label="Sucias"
              value={0}
              icon={<Droplets size={18} />}
              tone="dirty"
              hint="Excluidas de recomendaciones"
            />
            <StatCard
              label="En lavandería"
              value={0}
              icon={<WashingMachine size={18} />}
              tone="laundry"
              hint="En proceso de lavado"
            />
          </section>

          <EmptyState
            icon={<WashingMachine size={24} />}
            title="Sin historial de lavados aún"
            description="Cuando cambies el estado de una prenda a limpia, aquí se conservará el registro completo con fecha y hora de cada lavado sin borrar el historial previo."
          />
        </div>
      )}
    </div>
  );
}
