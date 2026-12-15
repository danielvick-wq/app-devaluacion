import type {
  OfficialSicFasecoldaVehicle,
  VehicleParameters,
  VehicleAnalysisResult,
  FuelType,
  TransmissionType,
  UseCaseType,
  YearMarketBenchmark
} from '../types/vehicle';
import { FASECOLDA_SIC_DATABASE } from '../data/sicFasecoldaData';
import {
  analyzeVehicleDepreciation,
  buildVehicleParametersFromUsedListing,
  formatCurrency
} from './depreciationEngine';

export interface BudgetRecommendationParams {
  budget: number; // Monto en moneda seleccionada (COP o USD)
  currency: 'COP' | 'USD';
  tolerancePct?: number; // Ej: 0.15 para ±15%
  selectedCategory?: string; // 'all' o categoría específica
  selectedFuel?: string; // 'all' o fuelType
  priority?: 'commercial' | 'retention' | 'tco' | 'balanced'; // Criterio de orden
  mode?: 'new' | 'used' | 'both';
  useCase?: UseCaseType | 'all';
  minPassengers?: number;
  transmission?: TransmissionType | 'all';
  targetUsedYear?: number;
}

export interface RecommendedVehicleItem {
  officialVehicle: OfficialSicFasecoldaVehicle;
  vehicleParams: VehicleParameters;
  analysis: VehicleAnalysisResult;
  priceDiff: number; // referenceMarketPrice - budgetInCOP
  priceDiffPct: number;
  commercialScore: number; // 0 a 100
  retentionScore: number; // 0 a 100
  compositeScore: number; // 0 a 100
  badgeTag: string; // Ej: "🏆 Opción #1 Más Comercial de Colombia"
  segmentAvgDecayPct: number;
  annualSavingsVsSegment: number; // Dinero ahorrado al año por baja devaluación
  whyRecommendedSummary: string;
  detailedWhy: {
    marketLiquidity: string;
    depreciationAdvantage: string;
    operatingCostAdvantage: string;
    resaleSecurity: string;
  };
  listingMode: 'new' | 'used';
  matchedYear?: number;
  referenceMarketPrice: number;
  streetRange?: { p25: number; median: number; p75: number };
  knownIssuesCount: number;
}

export interface FilterOptionViabilityCounts {
  categories: Record<string, number>;
  fuels: Record<string, number>;
  transmissions: Record<string, number>;
  useCases: Record<string, number>;
  passengers: Record<number, number>;
  totalMatches: number;
}

export interface BudgetRecommendationResult {
  budgetInCOP: number;
  budgetFormatted: string;
  currency: 'COP' | 'USD';
  rangeMin: number;
  rangeMax: number;
  tolerancePct: number;
  totalMatches: number;
  primaryRecommendation: RecommendedVehicleItem | null;
  alternativeRecommendations: RecommendedVehicleItem[];
  allCandidates: RecommendedVehicleItem[];
}

export const COP_USD_RATE = 4150; // Tipo de cambio de referencia comercial

/**
 * Convierte montos entre COP y USD
 */
export function convertToCOP(amount: number, currency: 'COP' | 'USD'): number {
  if (currency === 'USD') {
    return Math.round(amount * COP_USD_RATE);
  }
  return amount;
}

export function convertFromCOP(amountInCOP: number, currency: 'COP' | 'USD'): number {
  if (currency === 'USD') {
    return Math.round(amountInCOP / COP_USD_RATE);
  }
  return amountInCOP;
}

/**
 * Estimador de parámetros operativos (seguros, impuestos, combustible, mantenimiento)
 * adaptado a la economía colombiana y categoría del vehículo
 */
export function buildOperationalParameters(
  price: number,
  fuelType: FuelType,
  category: string
): {
  annualInsuranceCost: number;
  annualTaxCost: number;
  annualMaintenanceBaseCost: number;
  maintenanceInflationRatePct: number;
  fuelCostPerKm: number;
} {
  // Seguro todo riesgo anual promedio (~2.8% a 3.5% del valor comercial)
  const annualInsuranceCost = Math.round(price * 0.031);

  // Impuesto sobre vehículos automotores (Resolución MinHacienda / DIAN)
  // Rangos: hasta $54M: 1.5%, $54M a $121M: 2.5%, más de $121M: 3.5%
  let taxRate = 0.015;
  if (price > 121000000) taxRate = 0.035;
  else if (price > 54000000) taxRate = 0.025;
  const annualTaxCost = Math.round(price * taxRate);

  // Mantenimiento preventivo base
  let maintBase = 1350000;
  let maintInflation = 10;
  if (category === 'Premium') {
    maintBase = 4600000;
    maintInflation = 16;
  } else if (category === 'Camioneta Pick-Up') {
    maintBase = 2200000;
    maintInflation = 11;
  } else if (category === 'SUV Mediana') {
    maintBase = 2100000;
    maintInflation = 11;
  } else if (category === 'Hatchback') {
    maintBase = 1100000;
    maintInflation = 9;
  }

  // Costo de combustible por km (estimación Colombia 2024-2026)
  let fuelPerKm = 440; // Gasolina promedio (~$15.800/galón, 36 km/galón)
  if (fuelType === 'electrico') fuelPerKm = 65; // Carga residencial (~$850/kWh)
  else if (fuelType === 'hibrido') fuelPerKm = 270; // Alta eficiencia (60-75 km/galón)
  else if (fuelType === 'diesel') fuelPerKm = 360; // ACPM

  return {
    annualInsuranceCost,
    annualTaxCost,
    annualMaintenanceBaseCost: maintBase,
    maintenanceInflationRatePct: maintInflation,
    fuelCostPerKm: fuelPerKm
  };
}

/**
 * Convierte un OfficialSicFasecoldaVehicle a VehicleParameters completo
 */
export function convertOfficialToVehicleParameters(
  official: OfficialSicFasecoldaVehicle,
  customInitialPrice?: number
): VehicleParameters {
  const price = customInitialPrice ?? official.referencePriceNew;
  const ops = buildOperationalParameters(price, official.fuelType, official.category);
  const firstYearDrop = Number((100 - official.historicalRetentionPct[0]).toFixed(1));

  return {
    id: `veh-rec-${official.code.toLowerCase()}`,
    name: `${official.brand} ${official.line}`,
    brand: official.brand,
    line: official.line,
    modelYear: 2025,
    initialPrice: price,
    currentAgeYears: 5,
    fasecoldaCode: official.code,
    firstYearDropPct: firstYearDrop,
    annualDepreciationRatePct: official.typicalAnnualDecayPct,
    salvageValuePct: official.category === 'Premium' ? 12 : 16,
    annualMileageKm: 15000,
    maintenance: 'bueno',
    usageType: 'particular',
    accidentHistory: 'sin_siniestros',
    fuelType: official.fuelType,
    expectedInflationPct: 5.5,
    corporateTaxShieldPct: 35,
    ...ops
  };
}

/**
 * Calcula la tasa promedio de devaluación del segmento
 */
function getSegmentAverageDecay(category: string): number {
  switch (category) {
    case 'Hatchback': return 11.2;
    case 'Sedán': return 11.4;
    case 'SUV Compacta': return 10.8;
    case 'SUV Mediana': return 11.2;
    case 'Camioneta Pick-Up': return 9.2;
    case 'Eléctrico/Híbrido': return 11.0;
    case 'Premium': return 15.6;
    case 'Utilitario': return 13.0;
    default: return 11.5;
  }
}

interface SpecFilterCriteria {
  selectedCategory?: string;
  selectedFuel?: string;
  useCase?: UseCaseType | 'all';
  minPassengers?: number;
  transmission?: TransmissionType | 'all';
}

interface MatchedCandidate {
  official: OfficialSicFasecoldaVehicle;
  listingMode: 'new' | 'used';
  matchedBenchmark?: YearMarketBenchmark;
}

const KNOWN_TRANSMISSIONS: TransmissionType[] = ['automatico', 'mecanico', 'cvt'];
const KNOWN_USE_CASES: UseCaseType[] = ['ciudad', 'carretera', 'trabajo', 'familia'];
const KNOWN_PASSENGER_THRESHOLDS: number[] = [2, 4, 5, 7];
const KNOWN_FUELS: FuelType[] = ['gasolina', 'diesel', 'hibrido', 'electrico'];

const ALL_CATALOG_CATEGORIES = Array.from(
  new Set(FASECOLDA_SIC_DATABASE.map((v) => v.category))
);
const ALL_CATALOG_FUELS = Array.from(
  new Set<string>([...KNOWN_FUELS, ...FASECOLDA_SIC_DATABASE.map((v) => v.fuelType)])
);

function matchesVehicleSpec(
  item: OfficialSicFasecoldaVehicle,
  criteria: SpecFilterCriteria
): boolean {
  const {
    selectedCategory = 'all',
    selectedFuel = 'all',
    useCase = 'all',
    minPassengers,
    transmission = 'all'
  } = criteria;

  if (selectedCategory !== 'all' && item.category !== selectedCategory) return false;
  if (selectedFuel !== 'all' && item.fuelType !== selectedFuel) return false;
  if (useCase !== 'all' && !item.useCases.includes(useCase)) return false;
  if (minPassengers && item.passengers < minPassengers) return false;
  if (transmission !== 'all' && item.transmission !== transmission) return false;

  return true;
}

function getLatestBenchmark(official: OfficialSicFasecoldaVehicle): YearMarketBenchmark | undefined {
  const benchmarks = official.marketSnapshot?.yearBenchmarks;
  if (!benchmarks || benchmarks.length === 0) return undefined;
  return benchmarks.reduce((best, cur) => (cur.year > best.year ? cur : best), benchmarks[0]);
}

function findUsedBenchmarkInRange(
  official: OfficialSicFasecoldaVehicle,
  rangeMin: number,
  rangeMax: number,
  targetUsedYear?: number
): YearMarketBenchmark | undefined {
  const benchmarks = official.marketSnapshot?.yearBenchmarks ?? [];
  if (benchmarks.length === 0) return undefined;

  if (targetUsedYear !== undefined) {
    const exact = benchmarks.find((b) => b.year === targetUsedYear);
    return exact && exact.median >= rangeMin && exact.median <= rangeMax ? exact : undefined;
  }

  const inRange = benchmarks.filter((b) => b.median >= rangeMin && b.median <= rangeMax);
  if (inRange.length === 0) return undefined;
  return inRange.reduce((newest, cur) => (cur.year > newest.year ? cur : newest), inRange[0]);
}

function collectCandidatesInRange(
  vehicles: OfficialSicFasecoldaVehicle[],
  rangeMin: number,
  rangeMax: number,
  mode: 'new' | 'used' | 'both',
  targetUsedYear?: number
): MatchedCandidate[] {
  const candidates: MatchedCandidate[] = [];

  for (const official of vehicles) {
    if (mode === 'new' || mode === 'both') {
      if (official.referencePriceNew >= rangeMin && official.referencePriceNew <= rangeMax) {
        candidates.push({ official, listingMode: 'new' });
      }
    }
    if (mode === 'used' || mode === 'both') {
      const benchmark = findUsedBenchmarkInRange(official, rangeMin, rangeMax, targetUsedYear);
      if (benchmark) {
        candidates.push({ official, listingMode: 'used', matchedBenchmark: benchmark });
      }
    }
  }

  return candidates;
}

function collectClosestCandidates(
  vehicles: OfficialSicFasecoldaVehicle[],
  budgetInCOP: number,
  mode: 'new' | 'used' | 'both',
  targetUsedYear?: number,
  limit = 4
): MatchedCandidate[] {
  const withDistance: Array<{ candidate: MatchedCandidate; price: number; distance: number }> = [];

  for (const official of vehicles) {
    if (mode === 'new' || mode === 'both') {
      const price = official.referencePriceNew;
      withDistance.push({
        candidate: { official, listingMode: 'new' },
        price,
        distance: Math.abs(price - budgetInCOP)
      });
    }
    if (mode === 'used' || mode === 'both') {
      const benchmarks = official.marketSnapshot?.yearBenchmarks ?? [];
      const pool =
        targetUsedYear !== undefined
          ? benchmarks.filter((b) => b.year === targetUsedYear)
          : benchmarks;
      if (pool.length > 0) {
        const closestBenchmark = pool.reduce((best, cur) =>
          Math.abs(cur.median - budgetInCOP) < Math.abs(best.median - budgetInCOP) ? cur : best
        );
        withDistance.push({
          candidate: { official, listingMode: 'used', matchedBenchmark: closestBenchmark },
          price: closestBenchmark.median,
          distance: Math.abs(closestBenchmark.median - budgetInCOP)
        });
      }
    }
  }

  withDistance.sort((a, b) => a.distance - b.distance);

  const selected: MatchedCandidate[] = [];
  const seenCodes = new Set<string>();
  for (const entry of withDistance) {
    if (seenCodes.has(entry.candidate.official.code)) continue;
    seenCodes.add(entry.candidate.official.code);
    selected.push(entry.candidate);
    if (selected.length >= limit) break;
  }

  return selected;
}

function getCandidatePrice(candidate: MatchedCandidate): number {
  return candidate.listingMode === 'used' && candidate.matchedBenchmark
    ? candidate.matchedBenchmark.median
    : candidate.official.referencePriceNew;
}

function hasQualifyingListingInRange(
  official: OfficialSicFasecoldaVehicle,
  rangeMin: number,
  rangeMax: number,
  mode: 'new' | 'used' | 'both',
  targetUsedYear?: number
): boolean {
  if (mode === 'new' || mode === 'both') {
    if (official.referencePriceNew >= rangeMin && official.referencePriceNew <= rangeMax) {
      return true;
    }
  }
  if (mode === 'used' || mode === 'both') {
    if (findUsedBenchmarkInRange(official, rangeMin, rangeMax, targetUsedYear)) {
      return true;
    }
  }
  return false;
}

function evaluateCandidate(
  candidate: MatchedCandidate,
  budgetInCOP: number,
  currency: 'COP' | 'USD',
  priority: 'commercial' | 'retention' | 'tco' | 'balanced'
): RecommendedVehicleItem {
  const { official, listingMode, matchedBenchmark } = candidate;

  let vehicleParams: VehicleParameters;
  let referenceMarketPrice: number;
  let matchedYear: number | undefined;
  let streetRange: { p25: number; median: number; p75: number } | undefined;

  if (listingMode === 'used' && matchedBenchmark) {
    // Integridad actuarial (V0): usamos buildVehicleParametersFromUsedListing para preservar referencePriceNew como V0
    const built = buildVehicleParametersFromUsedListing({
      brand: official.brand,
      line: official.line,
      modelYear: matchedBenchmark.year,
      askingPrice: matchedBenchmark.median,
      mileageKm: matchedBenchmark.typicalKm,
      fasecoldaCode: official.code,
      fuelType: official.fuelType
    });
    vehicleParams = built.vehicle;
    referenceMarketPrice = matchedBenchmark.median;
    matchedYear = matchedBenchmark.year;
    streetRange = {
      p25: matchedBenchmark.p25,
      median: matchedBenchmark.median,
      p75: matchedBenchmark.p75
    };
  } else {
    vehicleParams = convertOfficialToVehicleParameters(official);
    referenceMarketPrice = official.referencePriceNew;
    const latest = getLatestBenchmark(official);
    if (latest) {
      streetRange = { p25: latest.p25, median: latest.median, p75: latest.p75 };
    }
  }

  const analysis = analyzeVehicleDepreciation(vehicleParams, 10, 'exponential_continuous');

  const priceDiff = referenceMarketPrice - budgetInCOP;
  const priceDiffPct = budgetInCOP > 0 ? Number(((priceDiff / budgetInCOP) * 100).toFixed(1)) : 0;

  // 1. Puntaje de Liquidez Comercial (0 - 100)
  let liquidityBase = 40;
  if (official.marketLiquidityScore === 'Alta') liquidityBase = 90;
  else if (official.marketLiquidityScore === 'Media') liquidityBase = 65;

  const rankBonus = official.commercialRank ? Math.max(0, (25 - official.commercialRank) * 2.5) : 10;
  const daysFactor = official.resaleDaysAverage ? Math.max(0, (40 - official.resaleDaysAverage) * 1.5) : 10;
  const commercialScore = Math.min(100, Math.round(liquidityBase * 0.6 + rankBonus + daysFactor));

  // 2. Puntaje de Retención de Valor / Devaluación (0 - 100)
  const decayScore = Math.max(10, Math.min(100, Math.round((20 - official.typicalAnnualDecayPct) * 6.5)));
  const ret5Year = official.historicalRetentionPct[4] ?? 50;
  const retentionScore = Math.min(100, Math.round(decayScore * 0.5 + ret5Year * 0.5));

  // 3. Puntuación de Confiabilidad y Proximidad
  const relScore = (official.reliabilityScore / 10) * 100;
  const proximityScore = Math.max(0, 100 - Math.abs(priceDiffPct) * 3);

  // 4. Ponderación Compuesta según prioridad
  let compositeScore = 0;
  if (priority === 'commercial') {
    compositeScore = commercialScore * 0.45 + retentionScore * 0.30 + relScore * 0.15 + proximityScore * 0.10;
  } else if (priority === 'retention') {
    compositeScore = retentionScore * 0.50 + commercialScore * 0.25 + relScore * 0.15 + proximityScore * 0.10;
  } else if (priority === 'tco') {
    const isEfficient = official.fuelType === 'hibrido' || official.fuelType === 'electrico' ? 95 : 70;
    compositeScore = isEfficient * 0.40 + retentionScore * 0.30 + commercialScore * 0.20 + proximityScore * 0.10;
  } else {
    compositeScore = commercialScore * 0.35 + retentionScore * 0.35 + relScore * 0.20 + proximityScore * 0.10;
  }
  compositeScore = Math.round(compositeScore);

  // Comparativa de Devaluación vs Promedio de Segmento
  const segmentAvgDecayPct = getSegmentAverageDecay(official.category);
  const decayDiffPct = segmentAvgDecayPct - official.typicalAnnualDecayPct;
  const annualSavingsVsSegment = Math.round(referenceMarketPrice * (decayDiffPct / 100));

  // Badge inteligente
  let badgeTag = 'Recomendado Comercial';
  if (official.commercialRank && official.commercialRank <= 3) {
    badgeTag = '🏆 Top 3 Más Comercial de Colombia';
  } else if (official.typicalAnnualDecayPct <= 8.5) {
    badgeTag = '💎 Máxima Retención de Capital';
  } else if (official.fuelType === 'hibrido' || official.fuelType === 'electrico') {
    badgeTag = '⚡ Libre de Pico y Placa & Menor TCO';
  } else if (official.marketLiquidityScore === 'Alta') {
    badgeTag = '🔥 Alta Liquidez y Reventa Rápida';
  }

  const whySummary =
    official.whyRecommended ||
    `${official.brand} ${official.line} es uno de los vehículos con mejor rotación en su rango de precio ($${formatCurrency(referenceMarketPrice, 'COP')}), destacando por su sólida retención de valor a 5 años y amplia red de servicio.`;

  const detailedWhy = {
    marketLiquidity:
      official.marketLiquidityScore === 'Alta'
        ? `Alta liquidez en mercado de usados con un tiempo estimado de venta de solo ~${official.resaleDaysAverage ?? 18} días. Es un modelo con alta demanda en portales como TuCarro y concesionarios multimarca.`
        : `Liquidez moderada (~${official.resaleDaysAverage ?? 32} días en vitrina). Cuenta con un nicho leal de compradores dispuestos a pagar por su tecnología y confort.`,
    depreciationAdvantage:
      decayDiffPct > 0
        ? `Se devalúa solo un ${official.typicalAnnualDecayPct}% anual en promedio, superando al promedio de su segmento (${segmentAvgDecayPct}% anual). Esto representa un ahorro estimado de aprox. ${formatCurrency(annualSavingsVsSegment, currency)} al año en conservación patrimonial.`
        : `Tiene una tasa de devaluación anual del ${official.typicalAnnualDecayPct}%, típica de su segmento, con una retención proyectada del ${official.historicalRetentionPct[2]}% al tercer año.`,
    operatingCostAdvantage:
      official.fuelType === 'hibrido' || official.fuelType === 'electrico'
        ? `Costo operativo ultrabajo gracias a su motorización ${official.fuelType}. Además de exención tributaria y de Pico y Placa, el costo por kilómetro en combustible es significativamente menor al promedio de gasolina.`
        : `Costos de mantenimiento y repuestos altamente predecibles y estandarizados. Amplia disponibilidad de autopartes originales y homologadas en todo el territorio colombiano.`,
    resaleSecurity: `Puntuación de confiabilidad mecánica de ${official.reliabilityScore}/10 según registros de taller y baremo Fasecolda. Gran facilidad de peritaje y traspaso rápido sin trabas administrativas.`
  };

  return {
    officialVehicle: official,
    vehicleParams,
    analysis,
    priceDiff,
    priceDiffPct,
    commercialScore,
    retentionScore,
    compositeScore,
    badgeTag,
    segmentAvgDecayPct,
    annualSavingsVsSegment,
    whyRecommendedSummary: whySummary,
    detailedWhy,
    listingMode,
    matchedYear,
    referenceMarketPrice,
    streetRange,
    knownIssuesCount: official.knownIssues?.length ?? 0
  };
}

function compareEvaluatedItems(a: RecommendedVehicleItem, b: RecommendedVehicleItem): number {
  if (b.compositeScore !== a.compositeScore) {
    return b.compositeScore - a.compositeScore;
  }
  return Math.abs(a.priceDiff) - Math.abs(b.priceDiff);
}

function deduplicateByVehicleCode(items: RecommendedVehicleItem[]): RecommendedVehicleItem[] {
  const bestByCode = new Map<string, RecommendedVehicleItem>();
  for (const item of items) {
    const code = item.officialVehicle.code;
    const existing = bestByCode.get(code);
    if (!existing || compareEvaluatedItems(item, existing) < 0) {
      bestByCode.set(code, item);
    }
  }
  return Array.from(bestByCode.values()).sort(compareEvaluatedItems);
}

/**
 * Motor Principal de Recomendación por Presupuesto
 * Busca los autos más comerciales en el rango de precio (0 km, usado o híbrido),
 * calcula su devaluación completa y fundamenta por qué se recomiendan.
 */
export function getBudgetRecommendations(params: BudgetRecommendationParams): BudgetRecommendationResult {
  const {
    budget,
    currency,
    tolerancePct = 0.15,
    selectedCategory = 'all',
    selectedFuel = 'all',
    priority = 'commercial',
    mode = 'new',
    useCase = 'all',
    minPassengers,
    transmission = 'all',
    targetUsedYear
  } = params;

  const budgetInCOP = convertToCOP(budget, currency);
  let effectiveTolerance = Math.max(0.05, Math.min(0.40, tolerancePct));

  if (!Number.isFinite(budgetInCOP) || budgetInCOP <= 0) {
    return {
      budgetInCOP: 0,
      budgetFormatted: formatCurrency(0, currency),
      currency,
      rangeMin: 0,
      rangeMax: 0,
      tolerancePct: effectiveTolerance,
      totalMatches: 0,
      primaryRecommendation: null,
      alternativeRecommendations: [],
      allCandidates: []
    };
  }

  let rangeMin = Math.round(budgetInCOP * (1 - effectiveTolerance));
  let rangeMax = Math.round(budgetInCOP * (1 + effectiveTolerance));

  const specFiltered = FASECOLDA_SIC_DATABASE.filter((item) =>
    matchesVehicleSpec(item, {
      selectedCategory,
      selectedFuel,
      useCase,
      minPassengers,
      transmission
    })
  );

  if (specFiltered.length === 0) {
    return {
      budgetInCOP,
      budgetFormatted: formatCurrency(budget, currency),
      currency,
      rangeMin,
      rangeMax,
      tolerancePct: effectiveTolerance,
      totalMatches: 0,
      primaryRecommendation: null,
      alternativeRecommendations: [],
      allCandidates: []
    };
  }

  let candidates = collectCandidatesInRange(
    specFiltered,
    rangeMin,
    rangeMax,
    mode,
    targetUsedYear
  );

  const distinctCodeCount = (list: MatchedCandidate[]) =>
    new Set(list.map((c) => c.official.code)).size;

  // Si no hay suficientes coincidencias en el rango estricto, ampliamos tolerancia de forma segura
  if (distinctCodeCount(candidates) < 3) {
    effectiveTolerance = Math.max(effectiveTolerance, 0.28);
    rangeMin = Math.round(budgetInCOP * (1 - effectiveTolerance));
    rangeMax = Math.round(budgetInCOP * (1 + effectiveTolerance));

    candidates = collectCandidatesInRange(
      specFiltered,
      rangeMin,
      rangeMax,
      mode,
      targetUsedYear
    );
  }

  // Si aún así no hay, traemos los más cercanos al presupuesto
  if (candidates.length === 0) {
    candidates = collectClosestCandidates(specFiltered, budgetInCOP, mode, targetUsedYear, 4);
    if (candidates.length > 0) {
      const prices = candidates.map(getCandidatePrice);
      rangeMin = Math.min(...prices);
      rangeMax = Math.max(...prices);
    }
  }

  const rawEvaluated = candidates.map((c) =>
    evaluateCandidate(c, budgetInCOP, currency, priority)
  );

  const evaluatedItems =
    mode === 'both'
      ? deduplicateByVehicleCode(rawEvaluated)
      : rawEvaluated.sort(compareEvaluatedItems);

  const primaryRecommendation = evaluatedItems[0] || null;
  const alternativeRecommendations = evaluatedItems.slice(1, 4);

  return {
    budgetInCOP,
    budgetFormatted: formatCurrency(budget, currency),
    currency,
    rangeMin,
    rangeMax,
    tolerancePct: effectiveTolerance,
    totalMatches: evaluatedItems.length,
    primaryRecommendation,
    alternativeRecommendations,
    allCandidates: evaluatedItems
  };
}

/**
 * Calcula los conteos exactos de viabilidad para cada opción de filtro
 * respetando el presupuesto, tolerancia, modo y los demás filtros activos.
 */
export function getFilterOptionViabilityCounts(
  params: Omit<BudgetRecommendationParams, 'priority'>
): FilterOptionViabilityCounts {
  const {
    budget,
    currency,
    tolerancePct = 0.15,
    selectedCategory = 'all',
    selectedFuel = 'all',
    mode = 'new',
    useCase = 'all',
    minPassengers,
    transmission = 'all',
    targetUsedYear
  } = params;

  const categories: Record<string, number> = {};
  const fuels: Record<string, number> = {};
  const transmissions: Record<string, number> = {};
  const useCases: Record<string, number> = {};
  const passengers: Record<number, number> = {};

  for (const cat of ALL_CATALOG_CATEGORIES) categories[cat] = 0;
  for (const fuel of ALL_CATALOG_FUELS) fuels[fuel] = 0;
  for (const trans of KNOWN_TRANSMISSIONS) transmissions[trans] = 0;
  for (const uc of KNOWN_USE_CASES) useCases[uc] = 0;
  for (const pax of KNOWN_PASSENGER_THRESHOLDS) passengers[pax] = 0;

  const budgetInCOP = convertToCOP(budget, currency);
  if (!Number.isFinite(budgetInCOP) || budgetInCOP <= 0) {
    return {
      categories,
      fuels,
      transmissions,
      useCases,
      passengers,
      totalMatches: 0
    };
  }

  const effectiveTolerance = Math.max(0.05, Math.min(0.40, tolerancePct));
  const rangeMin = Math.round(budgetInCOP * (1 - effectiveTolerance));
  const rangeMax = Math.round(budgetInCOP * (1 + effectiveTolerance));

  const budgetQualified = FASECOLDA_SIC_DATABASE.filter((v) =>
    hasQualifyingListingInRange(v, rangeMin, rangeMax, mode, targetUsedYear)
  );

  const activeCriteria: SpecFilterCriteria = {
    selectedCategory,
    selectedFuel,
    useCase,
    minPassengers,
    transmission
  };

  const totalMatches = budgetQualified.filter((v) =>
    matchesVehicleSpec(v, activeCriteria)
  ).length;

  for (const cat of ALL_CATALOG_CATEGORIES) {
    categories[cat] = budgetQualified.filter((v) =>
      matchesVehicleSpec(v, { ...activeCriteria, selectedCategory: cat })
    ).length;
  }

  for (const fuel of ALL_CATALOG_FUELS) {
    fuels[fuel] = budgetQualified.filter((v) =>
      matchesVehicleSpec(v, { ...activeCriteria, selectedFuel: fuel })
    ).length;
  }

  for (const trans of KNOWN_TRANSMISSIONS) {
    transmissions[trans] = budgetQualified.filter((v) =>
      matchesVehicleSpec(v, { ...activeCriteria, transmission: trans })
    ).length;
  }

  for (const uc of KNOWN_USE_CASES) {
    useCases[uc] = budgetQualified.filter((v) =>
      matchesVehicleSpec(v, { ...activeCriteria, useCase: uc })
    ).length;
  }

  for (const pax of KNOWN_PASSENGER_THRESHOLDS) {
    passengers[pax] = budgetQualified.filter((v) =>
      matchesVehicleSpec(v, { ...activeCriteria, minPassengers: pax })
    ).length;
  }

  return {
    categories,
    fuels,
    transmissions,
    useCases,
    passengers,
    totalMatches
  };
}
