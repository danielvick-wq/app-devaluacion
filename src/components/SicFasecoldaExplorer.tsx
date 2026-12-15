import React, { useMemo, useState } from 'react';
import { FASECOLDA_SIC_DATABASE } from '../data/sicFasecoldaData';
import type {
  OfficialSicFasecoldaVehicle,
  TransmissionType,
  UseCaseType
} from '../types/vehicle';
import { formatCurrency } from '../lib/depreciationEngine';
import { convertFromCOP } from '../lib/recommendationEngine';
import { ModelMarketSheet } from './ModelMarketSheet';
import {
  AlertTriangle,
  ArrowRight,
  Database,
  Eye,
  Filter,
  RotateCcw,
  Search
} from 'lucide-react';

export interface SicFasecoldaExplorerProps {
  onSelectVehicleForValuation: (
    v: OfficialSicFasecoldaVehicle,
    targetYear?: number
  ) => void;
  currency: 'COP' | 'USD';
  onOpenModelSheet?: (v: OfficialSicFasecoldaVehicle) => void;
  onAddToComparison?: (
    v: OfficialSicFasecoldaVehicle,
    targetYear?: number
  ) => void;
}

const SOURCE_LABEL = 'Referencia Local SIC/Fasecolda + Mercado Curado';

const CATEGORIES = [
  'all',
  'SUV Compacta',
  'SUV Mediana',
  'Sedán',
  'Hatchback',
  'Camioneta Pick-Up',
  'Eléctrico/Híbrido',
  'Premium',
  'Utilitario'
];

const TRANSMISSION_OPTIONS: Array<{ value: 'all' | TransmissionType; label: string }> = [
  { value: 'all', label: 'Todas las transmisiones' },
  { value: 'automatico', label: 'Automático' },
  { value: 'mecanico', label: 'Mecánico' },
  { value: 'cvt', label: 'CVT' }
];

const USE_CASE_OPTIONS: Array<{ value: 'all' | UseCaseType; label: string }> = [
  { value: 'all', label: 'Todos los usos' },
  { value: 'ciudad', label: 'Ciudad' },
  { value: 'carretera', label: 'Carretera' },
  { value: 'trabajo', label: 'Trabajo' },
  { value: 'familia', label: 'Familia' }
];

function getLatestYearBenchmark(vehicle: OfficialSicFasecoldaVehicle) {
  const benchmarks = vehicle.marketSnapshot?.yearBenchmarks;
  if (!benchmarks || benchmarks.length === 0) return undefined;
  return benchmarks.reduce(
    (latest, current) => (current.year > latest.year ? current : latest),
    benchmarks[0]
  );
}

function getIssuesBadgeTone(vehicle: OfficialSicFasecoldaVehicle): string {
  const issues = vehicle.knownIssues ?? [];
  if (issues.length === 0) {
    return 'bg-slate-800/80 text-slate-400 border-slate-700 hover:bg-slate-700/70';
  }
  if (issues.some((issue) => issue.gravedad === 'critica')) {
    return 'bg-rose-950/70 text-rose-300 border-rose-700/80 hover:bg-rose-900/70';
  }
  return 'bg-amber-950/70 text-amber-300 border-amber-700/80 hover:bg-amber-900/70';
}

export const SicFasecoldaExplorer: React.FC<SicFasecoldaExplorerProps> = ({
  onSelectVehicleForValuation,
  currency,
  onOpenModelSheet,
  onAddToComparison
}) => {
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedFuel, setSelectedFuel] = useState<string>('all');
  const [selectedTransmission, setSelectedTransmission] = useState<'all' | TransmissionType>('all');
  const [selectedUseCase, setSelectedUseCase] = useState<'all' | UseCaseType>('all');
  const [inspectedVehicle, setInspectedVehicle] =
    useState<OfficialSicFasecoldaVehicle | null>(null);

  const filteredVehicles = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return FASECOLDA_SIC_DATABASE.filter((item) => {
      const matchesSearch =
        query === '' ||
        item.brand.toLowerCase().includes(query) ||
        item.line.toLowerCase().includes(query) ||
        item.code.toLowerCase().includes(query);

      const matchesCategory =
        selectedCategory === 'all' || item.category === selectedCategory;
      const matchesFuel =
        selectedFuel === 'all' || item.fuelType === selectedFuel;
      const matchesTransmission =
        selectedTransmission === 'all' ||
        item.transmission === selectedTransmission;
      const matchesUseCase =
        selectedUseCase === 'all' || item.useCases.includes(selectedUseCase);

      return (
        matchesSearch &&
        matchesCategory &&
        matchesFuel &&
        matchesTransmission &&
        matchesUseCase
      );
    });
  }, [
    searchTerm,
    selectedCategory,
    selectedFuel,
    selectedTransmission,
    selectedUseCase
  ]);

  const hasActiveFilters =
    searchTerm.trim() !== '' ||
    selectedCategory !== 'all' ||
    selectedFuel !== 'all' ||
    selectedTransmission !== 'all' ||
    selectedUseCase !== 'all';

  const handleResetFilters = () => {
    setSearchTerm('');
    setSelectedCategory('all');
    setSelectedFuel('all');
    setSelectedTransmission('all');
    setSelectedUseCase('all');
  };

  const handleOpenSheet = (vehicle: OfficialSicFasecoldaVehicle) => {
    if (onOpenModelSheet) {
      onOpenModelSheet(vehicle);
    } else {
      setInspectedVehicle(vehicle);
    }
  };

  const formatMoney = (amountCop: number) =>
    formatCurrency(convertFromCOP(amountCop, currency), currency);

  return (
    <div className="space-y-6">
      {/* Banner Informativo Normativo */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-sm space-y-2.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Database className="h-5 w-5 text-emerald-400 shrink-0" />
            <h3 className="text-sm font-bold text-slate-100 uppercase tracking-wide">
              Tablas Oficiales de Referencia: Fasecolda / SIC / MinTransporte
            </h3>
          </div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium bg-emerald-500/10 text-emerald-300 border border-emerald-500/30 self-start sm:self-auto">
            <span>{SOURCE_LABEL}</span>
          </span>
        </div>
        <p className="text-xs text-slate-400 leading-relaxed">
          En el ordenamiento jurídico y financiero colombiano (Superintendencia de Industria y Comercio, DIAN y Ministerio de Transporte), la <strong>Guía de Valores Fasecolda</strong> constituye el baremo actuarial estándar para la determinación de valores comerciales asegurables, liquidación de siniestros, indemnizaciones y bases gravables del impuesto sobre vehículos automotores.
        </p>
      </div>

      {/* Barra de Búsqueda y Filtros */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative w-full lg:w-80">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              aria-label="Buscar vehículo por marca, línea o código"
              placeholder="Buscar por marca, línea o código..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg pl-9 pr-3 py-1.5 text-xs text-slate-200 placeholder:text-slate-400 focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Filtro por Categoría */}
            <div className="flex items-center gap-1.5 text-xs">
              <Filter className="h-3.5 w-3.5 text-slate-400" />
              <select
                aria-label="Filtrar por categoría de automotor"
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="bg-slate-950 border border-slate-700 text-xs text-slate-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-emerald-500"
              >
                <option value="all">Todas las categorías</option>
                {CATEGORIES.filter((c) => c !== 'all').map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            {/* Filtro por Combustible */}
            <select
              aria-label="Filtrar por tipo de motorización o combustible"
              value={selectedFuel}
              onChange={(e) => setSelectedFuel(e.target.value)}
              className="bg-slate-950 border border-slate-700 text-xs text-slate-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-emerald-500"
            >
              <option value="all">Todos los combustibles</option>
              <option value="gasolina">Gasolina</option>
              <option value="diesel">Diésel</option>
              <option value="hibrido">Híbrido</option>
              <option value="electrico">100% Eléctrico</option>
            </select>

            {/* Filtro por Transmisión */}
            <select
              aria-label="Filtrar por tipo de transmisión"
              value={selectedTransmission}
              onChange={(e) =>
                setSelectedTransmission(
                  e.target.value as 'all' | TransmissionType
                )
              }
              className="bg-slate-950 border border-slate-700 text-xs text-slate-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-emerald-500"
            >
              {TRANSMISSION_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            {/* Filtro por Uso */}
            <select
              aria-label="Filtrar por caso de uso"
              value={selectedUseCase}
              onChange={(e) =>
                setSelectedUseCase(e.target.value as 'all' | UseCaseType)
              }
              className="bg-slate-950 border border-slate-700 text-xs text-slate-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-emerald-500"
            >
              {USE_CASE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1 border-t border-slate-800/80">
          <span>
            Mostrando{' '}
            <strong className="font-mono tabular-nums text-slate-200">
              {filteredVehicles.length}
            </strong>{' '}
            de{' '}
            <strong className="font-mono tabular-nums text-slate-200">
              {FASECOLDA_SIC_DATABASE.length}
            </strong>{' '}
            referencias oficiales
          </span>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1 text-emerald-400 hover:text-emerald-300 font-medium transition-colors"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Limpiar filtros</span>
            </button>
          )}
        </div>
      </div>

      {/* Tabla de Base de Datos */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-sm">
        {filteredVehicles.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm font-semibold text-slate-200">
              No hay vehículos que coincidan con los filtros seleccionados.
            </p>
            <p className="text-xs text-slate-400">
              Ajusta los criterios de búsqueda, transmisión o uso para explorar el catálogo SIC / Fasecolda.
            </p>
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600/90 hover:bg-emerald-600 text-white text-xs font-medium transition-colors"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Restablecer filtros</span>
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-950 text-slate-400 uppercase text-[10px] font-mono tracking-wider border-b border-slate-800">
                <tr>
                  <th className="py-3 px-4">Código / Modelo</th>
                  <th className="py-3 px-3">Segmento</th>
                  <th className="py-3 px-3 text-right">Precio 0 km Ref.</th>
                  <th className="py-3 px-3 text-right">Mediana Usado</th>
                  <th className="py-3 px-2 text-center">Año 1</th>
                  <th className="py-3 px-2 text-center">Año 2</th>
                  <th className="py-3 px-2 text-center">Año 3</th>
                  <th className="py-3 px-2 text-center">Año 5</th>
                  <th className="py-3 px-2 text-center">Año 10</th>
                  <th className="py-3 px-3 text-right">Tasa Media</th>
                  <th className="py-3 px-3 text-center">Liquidez</th>
                  <th className="py-3 px-3 text-center">Días Venta</th>
                  <th className="py-3 px-3 text-center">Fallas</th>
                  <th className="py-3 px-4 text-center">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 font-mono tabular-nums">
                {filteredVehicles.map((item) => {
                  const latestBenchmark = getLatestYearBenchmark(item);
                  const saleDays =
                    item.marketSnapshot?.avgSaleDays ??
                    item.resaleDaysAverage ??
                    25;
                  const issuesCount = item.knownIssues?.length ?? 0;

                  return (
                    <tr
                      key={item.code}
                      className="hover:bg-slate-800/40 text-slate-300 transition-colors"
                    >
                      <td className="py-3 px-4 font-sans font-medium">
                        <span className="text-[10px] font-mono text-slate-400 block">
                          {item.code}
                        </span>
                        <span className="text-slate-100 font-bold block">
                          {item.brand} {item.line}
                        </span>
                        <span className="text-[10px] text-slate-400 uppercase font-mono">
                          {item.fuelType} • {item.transmission}
                        </span>
                      </td>
                      <td className="py-3 px-3 font-sans">
                        <span className="px-2 py-0.5 rounded text-[10px] bg-slate-800 text-slate-300 border border-slate-700 whitespace-nowrap">
                          {item.category}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-bold text-slate-100 whitespace-nowrap">
                        {formatMoney(item.referencePriceNew)}
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        {latestBenchmark ? (
                          <div>
                            <span className="font-semibold text-emerald-300 block">
                              {formatMoney(latestBenchmark.median)}
                            </span>
                            <span className="text-[10px] text-slate-400 block">
                              Mod. {latestBenchmark.year}
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-500">—</span>
                        )}
                      </td>
                      <td className="py-3 px-2 text-center text-emerald-400 font-semibold">
                        {item.historicalRetentionPct[0]}%
                      </td>
                      <td className="py-3 px-2 text-center text-emerald-400/90">
                        {item.historicalRetentionPct[1]}%
                      </td>
                      <td className="py-3 px-2 text-center text-cyan-400">
                        {item.historicalRetentionPct[2]}%
                      </td>
                      <td className="py-3 px-2 text-center text-amber-400 font-semibold">
                        {item.historicalRetentionPct[4]}%
                      </td>
                      <td className="py-3 px-2 text-center text-rose-400">
                        {item.historicalRetentionPct[9]}%
                      </td>
                      <td className="py-3 px-3 text-right text-slate-200 whitespace-nowrap">
                        {item.typicalAnnualDecayPct}% / año
                      </td>
                      <td className="py-3 px-3 text-center font-sans">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                            item.marketLiquidityScore === 'Alta'
                              ? 'bg-emerald-950 text-emerald-400 border border-emerald-800'
                              : 'bg-amber-950 text-amber-400 border border-amber-800'
                          }`}
                        >
                          {item.marketLiquidityScore}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-center text-slate-200 whitespace-nowrap">
                        ~{saleDays} d
                      </td>
                      <td className="py-3 px-3 text-center">
                        <button
                          type="button"
                          onClick={() => handleOpenSheet(item)}
                          title={`Ver ${issuesCount} fallas conocidas en ficha técnica`}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-bold transition-colors ${getIssuesBadgeTone(item)}`}
                        >
                          {issuesCount > 0 && (
                            <AlertTriangle className="h-3 w-3 shrink-0" />
                          )}
                          <span>{issuesCount}</span>
                        </button>
                      </td>
                      <td className="py-3 px-4 text-center font-sans">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleOpenSheet(item)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-100 text-[11px] font-medium border border-slate-700 transition-[transform,background-color] duration-150 active:scale-[0.95] ease-out"
                          >
                            <Eye className="h-3 w-3 text-cyan-400" />
                            <span>Ver Ficha</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onSelectVehicleForValuation(item)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600/90 hover:bg-emerald-600 text-white text-[11px] font-medium transition-[transform,background-color] duration-150 active:scale-[0.95] ease-out shadow-sm"
                          >
                            <span>Valuar</span>
                            <ArrowRight className="h-3 w-3" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Fallback modal local cuando el padre aún no cablea onOpenModelSheet */}
      {!onOpenModelSheet && inspectedVehicle && (
        <ModelMarketSheet
          vehicle={inspectedVehicle}
          currency={currency}
          onClose={() => setInspectedVehicle(null)}
          onLoadInValuator={(vehicle, targetYear) => {
            setInspectedVehicle(null);
            onSelectVehicleForValuation(vehicle, targetYear);
          }}
          onAddToComparison={(vehicle, targetYear) => {
            setInspectedVehicle(null);
            if (onAddToComparison) {
              onAddToComparison(vehicle, targetYear);
            } else {
              onSelectVehicleForValuation(vehicle, targetYear);
            }
          }}
        />
      )}
    </div>
  );
};
