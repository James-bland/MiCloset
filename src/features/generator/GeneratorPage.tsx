import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CloudRain,
  CloudSun,
  Shirt,
  Snowflake,
  Sparkles,
  Sun,
} from 'lucide-react';
import { PageHeader } from '../../components/ui/PageHeader';
import { EmptyState } from '../../components/ui/EmptyState';
import {
  GENERATOR_OCCASIONS,
  GENERATOR_SCORE_WEIGHTS,
  WEATHER_CONDITIONS,
} from '../../utils/constants';
import type { GeneratorOccasion, WeatherCondition } from '../../types/domain';
import './GeneratorPage.css';

const WEATHER_ICONS: Record<WeatherCondition, typeof Sun> = {
  caluroso: Sun,
  templado: CloudSun,
  frio: Snowflake,
  lluvioso: CloudRain,
};

export function GeneratorPage() {
  const [occasion, setOccasion] = useState<GeneratorOccasion>('casual');
  const [weather, setWeather] = useState<WeatherCondition>('templado');

  const selectedOccasionLabel =
    GENERATOR_OCCASIONS.find((o) => o.value === occasion)?.label ?? 'Casual';
  const selectedWeatherObj = WEATHER_CONDITIONS.find((w) => w.value === weather);

  return (
    <div className="generator-page">
      <PageHeader
        eyebrow="Motor basado en reglas · V1.0"
        title="¿Qué me pongo hoy?"
        subtitle="Selecciona ocasión y clima para calcular las 5 mejores combinaciones usando únicamente tus prendas limpias."
      />

      {/* Panel interactivo de parámetros */}
      <section className="generator-controls surface-card" aria-label="Parámetros de recomendación">
        <div className="control-group">
          <div className="control-header">
            <h2>1. Ocasión</h2>
            <span className="weight-badge">Peso {GENERATOR_SCORE_WEIGHTS.occasion}%</span>
          </div>
          <div className="occasion-grid" role="radiogroup" aria-label="Seleccionar ocasión">
            {GENERATOR_OCCASIONS.map((item) => (
              <button
                key={item.value}
                type="button"
                role="radio"
                aria-checked={occasion === item.value}
                className={`choice-pill ${occasion === item.value ? 'is-selected' : ''}`}
                onClick={() => setOccasion(item.value)}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="control-group">
          <div className="control-header">
            <h2>2. Clima (selección manual V1.0)</h2>
            <span className="weight-badge">Peso {GENERATOR_SCORE_WEIGHTS.weather}%</span>
          </div>
          <div className="weather-grid" role="radiogroup" aria-label="Seleccionar clima">
            {WEATHER_CONDITIONS.map((item) => {
              const Icon = WEATHER_ICONS[item.value];
              const isSelected = weather === item.value;
              return (
                <button
                  key={item.value}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  className={`weather-card ${isSelected ? 'is-selected' : ''}`}
                  onClick={() => setWeather(item.value)}
                >
                  <span className="weather-card-icon" aria-hidden="true">
                    <Icon size={20} strokeWidth={1.85} />
                  </span>
                  <strong>{item.label}</strong>
                  <span>{item.hint}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Resumen transparente del algoritmo de puntuación */}
        <div className="weights-summary" aria-label="Desglose del algoritmo">
          <div className="weights-title">
            <Sparkles size={15} />
            <span>
              Criterios activos para <strong>{selectedOccasionLabel}</strong> · clima{' '}
              <strong>{selectedWeatherObj?.label}</strong>
            </span>
          </div>
          <div className="weights-bars">
            <span>Ocasión {GENERATOR_SCORE_WEIGHTS.occasion}%</span>
            <span>Clima {GENERATOR_SCORE_WEIGHTS.weather}%</span>
            <span>Colores {GENERATOR_SCORE_WEIGHTS.color}%</span>
            <span>Limpieza {GENERATOR_SCORE_WEIGHTS.availability}%</span>
            <span>Frecuencia {GENERATOR_SCORE_WEIGHTS.recency}%</span>
          </div>
        </div>
      </section>

      {/* Mensaje explicativo cuando aún no hay prendas limpias registradas */}
      <EmptyState
        icon={<Shirt size={24} />}
        title="No hay suficientes prendas limpias para generar combinaciones"
        description="El generador nunca inventa ropa: utiliza exclusivamente prendas marcadas como limpias en tu clóset. Registra al menos una prenda superior, una inferior y calzado en las Etapas 4–7 para obtener tus 5 mejores recomendaciones."
        action={
          <Link to="/closet" className="btn btn-primary btn-sm">
            Ir a Mi clóset
          </Link>
        }
      />
    </div>
  );
}
