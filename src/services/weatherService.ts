import type { WeatherCondition, WeatherSnapshot } from '../types/domain';

/**
 * Contrato extensible para integrar una API meteorológica real en versiones futuras (V2+).
 * En V1.0 se utiliza selección manual, devolviendo el mismo WeatherSnapshot que
 * consumiría una integración con Open-Meteo / OpenWeather.
 */
export interface WeatherProvider {
  readonly id: 'manual' | 'api';
  getCurrentWeather(fallbackCondition: WeatherCondition): Promise<WeatherSnapshot>;
}

export function createManualWeatherSnapshot(
  condition: WeatherCondition
): WeatherSnapshot {
  return {
    condition,
    source: 'manual',
    updatedAt: new Date().toISOString(),
  };
}

export const manualWeatherProvider: WeatherProvider = {
  id: 'manual',
  async getCurrentWeather(condition: WeatherCondition) {
    return createManualWeatherSnapshot(condition);
  },
};
