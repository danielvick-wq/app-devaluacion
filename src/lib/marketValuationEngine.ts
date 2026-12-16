/**
 * AutoValua Pro — Motor de Tasación de Avisos Usados, Parser Determinista, Radar y Viabilidad
 * Opera 100% localmente sobre FASECOLDA_SIC_DATABASE y el motor actuarial sin peticiones externas.
 */

import { FASECOLDA_SIC_DATABASE } from '../data/sicFasecoldaData';
import type {
  FinancialViabilityInput,
  FinancialViabilityResult,
  ListingAppraisalInput,
  ListingAppraisalResult,
  ListingScoreComponent,
  MarketSummaryStats,
  OfficialSicFasecoldaVehicle,
  RadarOpportunity,
  YearMarketBenchmark
} from '../types/vehicle';
import {
  analyzeVehicleDepreciation,
  buildVehicleParametersFromUsedListing,
  formatCurrency
} from './depreciationEngine';

export interface ParsedListingTokens {
  brand?: string;
  line?: string;
  modelYear?: number;
  price?: number;
  mileageKm?: number;
  city?: string;
  portalDetected: 'MercadoLibre' | 'TuCarro' | 'Texto libre' | null;
  parsedFieldsCount: number;
}

const SOURCE_LABEL = 'Referencia Local SIC/Fasecolda + Mercado Curado';

const MAJOR_COLOMBIAN_CITIES: { normalized: string; canonical: string }[] = [
  { normalized: 'bogota', canonical: 'Bogotá' },
  { normalized: 'medellin', canonical: 'Medellín' },
  { normalized: 'cali', canonical: 'Cali' },
  { normalized: 'barranquilla', canonical: 'Barranquilla' },
  { normalized: 'bucaramanga', canonical: 'Bucaramanga' },
  { normalized: 'pereira', canonical: 'Pereira' },
  { normalized: 'cartagena', canonical: 'Cartagena' },
  { normalized: 'manizales', canonical: 'Manizales' },
  { normalized: 'armenia', canonical: 'Armenia' },
  { normalized: 'santa marta', canonical: 'Santa Marta' },
  { normalized: 'ibague', canonical: 'Ibagué' },
  { normalized: 'cucuta', canonical: 'Cúcuta' }
];

const GENERIC_LINE_TOKENS = new Set([
  '100', '16v', '4x4', 'awd', 'cvt', 'hev', 'phev', 'mhev', 'ev', 'bev', 'tsi', 'tfsi',
  'turbo', 'automatico', 'automatica', 'mecanico', 'hibrido', 'hibrida', 'electrico',
  'diesel', 'gasolina', 'sedan', 'hatchback', 'utilitario', 'cargo', 'urbano',
  'pasajeros', 'doble', 'cabina', 'todo', 'terreno', 'touring', 'premier',
  'exclusive', 'zenith', 'intense', 'comfortline', 'highline', 'progressive',
  'limited', 'titanium', 'active', 'live', 'sport', 'line', 'pro', 'plus', 'max',
  'single', 'motor', 'extended', 'range', 'edition', 'xline', 'sline', 'amg',
  'xei', 'seg', 'gl', 'glx', 'xls', 'rs', 'tx', 'l', 'srx', 'mild', 'hybrid',
  'allgrip', '7'
]);

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function finiteOr(value: number | undefined, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function tokenizeNormalized(value: string): string[] {
  return normalizeText(value)
    .replace(/\b\d+\.\d+[a-z]*\b/g, ' ')
    .replace(/[-_/.,()]+/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

const MODEL_SINGLE_TOKENS = new Set(['2', '3', '4', '5', 'c']);

function extractCoreModelTokens(line: string, brand?: string): string[] {
  const normBrand = brand ? normalizeText(brand) : '';
  const withoutCompoundTrims = normalizeText(line).replace(/\bgrand\s+touring\b/g, ' ');
  return tokenizeNormalized(withoutCompoundTrims).filter(
    (token) =>
      (token.length >= 2 || MODEL_SINGLE_TOKENS.has(token)) &&
      token !== normBrand &&
      !GENERIC_LINE_TOKENS.has(token) &&
      !/^\d+l$/.test(token) &&
      !/^\d+t$/.test(token)
  );
}

function brandMatches(catalogBrand: string, queryBrand: string): boolean {
  const normCatalog = normalizeText(catalogBrand);
  const normQuery = normalizeText(queryBrand);
  if (!normQuery) return false;
  if (normCatalog === normQuery) return true;
  if (normCatalog === 'mercedes-benz' && (normQuery === 'mercedes' || normQuery === 'mercedes benz')) {
    return true;
  }
  return normQuery.includes(normCatalog) || normCatalog.includes(normQuery);
}

function scoreCatalogMatch(
  vehicle: OfficialSicFasecoldaVehicle,
  normQueryLine: string,
  queryTokens: string[]
): number {
  const normItemLine = normalizeText(vehicle.line);
  const compactQuery = normQueryLine.replace(/[-_\s]+/g, '');
  const compactItem = normItemLine.replace(/[-_\s]+/g, '');

  if (normItemLine === normQueryLine || compactItem === compactQuery) {
    return 1000;
  }

  const coreTokens = extractCoreModelTokens(vehicle.line, vehicle.brand);
  const itemTokens = new Set(tokenizeNormalized(vehicle.line));
  const querySet = new Set(queryTokens);

  let coreMatches = 0;
  for (const token of coreTokens) {
    if (querySet.has(token)) coreMatches += 1;
  }

  if (coreMatches === 0 && !normItemLine.includes(normQueryLine)) {
    return 0;
  }

  let totalMatches = 0;
  for (const token of querySet) {
    if (itemTokens.has(token)) {
      totalMatches += 1;
    } else if (token === 'hybrid' && (itemTokens.has('hibrido') || itemTokens.has('hibrida'))) {
      totalMatches += 1;
    }
  }

  let score = coreMatches * 25 + totalMatches * 8;
  if (normItemLine.includes(normQueryLine) && normQueryLine.length >= 3) {
    score += 40;
  }

  // Penaliza tokens centrales del catálogo ausentes en la consulta (ej. 'Cross' vs 'Corolla SEG')
  const unmatchedCore = coreTokens.length - coreMatches;
  score -= unmatchedCore * 6;

  // Penaliza tokens de la consulta ausentes en la línea (ej. 'Cross' cuando consultan 'Corolla Cross')
  const queryDistinctiveTokens = tokenizeNormalized(
    normQueryLine.replace(/\bgrand\s+touring\b/g, ' ')
  );
  const unmatchedQuery = queryDistinctiveTokens.filter(
    (t) =>
      (t.length >= 2 || MODEL_SINGLE_TOKENS.has(t)) &&
      !GENERIC_LINE_TOKENS.has(t) &&
      !itemTokens.has(t) &&
      !(t === 'hybrid' && (itemTokens.has('hibrido') || itemTokens.has('hibrida')))
  ).length;
  score -= unmatchedQuery * 15;

  return score;
}

function findBestCatalogMatch(
  brand: string,
  line: string
): OfficialSicFasecoldaVehicle | undefined {
  const cleanLine = normalizeText(line);
  if (!cleanLine) return undefined;

  const queryTokens = tokenizeNormalized(line);
  const candidates = brand.trim()
    ? FASECOLDA_SIC_DATABASE.filter((v) => brandMatches(v.brand, brand))
    : FASECOLDA_SIC_DATABASE;

  let bestVehicle: OfficialSicFasecoldaVehicle | undefined;
  let bestScore = 0;

  for (const candidate of candidates) {
    const score = scoreCatalogMatch(candidate, cleanLine, queryTokens);
    if (score > bestScore) {
      bestScore = score;
      bestVehicle = candidate;
    }
  }

  return bestScore >= 18 ? bestVehicle : undefined;
}

function detectPortal(raw: string): ParsedListingTokens['portalDetected'] {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  if (lower.includes('mercadolibre.com')) return 'MercadoLibre';
  if (lower.includes('tucarro.com')) return 'TuCarro';
  return 'Texto libre';
}

function sanitizeInputForTokenParsing(raw: string): string {
  // Elimina protocolo/host e IDs opacos de portal (ej. MCO-2422242853) antes de buscar año/precio
  return raw
    .replace(/https?:\/\/[^\s/]+/gi, ' ')
    .replace(/\bMCO-?\d+\b/gi, ' ')
    .replace(/[-_/]+JM\b/gi, ' ');
}

function extractCity(normalized: string): string | undefined {
  for (const entry of MAJOR_COLOMBIAN_CITIES) {
    const regex = new RegExp(`\\b${escapeRegExp(entry.normalized)}\\b`, 'i');
    if (regex.test(normalized)) {
      return entry.canonical;
    }
  }
  return undefined;
}

function extractMileageKm(text: string): number | undefined {
  const kPattern = /\b(\d+(?:[.,]\d+)?)\s*(?:k\s*km|mil\s*km)\b/i;
  const kMatch = text.match(kPattern);
  if (kMatch) {
    const numeric = Number(kMatch[1].replace(',', '.'));
    if (Number.isFinite(numeric) && numeric >= 0 && numeric <= 999) {
      return Math.round(numeric * 1000);
    }
  }

  const kmPattern = /\b(\d{1,3}(?:[.,]\d{3})+|\d{1,6})\s*(?:km|kms|kilometros|kilómetros)\b/i;
  const kmMatch = text.match(kmPattern);
  if (kmMatch) {
    const digits = kmMatch[1].replace(/[.,]/g, '');
    const numeric = Number(digits);
    if (Number.isFinite(numeric) && numeric >= 0 && numeric <= 999999) {
      return Math.round(numeric);
    }
  }

  return undefined;
}

function extractPriceCop(text: string): number | undefined {
  const currencyMatch = text.match(
    /(?:\$|cop\s*)\s*(\d{1,3}(?:[.,]\d{3})+|\d{7,10})(?!\s*km)/i
  );
  if (currencyMatch) {
    const numeric = Number(currencyMatch[1].replace(/[.,]/g, ''));
    if (Number.isFinite(numeric) && numeric >= 10_000_000 && numeric <= 2_000_000_000) {
      return Math.round(numeric);
    }
  }

  const millionsMatch = text.match(/\b(\d{2,4}(?:[.,]\d+)?)\s*(?:millones|millon|m)\b(?!\s*km)/i);
  if (millionsMatch) {
    const numeric = Number(millionsMatch[1].replace(',', '.')) * 1_000_000;
    if (Number.isFinite(numeric) && numeric >= 10_000_000 && numeric <= 2_000_000_000) {
      return Math.round(numeric);
    }
  }

  const groupedMatch = text.match(/\b(\d{2,3}(?:[.,]\d{3}){2})\b(?!\s*km)/i);
  if (groupedMatch) {
    const numeric = Number(groupedMatch[1].replace(/[.,]/g, ''));
    if (Number.isFinite(numeric) && numeric >= 10_000_000 && numeric <= 2_000_000_000) {
      return Math.round(numeric);
    }
  }

  return undefined;
}

function extractModelYear(text: string): number | undefined {
  const withoutKmOrPrice = text
    .replace(/\$\s*[\d.,]+/g, ' ')
    .replace(/\b[\d.,]+\s*(?:km|kms|kilometros|kilómetros)\b/gi, ' ');
  const yearMatch = withoutKmOrPrice.match(/(?<![\d.,])(199[89]|20[01]\d|202[0-7])(?![\d.,]|cc)/i);
  if (!yearMatch) return undefined;
  const year = Number(yearMatch[1]);
  return year >= 1998 && year <= 2027 ? year : undefined;
}

function extractBrandAndLine(normalizedSlugText: string): { brand?: string; line?: string } {
  const uniqueBrands = Array.from(new Set(FASECOLDA_SIC_DATABASE.map((v) => v.brand)));
  let detectedBrand: string | undefined;

  for (const brand of uniqueBrands) {
    const normBrand = normalizeText(brand).replace(/-/g, ' ');
    const pattern =
      normBrand === 'mercedes benz'
        ? /\bmercedes(?:\s+benz)?\b/i
        : new RegExp(`\\b${escapeRegExp(normBrand)}\\b`, 'i');
    if (pattern.test(normalizedSlugText)) {
      detectedBrand = brand;
      break;
    }
  }

  const queryTokens = tokenizeNormalized(normalizedSlugText);
  const querySet = new Set(queryTokens);

  const pool = detectedBrand
    ? FASECOLDA_SIC_DATABASE.filter((v) => v.brand === detectedBrand)
    : FASECOLDA_SIC_DATABASE;

  let bestMatch: OfficialSicFasecoldaVehicle | undefined;
  let bestScore = 0;

  for (const candidate of pool) {
    const coreTokens = extractCoreModelTokens(candidate.line, candidate.brand);
    if (coreTokens.length === 0) continue;

    // Sin marca explícita, exigir al menos un token distintivo >= 4 caracteres
    if (!detectedBrand && !coreTokens.some((t) => t.length >= 4 && querySet.has(t))) {
      continue;
    }

    const matchedCore = coreTokens.filter((t) => querySet.has(t));
    if (matchedCore.length === 0) continue;

    const itemTokens = new Set(tokenizeNormalized(candidate.line));
    let bonus = 0;
    for (const token of querySet) {
      if (itemTokens.has(token)) bonus += 4;
      else if (token === 'hybrid' && (itemTokens.has('hibrido') || itemTokens.has('hibrida'))) {
        bonus += 6;
      }
    }

    const unmatchedCorePenalty = (coreTokens.length - matchedCore.length) * 10;
    const score = matchedCore.length * 30 + bonus - unmatchedCorePenalty;

    if (score > bestScore) {
      bestScore = score;
      bestMatch = candidate;
    }
  }

  if (bestMatch) {
    return {
      brand: detectedBrand ?? bestMatch.brand,
      line: bestMatch.line
    };
  }

  return { brand: detectedBrand, line: undefined };
}

/**
 * Parser determinista de URLs o texto libre de avisos de vehículos en Colombia.
 * No realiza ninguna petición HTTP externa.
 */
export function parseListingInput(rawTextOrUrl: string): ParsedListingTokens {
  const portalDetected = detectPortal(rawTextOrUrl);
  if (!portalDetected) {
    return { portalDetected: null, parsedFieldsCount: 0 };
  }

  const sanitized = sanitizeInputForTokenParsing(rawTextOrUrl);
  const spacedSanitized = sanitized.replace(/[-_/]+/g, ' ');
  const spacedNormalized = normalizeText(spacedSanitized);

  const modelYear = extractModelYear(spacedSanitized);
  const price = extractPriceCop(spacedSanitized);
  const mileageKm = extractMileageKm(spacedSanitized);
  const city = extractCity(spacedNormalized);
  const { brand, line } = extractBrandAndLine(spacedNormalized);

  const parsedFieldsCount = [brand, line, modelYear, price, mileageKm, city].filter(
    (field) => field !== undefined
  ).length;

  return {
    brand,
    line,
    modelYear,
    price,
    mileageKm,
    city,
    portalDetected,
    parsedFieldsCount
  };
}

function buildReferencePriceBand(
  matched: OfficialSicFasecoldaVehicle | undefined,
  modelYear: number,
  referenceYear: number,
  actuarialFairValue: number
): { min: number; p25: number; median: number; p75: number; max: number } {
  if (matched?.marketSnapshot?.yearBenchmarks?.length) {
    const benchmarks = matched.marketSnapshot.yearBenchmarks;
    const exact = benchmarks.find((b) => b.year === modelYear);
    if (exact) {
      return {
        min: exact.min,
        p25: exact.p25,
        median: exact.median,
        p75: exact.p75,
        max: exact.max
      };
    }

    const nearest = benchmarks.reduce((best, curr) =>
      Math.abs(curr.year - modelYear) < Math.abs(best.year - modelYear) ? curr : best
    );
    const targetAge = clamp(referenceYear - modelYear, 1, 10);
    const nearestAge = clamp(referenceYear - nearest.year, 1, 10);
    const retSeries = matched.historicalRetentionPct;
    const targetRet = retSeries[targetAge - 1] ?? retSeries[retSeries.length - 1] ?? 50;
    const nearestRet = retSeries[nearestAge - 1] ?? retSeries[retSeries.length - 1] ?? 50;
    const scale = nearestRet > 0 ? targetRet / nearestRet : 1;

    const min = Math.max(1, Math.round(nearest.min * scale));
    const p25 = Math.max(min, Math.round(nearest.p25 * scale));
    const median = Math.max(p25, Math.round(nearest.median * scale));
    const p75 = Math.max(median, Math.round(nearest.p75 * scale));
    const max = Math.max(p75, Math.round(nearest.max * scale));
    return { min, p25, median, p75, max };
  }

  const fair = Math.max(1_000_000, Math.round(actuarialFairValue));
  const min = Math.round(fair * 0.8);
  const p25 = Math.round(fair * 0.92);
  const median = fair;
  const p75 = Math.round(fair * 1.08);
  const max = Math.round(fair * 1.22);
  return { min, p25, median, p75, max };
}

function interpolateCheaperThanPct(
  askingPrice: number,
  band: { min: number; p25: number; median: number; p75: number; max: number }
): number {
  if (askingPrice <= 0) return 50;
  if (askingPrice <= band.min) return 99;
  if (askingPrice <= band.p25) {
    const ratio = (band.p25 - askingPrice) / Math.max(1, band.p25 - band.min);
    return clamp(Math.round(75 + ratio * 24), 75, 99);
  }
  if (askingPrice <= band.median) {
    const ratio = (band.median - askingPrice) / Math.max(1, band.median - band.p25);
    return clamp(Math.round(50 + ratio * 25), 50, 75);
  }
  if (askingPrice <= band.p75) {
    const ratio = (band.p75 - askingPrice) / Math.max(1, band.p75 - band.median);
    return clamp(Math.round(25 + ratio * 25), 25, 50);
  }
  if (askingPrice <= band.max) {
    const ratio = (band.max - askingPrice) / Math.max(1, band.max - band.p75);
    return clamp(Math.round(1 + ratio * 24), 1, 25);
  }
  return 1;
}

function classifyListingVerdict(
  askingPrice: number,
  band: { p25: number; median: number; p75: number }
): {
  verdict: ListingAppraisalResult['verdict'];
  verdictLabel: string;
  verdictMessage: string;
} {
  if (askingPrice <= 0) {
    return {
      verdict: 'precio_justo',
      verdictLabel: 'Precio justo',
      verdictMessage:
        'No se especificó precio de publicación; usa la banda sugerida de negociación como referencia.'
    };
  }
  if (askingPrice <= band.p25) {
    return {
      verdict: 'oportunidad',
      verdictLabel: 'Oportunidad',
      verdictMessage:
        'El precio solicitado se ubica en el cuartil más bajo del mercado para este modelo y año.'
    };
  }
  if (askingPrice <= band.median * 1.04) {
    return {
      verdict: 'precio_justo',
      verdictLabel: 'Precio justo',
      verdictMessage:
        'El valor del aviso está alineado con la mediana de transacciones observadas.'
    };
  }
  if (askingPrice <= band.p75) {
    return {
      verdict: 'por_encima',
      verdictLabel: 'Por encima del mercado',
      verdictMessage:
        'El precio supera la mediana de mercado; existe margen claro para negociar hacia el objetivo.'
    };
  }
  return {
    verdict: 'caro',
    verdictLabel: 'Caro',
    verdictMessage:
      'El precio solicitado está por encima del percentil 75 de referencia y presenta riesgo de sobreprecio.'
  };
}

function computePriceScore(
  askingPrice: number,
  cheaperThanPct: number,
  verdict: ListingAppraisalResult['verdict']
): number {
  if (askingPrice <= 0) return 55;
  switch (verdict) {
    case 'oportunidad':
      return clamp(Math.round(78 + ((cheaperThanPct - 75) / 24) * 22), 78, 100);
    case 'precio_justo':
      return clamp(Math.round(52 + ((cheaperThanPct - 42) / 33) * 25), 50, 77);
    case 'por_encima':
      return clamp(Math.round(40 + ((cheaperThanPct - 25) / 25) * 14), 40, 54);
    case 'caro':
      return clamp(Math.round((cheaperThanPct / 25) * 38), 5, 39);
  }
}

function liquidityToScore(liquidity?: OfficialSicFasecoldaVehicle['marketLiquidityScore']): number {
  switch (liquidity) {
    case 'Alta':
      return 88;
    case 'Media':
      return 65;
    case 'Baja':
      return 40;
    default:
      return 65;
  }
}

function computeOpExScore(
  fuelType: ListingAppraisalInput['fuelType'] | OfficialSicFasecoldaVehicle['fuelType'],
  category?: OfficialSicFasecoldaVehicle['category']
): number {
  let base = 66;
  if (fuelType === 'electrico') base = 88;
  else if (fuelType === 'hibrido') base = 82;
  else if (fuelType === 'diesel') base = 70;

  if (category === 'Premium') base -= 18;
  else if (category === 'SUV Mediana') base -= 8;
  else if (category === 'Camioneta Pick-Up') base -= 6;
  else if (category === 'Hatchback') base += 8;
  else if (category === 'Utilitario') base += 4;

  return clamp(base, 25, 96);
}

function classifyScoreLabel(globalScore: number): string {
  if (globalScore >= 80) return 'Excelente compra';
  if (globalScore >= 65) return 'Buena compra';
  if (globalScore >= 50) return 'Compra aceptable';
  return 'Riesgo de sobreprecio';
}

function buildMileageAnalysis(
  safeKm: number,
  safeYear: number,
  referenceYear: number
): ListingAppraisalResult['mileageAnalysis'] {
  const age = Math.max(1, referenceYear - safeYear);
  const expectedKm = age * 15000;
  const deltaKm = safeKm - expectedKm;

  let status: ListingAppraisalResult['mileageAnalysis']['status'] = 'normal';
  let detail = `Kilometraje acorde al promedio estándar (${expectedKm.toLocaleString('es-CO')} km esperados para ${age} año(s)).`;

  if (deltaKm <= -0.2 * expectedKm) {
    status = 'bajo_kilometraje';
    detail = `Kilometraje favorable: ${Math.abs(deltaKm).toLocaleString('es-CO')} km por debajo del estándar de ${expectedKm.toLocaleString('es-CO')} km.`;
  } else if (deltaKm >= 0.25 * expectedKm) {
    status = 'alto_kilometraje';
    detail = `Uso intensivo: ${deltaKm.toLocaleString('es-CO')} km sobre el promedio esperado de ${expectedKm.toLocaleString('es-CO')} km; exige peritaje mecánico estricto.`;
  }

  return {
    expectedKm,
    actualKm: safeKm,
    deltaKm,
    status,
    detail
  };
}

/**
 * Evalúa un aviso de vehículo usado combinando bandas curadas de mercado y valoración actuarial.
 */
export function appraiseUsedListing(input: ListingAppraisalInput): ListingAppraisalResult {
  const referenceYear = Math.round(finiteOr(input.referenceYear, 2026));
  const safeYear = clamp(Math.round(finiteOr(input.modelYear, 2022)), 1995, 2027);
  const safeAsking = Math.max(0, Math.round(finiteOr(input.askingPrice, 0)));
  const safeKm = Math.max(0, Math.round(finiteOr(input.mileageKm, 0)));
  const cleanBrand = (input.brand ?? '').trim() || 'Vehículo';
  const cleanLine = (input.line ?? '').trim() || 'Referencia';
  const city = (input.city ?? '').trim() || 'Colombia';

  const matched = findBestCatalogMatch(cleanBrand, cleanLine);
  const { vehicle, isCatalogMatch } = buildVehicleParametersFromUsedListing({
    brand: cleanBrand,
    line: cleanLine,
    modelYear: safeYear,
    askingPrice: safeAsking,
    mileageKm: safeKm,
    fuelType: input.fuelType,
    fasecoldaCode: matched?.code,
    referenceYear
  });

  const analysis = analyzeVehicleDepreciation(
    vehicle,
    10,
    isCatalogMatch ? 'fasecolda_sic_table' : 'exponential_discrete'
  );
  const ageYears = clamp(referenceYear - safeYear, 1, 10);
  const actuarialFairValue =
    analysis.projections.find((p) => p.year === ageYears)?.nominalPrice ??
    analysis.currentEstimatedValue;

  const band = buildReferencePriceBand(matched, safeYear, referenceYear, actuarialFairValue);
  const cheaperThanPct = interpolateCheaperThanPct(safeAsking, band);
  const { verdict, verdictLabel, verdictMessage } = classifyListingVerdict(safeAsking, band);

  const precioScore = computePriceScore(safeAsking, cheaperThanPct, verdict);
  const fiabilidadScore = matched ? clamp(Math.round(matched.reliabilityScore * 10), 0, 100) : 72;
  const liquidezScore = liquidityToScore(matched?.marketLiquidityScore);
  const decay = matched ? matched.typicalAnnualDecayPct : vehicle.annualDepreciationRatePct;
  const valorScore = clamp(Math.round(115 - decay * 4), 25, 98);
  const opExScore = computeOpExScore(matched?.fuelType ?? vehicle.fuelType, matched?.category);

  const components: ListingScoreComponent[] = [
    {
      key: 'precio',
      label: 'Precio vs. Mercado',
      score: precioScore,
      weight: 35,
      detail:
        safeAsking > 0
          ? `Más económico que el ${cheaperThanPct}% de referencias comparables.`
          : 'Sin precio de publicación ingresado.'
    },
    {
      key: 'fiabilidad',
      label: 'Fiabilidad Mecánica',
      score: fiabilidadScore,
      weight: 30,
      detail: matched
        ? `Puntaje histórico ${matched.reliabilityScore}/10 en red de servicio.`
        : 'Estimación estándar al no coincidir con una referencia exacta del catálogo.'
    },
    {
      key: 'liquidez',
      label: 'Liquidez de Reventa',
      score: liquidezScore,
      weight: 15,
      detail: matched
        ? `Rotación comercial ${matched.marketLiquidityScore.toLowerCase()} (~${matched.marketSnapshot?.avgSaleDays ?? matched.resaleDaysAverage ?? 25} días en vitrina).`
        : 'Liquidez media estimada para el segmento.'
    },
    {
      key: 'valor',
      label: 'Retención de Valor',
      score: valorScore,
      weight: 10,
      detail: `Depreciación anual típica de ${decay}% post-año 1.`
    },
    {
      key: 'costo_tenerlo',
      label: 'Costo de Tenerlo (OpEx)',
      score: opExScore,
      weight: 10,
      detail: `OpEx estimado de ${formatCurrency(analysis.projections[0]?.annualOpEx ?? 0)} / año.`
    }
  ];

  const globalScore = clamp(
    Math.round(components.reduce((acc, c) => acc + (c.score * c.weight) / 100, 0)),
    0,
    100
  );

  const apertura = Math.round(band.median * 0.93);
  const objetivo = Math.round(band.median * 0.965);
  const tope = Math.round(Math.max(band.median, band.p75 * 0.98));
  const suggestedDiscountVal = Math.max(0, safeAsking - objetivo);
  const suggestedDiscountPct =
    safeAsking > 0 ? round1((suggestedDiscountVal / safeAsking) * 100) : 0;

  return {
    title: `${vehicle.brand} ${vehicle.line} ${safeYear}`,
    brand: vehicle.brand,
    line: vehicle.line,
    modelYear: safeYear,
    askingPrice: safeAsking,
    mileageKm: safeKm,
    city,
    matchedVehicleCode: matched?.code,
    isCatalogMatch,
    verdict,
    verdictLabel,
    verdictMessage,
    globalScore,
    scoreLabel: classifyScoreLabel(globalScore),
    components,
    priceBand: {
      ...band,
      cheaperThanPct
    },
    negotiationBand: {
      apertura,
      objetivo,
      tope,
      suggestedDiscountVal,
      suggestedDiscountPct
    },
    mileageAnalysis: buildMileageAnalysis(safeKm, safeYear, referenceYear),
    warrantySummary: matched?.warrantySummary,
    strengths:
      matched?.strengths ??
      matched?.pros ?? ['Valoración respaldada por curva actuarial estándar del mercado colombiano'],
    knownIssues: matched?.knownIssues ?? [],
    sourceLabel: SOURCE_LABEL
  };
}

/**
 * Resume la cobertura estadística del catálogo local Fasecolda / SIC y sus referencias de mercado.
 */
export function getMarketRadarSummary(): MarketSummaryStats {
  const brandCounts = new Map<string, number>();
  let totalYearBenchmarks = 0;
  let totalSimulatedListings = 0;
  let resaleDaysSum = 0;

  for (const vehicle of FASECOLDA_SIC_DATABASE) {
    brandCounts.set(vehicle.brand, (brandCounts.get(vehicle.brand) ?? 0) + 1);
    const benchmarks = vehicle.marketSnapshot?.yearBenchmarks ?? [];
    totalYearBenchmarks += benchmarks.length;
    for (const benchmark of benchmarks) {
      totalSimulatedListings += benchmark.sampleCount;
    }
    resaleDaysSum += vehicle.marketSnapshot?.avgSaleDays ?? vehicle.resaleDaysAverage ?? 25;
  }

  const totalModels = FASECOLDA_SIC_DATABASE.length;
  const avgResaleDays = totalModels > 0 ? Math.round(resaleDaysSum / totalModels) : 0;
  const topBrands = Array.from(brandCounts.entries())
    .map(([brand, count]) => ({ brand, count }))
    .sort((a, b) => b.count - a.count || a.brand.localeCompare(b.brand))
    .slice(0, 8);

  return {
    totalBrands: brandCounts.size,
    totalModels,
    totalYearBenchmarks,
    totalSimulatedListings,
    avgResaleDays,
    topBrands,
    sourceLabel: SOURCE_LABEL
  };
}

function evaluateRadarCandidate(
  vehicle: OfficialSicFasecoldaVehicle,
  benchmark: YearMarketBenchmark
): RadarOpportunity {
  const { vehicle: params } = buildVehicleParametersFromUsedListing({
    brand: vehicle.brand,
    line: vehicle.line,
    modelYear: benchmark.year,
    askingPrice: benchmark.p25,
    mileageKm: benchmark.typicalKm,
    fuelType: vehicle.fuelType,
    fasecoldaCode: vehicle.code,
    referenceYear: 2026
  });

  const analysis = analyzeVehicleDepreciation(params, 10, 'fasecolda_sic_table');
  const ageYears = clamp(2026 - benchmark.year, 1, 10);
  const actuarialFairValue =
    analysis.projections.find((p) => p.year === ageYears)?.nominalPrice ??
    analysis.currentEstimatedValue;

  const favorableSpreadPct =
    actuarialFairValue > 0
      ? round1(((actuarialFairValue - benchmark.p25) / actuarialFairValue) * 100)
      : 0;

  const resaleDaysAverage = vehicle.marketSnapshot?.avgSaleDays ?? vehicle.resaleDaysAverage ?? 25;
  const spreadScore = clamp(50 + favorableSpreadPct * 2.5, 20, 100);
  const liquidityScoreNum = liquidityToScore(vehicle.marketLiquidityScore);
  const reliabilityComponent = clamp(vehicle.reliabilityScore * 10, 0, 100);
  const resaleBonus = resaleDaysAverage <= 15 ? 92 : resaleDaysAverage <= 25 ? 76 : 55;

  const opportunityScore = clamp(
    Math.round(
      spreadScore * 0.4 +
        liquidityScoreNum * 0.25 +
        reliabilityComponent * 0.25 +
        resaleBonus * 0.1
    ),
    0,
    100
  );

  const reason =
    favorableSpreadPct >= 5
      ? `Cuartil P25 ${favorableSpreadPct}% bajo valor actuarial con liquidez ${vehicle.marketLiquidityScore.toLowerCase()}.`
      : `Alta rotación (~${resaleDaysAverage} días) y fiabilidad ${vehicle.reliabilityScore}/10 en banda P25 competitiva.`;

  return {
    code: vehicle.code,
    brand: vehicle.brand,
    line: vehicle.line,
    category: vehicle.category,
    fuelType: vehicle.fuelType,
    modelYear: benchmark.year,
    streetMedianPrice: benchmark.median,
    streetP25Price: benchmark.p25,
    actuarialFairValue,
    favorableSpreadPct,
    liquidityScore: vehicle.marketLiquidityScore,
    reliabilityScore: vehicle.reliabilityScore,
    resaleDaysAverage,
    opportunityScore,
    knownIssuesCount: vehicle.knownIssues?.length ?? 0,
    reason
  };
}

/**
 * Identifica oportunidades de compra comparando benchmarks 2022-2024 contra el valor actuarial.
 */
export function getMarketRadarOpportunities(filters?: {
  category?: string;
  maxBudget?: number;
  minScore?: number;
}): RadarOpportunity[] {
  const targetYears = new Set([2022, 2023, 2024]);
  const maxBudget =
    typeof filters?.maxBudget === 'number' && Number.isFinite(filters.maxBudget)
      ? filters.maxBudget
      : undefined;
  const minScore =
    typeof filters?.minScore === 'number' && Number.isFinite(filters.minScore)
      ? filters.minScore
      : undefined;

  const results: RadarOpportunity[] = [];

  for (const vehicle of FASECOLDA_SIC_DATABASE) {
    if (filters?.category && filters.category !== 'Todas' && vehicle.category !== filters.category) {
      continue;
    }

    const yearCandidates = (vehicle.marketSnapshot?.yearBenchmarks ?? []).filter((b) => {
      if (!targetYears.has(b.year)) return false;
      if (maxBudget !== undefined && b.p25 > maxBudget) return false;
      return true;
    });

    if (yearCandidates.length === 0) continue;

    let bestForModel: RadarOpportunity | undefined;
    for (const benchmark of yearCandidates) {
      const candidate = evaluateRadarCandidate(vehicle, benchmark);
      if (!bestForModel || candidate.opportunityScore > bestForModel.opportunityScore) {
        bestForModel = candidate;
      }
    }

    if (bestForModel && (minScore === undefined || bestForModel.opportunityScore >= minScore)) {
      results.push(bestForModel);
    }
  }

  return results.sort(
    (a, b) =>
      b.opportunityScore - a.opportunityScore || b.favorableSpreadPct - a.favorableSpreadPct
  );
}

/**
 * Calcula viabilidad financiera mensual (cuota + OpEx) y TCO real frente al ingreso neto.
 */
export function calculateFinancialViability(
  input: FinancialViabilityInput
): FinancialViabilityResult {
  const safePrice = Math.max(0, finiteOr(input.vehiclePrice, 0));
  const safeDown = Math.min(safePrice, Math.max(0, finiteOr(input.downPayment, 0)));
  const financedAmount = Math.round(Math.max(0, safePrice - safeDown));
  const safeTerm = Math.max(1, Math.round(finiteOr(input.termMonths, 48)));
  const safeRatePct = Math.max(0, finiteOr(input.annualInterestRatePct, 0));
  const safeIncome = Math.max(0, finiteOr(input.monthlyNetIncome, 0));
  const monthlyOpEx = Math.round(Math.max(0, finiteOr(input.estimatedMonthlyOpEx, 0)));
  const monthlyDepreciation = Math.round(
    Math.max(0, finiteOr(input.estimatedMonthlyDepreciation, 0))
  );

  let monthlyPayment = 0;
  if (financedAmount > 0) {
    if (safeRatePct > 0) {
      const monthlyRate = safeRatePct / 100 / 12;
      const denom = 1 - Math.pow(1 + monthlyRate, -safeTerm);
      monthlyPayment =
        denom > 0
          ? Math.round((financedAmount * monthlyRate) / denom)
          : Math.round(financedAmount / safeTerm);
    } else {
      monthlyPayment = Math.round(financedAmount / safeTerm);
    }
  }

  const monthlyTotalOutflow = Math.round(monthlyPayment + monthlyOpEx);
  const monthlyTrueTco = Math.round(monthlyOpEx + monthlyDepreciation);

  if (safeIncome <= 0) {
    return {
      financedAmount,
      monthlyPayment,
      monthlyOpEx,
      monthlyTotalOutflow,
      monthlyTrueTco,
      paymentToIncomePct: financedAmount > 0 ? 100 : 0,
      totalOutflowToIncomePct: monthlyTotalOutflow > 0 ? 100 : 0,
      viabilityStatus: 'riesgo',
      viabilityLabel: 'Alto riesgo financiero',
      recommendation:
        'Ingreso neto mensual nulo o no informado: no es posible respaldar con holgura el flujo mensual del vehículo.'
    };
  }

  const paymentToIncomePct = round1((monthlyPayment / safeIncome) * 100);
  const totalOutflowToIncomePct = round1((monthlyTotalOutflow / safeIncome) * 100);

  let viabilityStatus: FinancialViabilityResult['viabilityStatus'] = 'riesgo';
  let viabilityLabel = 'Alto riesgo financiero';
  let recommendation =
    'El flujo mensual total supera el 38% del ingreso neto; conviene aumentar la cuota inicial o elegir un vehículo de menor presupuesto.';

  if (totalOutflowToIncomePct <= 25) {
    viabilityStatus = 'holgado';
    viabilityLabel = 'Presupuesto holgado';
    recommendation =
      'Compra saludable: cuota y sostenimiento absorben hasta el 25% del ingreso neto sin comprometer liquidez.';
  } else if (totalOutflowToIncomePct <= 38) {
    viabilityStatus = 'ajustado';
    viabilityLabel = 'Presupuesto ajustado';
    recommendation =
      'Viable con disciplina de caja: considera negociar el precio objetivo o ampliar la cuota inicial para bajar del 25%.';
  }

  return {
    financedAmount,
    monthlyPayment,
    monthlyOpEx,
    monthlyTotalOutflow,
    monthlyTrueTco,
    paymentToIncomePct,
    totalOutflowToIncomePct,
    viabilityStatus,
    viabilityLabel,
    recommendation
  };
}
