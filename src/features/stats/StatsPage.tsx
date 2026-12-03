import { useState } from 'react';
import { BarChart3, CalendarDays, Layers, Shirt, WashingMachine } from 'lucide-react';
import { PageHeader } from '../../components/ui/PageHeader';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { EmptyState } from '../../components/ui/EmptyState';
import './StatsPage.css';

type StatsPeriod = 'week' | 'month';

export function StatsPage() {
  const [period, setPeriod] = useState<StatsPeriod>('week');

  return (
    <div className="stats-page">
      <PageHeader
        eyebrow="Análisis personal"
        title="Estadísticas"
        subtitle="Frecuencia de uso, prendas menos aprovechadas, días sin uso y lavados por prenda."
        actions={
          <SegmentedControl
            ariaLabel="Periodo de estadísticas"
            value={period}
            onChange={setPeriod}
            options={[
              { value: 'week', label: 'Por semana' },
              { value: 'month', label: 'Por mes' },
            ]}
          />
        }
      />

      <section className="stats-layout">
        <div className="stats-card-group">
          <div className="stats-card-title">
            <BarChart3 size={17} />
            <h2>
              Usos registrados ({period === 'week' ? 'últimas semanas' : 'últimos meses'})
            </h2>
          </div>
          <EmptyState
            compact
            icon={<CalendarDays size={22} />}
            title="Sin datos suficientes para graficar"
            description="El gráfico comparativo de usos por semana y mes se activará automáticamente en la Etapa 8 cuando existan registros reales."
          />
        </div>

        <div className="stats-two-col">
          <div className="stats-card-group">
            <div className="stats-card-title">
              <Shirt size={17} />
              <h2>Prendas más y menos utilizadas</h2>
            </div>
            <EmptyState
              compact
              icon={<Shirt size={22} />}
              title="Sin prendas analizadas"
              description="Aquí verás el ranking de uso y los días transcurridos desde el último uso de cada prenda."
            />
          </div>

          <div className="stats-card-group">
            <div className="stats-card-title">
              <Layers size={17} />
              <h2>Outfits más y menos utilizados</h2>
            </div>
            <EmptyState
              compact
              icon={<Layers size={22} />}
              title="Sin outfits analizados"
              description="Consulta tus combinaciones estrella y las que llevan más tiempo sin usarse."
            />
          </div>
        </div>

        <div className="stats-card-group">
          <div className="stats-card-title">
            <WashingMachine size={17} />
            <h2>Cantidad de lavados por prenda</h2>
          </div>
          <EmptyState
            compact
            icon={<WashingMachine size={22} />}
            title="Sin registros de lavandería"
            description="Cada lavado completado se contabilizará automáticamente por prenda."
          />
        </div>
      </section>
    </div>
  );
}
