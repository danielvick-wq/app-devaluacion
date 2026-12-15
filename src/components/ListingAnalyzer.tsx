import React, { useId, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardPaste,
  Database,
  FileText,
  Gauge,
  Handshake,
  Info,
  Layers,
  MapPin,
  ShieldCheck,
  SlidersHorizontal,
  Tag
} from 'lucide-react';
import { FASECOLDA_SIC_DATABASE } from '../data/sicFasecoldaData';
import {
  buildVehicleParametersFromUsedListing,
  formatCurrency,
  formatNumber
} from '../lib/depreciationEngine';
import { appraiseUsedListing, parseListingInput } from '../lib/marketValuationEngine';
import { convertFromCOP, convertToCOP } from '../lib/recommendationEngine';
import type {
  FuelType,
  IssueSeverity,
  ListingAppraisalResult,
  TransmissionType,
  VehicleParameters
} from '../types/vehicle';

export interface ListingAnalyzerProps {
  currency: 'COP' | 'USD';
  onSendToValuator: (vehicle: VehicleParameters) => void;
  onAddToComparison: (vehicle: VehicleParameters) => void;
  onOpenModelSheet: (code: string) => void;
}

const CUSTOM_BRAND_VALUE = '__custom__';
const REFERENCE_YEAR = 2026;
const STANDARD_MODEL_YEARS = Array.from({ length: 12 }, (_, idx) => 2026 - idx); // 2026..2015

const COLOMBIAN_CITIES = [
  'Bogotá',
  'Medellín',
  'Cali',
  'Barranquilla',
  'Bucaramanga',
  'Pereira',
  'Cartagena',
  'Manizales',
  'Armenia',
  'Santa Marta',
  'Ibagué',
  'Cúcuta'
];

interface SampleListingPreset {
  id: string;
  label: string;
  rawInput: string;
}

const SAMPLE_LISTINGS: SampleListingPreset[] = [
  {
    id: 'corolla-cross-2022',
    label: 'Toyota Corolla Cross HEV 2022 • $98M • 42.000 km',
    rawInput:
      'https://carro.mercadolibre.com.co/MCO-991024-toyota-corolla-cross-hev-2022-42000-km-bogota-$98000000'
  },
  {
    id: 'swift-hibrido-2023',
    label: 'Suzuki Swift Híbrido 2023 • $54M • 24.000 km',
    rawInput: 'Suzuki Swift Híbrido 2023 en Medellín, 24.000 km, $54.000.000'
  },
  {
    id: 'cx30-2022',
    label: 'Mazda CX-30 2022 • $92M • 38.000 km',
    rawInput: 'Mazda CX-30 2022 • Cali • 38.000 km • $92.000.000'
  }
];

interface ParseFeedback {
  tone: 'success' | 'warning' | 'info';
  title: string;
  detail: string;
}

function getVerdictBadgeStyle(verdict: ListingAppraisalResult['verdict']): {
  container: string;
  pill: string;
  dot: string;
} {
  switch (verdict) {
    case 'oportunidad':
      return {
        container: 'bg-emerald-950/35 border-emerald-500/40',
        pill: 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300',
        dot: 'bg-emerald-400'
      };
    case 'precio_justo':
      return {
        container: 'bg-cyan-950/30 border-cyan-500/40',
        pill: 'bg-cyan-500/15 border-cyan-500/40 text-cyan-300',
        dot: 'bg-cyan-400'
      };
    case 'por_encima':
      return {
        container: 'bg-amber-950/30 border-amber-500/40',
        pill: 'bg-amber-500/15 border-amber-500/40 text-amber-300',
        dot: 'bg-amber-400'
      };
    case 'caro':
      return {
        container: 'bg-rose-950/30 border-rose-500/40',
        pill: 'bg-rose-500/15 border-rose-500/40 text-rose-300',
        dot: 'bg-rose-400'
      };
  }
}

function getScoreColorClass(score: number): { text: string; bar: string } {
  if (score >= 75) {
    return { text: 'text-emerald-400', bar: 'bg-emerald-500' };
  }
  if (score >= 55) {
    return { text: 'text-cyan-400', bar: 'bg-cyan-500' };
  }
  if (score >= 40) {
    return { text: 'text-amber-400', bar: 'bg-amber-500' };
  }
  return { text: 'text-rose-400', bar: 'bg-rose-500' };
}

function getMileageStatusBadge(
  status: ListingAppraisalResult['mileageAnalysis']['status']
): { label: string; className: string } {
  switch (status) {
    case 'bajo_kilometraje':
      return {
        label: 'Bajo kilometraje',
        className: 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
      };
    case 'normal':
      return {
        label: 'Uso estándar',
        className: 'bg-cyan-500/15 border-cyan-500/40 text-cyan-300'
      };
    case 'alto_kilometraje':
      return {
        label: 'Kilometraje alto',
        className: 'bg-amber-500/15 border-amber-500/40 text-amber-300'
      };
  }
}

function getIssueSeverityStyle(severity: IssueSeverity): {
  label: string;
  card: string;
  badge: string;
} {
  switch (severity) {
    case 'critica':
      return {
        label: 'Crítica',
        card: 'bg-rose-950/20 border-rose-500/40',
        badge: 'bg-rose-500/20 text-rose-300 border-rose-500/40'
      };
    case 'moderada':
      return {
        label: 'Moderada',
        card: 'bg-amber-950/20 border-amber-500/40',
        badge: 'bg-amber-500/20 text-amber-300 border-amber-500/40'
      };
    case 'leve':
      return {
        label: 'Leve',
        card: 'bg-slate-950 border-slate-700',
        badge: 'bg-slate-800 text-slate-300 border-slate-700'
      };
  }
}

function positionPctInBand(value: number, min: number, max: number): number {
  const span = Math.max(1, max - min);
  const raw = ((value - min) / span) * 100;
  return Math.min(100, Math.max(0, raw));
}

export const ListingAnalyzer: React.FC<ListingAnalyzerProps> = ({
  currency,
  onSendToValuator,
  onAddToComparison,
  onOpenModelSheet
}) => {
  const uniqueBrands = useMemo(
    () =>
      Array.from(new Set(FASECOLDA_SIC_DATABASE.map((v) => v.brand))).sort((a, b) =>
        a.localeCompare(b, 'es')
      ),
    []
  );

  // Estado inicial realista para análisis inmediato al abrir el módulo
  const [rawInput, setRawInput] = useState<string>(SAMPLE_LISTINGS[0].rawInput);
  const [parseFeedback, setParseFeedback] = useState<ParseFeedback | null>(null);

  const [brand, setBrand] = useState<string>('Toyota');
  const [isCustomBrand, setIsCustomBrand] = useState<boolean>(false);
  const [line, setLine] = useState<string>('Corolla Cross HEV (Híbrida XEI / SEG)');
  const [modelYear, setModelYear] = useState<number>(2022);
  const [askingPriceCop, setAskingPriceCop] = useState<number>(98000000);
  const [mileageKm, setMileageKm] = useState<number>(42000);
  const [city, setCity] = useState<string>('Bogotá');
  const [transmission, setTransmission] = useState<TransmissionType>('cvt');
  const [fuelType, setFuelType] = useState<FuelType>('hibrido');

  const rawInputId = useId();
  const brandSelectId = useId();
  const customBrandInputId = useId();
  const lineInputId = useId();
  const lineDatalistId = useId();
  const yearSelectId = useId();
  const priceInputId = useId();
  const mileageInputId = useId();
  const cityInputId = useId();
  const cityDatalistId = useId();
  const transmissionSelectId = useId();
  const fuelSelectId = useId();

  const brandModels = useMemo(() => {
    if (isCustomBrand) return [];
    return FASECOLDA_SIC_DATABASE.filter((v) => v.brand === brand);
  }, [brand, isCustomBrand]);

  const yearOptions = useMemo(() => {
    if (STANDARD_MODEL_YEARS.includes(modelYear)) {
      return STANDARD_MODEL_YEARS;
    }
    return [...STANDARD_MODEL_YEARS, modelYear].sort((a, b) => b - a);
  }, [modelYear]);

  const applyExtractedListing = (inputText: string) => {
    const trimmed = inputText.trim();
    if (!trimmed) {
      setParseFeedback({
        tone: 'info',
        title: 'Campo vacío',
        detail:
          'Pega una URL de MercadoLibre / TuCarro o escribe marca, modelo, año, precio y kilometraje para extraer los datos localmente.'
      });
      return;
    }

    const parsed = parseListingInput(trimmed);

    if (parsed.parsedFieldsCount === 0) {
      setParseFeedback({
        tone: 'warning',
        title: `URL opaca o texto sin atributos detectables (${parsed.portalDetected ?? 'Sin portal'})`,
        detail:
          'Por arquitectura 100% local y seguridad, AutoValua Pro no realiza scraping ni peticiones HTTP externas hacia portales. Verifica y completa marca, línea, año, precio y kilometraje manualmente en el formulario inferior.'
      });
      return;
    }

    const nextBrand = parsed.brand ?? brand;
    const isKnownBrand = uniqueBrands.includes(nextBrand);
    const brandChanged = Boolean(
      parsed.brand && parsed.brand.toLowerCase() !== brand.trim().toLowerCase()
    );

    if (parsed.brand) {
      setBrand(parsed.brand);
      setIsCustomBrand(!isKnownBrand);
    }

    if (parsed.line) {
      setLine(parsed.line);
      const catalogMatch = FASECOLDA_SIC_DATABASE.find(
        (v) => v.brand === nextBrand && v.line === parsed.line
      );
      if (catalogMatch) {
        setFuelType(catalogMatch.fuelType);
        setTransmission(catalogMatch.transmission);
      }
    } else if (brandChanged) {
      setLine('');
      setFuelType('gasolina');
      setTransmission('automatico');
    }

    if (parsed.modelYear !== undefined) {
      setModelYear(parsed.modelYear);
    }
    if (parsed.price !== undefined) {
      setAskingPriceCop(parsed.price);
    }
    if (parsed.mileageKm !== undefined) {
      setMileageKm(parsed.mileageKm);
    }
    if (parsed.city) {
      setCity(parsed.city);
    }

    const missingFields: string[] = [];
    if (!parsed.brand) missingFields.push('marca');
    if (!parsed.line) missingFields.push('línea');
    if (parsed.modelYear === undefined) missingFields.push('año');
    if (parsed.price === undefined) missingFields.push('precio');
    if (parsed.mileageKm === undefined) missingFields.push('kilometraje');
    if (!parsed.city) missingFields.push('ciudad');

    if (missingFields.length > 0) {
      setParseFeedback({
        tone: 'warning',
        title: `Extracción parcial desde ${parsed.portalDetected}: ${parsed.parsedFieldsCount}/6 campos detectados`,
        detail: `No se realiza scraping externo; faltó detectar ${missingFields.join(', ')}. Verifica o completa los campos faltantes en el formulario.`
      });
    } else {
      setParseFeedback({
        tone: 'success',
        title: `Extracción local completa (${parsed.portalDetected})`,
        detail:
          'Se identificaron marca, línea, año, precio, kilometraje y ciudad sin llamadas externas.'
      });
    }
  };

  const handleSampleClick = (preset: SampleListingPreset) => {
    setRawInput(preset.rawInput);
    applyExtractedListing(preset.rawInput);
  };

  const handleBrandSelectChange = (selected: string) => {
    if (selected === CUSTOM_BRAND_VALUE) {
      setIsCustomBrand(true);
      if (uniqueBrands.includes(brand)) {
        setBrand('');
        setLine('');
      }
      return;
    }

    setIsCustomBrand(false);
    setBrand(selected);
    const modelsForBrand = FASECOLDA_SIC_DATABASE.filter((v) => v.brand === selected);
    const currentLineInCatalog = FASECOLDA_SIC_DATABASE.some((v) => v.line === line);
    if (modelsForBrand.length > 0 && (!line.trim() || currentLineInCatalog)) {
      const topModel = modelsForBrand[0];
      setLine(topModel.line);
      setFuelType(topModel.fuelType);
      setTransmission(topModel.transmission);
    }
  };

  const handleLineChange = (nextLine: string) => {
    setLine(nextLine);
    if (!isCustomBrand) {
      const exactMatch = FASECOLDA_SIC_DATABASE.find(
        (v) => v.brand === brand && v.line.toLowerCase() === nextLine.trim().toLowerCase()
      );
      if (exactMatch) {
        setFuelType(exactMatch.fuelType);
        setTransmission(exactMatch.transmission);
      }
    }
  };

  const handleAskingPriceInputChange = (raw: string) => {
    const clean = raw.replace(/[^0-9]/g, '');
    if (!clean) {
      setAskingPriceCop(0);
      return;
    }
    const parsed = Number(clean);
    if (Number.isFinite(parsed)) {
      setAskingPriceCop(convertToCOP(parsed, currency));
    }
  };

  const handleMileageInputChange = (raw: string) => {
    const clean = raw.replace(/[^0-9]/g, '');
    if (!clean) {
      setMileageKm(0);
      return;
    }
    const parsed = Number(clean);
    if (Number.isFinite(parsed)) {
      setMileageKm(Math.min(999999, parsed));
    }
  };

  const displayAskingPrice = convertFromCOP(askingPriceCop, currency);
  const formatActiveMoney = (amountInCop: number) =>
    formatCurrency(convertFromCOP(amountInCop, currency), currency);

  const appraisal = useMemo(
    () =>
      appraiseUsedListing({
        brand,
        line,
        modelYear,
        askingPrice: askingPriceCop,
        mileageKm,
        city,
        transmission,
        fuelType,
        referenceYear: REFERENCE_YEAR
      }),
    [brand, line, modelYear, askingPriceCop, mileageKm, city, transmission, fuelType]
  );

  const builtVehiclePreview = useMemo(
    () =>
      buildVehicleParametersFromUsedListing({
        brand,
        line,
        modelYear,
        askingPrice: askingPriceCop,
        mileageKm,
        fuelType,
        fasecoldaCode: appraisal.matchedVehicleCode,
        referenceYear: REFERENCE_YEAR
      }),
    [brand, line, modelYear, askingPriceCop, mileageKm, fuelType, appraisal.matchedVehicleCode]
  );

  const verdictStyles = getVerdictBadgeStyle(appraisal.verdict);
  const globalScoreColors = getScoreColorClass(appraisal.globalScore);
  const mileageBadge = getMileageStatusBadge(appraisal.mileageAnalysis.status);

  const p25Pct = positionPctInBand(
    appraisal.priceBand.p25,
    appraisal.priceBand.min,
    appraisal.priceBand.max
  );
  const medianPct = positionPctInBand(
    appraisal.priceBand.median,
    appraisal.priceBand.min,
    appraisal.priceBand.max
  );
  const p75Pct = positionPctInBand(
    appraisal.priceBand.p75,
    appraisal.priceBand.min,
    appraisal.priceBand.max
  );
  const askingPct = positionPctInBand(
    appraisal.askingPrice,
    appraisal.priceBand.min,
    appraisal.priceBand.max
  );

  const askingOutOfBandLabel =
    appraisal.askingPrice <= 0
      ? null
      : appraisal.askingPrice < appraisal.priceBand.min
        ? 'Por debajo del mínimo observado'
        : appraisal.askingPrice > appraisal.priceBand.max
          ? 'Por encima del máximo observado'
          : null;

  return (
    <div className="space-y-6">
      {/* Banner Introductorio y Extractor Local Rápido */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-sm space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center text-emerald-400 shrink-0">
              <Tag className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-slate-100">
                  Analizador de Avisos Usados
                </h2>
                <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-950 text-emerald-400 border border-emerald-800">
                  EXTRACCIÓN LOCAL • SIN SCRAPING
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Evalúa si el precio pedido de un carro usado es oportunidad o sobreprecio frente a las bandas curadas del mercado colombiano y su curva actuarial.
              </p>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-mono bg-indigo-500/10 border border-indigo-500/30 text-indigo-300 shrink-0 self-start lg:self-auto">
            <Database className="h-3.5 w-3.5 text-indigo-400" />
            <span>{appraisal.sourceLabel}</span>
          </span>
        </div>

        {/* Barra de pegado rápido URL / texto */}
        <div className="space-y-2 pt-1 border-t border-slate-800">
          <label
            htmlFor={rawInputId}
            className="text-xs font-semibold text-slate-300 flex items-center gap-1.5 pt-2"
          >
            <ClipboardPaste className="h-3.5 w-3.5 text-emerald-400" />
            <span>Pegar enlace de MercadoLibre / TuCarro o texto del anuncio:</span>
          </label>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <textarea
              id={rawInputId}
              rows={2}
              value={rawInput}
              onChange={(e) => setRawInput(e.target.value)}
              placeholder="Ej: https://carro.mercadolibre.com.co/MCO-... o 'Mazda CX-30 2022 Cali 38.000 km $92.000.000'"
              className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500 resize-none font-mono"
            />
            <button
              type="button"
              onClick={() => applyExtractedListing(rawInput)}
              className="sm:w-44 shrink-0 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl px-4 py-2.5 flex items-center justify-center gap-2 transition-[background-color,transform] duration-150 active:scale-[0.98]"
            >
              <ClipboardPaste className="h-4 w-4" />
              <span>Extraer datos</span>
            </button>
          </div>

          {/* Ejemplos rápidos */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-[11px] text-slate-400 font-medium">Ejemplos rápidos:</span>
            {SAMPLE_LISTINGS.map((sample) => (
              <button
                key={sample.id}
                type="button"
                onClick={() => handleSampleClick(sample)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-mono tabular-nums border transition-[background-color,border-color,transform] duration-150 active:scale-[0.98] ${
                  rawInput === sample.rawInput
                    ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-300 font-semibold'
                    : 'bg-slate-950 hover:bg-slate-800 border-slate-800 text-slate-300'
                }`}
              >
                {sample.label}
              </button>
            ))}
          </div>

          {/* Retroalimentación inline del parser */}
          {parseFeedback && (
            <div
              role="status"
              className={`rounded-xl border px-3.5 py-2.5 text-xs flex items-start gap-2.5 ${
                parseFeedback.tone === 'success'
                  ? 'bg-emerald-950/25 border-emerald-500/40 text-emerald-200'
                  : parseFeedback.tone === 'warning'
                    ? 'bg-amber-950/25 border-amber-500/40 text-amber-200'
                    : 'bg-slate-950 border-slate-700 text-slate-300'
              }`}
            >
              {parseFeedback.tone === 'success' ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
              ) : parseFeedback.tone === 'warning' ? (
                <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
              ) : (
                <Info className="h-4 w-4 text-cyan-400 shrink-0 mt-0.5" />
              )}
              <div>
                <div className="font-semibold">{parseFeedback.title}</div>
                <p className="text-[11px] opacity-90 mt-0.5">{parseFeedback.detail}</p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Grilla Analítica Principal: Formulario Estructurado + Resultados */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Panel Izquierdo: Formulario Estructurado del Aviso */}
        <section
          aria-label="Formulario estructurado del aviso"
          className="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-sm space-y-4"
        >
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-800">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 text-cyan-400" />
              <h3 className="text-sm font-bold text-slate-100 uppercase tracking-wide">
                Datos del Vehículo en Aviso
              </h3>
            </div>
            <span
              className={`px-2 py-0.5 rounded text-[10px] font-mono border ${
                appraisal.isCatalogMatch
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                  : 'bg-amber-500/10 border-amber-500/30 text-amber-300'
              }`}
            >
              {appraisal.isCatalogMatch ? 'Catálogo SIC' : 'Paramétrico'}
            </span>
          </div>

          <div className="space-y-3.5">
            {/* Marca */}
            <div className="space-y-1">
              <label
                htmlFor={brandSelectId}
                className="text-xs font-medium text-slate-300 block"
              >
                Marca
              </label>
              <select
                id={brandSelectId}
                value={isCustomBrand ? CUSTOM_BRAND_VALUE : brand}
                onChange={(e) => handleBrandSelectChange(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-emerald-500"
              >
                {uniqueBrands.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
                <option value={CUSTOM_BRAND_VALUE}>Otra marca (modelo no listado)...</option>
              </select>

              {isCustomBrand && (
                <div className="pt-1.5 space-y-1">
                  <label
                    htmlFor={customBrandInputId}
                    className="text-[11px] text-slate-400 block"
                  >
                    Nombre de marca personalizada:
                  </label>
                  <input
                    id={customBrandInputId}
                    type="text"
                    value={brand}
                    onChange={(e) => setBrand(e.target.value)}
                    placeholder="Ej: Subaru, Volvo, Chery..."
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
                  />
                </div>
              )}
            </div>

            {/* Línea / Modelo */}
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor={lineInputId}
                  className="text-xs font-medium text-slate-300 block"
                >
                  Línea / Versión
                </label>
                {!isCustomBrand && brandModels.length > 0 && (
                  <span className="text-[10px] font-mono tabular-nums text-slate-400">
                    {brandModels.length} ref. en {brand}
                  </span>
                )}
              </div>
              <input
                id={lineInputId}
                type="text"
                list={lineDatalistId}
                value={line}
                onChange={(e) => handleLineChange(e.target.value)}
                placeholder="Selecciona una referencia o escribe cualquier modelo..."
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
              />
              <datalist id={lineDatalistId}>
                {brandModels.map((item) => (
                  <option key={item.code} value={item.line} />
                ))}
              </datalist>
            </div>

            {/* Año modelo & Ciudad */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label
                  htmlFor={yearSelectId}
                  className="text-xs font-medium text-slate-300 block"
                >
                  Año Modelo
                </label>
                <select
                  id={yearSelectId}
                  value={modelYear}
                  onChange={(e) => setModelYear(Number(e.target.value))}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs font-mono tabular-nums text-slate-100 focus:outline-none focus:border-emerald-500"
                >
                  {yearOptions.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor={cityInputId}
                  className="text-xs font-medium text-slate-300 flex items-center gap-1"
                >
                  <MapPin className="h-3 w-3 text-slate-400" />
                  <span>Ciudad</span>
                </label>
                <input
                  id={cityInputId}
                  type="text"
                  list={cityDatalistId}
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Ej: Bogotá"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
                />
                <datalist id={cityDatalistId}>
                  {COLOMBIAN_CITIES.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </div>
            </div>

            {/* Precio Pedido & Kilometraje */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-1">
                  <label
                    htmlFor={priceInputId}
                    className="text-xs font-medium text-slate-300"
                  >
                    Precio Pedido ({currency})
                  </label>
                  <span className="text-[10px] font-mono tabular-nums text-emerald-400 font-semibold">
                    {formatCurrency(displayAskingPrice, currency)}
                  </span>
                </div>
                <div className="relative">
                  <span className="absolute left-3 top-2 text-xs font-mono font-bold text-slate-500">
                    $
                  </span>
                  <input
                    id={priceInputId}
                    type="text"
                    inputMode="numeric"
                    value={
                      displayAskingPrice > 0
                        ? displayAskingPrice.toLocaleString(
                            currency === 'COP' ? 'es-CO' : 'en-US'
                          )
                        : ''
                    }
                    onChange={(e) => handleAskingPriceInputChange(e.target.value)}
                    placeholder={currency === 'COP' ? '98.000.000' : '23,600'}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl pl-7 pr-3 py-2 text-xs font-mono tabular-nums font-bold text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
                  />
                </div>
                {askingPriceCop <= 0 && (
                  <p className="text-[11px] text-amber-400">
                    Ingresa el precio pedido para calcular posición y descuento sugerido.
                  </p>
                )}
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between gap-1">
                  <label
                    htmlFor={mileageInputId}
                    className="text-xs font-medium text-slate-300"
                  >
                    Kilometraje (km)
                  </label>
                  <span className="text-[10px] font-mono tabular-nums text-slate-400">
                    {formatNumber(mileageKm)} km
                  </span>
                </div>
                <div className="relative">
                  <input
                    id={mileageInputId}
                    type="text"
                    inputMode="numeric"
                    value={mileageKm > 0 ? mileageKm.toLocaleString('es-CO') : '0'}
                    onChange={(e) => handleMileageInputChange(e.target.value)}
                    placeholder="42.000"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl pl-3 pr-9 py-2 text-xs font-mono tabular-nums font-bold text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
                  />
                  <span className="absolute right-3 top-2 text-[11px] font-mono text-slate-500">
                    km
                  </span>
                </div>
              </div>
            </div>

            {/* Transmisión & Combustible */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label
                  htmlFor={transmissionSelectId}
                  className="text-xs font-medium text-slate-300 block"
                >
                  Transmisión
                </label>
                <select
                  id={transmissionSelectId}
                  value={transmission}
                  onChange={(e) => setTransmission(e.target.value as TransmissionType)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-emerald-500"
                >
                  <option value="automatico">Automática</option>
                  <option value="mecanico">Mecánica</option>
                  <option value="cvt">CVT</option>
                </select>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor={fuelSelectId}
                  className="text-xs font-medium text-slate-300 block"
                >
                  Combustible / Tecnología
                </label>
                <select
                  id={fuelSelectId}
                  value={fuelType}
                  onChange={(e) => setFuelType(e.target.value as FuelType)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-emerald-500"
                >
                  <option value="gasolina">Gasolina</option>
                  <option value="diesel">Diésel</option>
                  <option value="hibrido">Híbrido (MHEV / HEV / PHEV)</option>
                  <option value="electrico">100% Eléctrico (BEV)</option>
                </select>
              </div>
            </div>

            {/* Nota de referencia paramétrica cuando el modelo no está en catálogo */}
            {!appraisal.isCatalogMatch && (
              <div className="rounded-xl bg-slate-950 border border-slate-800 p-3 text-[11px] text-slate-400 leading-relaxed">
                <span className="font-semibold text-amber-300 block mb-0.5">
                  Modelo fuera de catálogo SIC/Fasecolda
                </span>
                Se aplica estimación paramétrica actuarial reconstruyendo V₀ equivalente a 0 km para evaluar la dispersión de precios y la curva de depreciación sin perder consistencia.
              </div>
            )}
          </div>
        </section>

        {/* Panel Derecho: Resultados de Tasación */}
        <section
          aria-label="Resultados de tasación del aviso"
          className="lg:col-span-7 space-y-4"
        >
          {/* Card 1: Encabezado, Veredicto, Puntaje Global y 5 Componentes */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-sm space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-slate-800">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`px-2.5 py-0.5 rounded-md text-[10px] font-mono font-semibold border ${
                      appraisal.isCatalogMatch
                        ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                        : 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                    }`}
                  >
                    {appraisal.isCatalogMatch
                      ? `Coincidencia Catálogo (${appraisal.matchedVehicleCode})`
                      : 'Estimación Paramétrica Actuarial'}
                  </span>
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-mono bg-slate-800 text-slate-300 border border-slate-700">
                    {appraisal.city}
                  </span>
                </div>
                <h3 className="text-lg sm:text-xl font-black text-slate-100 tracking-tight">
                  {appraisal.title}
                </h3>
                <p className="text-[11px] font-mono text-indigo-300">
                  Origen: {appraisal.sourceLabel}
                </p>
              </div>

              <div className="bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-left sm:text-right shrink-0">
                <span className="text-[10px] uppercase tracking-wider text-slate-400 block">
                  Precio Pedido
                </span>
                <span className="text-lg font-black font-mono tabular-nums text-slate-100">
                  {appraisal.askingPrice > 0
                    ? formatActiveMoney(appraisal.askingPrice)
                    : 'Sin definir'}
                </span>
              </div>
            </div>

            {/* Banner de Veredicto + Puntaje Global */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div
                className={`md:col-span-8 rounded-xl border p-4 flex flex-col justify-between gap-2 ${verdictStyles.container}`}
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border ${verdictStyles.pill}`}
                  >
                    <span className={`h-2 w-2 rounded-full ${verdictStyles.dot}`} />
                    <span>{appraisal.verdictLabel}</span>
                  </span>
                </div>
                <p className="text-xs text-slate-200 leading-relaxed">
                  {appraisal.verdictMessage}
                </p>
              </div>

              <div className="md:col-span-4 bg-slate-950 border border-slate-800 rounded-xl p-4 flex flex-col justify-center">
                <span className="text-[10px] uppercase tracking-wider text-slate-400">
                  Puntaje Global
                </span>
                <div className="flex items-baseline gap-1.5 mt-1">
                  <span
                    className={`text-3xl font-black font-mono tabular-nums ${globalScoreColors.text}`}
                  >
                    {appraisal.globalScore}
                  </span>
                  <span className="text-xs font-mono tabular-nums text-slate-500">/ 100</span>
                </div>
                <span className="text-xs font-semibold text-slate-200 mt-1">
                  {appraisal.scoreLabel}
                </span>
              </div>
            </div>

            {/* 5 Barras de Componentes Ponderados */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-200 uppercase tracking-wider text-[11px]">
                  Desglose Ponderado del Score
                </span>
                <span className="text-[11px] font-mono tabular-nums text-slate-400">
                  Suma ponderada 100%
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {appraisal.components.map((comp) => {
                  const colors = getScoreColorClass(comp.score);
                  return (
                    <div
                      key={comp.key}
                      className="bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-200">
                          {comp.label}
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-[10px] font-mono tabular-nums text-slate-500">
                            ({comp.weight}%)
                          </span>
                          <span
                            className={`text-xs font-mono tabular-nums font-bold ${colors.text}`}
                          >
                            {comp.score}
                          </span>
                        </div>
                      </div>

                      <div className="h-1.5 w-full bg-slate-800 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-[width] duration-200 ${colors.bar}`}
                          style={{ width: `${comp.score}%` }}
                        />
                      </div>

                      <p className="text-[11px] text-slate-400 leading-snug">{comp.detail}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Card 2: Banda de Dispersión de Precios de Mercado */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-bold text-slate-200 uppercase tracking-wider">
                  Dispersión de Precios en Mercado ({appraisal.modelYear})
                </h4>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Rango observado de publicación y cierre frente al precio solicitado.
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-lg text-xs font-mono tabular-nums font-semibold bg-slate-950 border border-slate-700 text-cyan-300 self-start sm:self-auto">
                {appraisal.askingPrice > 0
                  ? `Más barato que el ${appraisal.priceBand.cheaperThanPct}% de comparables`
                  : 'Sin precio de publicación'}
              </span>
            </div>

            {/* Barra visual horizontal */}
            <div className="pt-4 pb-2 space-y-2">
              <div className="relative h-3 bg-slate-950 border border-slate-800 rounded-full">
                {/* Zona Intercuartil P25 - P75 */}
                <div
                  className="absolute top-0 bottom-0 bg-emerald-500/25 border-x border-emerald-500/50 rounded-sm"
                  style={{
                    left: `${p25Pct}%`,
                    width: `${Math.max(2, p75Pct - p25Pct)}%`
                  }}
                  title="Rango intercuartil P25 - P75"
                />

                {/* Marca Mediana */}
                <div
                  className="absolute -top-1 -bottom-1 w-0.5 bg-cyan-400"
                  style={{ left: `${medianPct}%` }}
                  title={`Mediana: ${formatActiveMoney(appraisal.priceBand.median)}`}
                />

                {/* Punto indicador del precio pedido */}
                {appraisal.askingPrice > 0 && (
                  <div
                    className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 flex flex-col items-center"
                    style={{ left: `${askingPct}%` }}
                    title={`Precio pedido: ${formatActiveMoney(appraisal.askingPrice)}`}
                  >
                    <span className="h-4 w-4 rounded-full bg-amber-400 border-2 border-slate-950 shadow ring-2 ring-amber-400/40" />
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500/40 border border-emerald-500/60" />
                    <span>Zona justa (P25–P75)</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-0.5 bg-cyan-400" />
                    <span>Mediana</span>
                  </span>
                  {appraisal.askingPrice > 0 && (
                    <span className="inline-flex items-center gap-1.5 text-amber-300 font-medium">
                      <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
                      <span>Este aviso</span>
                    </span>
                  )}
                </div>
                {askingOutOfBandLabel && (
                  <span className="font-mono text-[10px] text-amber-300">
                    {askingOutOfBandLabel}
                  </span>
                )}
              </div>
            </div>

            {/* 5 Columnas Numéricas: Mínimo, P25, Mediana, P75, Máximo */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {[
                { label: 'Mínimo', value: appraisal.priceBand.min, highlight: false },
                { label: 'P25', value: appraisal.priceBand.p25, highlight: false },
                { label: 'Mediana', value: appraisal.priceBand.median, highlight: true },
                { label: 'P75', value: appraisal.priceBand.p75, highlight: false },
                { label: 'Máximo', value: appraisal.priceBand.max, highlight: false }
              ].map((stat) => (
                <div
                  key={stat.label}
                  className={`rounded-xl border p-2.5 ${
                    stat.highlight
                      ? 'bg-cyan-950/25 border-cyan-500/40'
                      : 'bg-slate-950 border-slate-800'
                  }`}
                >
                  <span className="text-[10px] uppercase tracking-wider text-slate-400 block">
                    {stat.label}
                  </span>
                  <span
                    className={`text-xs font-mono tabular-nums font-bold mt-0.5 block ${
                      stat.highlight ? 'text-cyan-300' : 'text-slate-200'
                    }`}
                  >
                    {formatActiveMoney(stat.value)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Card 3: Banda de Negociación & Análisis de Kilometraje */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Banda de Negociación */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-sm space-y-3">
              <div className="flex items-center gap-2">
                <Handshake className="h-4 w-4 text-emerald-400" />
                <h4 className="text-xs font-bold text-slate-200 uppercase tracking-wider">
                  Banda de Negociación
                </h4>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="bg-slate-950 border border-slate-800 rounded-xl p-2.5">
                  <span className="text-[10px] uppercase tracking-wider text-slate-400 block">
                    Apertura
                  </span>
                  <span className="text-xs font-mono tabular-nums font-bold text-emerald-400 mt-1 block">
                    {formatActiveMoney(appraisal.negotiationBand.apertura)}
                  </span>
                </div>
                <div className="bg-emerald-950/25 border border-emerald-500/40 rounded-xl p-2.5">
                  <span className="text-[10px] uppercase tracking-wider text-emerald-300 block">
                    Objetivo
                  </span>
                  <span className="text-xs font-mono tabular-nums font-bold text-emerald-300 mt-1 block">
                    {formatActiveMoney(appraisal.negotiationBand.objetivo)}
                  </span>
                </div>
                <div className="bg-slate-950 border border-slate-800 rounded-xl p-2.5">
                  <span className="text-[10px] uppercase tracking-wider text-slate-400 block">
                    Tope
                  </span>
                  <span className="text-xs font-mono tabular-nums font-bold text-amber-300 mt-1 block">
                    {formatActiveMoney(appraisal.negotiationBand.tope)}
                  </span>
                </div>
              </div>

              <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs">
                {appraisal.askingPrice <= 0 ? (
                  <span className="text-slate-400">
                    Usa la banda Apertura–Objetivo como referencia inicial de oferta.
                  </span>
                ) : appraisal.negotiationBand.suggestedDiscountVal > 0 ? (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-300">Descuento sugerido hacia objetivo:</span>
                    <span className="font-mono tabular-nums font-bold text-emerald-400">
                      -{formatActiveMoney(appraisal.negotiationBand.suggestedDiscountVal)} (
                      {appraisal.negotiationBand.suggestedDiscountPct}%)
                    </span>
                  </div>
                ) : (
                  <span className="text-emerald-300">
                    El precio pedido ya se ubica en o por debajo de la meta objetivo.
                  </span>
                )}
              </div>
            </div>

            {/* Análisis de Kilometraje */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-sm space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Gauge className="h-4 w-4 text-cyan-400" />
                  <h4 className="text-xs font-bold text-slate-200 uppercase tracking-wider">
                    Análisis de Kilometraje
                  </h4>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border ${mileageBadge.className}`}
                >
                  {mileageBadge.label}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="bg-slate-950 border border-slate-800 rounded-xl p-2.5">
                  <span className="text-[10px] uppercase tracking-wider text-slate-400 block">
                    Actual
                  </span>
                  <span className="text-xs font-mono tabular-nums font-bold text-slate-100 mt-1 block">
                    {formatNumber(appraisal.mileageAnalysis.actualKm)} km
                  </span>
                </div>
                <div className="bg-slate-950 border border-slate-800 rounded-xl p-2.5">
                  <span className="text-[10px] uppercase tracking-wider text-slate-400 block">
                    Esperado
                  </span>
                  <span className="text-xs font-mono tabular-nums font-bold text-slate-300 mt-1 block">
                    {formatNumber(appraisal.mileageAnalysis.expectedKm)} km
                  </span>
                </div>
                <div className="bg-slate-950 border border-slate-800 rounded-xl p-2.5">
                  <span className="text-[10px] uppercase tracking-wider text-slate-400 block">
                    Diferencia
                  </span>
                  <span
                    className={`text-xs font-mono tabular-nums font-bold mt-1 block ${
                      appraisal.mileageAnalysis.deltaKm <= 0
                        ? 'text-emerald-400'
                        : 'text-amber-400'
                    }`}
                  >
                    {appraisal.mileageAnalysis.deltaKm > 0 ? '+' : ''}
                    {formatNumber(appraisal.mileageAnalysis.deltaKm)} km
                  </span>
                </div>
              </div>

              <p className="text-[11px] text-slate-400 leading-relaxed">
                {appraisal.mileageAnalysis.detail} Estándar base Colombia:{' '}
                <span className="font-mono tabular-nums text-slate-300">15.000 km/año</span>.
              </p>
            </div>
          </div>

          {/* Card 4: Garantía, Fortalezas y Puntos Críticos Conocidos */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-sm space-y-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
              <h4 className="text-xs font-bold text-slate-200 uppercase tracking-wider">
                Garantía, Fortalezas y Puntos a Inspeccionar
              </h4>
            </div>

            <div className="bg-slate-950 border border-slate-800 rounded-xl p-3.5 text-xs text-slate-300">
              <span className="text-[10px] uppercase tracking-wider text-slate-400 block mb-1">
                Cobertura / Garantía de Referencia
              </span>
              {appraisal.warrantySummary ? (
                <p className="leading-relaxed text-slate-200">{appraisal.warrantySummary}</p>
              ) : (
                <p className="leading-relaxed text-slate-400">
                  Sin póliza oficial registrada para esta referencia; verifica historial de mantenimientos en concesionario y vigencia de garantía de fábrica en la tarjeta de propiedad.
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Fortalezas */}
              <div className="space-y-2">
                <span className="text-[11px] font-semibold text-emerald-400 uppercase tracking-wider block">
                  Fortalezas Comerciales y Técnicas
                </span>
                <ul className="space-y-1.5">
                  {appraisal.strengths.map((item, idx) => (
                    <li
                      key={`${item}-${idx}`}
                      className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-300 flex items-start gap-2"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Puntos críticos / fallas conocidas */}
              <div className="space-y-2">
                <span className="text-[11px] font-semibold text-amber-400 uppercase tracking-wider block">
                  Alertas y Fallas Conocidas
                </span>
                {appraisal.knownIssues.length > 0 ? (
                  <div className="space-y-2">
                    {appraisal.knownIssues.map((issue, idx) => {
                      const style = getIssueSeverityStyle(issue.gravedad);
                      return (
                        <div
                          key={`${issue.titulo}-${idx}`}
                          className={`rounded-xl border p-3 space-y-1 ${style.card}`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-slate-100">
                              {issue.titulo}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-mono font-semibold border shrink-0 ${style.badge}`}
                            >
                              {style.label}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-300 leading-relaxed">
                            {issue.detalle}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-slate-400 leading-relaxed">
                    Sin boletines críticos específicos en la ficha local; solicita peritaje de escáner OBD-II, compresión, frenos y estructura antes de ofertar.
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Card 5: Integración Directa con Módulos de AutoValua Pro */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-sm space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="text-xs text-slate-300">
                <span className="font-semibold text-slate-100">
                  Continuar flujo actuarial:
                </span>{' '}
                <span className="text-slate-400">
                  Integridad V₀ preservada en{' '}
                  <strong className="font-mono tabular-nums text-emerald-400">
                    {formatActiveMoney(builtVehiclePreview.estimatedNewPriceV0)}
                  </strong>{' '}
                  (precio base 0 km de referencia, nunca el precio usado pedido).
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => onSendToValuator(builtVehiclePreview.vehicle)}
                className="flex-1 min-w-[210px] bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl px-4 py-2.5 flex items-center justify-center gap-2 transition-[background-color,transform] duration-150 active:scale-[0.98]"
              >
                <span>Enviar al Valuador Actuarial</span>
                <ArrowRight className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => onAddToComparison(builtVehiclePreview.vehicle)}
                className="flex-1 min-w-[190px] bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 text-xs font-semibold rounded-xl px-4 py-2.5 flex items-center justify-center gap-2 transition-[background-color,transform] duration-150 active:scale-[0.98]"
              >
                <Layers className="h-4 w-4 text-cyan-400" />
                <span>Agregar al Comparador</span>
              </button>

              {appraisal.matchedVehicleCode && (
                <button
                  type="button"
                  onClick={() => {
                    if (appraisal.matchedVehicleCode) {
                      onOpenModelSheet(appraisal.matchedVehicleCode);
                    }
                  }}
                  className="bg-slate-950 hover:bg-slate-800 border border-indigo-500/40 text-indigo-300 text-xs font-semibold rounded-xl px-4 py-2.5 flex items-center justify-center gap-2 transition-[background-color,transform] duration-150 active:scale-[0.98]"
                >
                  <FileText className="h-4 w-4 text-indigo-400" />
                  <span>Ver Ficha Técnica</span>
                </button>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
