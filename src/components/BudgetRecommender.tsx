import React, { useState, useId } from 'react';
import type {
  OfficialSicFasecoldaVehicle,
  TransmissionType,
  UseCaseType,
  VehicleParameters
} from '../types/vehicle';
import {
  getBudgetRecommendations,
  getFilterOptionViabilityCounts,
  convertFromCOP,
  convertToCOP
} from '../lib/recommendationEngine';
import { calculateFinancialViability } from '../lib/marketValuationEngine';
import { formatCurrency } from '../lib/depreciationEngine';
import {
  Sparkles,
  TrendingDown,
  ShieldCheck,
  Clock,
  DollarSign,
  ArrowRight,
  Flame,
  SlidersHorizontal,
  CheckCircle2,
  Wrench,
  Info,
  AlertTriangle,
  Eye,
  RotateCcw,
  Calculator,
  ChevronDown,
  ChevronUp,
  Database
} from 'lucide-react';

interface BudgetRecommenderProps {
  onSelectVehicleForValuation: (v: OfficialSicFasecoldaVehicle, targetYear?: number) => void;
  onAddVehicleToComparison: (v: VehicleParameters) => void;
  onOpenModelSheet?: (code: string) => void;
  currency: 'COP' | 'USD';
  initialBudget?: number;
}

const SOURCE_LABEL = 'Referencia Local SIC/Fasecolda + Mercado Curado';

const BUDGET_PRESETS_COP = [
  { label: '$55M', value: 55000000, desc: 'Económicos / Entrada / Usados' },
  { label: '$75M', value: 75000000, desc: 'Sedanes & Crossovers' },
  { label: '$95M', value: 95000000, desc: 'SUVs & Compactos' },
  { label: '$120M', value: 120000000, desc: 'SUVs Top Ventas' },
  { label: '$140M', value: 140000000, desc: 'Híbridos Líderes' },
  { label: '$175M', value: 175000000, desc: 'SUVs Medianas / PHEV' },
  { label: '$240M', value: 240000000, desc: 'Pick-Ups 4x4 / Diésel' },
  { label: '$380M', value: 380000000, desc: 'Gama Alta / Blindaje' }
];

const CATEGORIES = [
  { id: 'all', label: 'Todas las categorías' },
  { id: 'SUV Compacta', label: 'SUV Compacta' },
  { id: 'SUV Mediana', label: 'SUV Mediana' },
  { id: 'Sedán', label: 'Sedán' },
  { id: 'Hatchback', label: 'Hatchback' },
  { id: 'Camioneta Pick-Up', label: 'Pick-Up 4x4' },
  { id: 'Eléctrico/Híbrido', label: 'Híbrido / Eléctrico' },
  { id: 'Premium', label: 'Premium / Lujo' },
  { id: 'Utilitario', label: 'Utilitario' }
];

const FUELS = [
  { id: 'all', label: 'Todos los combustibles' },
  { id: 'gasolina', label: 'Gasolina' },
  { id: 'diesel', label: 'Diésel (Pesado / 4x4)' },
  { id: 'hibrido', label: 'Híbrido (MHEV / HEV / PHEV)' },
  { id: 'electrico', label: '100% Eléctrico (BEV)' }
];

const USE_CASES: Array<{ id: UseCaseType | 'all'; label: string }> = [
  { id: 'all', label: 'Cualquier uso' },
  { id: 'ciudad', label: 'Ciudad' },
  { id: 'carretera', label: 'Carretera' },
  { id: 'familia', label: 'Familia' },
  { id: 'trabajo', label: 'Trabajo / Flota' }
];

const PASSENGER_OPTIONS: Array<{ value: string; min?: number; label: string }> = [
  { value: 'all', label: 'Cualquier capacidad' },
  { value: '2', min: 2, label: '2+ pasajeros' },
  { value: '4', min: 4, label: '4+ pasajeros' },
  { value: '5', min: 5, label: '5+ pasajeros' },
  { value: '7', min: 7, label: '7+ pasajeros' }
];

const TRANSMISSIONS: Array<{ id: TransmissionType | 'all'; label: string }> = [
  { id: 'all', label: 'Cualquier caja' },
  { id: 'automatico', label: 'Automático' },
  { id: 'mecanico', label: 'Mecánico' },
  { id: 'cvt', label: 'CVT' }
];

export const BudgetRecommender: React.FC<BudgetRecommenderProps> = ({
  onSelectVehicleForValuation,
  onAddVehicleToComparison,
  onOpenModelSheet,
  currency,
  initialBudget
}) => {
  const defaultBudgetCop =
    initialBudget && initialBudget > 10000000 ? initialBudget : 120000000;

  const [budgetInCOP, setBudgetInCOP] = useState<number>(defaultBudgetCop);
  const [tolerancePct, setTolerancePct] = useState<number>(0.15);
  const [mode, setMode] = useState<'new' | 'used' | 'both'>('both');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedFuel, setSelectedFuel] = useState<string>('all');
  const [selectedUseCase, setSelectedUseCase] = useState<UseCaseType | 'all'>('all');
  const [minPassengers, setMinPassengers] = useState<number | undefined>(undefined);
  const [selectedTransmission, setSelectedTransmission] = useState<TransmissionType | 'all'>('all');
  const [priority, setPriority] = useState<'commercial' | 'retention' | 'tco' | 'balanced'>('commercial');
  const [selectedTargetYear, setSelectedTargetYear] = useState<number>(3);

  // Estado de la calculadora de viabilidad financiera (panel colapsable)
  const [showViabilityPanel, setShowViabilityPanel] = useState<boolean>(false);
  const [customDownPaymentCop, setCustomDownPaymentCop] = useState<number | null>(null);
  const [termMonths, setTermMonths] = useState<number>(48);
  const [annualInterestRatePct, setAnnualInterestRatePct] = useState<number>(16.5);
  const [monthlyIncomeCop, setMonthlyIncomeCop] = useState<number>(12000000);

  const budgetInputId = useId();
  const categorySelectId = useId();
  const fuelSelectId = useId();
  const useCaseSelectId = useId();
  const passengersSelectId = useId();
  const transmissionSelectId = useId();
  const downPaymentInputId = useId();
  const termSelectId = useId();
  const rateInputId = useId();
  const incomeInputId = useId();

  const displayedBudget = convertFromCOP(budgetInCOP, currency);

  const recommendation = getBudgetRecommendations({
    budget: budgetInCOP,
    currency: 'COP',
    tolerancePct,
    selectedCategory,
    selectedFuel,
    priority,
    mode,
    useCase: selectedUseCase,
    minPassengers,
    transmission: selectedTransmission
  });

  const viabilityCounts = getFilterOptionViabilityCounts({
    budget: budgetInCOP,
    currency: 'COP',
    tolerancePct,
    selectedCategory,
    selectedFuel,
    mode,
    useCase: selectedUseCase,
    minPassengers,
    transmission: selectedTransmission
  });

  const primary = recommendation.primaryRecommendation;
  const alternatives = recommendation.alternativeRecommendations;

  const hasActiveSpecFilters =
    selectedCategory !== 'all' ||
    selectedFuel !== 'all' ||
    selectedUseCase !== 'all' ||
    minPassengers !== undefined ||
    selectedTransmission !== 'all';

  const handleResetFilters = () => {
    setSelectedCategory('all');
    setSelectedFuel('all');
    setSelectedUseCase('all');
    setMinPassengers(undefined);
    setSelectedTransmission('all');
    setMode('both');
    setTolerancePct(0.15);
    setCustomDownPaymentCop(null);
    if (budgetInCOP <= 0) {
      setBudgetInCOP(120000000);
    }
  };

  const handlePresetClick = (amountInCOP: number) => {
    setBudgetInCOP(amountInCOP);
    setCustomDownPaymentCop(null);
  };

  const handleBudgetChange = (raw: string) => {
    const clean = raw.replace(/[^0-9]/g, '');
    const num = Number(clean);
    if (!Number.isNaN(num)) {
      setBudgetInCOP(convertToCOP(num, currency));
      setCustomDownPaymentCop(null);
    }
  };

  const fmt = (amountInCOP: number) =>
    formatCurrency(convertFromCOP(amountInCOP, currency), currency);

  const targetProjection =
    primary?.analysis.projections.find((p) => p.year === selectedTargetYear) ??
    primary?.analysis.projections[2];

  // Cálculo de viabilidad financiera sobre la recomendación principal
  const effectiveDownPaymentCop = primary
    ? Math.min(
        primary.referenceMarketPrice,
        Math.max(0, customDownPaymentCop ?? Math.round(primary.referenceMarketPrice * 0.2))
      )
    : 0;
  const viabilityProjectionIndex =
    primary && primary.listingMode === 'used'
      ? Math.min(Math.max(1, primary.vehicleParams.currentAgeYears ?? 1), 10) - 1
      : 0;
  const viabilityProjection =
    primary?.analysis.projections[viabilityProjectionIndex] ??
    primary?.analysis.projections[0];
  const estimatedMonthlyOpExCop = viabilityProjection
    ? Math.round(viabilityProjection.annualOpEx / 12)
    : 0;
  const estimatedMonthlyDepreciationCop = viabilityProjection
    ? Math.round(viabilityProjection.monthlyDepreciationVal)
    : 0;

  const financialViability = primary
    ? calculateFinancialViability({
        vehiclePrice: primary.referenceMarketPrice,
        downPayment: effectiveDownPaymentCop,
        termMonths,
        annualInterestRatePct,
        monthlyNetIncome: monthlyIncomeCop,
        estimatedMonthlyOpEx: estimatedMonthlyOpExCop,
        estimatedMonthlyDepreciation: estimatedMonthlyDepreciationCop
      })
    : null;

  const viabilityBadgeStyles =
    financialViability?.viabilityStatus === 'holgado'
      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
      : financialViability?.viabilityStatus === 'ajustado'
        ? 'bg-amber-500/15 text-amber-300 border-amber-500/40'
        : 'bg-rose-500/15 text-rose-300 border-rose-500/40';

  return (
    <div className="space-y-6">
      {/* Banner Introductorio y Controles */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-sm space-y-4 relative overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="h-10 w-10 rounded-xl bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center text-emerald-400 shrink-0">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-100 flex flex-wrap items-center gap-2">
                <span>Asesor Inteligente de Compra por Presupuesto</span>
                <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-950 text-emerald-400 border border-emerald-800">
                  ACTUARIAL & MERCADO
                </span>
              </h2>
              <p className="text-xs text-slate-400">
                Compara vehículos nuevos (0 km) y usados de mercado en Colombia por liquidez comercial, retención patrimonial y costo de operación.
              </p>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-950 border border-slate-800 text-[10px] font-mono text-slate-400 shrink-0">
            <Database className="h-3 w-3 text-indigo-400" />
            <span>{SOURCE_LABEL}</span>
          </span>
        </div>

        {/* Panel de Entrada: Presupuesto, Tolerancia, Modalidad y Prioridad */}
        <div className="pt-1 grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
          {/* Input Principal de Presupuesto */}
          <div className="lg:col-span-4 space-y-1.5">
            <div className="flex justify-between items-center">
              <label
                htmlFor={budgetInputId}
                className="text-xs font-semibold text-slate-300 flex items-center gap-1.5"
              >
                <DollarSign className="h-4 w-4 text-emerald-400" />
                <span>Presupuesto ({currency}):</span>
              </label>
              <span className="text-xs font-mono tabular-nums font-bold text-emerald-400">
                {formatCurrency(displayedBudget, currency)}
              </span>
            </div>

            <div className="relative">
              <span className="absolute left-3 top-2.5 text-slate-500 text-sm font-mono font-bold">
                $
              </span>
              <input
                id={budgetInputId}
                type="text"
                value={displayedBudget ? displayedBudget.toLocaleString('es-CO') : ''}
                onChange={(e) => handleBudgetChange(e.target.value)}
                placeholder="Ej: 120.000.000"
                className="w-full bg-slate-950 border border-slate-700 rounded-xl pl-8 pr-4 py-2.5 text-sm text-slate-100 font-mono tabular-nums font-bold focus:outline-none focus:border-emerald-500 shadow-inner"
              />
            </div>
          </div>

          {/* Modalidad de Compra */}
          <div className="lg:col-span-3 space-y-1.5">
            <span className="text-xs text-slate-400 font-medium block">
              Modalidad de compra:
            </span>
            <div className="grid grid-cols-3 gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800 text-[11px] font-medium">
              {(
                [
                  { id: 'new', label: 'Nuevo (0 km)' },
                  { id: 'used', label: 'Usado' },
                  { id: 'both', label: 'Ambos' }
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setMode(opt.id);
                    setCustomDownPaymentCop(null);
                  }}
                  className={`py-1.5 px-1.5 rounded-lg text-center transition-colors duration-150 ${
                    mode === opt.id
                      ? 'bg-emerald-600 text-white font-bold shadow-sm'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Selector de Tolerancia de Rango */}
          <div className="lg:col-span-2 space-y-1.5">
            <label className="text-xs text-slate-400 font-medium flex items-center justify-between">
              <span>Tolerancia:</span>
              <span className="font-mono tabular-nums text-cyan-400 font-bold">
                ±{(tolerancePct * 100).toFixed(0)}%
              </span>
            </label>
            <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800 text-xs">
              {[0.1, 0.15, 0.2, 0.25].map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTolerancePct(t)}
                  className={`flex-1 py-1.5 rounded-lg text-center font-mono tabular-nums font-semibold transition-[transform,background-color,color] duration-100 active:scale-[0.96] ${
                    tolerancePct === t
                      ? 'bg-slate-800 text-emerald-400 border border-emerald-500/30'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  ±{(t * 100).toFixed(0)}%
                </button>
              ))}
            </div>
          </div>

          {/* Prioridad de Recomendación */}
          <div className="lg:col-span-3 space-y-1.5">
            <span className="text-xs text-slate-400 font-medium block">
              Priorizar por:
            </span>
            <div className="grid grid-cols-2 gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800 text-[11px] font-medium">
              {(
                [
                  { id: 'commercial', label: 'Más Comercial' },
                  { id: 'retention', label: 'Menor Deval.' },
                  { id: 'tco', label: 'Menor TCO' },
                  { id: 'balanced', label: 'Equilibrado' }
                ] as const
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setPriority(p.id);
                    setCustomDownPaymentCop(null);
                  }}
                  className={`py-1 px-2 rounded-lg text-center transition-colors duration-150 ${
                    priority === p.id
                      ? 'bg-emerald-600 text-white font-bold'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Presets Rápidos */}
        <div className="pt-2 border-t border-slate-800 flex flex-wrap items-center gap-2">
          <span className="text-[11px] text-slate-400 font-medium flex items-center gap-1">
            <Flame className="h-3.5 w-3.5 text-amber-400" />
            <span>Presupuestos Populares:</span>
          </span>
          {BUDGET_PRESETS_COP.map((preset) => {
            const isSelected = budgetInCOP === preset.value;
            return (
              <button
                key={preset.label}
                type="button"
                onClick={() => handlePresetClick(preset.value)}
                className={`px-2.5 py-1 rounded-lg text-xs font-mono tabular-nums transition-[transform,background-color] duration-100 active:scale-[0.96] ${
                  isSelected
                    ? 'bg-emerald-600 text-white font-bold shadow-sm'
                    : 'bg-slate-950 hover:bg-slate-800 text-slate-300 border border-slate-800'
                }`}
                title={preset.desc}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        {/* Filtros Extendidos con Conteos de Viabilidad */}
        <div className="pt-2 border-t border-slate-800/80 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs text-slate-300 font-medium">
              <SlidersHorizontal className="h-3.5 w-3.5 text-emerald-400" />
              <span>Filtros de viabilidad en rango:</span>
              <span className="font-mono tabular-nums text-[11px] text-slate-400">
                ({viabilityCounts.totalMatches} en rango estricto • {recommendation.totalMatches} evaluados)
              </span>
            </div>

            {hasActiveSpecFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-medium border border-slate-700 transition-colors"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Limpiar filtros</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs">
            {/* Segmento */}
            <div>
              <label htmlFor={categorySelectId} className="text-[10px] uppercase tracking-wider text-slate-400 font-mono block mb-1">
                Segmento
              </label>
              <select
                id={categorySelectId}
                value={selectedCategory}
                onChange={(e) => {
                  setSelectedCategory(e.target.value);
                  setCustomDownPaymentCop(null);
                }}
                className="w-full bg-slate-950 border border-slate-700 text-xs text-slate-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-emerald-500 font-mono tabular-nums"
              >
                {CATEGORIES.map((c) => {
                  const count =
                    c.id === 'all'
                      ? viabilityCounts.totalMatches
                      : (viabilityCounts.categories[c.id] ?? 0);
                  const isDisabled = c.id !== 'all' && count === 0 && selectedCategory !== c.id;
                  return (
                    <option key={c.id} value={c.id} disabled={isDisabled}>
                      {c.id === 'all' ? c.label : `${c.label} (${count})`}
                    </option>
                  );
                })}
              </select>
            </div>

            {/* Motorización */}
            <div>
              <label htmlFor={fuelSelectId} className="text-[10px] uppercase tracking-wider text-slate-400 font-mono block mb-1">
                Motorización
              </label>
              <select
                id={fuelSelectId}
                value={selectedFuel}
                onChange={(e) => {
                  setSelectedFuel(e.target.value);
                  setCustomDownPaymentCop(null);
                }}
                className="w-full bg-slate-950 border border-slate-700 text-xs text-slate-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-emerald-500 font-mono tabular-nums"
              >
                {FUELS.map((f) => {
                  const count =
                    f.id === 'all'
                      ? viabilityCounts.totalMatches
                      : (viabilityCounts.fuels[f.id] ?? 0);
                  const isDisabled = f.id !== 'all' && count === 0 && selectedFuel !== f.id;
                  return (
                    <option key={f.id} value={f.id} disabled={isDisabled}>
                      {f.id === 'all' ? f.label : `${f.label} (${count})`}
                    </option>
                  );
                })}
              </select>
            </div>

            {/* Uso */}
            <div>
              <label htmlFor={useCaseSelectId} className="text-[10px] uppercase tracking-wider text-slate-400 font-mono block mb-1">
                Uso principal
              </label>
              <select
                id={useCaseSelectId}
                value={selectedUseCase}
                onChange={(e) => {
                  setSelectedUseCase(e.target.value as UseCaseType | 'all');
                  setCustomDownPaymentCop(null);
                }}
                className="w-full bg-slate-950 border border-slate-700 text-xs text-slate-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-emerald-500 font-mono tabular-nums"
              >
                {USE_CASES.map((u) => {
                  const count =
                    u.id === 'all'
                      ? viabilityCounts.totalMatches
                      : (viabilityCounts.useCases[u.id] ?? 0);
                  const isDisabled = u.id !== 'all' && count === 0 && selectedUseCase !== u.id;
                  return (
                    <option key={u.id} value={u.id} disabled={isDisabled}>
                      {u.id === 'all' ? u.label : `${u.label} (${count})`}
                    </option>
                  );
                })}
              </select>
            </div>

            {/* Pasajeros */}
            <div>
              <label htmlFor={passengersSelectId} className="text-[10px] uppercase tracking-wider text-slate-400 font-mono block mb-1">
                Pasajeros
              </label>
              <select
                id={passengersSelectId}
                value={minPassengers !== undefined ? String(minPassengers) : 'all'}
                onChange={(e) => {
                  setMinPassengers(e.target.value === 'all' ? undefined : Number(e.target.value));
                  setCustomDownPaymentCop(null);
                }}
                className="w-full bg-slate-950 border border-slate-700 text-xs text-slate-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-emerald-500 font-mono tabular-nums"
              >
                {PASSENGER_OPTIONS.map((p) => {
                  const count =
                    p.min === undefined
                      ? viabilityCounts.totalMatches
                      : (viabilityCounts.passengers[p.min] ?? 0);
                  const isDisabled =
                    p.min !== undefined && count === 0 && minPassengers !== p.min;
                  return (
                    <option key={p.value} value={p.value} disabled={isDisabled}>
                      {p.min === undefined ? p.label : `${p.label} (${count})`}
                    </option>
                  );
                })}
              </select>
            </div>

            {/* Caja / Transmisión */}
            <div>
              <label htmlFor={transmissionSelectId} className="text-[10px] uppercase tracking-wider text-slate-400 font-mono block mb-1">
                Caja / Transmisión
              </label>
              <select
                id={transmissionSelectId}
                value={selectedTransmission}
                onChange={(e) => {
                  setSelectedTransmission(e.target.value as TransmissionType | 'all');
                  setCustomDownPaymentCop(null);
                }}
                className="w-full bg-slate-950 border border-slate-700 text-xs text-slate-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-emerald-500 font-mono tabular-nums"
              >
                {TRANSMISSIONS.map((t) => {
                  const count =
                    t.id === 'all'
                      ? viabilityCounts.totalMatches
                      : (viabilityCounts.transmissions[t.id] ?? 0);
                  const isDisabled = t.id !== 'all' && count === 0 && selectedTransmission !== t.id;
                  return (
                    <option key={t.id} value={t.id} disabled={isDisabled}>
                      {t.id === 'all' ? t.label : `${t.label} (${count})`}
                    </option>
                  );
                })}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-slate-400 pt-1">
            <span>
              Rango buscado:{' '}
              <span className="text-slate-200 font-bold">{fmt(recommendation.rangeMin)}</span> —{' '}
              <span className="text-slate-200 font-bold">{fmt(recommendation.rangeMax)}</span>
            </span>
            {viabilityCounts.totalMatches === 0 && recommendation.totalMatches > 0 && (
              <span className="text-amber-400">
                Sin coincidencias en rango estricto; mostrando las opciones más cercanas al presupuesto.
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Estado Vacío Accionable */}
      {(!primary || recommendation.totalMatches === 0) && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center space-y-4">
          <Info className="h-8 w-8 text-amber-400 mx-auto" />
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-slate-200">
              No encontramos vehículos que cumplan todos los filtros simultáneamente
            </h3>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              La combinación de segmento, motorización, uso, pasajeros y transmisión arrojó 0 vehículos compatibles en el catálogo local.
            </p>
          </div>
          <button
            type="button"
            onClick={handleResetFilters}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors shadow-sm"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Restablecer filtros y tolerancia</span>
          </button>
        </div>
      )}

      {/* TARJETA PRINCIPAL: RECOMENDACIÓN #1 */}
      {primary && (
        <div className="bg-slate-900 border-2 border-emerald-500/50 rounded-2xl p-6 shadow-xl relative overflow-hidden space-y-6">
          {/* Header de la Tarjeta Recomendada */}
          <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 pb-4 border-b border-slate-800">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
                  <span>{primary.badgeTag}</span>
                </span>

                <span
                  className={`px-2.5 py-0.5 rounded text-[10px] font-mono font-bold border ${
                    primary.listingMode === 'used'
                      ? 'bg-amber-500/15 text-amber-300 border-amber-500/40'
                      : 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40'
                  }`}
                >
                  {primary.listingMode === 'used'
                    ? `Usado ${primary.matchedYear ?? ''}`
                    : '0 km (Nuevo)'}
                </span>

                <span className="px-2.5 py-0.5 rounded text-[10px] font-mono bg-slate-800 text-slate-300 border border-slate-700">
                  {primary.officialVehicle.category}
                </span>

                <span className="px-2.5 py-0.5 rounded text-[10px] font-mono bg-slate-800 text-slate-300 border border-slate-700 uppercase">
                  {primary.officialVehicle.fuelType}
                </span>

                <span
                  className={`px-2.5 py-0.5 rounded text-[10px] font-mono border flex items-center gap-1 ${
                    primary.knownIssuesCount > 0
                      ? 'bg-amber-950/60 text-amber-300 border-amber-700/60'
                      : 'bg-slate-800 text-slate-400 border-slate-700'
                  }`}
                >
                  <AlertTriangle className="h-3 w-3" />
                  <span className="tabular-nums">
                    {primary.knownIssuesCount}{' '}
                    {primary.knownIssuesCount === 1 ? 'falla conocida' : 'fallas conocidas'}
                  </span>
                </span>
              </div>

              <div className="pt-1">
                <h3 className="text-xl sm:text-2xl font-black text-slate-100 tracking-tight">
                  {primary.officialVehicle.brand} {primary.officialVehicle.line}
                </h3>
                <p className="text-xs text-slate-400 font-mono tabular-nums">
                  Código Fasecolda: <span className="text-slate-300">{primary.officialVehicle.code}</span> •{' '}
                  {primary.listingMode === 'used'
                    ? `Modelo ${primary.matchedYear} (V₀ nuevo ref. ${fmt(primary.officialVehicle.referencePriceNew)})`
                    : 'Modelo 2025 (0 km ref.)'}
                </p>
              </div>
            </div>

            {/* Precio y Comparación vs Presupuesto */}
            <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 text-right shrink-0 space-y-1">
              <span className="text-[11px] text-slate-400 block font-medium">
                {primary.listingMode === 'used'
                  ? `Mediana Usado ${primary.matchedYear}:`
                  : 'Precio Oficial 0 km:'}
              </span>
              <span className="text-2xl font-black text-emerald-400 font-mono tabular-nums block">
                {fmt(primary.referenceMarketPrice)}
              </span>
              {primary.streetRange && (
                <span className="text-[10px] font-mono tabular-nums text-slate-400 block">
                  Rango P25–P75: {fmt(primary.streetRange.p25)} – {fmt(primary.streetRange.p75)}
                </span>
              )}
              <div className="text-[11px] font-mono tabular-nums pt-0.5">
                {primary.priceDiff === 0 ? (
                  <span className="text-slate-400">Coincide con tu presupuesto</span>
                ) : primary.priceDiff > 0 ? (
                  <span className="text-amber-400">
                    +{fmt(primary.priceDiff)} ({primary.priceDiffPct}% sobre presupuesto)
                  </span>
                ) : (
                  <span className="text-emerald-400">
                    -{fmt(Math.abs(primary.priceDiff))} (ahorro vs presupuesto)
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* SECCIÓN 1: JUSTIFICACIÓN COMERCIAL & ACTUARIAL */}
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-emerald-400" />
              <h4 className="text-sm font-bold text-slate-200 uppercase tracking-wide">
                ¿Por qué te recomendamos este vehículo para tu presupuesto?
              </h4>
            </div>

            <div className="bg-slate-950/80 p-4 rounded-xl border border-slate-800 text-xs text-slate-300 leading-relaxed">
              <p className="font-medium text-slate-200 mb-2">{primary.whyRecommendedSummary}</p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 text-[11px] text-slate-400 border-t border-slate-800/80">
                <div>
                  <strong className="text-slate-200 block mb-0.5">
                    Perfil de Usuario Recomendado:
                  </strong>
                  <span>
                    {primary.officialVehicle.targetAudience ??
                      'Ideal para uso familiar, viajes y personas que valoran tranquilidad financiera y reventa rápida.'}
                  </span>
                </div>
                <div>
                  <strong className="text-slate-200 block mb-0.5">
                    Velocidad de Reventa en Colombia:
                  </strong>
                  <span>
                    Se vende en un promedio de{' '}
                    <strong className="text-emerald-400 font-mono tabular-nums">
                      ~{primary.officialVehicle.marketSnapshot?.avgSaleDays ?? primary.officialVehicle.resaleDaysAverage ?? 16} días
                    </strong>{' '}
                    en vitrina y portales locales.
                  </span>
                </div>
              </div>
            </div>

            {/* 4 Pilares de Justificación */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
              <div className="bg-slate-950 p-3.5 rounded-xl border border-slate-800 space-y-1.5">
                <div className="flex items-center gap-2 text-emerald-400">
                  <Flame className="h-4 w-4" />
                  <span className="text-xs font-bold text-slate-200 uppercase">
                    1. Demanda Comercial
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  {primary.detailedWhy.marketLiquidity}
                </p>
                <div className="pt-1 text-[10px] font-mono tabular-nums text-emerald-400 font-bold">
                  Liquidez: {primary.officialVehicle.marketLiquidityScore.toUpperCase()} (Puesto #
                  {primary.officialVehicle.commercialRank ?? 1})
                </div>
              </div>

              <div className="bg-slate-950 p-3.5 rounded-xl border border-slate-800 space-y-1.5">
                <div className="flex items-center gap-2 text-cyan-400">
                  <TrendingDown className="h-4 w-4" />
                  <span className="text-xs font-bold text-slate-200 uppercase">
                    2. Menor Devaluación
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  {primary.detailedWhy.depreciationAdvantage}
                </p>
                <div className="pt-1 text-[10px] font-mono tabular-nums text-cyan-400 font-bold">
                  Tasa Anual: {primary.officialVehicle.typicalAnnualDecayPct}% (Seg:{' '}
                  {primary.segmentAvgDecayPct}%)
                </div>
              </div>

              <div className="bg-slate-950 p-3.5 rounded-xl border border-slate-800 space-y-1.5">
                <div className="flex items-center gap-2 text-amber-400">
                  <Wrench className="h-4 w-4" />
                  <span className="text-xs font-bold text-slate-200 uppercase">
                    3. Economía y Repuestos
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  {primary.detailedWhy.operatingCostAdvantage}
                </p>
                <div className="pt-1 text-[10px] font-mono tabular-nums text-amber-400 font-bold">
                  Combustible: ${primary.vehicleParams.fuelCostPerKm} COP/km
                </div>
              </div>

              <div className="bg-slate-950 p-3.5 rounded-xl border border-slate-800 space-y-1.5">
                <div className="flex items-center gap-2 text-indigo-400">
                  <ShieldCheck className="h-4 w-4" />
                  <span className="text-xs font-bold text-slate-200 uppercase">
                    4. Fiabilidad Mecánica
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  {primary.detailedWhy.resaleSecurity}
                </p>
                <div className="pt-1 text-[10px] font-mono tabular-nums text-indigo-400 font-bold">
                  Confiabilidad: {primary.officialVehicle.reliabilityScore} / 10
                </div>
              </div>
            </div>

            {primary.officialVehicle.pros && primary.officialVehicle.pros.length > 0 && (
              <div className="bg-emerald-950/20 border border-emerald-900/40 rounded-xl p-3 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-emerald-300">
                <span className="font-bold flex items-center gap-1.5 text-emerald-400">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Puntos Clave:</span>
                </span>
                {primary.officialVehicle.pros.map((pro, idx) => (
                  <span key={idx} className="flex items-center gap-1 text-[11px] text-slate-300">
                    <span className="text-emerald-400">•</span>
                    <span>{pro}</span>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* SECCIÓN 2: ANÁLISIS ACTUARIAL Y RETENCIÓN */}
          <div className="space-y-3 pt-2">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <TrendingDown className="h-5 w-5 text-cyan-400" />
                <h4 className="text-sm font-bold text-slate-200 uppercase tracking-wide">
                  Análisis Actuarial de Devaluación y Costos (TCO)
                </h4>
              </div>

              <div className="flex items-center gap-1.5 text-xs text-slate-400">
                <span>Inspeccionar al:</span>
                <div className="inline-flex rounded-lg bg-slate-950 p-0.5 border border-slate-800 text-xs font-mono tabular-nums">
                  {[1, 2, 3, 5, 10].map((yr) => (
                    <button
                      key={yr}
                      type="button"
                      onClick={() => setSelectedTargetYear(yr)}
                      className={`px-2 py-0.5 rounded transition-colors ${
                        selectedTargetYear === yr
                          ? 'bg-emerald-600 text-white font-bold'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      Año {yr}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {targetProjection && (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                <div className="bg-slate-950 p-3 rounded-xl border border-slate-800">
                  <span className="text-[10px] text-slate-400 uppercase font-mono block">
                    Valor en Año {selectedTargetYear}
                  </span>
                  <span className="text-sm font-black text-slate-100 font-mono tabular-nums block">
                    {fmt(targetProjection.nominalPrice)}
                  </span>
                  <span className="text-[10px] font-mono tabular-nums text-emerald-400">
                    {(100 - targetProjection.accumulatedDepreciationPct).toFixed(1)}% retenido
                  </span>
                </div>

                <div className="bg-slate-950 p-3 rounded-xl border border-slate-800">
                  <span className="text-[10px] text-slate-400 uppercase font-mono block">
                    Pérdida de Capital
                  </span>
                  <span className="text-sm font-black text-rose-400 font-mono tabular-nums block">
                    -{fmt(targetProjection.accumulatedDepreciationVal)}
                  </span>
                  <span className="text-[10px] font-mono tabular-nums text-rose-400/80">
                    -{targetProjection.accumulatedDepreciationPct}% acumulado
                  </span>
                </div>

                <div className="bg-slate-950 p-3 rounded-xl border border-slate-800">
                  <span className="text-[10px] text-slate-400 uppercase font-mono block">
                    Costo Pérdida / km
                  </span>
                  <span className="text-sm font-black text-amber-400 font-mono tabular-nums block">
                    ${convertFromCOP(targetProjection.depreciationPerKm, currency).toLocaleString('es-CO')}
                  </span>
                  <span className="text-[10px] font-mono text-slate-400">
                    {currency}/km recorrido
                  </span>
                </div>

                <div className="bg-slate-950 p-3 rounded-xl border border-slate-800">
                  <span className="text-[10px] text-slate-400 uppercase font-mono block">
                    Pérdida Mensual
                  </span>
                  <span className="text-sm font-black text-slate-200 font-mono tabular-nums block">
                    {fmt(targetProjection.monthlyDepreciationVal)}
                  </span>
                  <span className="text-[10px] font-mono text-slate-400">Por cada 30 días</span>
                </div>

                <div className="bg-slate-950 p-3 rounded-xl border border-slate-800">
                  <span className="text-[10px] text-slate-400 uppercase font-mono block">
                    TCO Acumulado
                  </span>
                  <span className="text-sm font-black text-cyan-400 font-mono tabular-nums block">
                    {fmt(targetProjection.accumulatedTCO)}
                  </span>
                  <span className="text-[10px] font-mono tabular-nums text-slate-400">
                    Deprec. + OpEx {selectedTargetYear}a
                  </span>
                </div>

                <div className="bg-slate-950 p-3 rounded-xl border border-slate-800">
                  <span className="text-[10px] text-slate-400 uppercase font-mono block">
                    Año Óptimo Venta
                  </span>
                  <span className="text-sm font-black text-emerald-400 font-mono tabular-nums block">
                    Año {primary.analysis.optimalReplacementYear}
                  </span>
                  <span className="text-[10px] font-mono text-slate-400">Curva Terborgh</span>
                </div>
              </div>
            )}

            {/* Matriz de Retención Histórica Fasecolda */}
            <div className="bg-slate-950 p-3.5 rounded-xl border border-slate-800">
              <span className="text-[11px] text-slate-400 block mb-2 font-medium">
                Retención Histórica de Capital (% y valor desde V₀ nuevo según Baremo Oficial):
              </span>
              <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5 text-center font-mono tabular-nums">
                {primary.officialVehicle.historicalRetentionPct.map((pct, idx) => {
                  const yr = idx + 1;
                  const estimatedVal = Math.round(
                    primary.officialVehicle.referencePriceNew * (pct / 100)
                  );
                  const isCurrentTarget = yr === selectedTargetYear;
                  return (
                    <button
                      key={yr}
                      type="button"
                      onClick={() => setSelectedTargetYear(yr)}
                      className={`p-1.5 rounded-lg border cursor-pointer transition-colors ${
                        isCurrentTarget
                          ? 'bg-emerald-950/60 border-emerald-500 text-emerald-300'
                          : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <span className="text-[9px] text-slate-500 block uppercase">Año {yr}</span>
                      <span className="text-xs font-bold block">{pct}%</span>
                      <span className="text-[9px] text-slate-400 truncate block">
                        {currency === 'COP'
                          ? `$${(estimatedVal / 1000000).toFixed(0)}M`
                          : `$${(convertFromCOP(estimatedVal, 'USD') / 1000).toFixed(1)}k`}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* PANEL COLAPSABLE: CALCULADORA DE VIABILIDAD FINANCIERA */}
          <div className="bg-slate-950 border border-slate-800 rounded-xl overflow-hidden">
            <button
              type="button"
              onClick={() => setShowViabilityPanel(!showViabilityPanel)}
              className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-900/60 transition-colors"
            >
              <div className="flex items-center gap-2.5">
                <Calculator className="h-4 w-4 text-cyan-400 shrink-0" />
                <div>
                  <span className="text-xs font-bold text-slate-100 uppercase tracking-wider block">
                    Calculadora de Viabilidad Financiera (Crédito + OpEx Mensual)
                  </span>
                  <span className="text-[11px] text-slate-400">
                    Evalúa cuota mensual, flujo de caja total y TCO real frente a tu ingreso neto
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {financialViability && (
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase border ${viabilityBadgeStyles}`}
                  >
                    {financialViability.viabilityStatus}
                  </span>
                )}
                {showViabilityPanel ? (
                  <ChevronUp className="h-4 w-4 text-slate-400" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-slate-400" />
                )}
              </div>
            </button>

            {showViabilityPanel && financialViability && (
              <div className="p-4 border-t border-slate-800 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  <div>
                    <div className="flex justify-between items-center mb-1">
                      <label
                        htmlFor={downPaymentInputId}
                        className="text-[11px] text-slate-400 font-medium"
                      >
                        Cuota inicial ({currency})
                      </label>
                      <div className="flex items-center gap-1 text-[10px] font-mono tabular-nums">
                        {[0.2, 0.3, 0.5].map((pct) => (
                          <button
                            key={pct}
                            type="button"
                            onClick={() =>
                              setCustomDownPaymentCop(
                                Math.round(primary.referenceMarketPrice * pct)
                              )
                            }
                            className="px-1.5 py-0.5 rounded bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800"
                          >
                            {Math.round(pct * 100)}%
                          </button>
                        ))}
                      </div>
                    </div>
                    <input
                      id={downPaymentInputId}
                      type="number"
                      min="0"
                      step={currency === 'COP' ? 1000000 : 500}
                      value={convertFromCOP(effectiveDownPaymentCop, currency)}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        if (!Number.isNaN(val) && val >= 0) {
                          setCustomDownPaymentCop(convertToCOP(val, currency));
                        }
                      }}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 font-mono tabular-nums focus:outline-none focus:border-emerald-500"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor={termSelectId}
                      className="text-[11px] text-slate-400 font-medium block mb-1"
                    >
                      Plazo crédito (meses)
                    </label>
                    <select
                      id={termSelectId}
                      value={termMonths}
                      onChange={(e) => setTermMonths(Number(e.target.value))}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 font-mono tabular-nums focus:outline-none focus:border-emerald-500"
                    >
                      {[12, 24, 36, 48, 60, 72].map((m) => (
                        <option key={m} value={m}>
                          {m} meses ({(m / 12).toFixed(0)}{' '}
                          {m === 12 ? 'año' : 'años'})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor={rateInputId}
                      className="text-[11px] text-slate-400 font-medium block mb-1"
                    >
                      Tasa efectiva anual (% E.A.)
                    </label>
                    <input
                      id={rateInputId}
                      type="number"
                      min="0"
                      max="40"
                      step="0.5"
                      value={annualInterestRatePct}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        if (!Number.isNaN(val) && val >= 0) {
                          setAnnualInterestRatePct(val);
                        }
                      }}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 font-mono tabular-nums focus:outline-none focus:border-emerald-500"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor={incomeInputId}
                      className="text-[11px] text-slate-400 font-medium block mb-1"
                    >
                      Ingreso neto mensual ({currency})
                    </label>
                    <input
                      id={incomeInputId}
                      type="number"
                      min="0"
                      step={currency === 'COP' ? 500000 : 200}
                      value={convertFromCOP(monthlyIncomeCop, currency)}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        if (!Number.isNaN(val) && val >= 0) {
                          setMonthlyIncomeCop(convertToCOP(val, currency));
                        }
                      }}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 font-mono tabular-nums focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                {/* Resultados de Viabilidad */}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                  <div className="bg-slate-900 p-2.5 rounded-lg border border-slate-800">
                    <span className="text-[10px] text-slate-400 uppercase font-mono block">
                      Monto Financiado
                    </span>
                    <span className="text-xs font-bold text-slate-200 font-mono tabular-nums">
                      {fmt(financialViability.financedAmount)}
                    </span>
                  </div>

                  <div className="bg-slate-900 p-2.5 rounded-lg border border-slate-800">
                    <span className="text-[10px] text-slate-400 uppercase font-mono block">
                      Cuota Mensual
                    </span>
                    <span className="text-xs font-bold text-slate-100 font-mono tabular-nums">
                      {fmt(financialViability.monthlyPayment)}
                    </span>
                  </div>

                  <div className="bg-slate-900 p-2.5 rounded-lg border border-slate-800">
                    <span className="text-[10px] text-slate-400 uppercase font-mono block">
                      OpEx Mensual
                    </span>
                    <span className="text-xs font-bold text-cyan-400 font-mono tabular-nums">
                      {fmt(financialViability.monthlyOpEx)}
                    </span>
                  </div>

                  <div className="bg-slate-900 p-2.5 rounded-lg border border-slate-800">
                    <span className="text-[10px] text-slate-400 uppercase font-mono block">
                      Flujo Total / Mes
                    </span>
                    <span className="text-xs font-bold text-amber-400 font-mono tabular-nums">
                      {fmt(financialViability.monthlyTotalOutflow)}
                    </span>
                  </div>

                  <div className="bg-slate-900 p-2.5 rounded-lg border border-slate-800">
                    <span className="text-[10px] text-slate-400 uppercase font-mono block">
                      TCO Real / Mes
                    </span>
                    <span className="text-xs font-bold text-slate-200 font-mono tabular-nums">
                      {fmt(financialViability.monthlyTrueTco)}
                    </span>
                  </div>

                  <div className="bg-slate-900 p-2.5 rounded-lg border border-slate-800">
                    <span className="text-[10px] text-slate-400 uppercase font-mono block">
                      % del Ingreso
                    </span>
                    <span className="text-xs font-bold text-slate-100 font-mono tabular-nums">
                      {financialViability.totalOutflowToIncomePct}%
                    </span>
                    <span className="text-[9px] text-slate-400 font-mono tabular-nums block">
                      Cuota: {financialViability.paymentToIncomePct}%
                    </span>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-900/70 p-3 rounded-lg border border-slate-800 text-xs">
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase border shrink-0 ${viabilityBadgeStyles}`}
                    >
                      {financialViability.viabilityLabel}
                    </span>
                    <span className="text-slate-300">{financialViability.recommendation}</span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* BOTONES DE ACCIÓN PRINCIPALES */}
          <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-3 border-t border-slate-800">
            <button
              type="button"
              onClick={() =>
                onSelectVehicleForValuation(primary.officialVehicle, primary.matchedYear)
              }
              className="flex-1 py-3 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-2 transition-[transform,background-color] duration-150 active:scale-[0.98] shadow-lg shadow-emerald-950/40"
            >
              <Sparkles className="h-4 w-4" />
              <span>
                Cargar en el Valuador Actuarial
                {primary.matchedYear ? ` (${primary.matchedYear})` : ''}
              </span>
              <ArrowRight className="h-4 w-4 ml-1" />
            </button>

            {onOpenModelSheet && (
              <button
                type="button"
                onClick={() => onOpenModelSheet(primary.officialVehicle.code)}
                className="py-3 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold flex items-center justify-center gap-2 transition-[transform,background-color] duration-150 active:scale-[0.98]"
              >
                <Eye className="h-4 w-4 text-cyan-400" />
                <span>Ver Ficha & Fallas</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onAddVehicleToComparison(primary.vehicleParams)}
              className="py-3 px-4 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-semibold flex items-center justify-center gap-2 transition-[transform,background-color] duration-150 active:scale-[0.98]"
            >
              <span>+ Comparar</span>
            </button>
          </div>
        </div>
      )}

      {/* SECCIÓN 3: OTRAS ALTERNATIVAS COMERCIALES */}
      {alternatives.length > 0 && (
        <div className="space-y-3 pt-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-emerald-400" />
              <h4 className="text-sm font-bold text-slate-200 uppercase tracking-wide">
                Otras opciones destacadas en tu rango de presupuesto
              </h4>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-400">
              {alternatives.length} alternativas evaluadas
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {alternatives.map((alt) => (
              <div
                key={`${alt.officialVehicle.code}-${alt.listingMode}-${alt.matchedYear ?? 'new'}`}
                className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-col justify-between space-y-3 hover:border-slate-700 transition-colors"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-1.5 pb-1">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded border ${
                          alt.listingMode === 'used'
                            ? 'bg-amber-500/15 text-amber-300 border-amber-500/40'
                            : 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40'
                        }`}
                      >
                        {alt.listingMode === 'used'
                          ? `Usado ${alt.matchedYear ?? ''}`
                          : '0 km'}
                      </span>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                        {alt.officialVehicle.category}
                      </span>
                    </div>
                    <span className="text-[10px] font-mono tabular-nums text-emerald-400 font-bold">
                      {alt.officialVehicle.typicalAnnualDecayPct}% deval./año
                    </span>
                  </div>

                  <h5 className="text-sm font-bold text-slate-100 pt-1">
                    {alt.officialVehicle.brand} {alt.officialVehicle.line}
                  </h5>
                  <p className="text-xs text-emerald-400 font-mono tabular-nums font-bold">
                    {fmt(alt.referenceMarketPrice)}
                  </p>
                  {alt.streetRange && (
                    <p className="text-[10px] text-slate-400 font-mono tabular-nums">
                      P25–P75: {fmt(alt.streetRange.p25)} – {fmt(alt.streetRange.p75)}
                    </p>
                  )}

                  <p className="text-xs text-slate-400 pt-2 line-clamp-3 leading-relaxed">
                    {alt.whyRecommendedSummary}
                  </p>
                </div>

                <div className="space-y-2 pt-2 border-t border-slate-800/80">
                  <div className="flex flex-wrap justify-between items-center gap-1 text-[10px] font-mono tabular-nums text-slate-400">
                    <span>
                      Reventa: ~
                      {alt.officialVehicle.marketSnapshot?.avgSaleDays ??
                        alt.officialVehicle.resaleDaysAverage ??
                        20}{' '}
                      días
                    </span>
                    <span
                      className={
                        alt.knownIssuesCount > 0 ? 'text-amber-300' : 'text-slate-400'
                      }
                    >
                      {alt.knownIssuesCount}{' '}
                      {alt.knownIssuesCount === 1 ? 'falla' : 'fallas'}
                    </span>
                    <span className="text-emerald-400">
                      Ret. 3a: {alt.officialVehicle.historicalRetentionPct[2]}%
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        onSelectVehicleForValuation(alt.officialVehicle, alt.matchedYear)
                      }
                      className="flex-1 py-1.5 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-medium transition-colors flex items-center justify-center gap-1"
                    >
                      <span>Valuar</span>
                      <ArrowRight className="h-3 w-3" />
                    </button>

                    {onOpenModelSheet && (
                      <button
                        type="button"
                        onClick={() => onOpenModelSheet(alt.officialVehicle.code)}
                        className="py-1.5 px-2.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-cyan-300 text-[11px] transition-colors flex items-center gap-1"
                        title="Ver Ficha & Fallas"
                      >
                        <Eye className="h-3 w-3" />
                        <span>Ficha</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onAddVehicleToComparison(alt.vehicleParams)}
                      className="py-1.5 px-2.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-300 text-[11px] transition-colors"
                      title="Comparar este auto"
                    >
                      + Comp.
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
