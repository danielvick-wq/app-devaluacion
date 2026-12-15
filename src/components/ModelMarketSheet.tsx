import React, { useEffect, useId, useMemo, useState } from 'react';
import { Line } from 'react-chartjs-2';
import '../lib/chartSetup';
import type { ChartOptions, TooltipItem } from 'chart.js';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Database,
  Gauge,
  GitCompare,
  Layers,
  ShieldCheck,
  TrendingDown,
  Users,
  Wrench,
  X
} from 'lucide-react';
import type {
  FuelType,
  IssueSeverity,
  OfficialSicFasecoldaVehicle,
  TransmissionType,
  UseCaseType
} from '../types/vehicle';
import { formatCurrency, formatNumber } from '../lib/depreciationEngine';
import { convertFromCOP } from '../lib/recommendationEngine';

export interface ModelMarketSheetProps {
  vehicle: OfficialSicFasecoldaVehicle;
  currency: 'COP' | 'USD';
  onClose: () => void;
  onLoadInValuator: (v: OfficialSicFasecoldaVehicle, targetYear?: number) => void;
  onAddToComparison: (v: OfficialSicFasecoldaVehicle, targetYear?: number) => void;
}

const REFERENCE_YEAR = 2026;
const SOURCE_LABEL = 'Referencia Local SIC/Fasecolda + Mercado Curado';

const FUEL_LABELS: Record<FuelType, string> = {
  gasolina: 'Gasolina',
  diesel: 'Diésel',
  hibrido: 'Híbrido',
  electrico: '100% Eléctrico'
};

const TRANSMISSION_LABELS: Record<TransmissionType, string> = {
  automatico: 'Automático',
  mecanico: 'Mecánico',
  cvt: 'CVT'
};

const USE_CASE_LABELS: Record<UseCaseType, string> = {
  ciudad: 'Ciudad',
  carretera: 'Carretera',
  trabajo: 'Trabajo',
  familia: 'Familia'
};

function getIssueSeverityBadge(severity: IssueSeverity): {
  label: string;
  className: string;
} {
  switch (severity) {
    case 'critica':
      return {
        label: 'Crítica',
        className: 'bg-rose-500/15 text-rose-300 border-rose-500/40'
      };
    case 'moderada':
      return {
        label: 'Moderada',
        className: 'bg-amber-500/15 text-amber-300 border-amber-500/40'
      };
    case 'leve':
      return {
        label: 'Leve',
        className: 'bg-slate-800 text-slate-300 border-slate-600'
      };
  }
}

function getFasecoldaTheoreticalCop(
  vehicle: OfficialSicFasecoldaVehicle,
  modelYear: number
): number {
  const age = Math.max(1, Math.min(10, REFERENCE_YEAR - modelYear));
  const retentionPct =
    vehicle.historicalRetentionPct[age - 1] ??
    vehicle.historicalRetentionPct[vehicle.historicalRetentionPct.length - 1] ??
    50;
  return Math.round(vehicle.referencePriceNew * (retentionPct / 100));
}

export const ModelMarketSheet: React.FC<ModelMarketSheetProps> = ({
  vehicle,
  currency,
  onClose,
  onLoadInValuator,
  onAddToComparison
}) => {
  const titleId = useId();

  const benchmarks = useMemo(
    () =>
      [...(vehicle.marketSnapshot?.yearBenchmarks ?? [])].sort(
        (a, b) => a.year - b.year
      ),
    [vehicle]
  );

  const [selectedYear, setSelectedYear] = useState<number | undefined>(() => {
    const latest = benchmarks[benchmarks.length - 1];
    return latest ? latest.year : undefined;
  });

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const activeYear =
    selectedYear === undefined
      ? undefined
      : benchmarks.some((b) => b.year === selectedYear)
        ? selectedYear
        : benchmarks[benchmarks.length - 1]?.year;

  const activeBenchmark = useMemo(
    () =>
      activeYear !== undefined
        ? benchmarks.find((b) => b.year === activeYear)
        : undefined,
    [activeYear, benchmarks]
  );

  const formatMoney = (amountCop: number) =>
    formatCurrency(convertFromCOP(amountCop, currency), currency);

  const avgSaleDays =
    vehicle.marketSnapshot?.avgSaleDays ?? vehicle.resaleDaysAverage ?? 25;
  const observedDecayPct =
    vehicle.marketSnapshot?.observedMarketDecayPct ??
    vehicle.typicalAnnualDecayPct;
  const strengths = vehicle.strengths ?? vehicle.pros ?? [];
  const knownIssues = vehicle.knownIssues ?? [];

  const activeFasecoldaCop =
    activeYear !== undefined
      ? getFasecoldaTheoreticalCop(vehicle, activeYear)
      : vehicle.referencePriceNew;

  const streetVsFasecoldaDeltaPct =
    activeBenchmark && activeFasecoldaCop > 0
      ? Number(
          (
            ((activeBenchmark.median - activeFasecoldaCop) /
              activeFasecoldaCop) *
            100
          ).toFixed(1)
        )
      : 0;

  const chartData = useMemo(() => {
    const labels = benchmarks.map((b) => String(b.year));
    const medianData = benchmarks.map((b) => convertFromCOP(b.median, currency));
    const p25Data = benchmarks.map((b) => convertFromCOP(b.p25, currency));
    const p75Data = benchmarks.map((b) => convertFromCOP(b.p75, currency));
    const fasecoldaData = benchmarks.map((b) =>
      convertFromCOP(getFasecoldaTheoreticalCop(vehicle, b.year), currency)
    );

    return {
      labels,
      datasets: [
        {
          label: 'Mediana Calle (Mercado)',
          data: medianData,
          borderColor: '#10B981',
          backgroundColor: 'rgba(16, 185, 129, 0.08)',
          fill: false,
          tension: 0.28,
          borderWidth: 2.5,
          pointBackgroundColor: benchmarks.map((b) =>
            b.year === activeYear ? '#34D399' : '#10B981'
          ),
          pointRadius: benchmarks.map((b) => (b.year === activeYear ? 6 : 3.5)),
          pointHoverRadius: 7
        },
        {
          label: 'Cuartil P25 (Entrada)',
          data: p25Data,
          borderColor: '#34D399',
          backgroundColor: 'transparent',
          borderDash: [4, 4],
          borderWidth: 1.5,
          tension: 0.28,
          pointRadius: 2.5
        },
        {
          label: 'Cuartil P75 (Tope)',
          data: p75Data,
          borderColor: '#F59E0B',
          backgroundColor: 'transparent',
          borderDash: [4, 4],
          borderWidth: 1.5,
          tension: 0.28,
          pointRadius: 2.5
        },
        {
          label: 'Valor Teórico Fasecolda',
          data: fasecoldaData,
          borderColor: '#6366F1',
          backgroundColor: 'transparent',
          borderWidth: 2,
          tension: 0.25,
          pointRadius: 3.5,
          pointBackgroundColor: '#818CF8'
        }
      ]
    };
  }, [activeYear, benchmarks, currency, vehicle]);

  const chartOptions = useMemo<ChartOptions<'line'>>(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      interaction: {
        mode: 'index',
        intersect: false
      },
      plugins: {
        legend: {
          position: 'top',
          align: 'end',
          labels: {
            boxWidth: 12,
            boxHeight: 12,
            usePointStyle: true,
            color: '#94A3B8',
            font: {
              size: 11
            }
          }
        },
        tooltip: {
          backgroundColor: '#0F172A',
          titleColor: '#F8FAFC',
          bodyColor: '#E2E8F0',
          borderColor: '#334155',
          borderWidth: 1,
          padding: 10,
          callbacks: {
            label: (context: TooltipItem<'line'>) => {
              const label = context.dataset.label ?? '';
              const val = context.parsed.y ?? 0;
              return ` ${label}: ${formatCurrency(val, currency)}`;
            }
          }
        }
      },
      scales: {
        x: {
          grid: {
            color: '#1E293B'
          },
          ticks: {
            color: '#94A3B8',
            font: {
              size: 11
            }
          }
        },
        y: {
          grid: {
            color: '#1E293B'
          },
          ticks: {
            color: '#64748B',
            font: {
              size: 11
            },
            callback: (value: string | number) => {
              const num = Number(value);
              if (currency === 'COP') {
                return `$${(num / 1000000).toFixed(0)}M`;
              }
              return `$${(num / 1000).toFixed(0)}k`;
            }
          }
        }
      }
    }),
    [currency]
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
      className="fixed inset-0 z-50 overflow-y-auto bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 animate-modal-backdrop"
    >
      <div className="bg-[#0F172A] border border-slate-700/90 w-full max-w-4xl max-h-[90vh] rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-modal-content">
        {/* Header del Modal */}
        <div className="bg-[#090D16] px-5 sm:px-6 py-4 border-b border-slate-800 flex items-start justify-between gap-4 shrink-0">
          <div className="space-y-2 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-indigo-500/15 text-indigo-300 border border-indigo-500/40">
                {vehicle.code}
              </span>
              <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-slate-800 text-slate-200 border border-slate-700">
                {vehicle.category}
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium bg-emerald-500/10 text-emerald-300 border border-emerald-500/30">
                <Database className="h-3 w-3" />
                <span>{SOURCE_LABEL}</span>
              </span>
            </div>

            <div>
              <h2
                id={titleId}
                className="text-lg sm:text-xl font-bold text-slate-50 tracking-tight"
              >
                {vehicle.brand} {vehicle.line}
              </h2>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400 mt-1">
                <span>{FUEL_LABELS[vehicle.fuelType]}</span>
                <span aria-hidden="true">•</span>
                <span>Transmisión {TRANSMISSION_LABELS[vehicle.transmission]}</span>
                <span aria-hidden="true">•</span>
                <span className="inline-flex items-center gap-1">
                  <Users className="h-3.5 w-3.5 text-slate-400" />
                  <span className="font-mono tabular-nums">{vehicle.passengers}</span> puestos
                </span>
              </div>
            </div>

            {vehicle.useCases.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                {vehicle.useCases.map((uc) => (
                  <span
                    key={uc}
                    className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-slate-900 text-slate-300 border border-slate-700/80"
                  >
                    {USE_CASE_LABELS[uc]}
                  </span>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ficha técnica de mercado"
            className="p-2 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 border border-transparent hover:border-slate-700 transition-[transform,background-color,color] duration-150 active:scale-[0.95] ease-out shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Contenido Scrolleable */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {/* Selector Interactivo Año-Modelo + 0 km */}
          <section className="bg-[#090D16] border border-slate-800 rounded-xl p-4 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                  <Layers className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Referencia de Mercado por Año-Modelo</span>
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Selecciona un año comercial para inspeccionar cuartiles de calle o 0 km para el valor base V₀.
                </p>
              </div>

              <div
                className="flex flex-wrap items-center gap-1.5"
                role="group"
                aria-label="Selector de año modelo"
              >
                <button
                  type="button"
                  onClick={() => setSelectedYear(undefined)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-mono tabular-nums font-semibold border transition-[transform,background-color,color,border-color] duration-150 active:scale-[0.97] ${
                    activeYear === undefined
                      ? 'bg-emerald-600 border-emerald-500 text-white shadow-sm'
                      : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
                  }`}
                >
                  0 km
                </button>
                {benchmarks.map((b) => (
                  <button
                    key={b.year}
                    type="button"
                    onClick={() => setSelectedYear(b.year)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-mono tabular-nums font-semibold border transition-[transform,background-color,color,border-color] duration-150 active:scale-[0.97] ${
                      activeYear === b.year
                        ? 'bg-emerald-600 border-emerald-500 text-white shadow-sm'
                        : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    {b.year}
                  </button>
                ))}
              </div>
            </div>

            {activeBenchmark ? (
              <div className="space-y-3">
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                  <div className="bg-slate-900/90 border border-slate-800 rounded-lg p-3">
                    <span className="text-[10px] uppercase tracking-wider text-slate-400 block">
                      Mínimo
                    </span>
                    <span className="text-sm font-bold text-slate-200 font-mono tabular-nums mt-0.5 block">
                      {formatMoney(activeBenchmark.min)}
                    </span>
                  </div>
                  <div className="bg-slate-900/90 border border-emerald-500/30 rounded-lg p-3">
                    <span className="text-[10px] uppercase tracking-wider text-emerald-400 block">
                      Cuartil P25
                    </span>
                    <span className="text-sm font-bold text-emerald-300 font-mono tabular-nums mt-0.5 block">
                      {formatMoney(activeBenchmark.p25)}
                    </span>
                  </div>
                  <div className="bg-emerald-950/30 border border-emerald-500/50 rounded-lg p-3">
                    <span className="text-[10px] uppercase tracking-wider text-emerald-300 block">
                      Mediana Calle
                    </span>
                    <span className="text-base font-bold text-emerald-400 font-mono tabular-nums mt-0.5 block">
                      {formatMoney(activeBenchmark.median)}
                    </span>
                  </div>
                  <div className="bg-slate-900/90 border border-amber-500/30 rounded-lg p-3">
                    <span className="text-[10px] uppercase tracking-wider text-amber-400 block">
                      Cuartil P75
                    </span>
                    <span className="text-sm font-bold text-amber-300 font-mono tabular-nums mt-0.5 block">
                      {formatMoney(activeBenchmark.p75)}
                    </span>
                  </div>
                  <div className="bg-slate-900/90 border border-slate-800 rounded-lg p-3 col-span-2 sm:col-span-1">
                    <span className="text-[10px] uppercase tracking-wider text-slate-400 block">
                      Máximo
                    </span>
                    <span className="text-sm font-bold text-slate-200 font-mono tabular-nums mt-0.5 block">
                      {formatMoney(activeBenchmark.max)}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs bg-slate-900/70 border border-slate-800 rounded-lg px-3.5 py-2.5">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-300">
                    <span>
                      Kilometraje típico:{' '}
                      <strong className="font-mono tabular-nums text-slate-100">
                        {formatNumber(activeBenchmark.typicalKm)} km
                      </strong>
                    </span>
                    <span>
                      Muestra analizada:{' '}
                      <strong className="font-mono tabular-nums text-cyan-300">
                        {formatNumber(activeBenchmark.sampleCount)} referencias
                      </strong>
                    </span>
                  </div>

                  <div className="text-slate-300">
                    Fasecolda teórico ({activeBenchmark.year}):{' '}
                    <strong className="font-mono tabular-nums text-indigo-300">
                      {formatMoney(activeFasecoldaCop)}
                    </strong>{' '}
                    <span
                      className={`font-mono tabular-nums text-[11px] ml-1 ${
                        streetVsFasecoldaDeltaPct <= 0
                          ? 'text-emerald-400'
                          : 'text-amber-400'
                      }`}
                    >
                      ({streetVsFasecoldaDeltaPct >= 0 ? '+' : ''}
                      {streetVsFasecoldaDeltaPct}%)
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="bg-slate-900/90 border border-emerald-500/35 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <span className="text-[11px] uppercase tracking-wider text-emerald-400 font-semibold block">
                    Referencia Oficial 0 km (V₀ Actuarial)
                  </span>
                  <span className="text-2xl font-bold text-slate-50 font-mono tabular-nums mt-1 block">
                    {formatMoney(vehicle.referencePriceNew)}
                  </span>
                  <p className="text-xs text-slate-400 mt-1">
                    Precio base de lista 0 km preservado como V₀ para el cálculo de proyecciones actuariales.
                  </p>
                </div>
                <div className="flex flex-col sm:items-end gap-1 text-xs text-slate-300">
                  <span>
                    Kilometraje: <strong className="font-mono tabular-nums">0 km</strong>
                  </span>
                  <span>
                    Retención Año 1:{' '}
                    <strong className="font-mono tabular-nums text-emerald-400">
                      {vehicle.historicalRetentionPct[0]}%
                    </strong>
                  </span>
                </div>
              </div>
            )}
          </section>

          {/* Gráfico Chart.js: Precios de Calle vs Valor Teórico Fasecolda */}
          <section className="bg-[#090D16] border border-slate-800 rounded-xl p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                  Precios de Calle (P25 / Mediana / P75) vs. Valor Teórico Fasecolda
                </h3>
                <p className="text-[11px] text-slate-400">
                  Comparativa multi-año en {currency} entre transacciones observadas y retención oficial Fasecolda.
                </p>
              </div>
              <span className="text-[11px] font-mono tabular-nums text-slate-400">
                V₀ ref: {formatMoney(vehicle.referencePriceNew)}
              </span>
            </div>

            {benchmarks.length > 0 ? (
              <div className="h-[260px] w-full">
                <Line data={chartData} options={chartOptions} />
              </div>
            ) : (
              <div className="h-[140px] flex items-center justify-center text-xs text-slate-400 border border-dashed border-slate-800 rounded-lg">
                No hay series históricas multi-año disponibles para este modelo.
              </div>
            )}
          </section>

          {/* Strip de Depreciación & Liquidez */}
          <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-[#1E293B]/60 border border-slate-700/70 rounded-xl p-3.5">
              <div className="flex items-center justify-between text-[11px] text-slate-400 uppercase tracking-wider">
                <span>Decaimiento Fasecolda</span>
                <TrendingDown className="h-3.5 w-3.5 text-indigo-400" />
              </div>
              <p className="text-lg font-bold text-slate-100 font-mono tabular-nums mt-1">
                {vehicle.typicalAnnualDecayPct.toFixed(1)}% / año
              </p>
              <span className="text-[11px] text-slate-400">Tasa teórica post-año 1</span>
            </div>

            <div className="bg-[#1E293B]/60 border border-slate-700/70 rounded-xl p-3.5">
              <div className="flex items-center justify-between text-[11px] text-slate-400 uppercase tracking-wider">
                <span>Decaimiento Calle</span>
                <Gauge className="h-3.5 w-3.5 text-cyan-400" />
              </div>
              <p className="text-lg font-bold text-cyan-300 font-mono tabular-nums mt-1">
                {observedDecayPct.toFixed(1)}% / año
              </p>
              <span className="text-[11px] text-slate-400">Observado en mercado usado</span>
            </div>

            <div className="bg-[#1E293B]/60 border border-slate-700/70 rounded-xl p-3.5">
              <div className="flex items-center justify-between text-[11px] text-slate-400 uppercase tracking-wider">
                <span>Rotación Vitrina</span>
                <Clock className="h-3.5 w-3.5 text-emerald-400" />
              </div>
              <p className="text-lg font-bold text-emerald-400 font-mono tabular-nums mt-1">
                ~{avgSaleDays} días
              </p>
              <span className="text-[11px] text-slate-400">
                Liquidez {vehicle.marketLiquidityScore}
              </span>
            </div>

            <div className="bg-[#1E293B]/60 border border-slate-700/70 rounded-xl p-3.5">
              <div className="flex items-center justify-between text-[11px] text-slate-400 uppercase tracking-wider">
                <span>Fiabilidad Taller</span>
                <Wrench className="h-3.5 w-3.5 text-amber-400" />
              </div>
              <p className="text-lg font-bold text-slate-100 font-mono tabular-nums mt-1">
                {vehicle.reliabilityScore.toFixed(1)} / 10
              </p>
              <span className="text-[11px] text-slate-400">Índice histórico en red</span>
            </div>
          </section>

          {/* Respaldo, Fortalezas y Fallas Críticas */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="space-y-4">
              {/* Respaldo y Garantía */}
              <div className="bg-[#090D16] border border-slate-800 rounded-xl p-4 space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200 flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-emerald-400" />
                  <span>Respaldo y Garantía en Colombia</span>
                </h3>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {vehicle.warrantySummary ??
                    'Garantía estándar de fabricante en red oficial autorizada en Colombia; verificar historial de mantenimientos en concesionario.'}
                </p>
              </div>

              {/* Fortalezas */}
              <div className="bg-[#090D16] border border-slate-800 rounded-xl p-4 space-y-2.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200 flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  <span>Fortalezas Clave</span>
                </h3>
                {strengths.length > 0 ? (
                  <ul className="space-y-2">
                    {strengths.map((item, idx) => (
                      <li
                        key={idx}
                        className="flex items-start gap-2 text-xs text-slate-300 leading-relaxed"
                      >
                        <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-emerald-400 shrink-0" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-slate-400">
                    Alta disponibilidad de referencia en tablas Fasecolda/SIC.
                  </p>
                )}
              </div>
            </div>

            {/* Fallas Críticas Conocidas */}
            <div className="bg-[#090D16] border border-slate-800 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200 flex items-center gap-1.5">
                  <AlertTriangle className="h-4 w-4 text-amber-400" />
                  <span>Fallas Críticas Conocidas</span>
                </h3>
                <span className="px-2 py-0.5 rounded text-[10px] font-mono tabular-nums bg-slate-900 text-slate-300 border border-slate-700">
                  {knownIssues.length} {knownIssues.length === 1 ? 'reporte' : 'reportes'}
                </span>
              </div>

              {knownIssues.length > 0 ? (
                <div className="space-y-2.5">
                  {knownIssues.map((issue, idx) => {
                    const badge = getIssueSeverityBadge(issue.gravedad);
                    return (
                      <div
                        key={idx}
                        className="bg-slate-900/80 border border-slate-800 rounded-lg p-3 space-y-1.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-100">
                            {issue.titulo}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded border text-[10px] font-semibold uppercase tracking-wide shrink-0 ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 leading-relaxed">
                          {issue.detalle}
                        </p>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="bg-emerald-950/20 border border-emerald-500/25 rounded-lg p-3 text-xs text-emerald-300">
                  Sin alertas mecánicas recurrentes graves reportadas en la base curada.
                </div>
              )}
            </div>
          </section>
        </div>

        {/* Footer de Acciones */}
        <div className="bg-[#090D16] px-5 sm:px-6 py-3.5 border-t border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          <div className="text-[11px] text-slate-400">
            Selección actual:{' '}
            <strong className="font-mono tabular-nums text-slate-200">
              {activeYear !== undefined ? `Modelo ${activeYear}` : '0 km (V₀)'}
            </strong>{' '}
            • Preserva <span className="font-mono text-emerald-400">V₀</span> oficial en el cálculo.
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => onAddToComparison(vehicle, activeYear)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold border border-slate-700 transition-[transform,background-color] duration-150 active:scale-[0.97] ease-out"
            >
              <GitCompare className="h-3.5 w-3.5 text-cyan-400" />
              <span>Añadir al Comparador</span>
            </button>

            <button
              type="button"
              onClick={() => onLoadInValuator(vehicle, activeYear)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shadow-sm transition-[transform,background-color] duration-150 active:scale-[0.97] ease-out"
            >
              <span>Cargar en Valuador Actuarial</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
