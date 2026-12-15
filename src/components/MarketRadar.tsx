import React, { useId, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BarChart3,
  Clock,
  Compass,
  Database,
  Eye,
  Filter,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  TrendingUp
} from 'lucide-react';
import { FASECOLDA_SIC_DATABASE } from '../data/sicFasecoldaData';
import { formatCurrency, formatNumber } from '../lib/depreciationEngine';
import {
  getMarketRadarOpportunities,
  getMarketRadarSummary
} from '../lib/marketValuationEngine';
import { convertFromCOP, convertToCOP } from '../lib/recommendationEngine';
import type { FuelType, OfficialSicFasecoldaVehicle } from '../types/vehicle';

export interface MarketRadarProps {
  currency: 'COP' | 'USD';
  onOpenModelSheet: (v: OfficialSicFasecoldaVehicle) => void;
  onLoadInValuator: (v: OfficialSicFasecoldaVehicle, targetYear?: number) => void;
}

const FUEL_LABELS: Record<FuelType, string> = {
  gasolina: 'Gasolina',
  diesel: 'Diésel',
  hibrido: 'Híbrido',
  electrico: 'Eléctrico'
};

const BUDGET_PRESETS_COP = [60000000, 90000000, 120000000, 160000000];

function getOpportunityScoreTone(score: number): {
  badge: string;
  text: string;
} {
  if (score >= 80) {
    return {
      badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
      text: 'text-emerald-400'
    };
  }
  if (score >= 68) {
    return {
      badge: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40',
      text: 'text-cyan-400'
    };
  }
  if (score >= 55) {
    return {
      badge: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
      text: 'text-amber-400'
    };
  }
  return {
    badge: 'bg-slate-800 text-slate-300 border-slate-700',
    text: 'text-slate-300'
  };
}

function getLatestMedianCop(vehicle: OfficialSicFasecoldaVehicle): number | undefined {
  const benchmarks = vehicle.marketSnapshot?.yearBenchmarks;
  if (!benchmarks || benchmarks.length === 0) return undefined;
  return benchmarks.reduce(
    (latest, current) => (current.year > latest.year ? current : latest),
    benchmarks[0]
  ).median;
}

export const MarketRadar: React.FC<MarketRadarProps> = ({
  currency,
  onOpenModelSheet,
  onLoadInValuator
}) => {
  const categorySelectId = useId();
  const maxBudgetInputId = useId();
  const minScoreInputId = useId();

  const [selectedCategory, setSelectedCategory] = useState<string>('Todas');
  const [maxBudgetCop, setMaxBudgetCop] = useState<number | undefined>(undefined);
  const [minScore, setMinScore] = useState<number>(0);

  const summary = useMemo(() => getMarketRadarSummary(), []);

  const vehicleByCode = useMemo(() => {
    const map = new Map<string, OfficialSicFasecoldaVehicle>();
    for (const item of FASECOLDA_SIC_DATABASE) {
      map.set(item.code, item);
    }
    return map;
  }, []);

  const categories = useMemo(
    () => [
      'Todas',
      ...Array.from(new Set(FASECOLDA_SIC_DATABASE.map((v) => v.category)))
    ],
    []
  );

  const featuredModels = useMemo(() => {
    return [...FASECOLDA_SIC_DATABASE]
      .sort((a, b) => {
        const rankA = a.commercialRank ?? 999;
        const rankB = b.commercialRank ?? 999;
        if (rankA !== rankB) return rankA - rankB;
        if (b.reliabilityScore !== a.reliabilityScore) {
          return b.reliabilityScore - a.reliabilityScore;
        }
        return (b.historicalRetentionPct[4] ?? 0) - (a.historicalRetentionPct[4] ?? 0);
      })
      .slice(0, 6);
  }, []);

  const opportunities = useMemo(
    () =>
      getMarketRadarOpportunities({
        category: selectedCategory,
        maxBudget: maxBudgetCop,
        minScore
      }),
    [selectedCategory, maxBudgetCop, minScore]
  );

  const formatMoney = (amountCop: number) =>
    formatCurrency(convertFromCOP(amountCop, currency), currency);

  const displayBudgetValue =
    maxBudgetCop !== undefined ? convertFromCOP(maxBudgetCop, currency) : '';

  const handleBudgetInputChange = (raw: string) => {
    const digits = raw.replace(/[^0-9]/g, '');
    if (!digits) {
      setMaxBudgetCop(undefined);
      return;
    }
    const parsed = Number(digits);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setMaxBudgetCop(undefined);
      return;
    }
    setMaxBudgetCop(convertToCOP(parsed, currency));
  };

  const hasActiveFilters =
    selectedCategory !== 'Todas' || maxBudgetCop !== undefined || minScore > 0;

  const handleResetFilters = () => {
    setSelectedCategory('Todas');
    setMaxBudgetCop(undefined);
    setMinScore(0);
  };

  return (
    <div className="space-y-6">
      {/* Encabezado Institucional */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="h-10 w-10 rounded-xl bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center text-emerald-400 shrink-0">
            <Compass className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-slate-100">
                Radar de Mercado Automotor Colombiano
              </h2>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium bg-emerald-500/10 text-emerald-300 border border-emerald-500/30">
                <Database className="h-3 w-3" />
                <span>{summary.sourceLabel}</span>
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-1 leading-relaxed">
              Detección cuantitativa de brechas entre cuartiles P25/Mediana de calle (2022–2024) y valor actuarial Fasecolda, liquidez en vitrina y modelos de mayor rotación.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {summary.topBrands.slice(0, 4).map((entry) => (
            <span
              key={entry.brand}
              className="px-2 py-1 rounded-md text-[10px] font-mono tabular-nums bg-slate-950 text-slate-300 border border-slate-800"
            >
              {entry.brand} ({entry.count})
            </span>
          ))}
        </div>
      </div>

      {/* Top 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span className="uppercase tracking-wider font-semibold text-[11px]">
              Modelos Cubiertos
            </span>
            <BarChart3 className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="text-2xl font-bold text-slate-50 font-mono tabular-nums mt-2">
            {formatNumber(summary.totalModels)}
          </p>
          <p className="text-[11px] text-slate-400 mt-1">
            Fichas técnicas multi-año en catálogo local
          </p>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span className="uppercase tracking-wider font-semibold text-[11px]">
              Referencias Analizadas
            </span>
            <TrendingUp className="h-4 w-4 text-cyan-400" />
          </div>
          <p className="text-2xl font-bold text-cyan-300 font-mono tabular-nums mt-2">
            {formatNumber(summary.totalSimulatedListings)}
          </p>
          <p className="text-[11px] text-slate-400 mt-1">
            En <span className="font-mono tabular-nums text-slate-300">{formatNumber(summary.totalYearBenchmarks)}</span> series año-modelo
          </p>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span className="uppercase tracking-wider font-semibold text-[11px]">
              Días Promedio Venta
            </span>
            <Clock className="h-4 w-4 text-amber-400" />
          </div>
          <p className="text-2xl font-bold text-amber-300 font-mono tabular-nums mt-2">
            ~{summary.avgResaleDays} días
          </p>
          <p className="text-[11px] text-slate-400 mt-1">
            Rotación media estimada en vitrina
          </p>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span className="uppercase tracking-wider font-semibold text-[11px]">
              Marcas Cubiertas
            </span>
            <Award className="h-4 w-4 text-indigo-400" />
          </div>
          <p className="text-2xl font-bold text-slate-50 font-mono tabular-nums mt-2">
            {formatNumber(summary.totalBrands)}
          </p>
          <p className="text-[11px] text-slate-400 mt-1">
            Líderes: {summary.topBrands.slice(0, 3).map((b) => b.brand).join(', ')}
          </p>
        </div>
      </div>

      {/* Modelos Destacados en Colombia */}
      <section className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-100 uppercase tracking-wide flex items-center gap-2">
              <Award className="h-4 w-4 text-emerald-400" />
              <span>Modelos Destacados en Colombia</span>
            </h3>
            <p className="text-xs text-slate-400">
              Top 6 por rotación comercial, fiabilidad mecánica y retención histórica a 5 años. Haz clic para abrir su ficha técnica.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {featuredModels.map((model, idx) => {
            const latestMedianCop = getLatestMedianCop(model);
            const saleDays =
              model.marketSnapshot?.avgSaleDays ?? model.resaleDaysAverage ?? 25;
            const issuesCount = model.knownIssues?.length ?? 0;

            return (
              <div
                key={model.code}
                className="bg-slate-900 border border-slate-800 hover:border-slate-700 rounded-xl p-4 flex flex-col justify-between gap-3 transition-colors shadow-sm"
              >
                <button
                  type="button"
                  onClick={() => onOpenModelSheet(model)}
                  className="w-full text-left space-y-3 group rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 mb-1">
                        <span className="px-2 py-0.5 rounded text-[10px] font-mono tabular-nums font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/35">
                          #{model.commercialRank ?? idx + 1} Comercial
                        </span>
                        <span className="px-2 py-0.5 rounded text-[10px] bg-slate-800 text-slate-300 border border-slate-700">
                          {model.category}
                        </span>
                      </div>
                      <h4 className="text-sm font-bold text-slate-100 group-hover:text-emerald-300 transition-colors truncate">
                        {model.brand} {model.line}
                      </h4>
                      <span className="text-[11px] text-slate-400 font-mono">
                        {model.code} • {FUEL_LABELS[model.fuelType]}
                      </span>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="text-[10px] uppercase tracking-wider text-slate-400 block">
                        0 km ref.
                      </span>
                      <span className="text-sm font-bold text-slate-100 font-mono tabular-nums">
                        {formatMoney(model.referencePriceNew)}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 bg-slate-950/90 border border-slate-800/90 rounded-lg p-2.5 text-[11px]">
                    <div>
                      <span className="text-slate-400 block text-[10px]">
                        Retención 5a
                      </span>
                      <span className="font-bold text-emerald-400 font-mono tabular-nums">
                        {model.historicalRetentionPct[4]}%
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px]">
                        Rotación
                      </span>
                      <span className="font-bold text-cyan-300 font-mono tabular-nums">
                        ~{saleDays} d
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px]">
                        Fiabilidad
                      </span>
                      <span className="font-bold text-slate-100 font-mono tabular-nums">
                        {model.reliabilityScore.toFixed(1)}/10
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>
                      Mediana reciente:{' '}
                      <strong className="font-mono tabular-nums text-slate-200">
                        {latestMedianCop !== undefined
                          ? formatMoney(latestMedianCop)
                          : 'N/D'}
                      </strong>
                    </span>
                    <span className="font-mono tabular-nums text-slate-400">
                      {issuesCount} {issuesCount === 1 ? 'falla' : 'fallas'}
                    </span>
                  </div>
                </button>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800/80">
                  <button
                    type="button"
                    onClick={() => onOpenModelSheet(model)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-[11px] font-medium border border-slate-700 transition-[transform,background-color] duration-150 active:scale-[0.97]"
                  >
                    <Eye className="h-3.5 w-3.5 text-cyan-400" />
                    <span>Ver Ficha</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onLoadInValuator(model)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600/90 hover:bg-emerald-600 text-white text-[11px] font-semibold transition-[transform,background-color] duration-150 active:scale-[0.97]"
                  >
                    <span>Valuar</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Radar de Oportunidades y Brechas de Mercado */}
      <section className="space-y-4">
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-4 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-100 uppercase tracking-wide flex items-center gap-2">
                <SlidersHorizontal className="h-4 w-4 text-cyan-400" />
                <span>Radar de Oportunidades y Brechas de Mercado</span>
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Compara el cuartil de entrada (P25) en calle 2022–2024 frente al valor teórico actuarial Fasecolda.
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-300">
              {opportunities.length}{' '}
              {opportunities.length === 1 ? 'oportunidad' : 'oportunidades'}
            </span>
          </div>

          {/* Controles de Filtro */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end pt-2 border-t border-slate-800/80">
            <div className="md:col-span-4 space-y-1">
              <label
                htmlFor={categorySelectId}
                className="text-[11px] font-semibold text-slate-300 flex items-center gap-1.5"
              >
                <Filter className="h-3.5 w-3.5 text-slate-400" />
                <span>Segmento</span>
              </label>
              <select
                id={categorySelectId}
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
              >
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat === 'Todas' ? 'Todos los segmentos' : cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-4 space-y-1">
              <div className="flex items-center justify-between">
                <label
                  htmlFor={maxBudgetInputId}
                  className="text-[11px] font-semibold text-slate-300"
                >
                  Presupuesto Máximo P25 ({currency})
                </label>
                {maxBudgetCop !== undefined && (
                  <button
                    type="button"
                    onClick={() => setMaxBudgetCop(undefined)}
                    className="text-[10px] text-slate-400 hover:text-slate-200"
                  >
                    Sin límite
                  </button>
                )}
              </div>
              <input
                id={maxBudgetInputId}
                type="text"
                inputMode="numeric"
                value={
                  displayBudgetValue === ''
                    ? ''
                    : displayBudgetValue.toLocaleString('es-CO')
                }
                onChange={(e) => handleBudgetInputChange(e.target.value)}
                placeholder={
                  currency === 'COP'
                    ? 'Ej: 110.000.000 (sin límite)'
                    : 'Ej: 26.500 (sin límite)'
                }
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-100 font-mono tabular-nums placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="md:col-span-4 space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <label
                  htmlFor={minScoreInputId}
                  className="font-semibold text-slate-300"
                >
                  Puntaje Mínimo de Oportunidad
                </label>
                <span className="font-mono tabular-nums font-bold text-emerald-400">
                  {minScore}/100
                </span>
              </div>
              <input
                id={minScoreInputId}
                type="range"
                min={0}
                max={90}
                step={5}
                value={minScore}
                onChange={(e) => setMinScore(Number(e.target.value))}
                className="w-full accent-emerald-500 cursor-pointer"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-slate-400 mr-1">Topes rápidos:</span>
              {BUDGET_PRESETS_COP.map((presetCop) => {
                const active = maxBudgetCop === presetCop;
                const label =
                  currency === 'COP'
                    ? `$${Math.round(presetCop / 1000000)}M`
                    : formatMoney(presetCop);
                return (
                  <button
                    key={presetCop}
                    type="button"
                    onClick={() =>
                      setMaxBudgetCop(active ? undefined : presetCop)
                    }
                    className={`px-2 py-0.5 rounded text-[11px] font-mono tabular-nums border transition-colors ${
                      active
                        ? 'bg-emerald-600 border-emerald-500 text-white'
                        : 'bg-slate-950 border-slate-700 text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    ≤ {label}
                  </button>
                );
              })}
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1 text-[11px] text-emerald-400 hover:text-emerald-300 font-medium"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Restablecer filtros</span>
              </button>
            )}
          </div>
        </div>

        {/* Lista / Empty-state de Oportunidades */}
        {opportunities.length === 0 ? (
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-10 text-center space-y-3">
            <p className="text-sm font-semibold text-slate-200">
              Ninguna oportunidad cumple con los filtros aplicados.
            </p>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              Prueba ampliando el presupuesto máximo, bajando el puntaje mínimo o cambiando el segmento vehicular.
            </p>
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Limpiar filtros del radar</span>
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {opportunities.map((opp) => {
              const catalogVehicle = vehicleByCode.get(opp.code);
              const scoreTone = getOpportunityScoreTone(opp.opportunityScore);
              const spreadPositive = opp.favorableSpreadPct > 0;

              return (
                <div
                  key={`${opp.code}-${opp.modelYear}`}
                  className="bg-slate-900 border border-slate-800 hover:border-slate-700 rounded-xl p-4 shadow-sm transition-colors"
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    {/* Identidad y Argumento */}
                    <div className="space-y-1.5 min-w-0 lg:max-w-md">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded border text-[11px] font-mono tabular-nums font-bold ${scoreTone.badge}`}
                        >
                          Score {opp.opportunityScore}/100
                        </span>
                        <span className="px-2 py-0.5 rounded text-[10px] font-mono tabular-nums bg-slate-800 text-slate-200 border border-slate-700">
                          Modelo {opp.modelYear}
                        </span>
                        <span className="px-2 py-0.5 rounded text-[10px] bg-slate-950 text-slate-300 border border-slate-800">
                          {opp.category}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-mono tabular-nums border ${
                            spreadPositive
                              ? 'bg-emerald-950/50 text-emerald-300 border-emerald-700/60'
                              : 'bg-amber-950/50 text-amber-300 border-amber-700/60'
                          }`}
                        >
                          Brecha {spreadPositive ? '+' : ''}
                          {opp.favorableSpreadPct}%
                        </span>
                      </div>

                      <h4 className="text-sm font-bold text-slate-100">
                        {opp.brand} {opp.line}
                      </h4>
                      <p className="text-xs text-slate-400 leading-relaxed">
                        {opp.reason}
                      </p>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-400 pt-0.5">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3 text-slate-400" />
                          <span className="font-mono tabular-nums">
                            ~{opp.resaleDaysAverage} días
                          </span>{' '}
                          en vitrina
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <ShieldCheck className="h-3 w-3 text-emerald-400" />
                          Fiabilidad{' '}
                          <span className="font-mono tabular-nums text-slate-200">
                            {opp.reliabilityScore.toFixed(1)}/10
                          </span>
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <AlertTriangle className="h-3 w-3 text-amber-400" />
                          <span className="font-mono tabular-nums">
                            {opp.knownIssuesCount}
                          </span>{' '}
                          fallas
                        </span>
                      </div>
                    </div>

                    {/* Métricas de Precio y Brecha */}
                    <div className="grid grid-cols-3 gap-2.5 bg-slate-950 border border-slate-800 rounded-xl p-3 shrink-0">
                      <div>
                        <span className="text-[10px] uppercase tracking-wider text-emerald-400 block">
                          Entrada P25
                        </span>
                        <span className="text-xs sm:text-sm font-bold text-emerald-300 font-mono tabular-nums">
                          {formatMoney(opp.streetP25Price)}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase tracking-wider text-slate-400 block">
                          Mediana Calle
                        </span>
                        <span className="text-xs sm:text-sm font-bold text-slate-200 font-mono tabular-nums">
                          {formatMoney(opp.streetMedianPrice)}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase tracking-wider text-indigo-300 block">
                          Valor Actuarial
                        </span>
                        <span className="text-xs sm:text-sm font-bold text-indigo-300 font-mono tabular-nums">
                          {formatMoney(opp.actuarialFairValue)}
                        </span>
                      </div>
                    </div>

                    {/* Acciones 1-click */}
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={!catalogVehicle}
                        onClick={() => {
                          if (catalogVehicle) onOpenModelSheet(catalogVehicle);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-100 text-xs font-medium border border-slate-700 transition-[transform,background-color] duration-150 active:scale-[0.97]"
                      >
                        <Eye className="h-3.5 w-3.5 text-cyan-400" />
                        <span>Ver Ficha</span>
                      </button>

                      <button
                        type="button"
                        disabled={!catalogVehicle}
                        onClick={() => {
                          if (catalogVehicle) {
                            onLoadInValuator(catalogVehicle, opp.modelYear);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold shadow-sm transition-[transform,background-color] duration-150 active:scale-[0.97]"
                      >
                        <span>Valuar</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
