/**
 * AutoValua Pro — Motor Matemático y Actuarial de Depreciación Vehicular
 * Incorpora:
 * - Ley de decaimiento exponencial continuo V(t) = V0 * e^(-λt)
 * - Decaimiento discreto compuesto con shock de rodamiento (concesionario)
 * - Métodos contables NIIF (Línea Recta y Saldo Decreciente DDB)
 * - Tablas actuariales de referencia Fasecolda / SIC
 * - Factores multivariables de desgaste físico, kilometraje y mercado
 * - Curva de Terborgh y Costo Total de Propiedad (TCO) sin doble conteo
 */

import type {
  VehicleParameters,
  VehicleAnalysisResult,
  YearProjection,
  ModelType,
  OfficialSicFasecoldaVehicle,
  MarketGapAnalysis,
  FuelType
} from '../types/vehicle';
import { FASECOLDA_SIC_DATABASE } from '../data/sicFasecoldaData';

/**
 * Calcula los multiplicadores de desgaste basados en condiciones operativas
 */
export function calculateWearBreakdown(v: VehicleParameters) {
  // 1. Factor de Kilometraje (Ref: 15,000 km/año estándar Colombia / Latam)
  const standardKm = 15000;
  const kmDiff = v.annualMileageKm - standardKm;
  // Penalización progresiva: -1.2% de valor por cada 1,500 km sobre el estándar, o bonificación hasta +8% si está guardado
  let kmMultiplier = 1.0 - (kmDiff / 15000) * 0.12;
  kmMultiplier = Math.min(Math.max(kmMultiplier, 0.72), 1.08); // Clamped [72%, 108%]
  const mileagePenaltyPct = Number(((1 - kmMultiplier) * 100).toFixed(1));

  // 2. Factor de Mantenimiento
  let maintenanceFactor = 1.0;
  switch (v.maintenance) {
    case 'excelente': maintenanceFactor = 1.04; break;
    case 'bueno': maintenanceFactor = 1.00; break;
    case 'regular': maintenanceFactor = 0.92; break;
    case 'deficiente': maintenanceFactor = 0.82; break;
    default: maintenanceFactor = 1.00; break;
  }

  // 3. Factor de Uso / Destino
  let usageFactor = 1.0;
  switch (v.usageType) {
    case 'particular': usageFactor = 1.00; break;
    case 'corporativo': usageFactor = 0.94; break;
    case 'carga_comercial': usageFactor = 0.86; break;
    case 'plataforma_taxi': usageFactor = 0.75; break;
    default: usageFactor = 1.00; break;
  }

  // 4. Factor de Siniestralidad
  let accidentFactor = 1.0;
  switch (v.accidentHistory) {
    case 'sin_siniestros': accidentFactor = 1.00; break;
    case 'estetico_menor': accidentFactor = 0.94; break;
    case 'medio_reparado': accidentFactor = 0.83; break;
    case 'estructural_severo': accidentFactor = 0.65; break;
    default: accidentFactor = 1.00; break;
  }

  // 5. Factor de Tecnología / Motorización
  let fuelTechFactor = 1.0;
  switch (v.fuelType) {
    case 'gasolina': fuelTechFactor = 1.00; break;
    case 'diesel': fuelTechFactor = 1.02; break; // Alta durabilidad
    case 'hibrido': fuelTechFactor = 1.03; break; // Exención pico y placa y alta demanda
    case 'electrico': fuelTechFactor = 0.96; break; // Obsolescencia tecnológica y degradación de celdas
    default: fuelTechFactor = 1.00; break;
  }

  const combinedMultiplier = kmMultiplier * maintenanceFactor * usageFactor * accidentFactor * fuelTechFactor;

  return {
    combinedMultiplier: Number(combinedMultiplier.toFixed(4)),
    mileagePenaltyPct,
    maintenanceFactor,
    usageFactor,
    accidentFactor,
    fuelTechFactor
  };
}

/**
 * Busca de forma segura un vehículo en la base oficial Fasecolda / SIC
 */
export function findFasecoldaVehicle(
  v: Pick<VehicleParameters, 'brand' | 'line' | 'fasecoldaCode'>
): OfficialSicFasecoldaVehicle | undefined {
  if (v.fasecoldaCode) {
    const byCode = FASECOLDA_SIC_DATABASE.find(item => item.code === v.fasecoldaCode);
    if (byCode) return byCode;
  }

  const vBrand = (v.brand ?? '').toLowerCase().trim();
  const vLine = (v.line ?? '').toLowerCase().trim();
  if (!vBrand && !vLine) return undefined;

  return FASECOLDA_SIC_DATABASE.find(item => {
    const iBrand = item.brand.toLowerCase();
    const iLine = item.line.toLowerCase();
    const brandMatches = iBrand === vBrand || vBrand.includes(iBrand) || iBrand.includes(vBrand);
    const lineMatches = iLine.includes(vLine) || vLine.includes(iLine.split(' ')[0]);
    return brandMatches && lineMatches;
  });
}

/**
 * Resuelve el valor del vehículo en el año 't' según el modelo seleccionado
 */
export function calculateYearValue(
  v: VehicleParameters,
  t: number,
  model: ModelType,
  wearMultiplier: number
): { nominalValue: number; accountingBookValue: number; isFasecoldaMatched: boolean } {
  const V0 = Math.max(1000, v.initialPrice);
  const salvageValue = V0 * (Math.max(0, v.salvageValuePct) / 100);
  const usefulLife = 10; // Años vida útil contable NIC 16

  // 1. Valor en libros contable (Línea Recta NIIF)
  const annualStraightQuota = (V0 - salvageValue) / usefulLife;
  const accountingBookValue = Math.max(salvageValue, V0 - t * annualStraightQuota);

  if (t === 0) {
    return { nominalValue: V0, accountingBookValue: V0, isFasecoldaMatched: true };
  }

  let theoreticalValue = V0;
  let isFasecoldaMatched = true;

  switch (model) {
    case 'exponential_continuous': {
      // Ley de decaimiento continuo: V(t) = V0 * (1 - d1) * e^(-λ*(t-1)) para t >= 1
      const firstYearDrop = Math.max(0, Math.min(100, v.firstYearDropPct)) / 100;
      const annualRate = Math.max(0, Math.min(99, v.annualDepreciationRatePct)) / 100;
      const lambda = v.lambdaRate ?? -Math.log(Math.max(0.001, 1 - annualRate));

      if (t === 1) {
        theoreticalValue = V0 * (1 - firstYearDrop);
      } else {
        const v1 = V0 * (1 - firstYearDrop);
        theoreticalValue = v1 * Math.exp(-lambda * (t - 1));
      }
      break;
    }

    case 'exponential_discrete': {
      // Decaimiento discreto año a año
      const firstYearDrop = Math.max(0, Math.min(100, v.firstYearDropPct)) / 100;
      const annualRate = Math.max(0, Math.min(99, v.annualDepreciationRatePct)) / 100;
      if (t === 1) {
        theoreticalValue = V0 * (1 - firstYearDrop);
      } else {
        const v1 = V0 * (1 - firstYearDrop);
        theoreticalValue = v1 * Math.pow(1 - annualRate, t - 1);
      }
      break;
    }

    case 'accounting_straight': {
      theoreticalValue = accountingBookValue;
      break;
    }

    case 'accounting_declining': {
      // Doble saldo decreciente (DDB - Double Declining Balance)
      const ddbRate = 2 / usefulLife; // 20% anual sobre saldo
      let currentVal = V0;
      for (let i = 1; i <= t; i++) {
        currentVal = Math.max(salvageValue, currentVal * (1 - ddbRate));
      }
      theoreticalValue = currentVal;
      break;
    }

    case 'fasecolda_sic_table': {
      const matched = findFasecoldaVehicle(v);

      if (matched) {
        const retIndex = Math.min(t - 1, matched.historicalRetentionPct.length - 1);
        const retentionPct = matched.historicalRetentionPct[retIndex] / 100;
        
        if (t <= matched.historicalRetentionPct.length) {
          theoreticalValue = V0 * retentionPct;
        } else {
          const baseYear10 = V0 * (matched.historicalRetentionPct[matched.historicalRetentionPct.length - 1] / 100);
          const extraYears = t - matched.historicalRetentionPct.length;
          theoreticalValue = baseYear10 * Math.pow(1 - (matched.typicalAnnualDecayPct / 100), extraYears);
        }
      } else {
        // Fallback no destructivo: Si no existe en la base SIC, usar decaimiento compuesto
        isFasecoldaMatched = false;
        const firstYearDrop = Math.max(0, Math.min(100, v.firstYearDropPct)) / 100;
        const annualRate = Math.max(0, Math.min(99, v.annualDepreciationRatePct)) / 100;
        if (t === 1) {
          theoreticalValue = V0 * (1 - firstYearDrop);
        } else {
          const v1 = V0 * (1 - firstYearDrop);
          theoreticalValue = v1 * Math.pow(1 - annualRate, t - 1);
        }
      }
      break;
    }
  }

  // Modelos contables (NIC 16 y DDB) son determinísticos y NO deben ser multiplicados por factores de desgaste físico
  const isAccountingModel = model === 'accounting_straight' || model === 'accounting_declining';
  
  if (isAccountingModel) {
    return {
      nominalValue: Math.round(theoreticalValue),
      accountingBookValue: Math.round(accountingBookValue),
      isFasecoldaMatched
    };
  }

  // Para modelos económicos y de mercado:
  // Aplicamos el multiplicador de desgaste físico y operativo sobre el valor depreciado
  const ageImpactWeight = Math.min(1.0, 0.4 + 0.06 * t);
  const adjustedWearFactor = 1.0 + (wearMultiplier - 1.0) * ageImpactWeight;
  const adjustedValue = Math.max(salvageValue, theoreticalValue * adjustedWearFactor);

  return {
    nominalValue: Math.round(adjustedValue),
    accountingBookValue: Math.round(accountingBookValue),
    isFasecoldaMatched
  };
}

/**
 * Ejecuta el análisis completo y proyecciones a N años para un vehículo
 */
export function analyzeVehicleDepreciation(
  vehicle: VehicleParameters,
  maxProjectionYears: number = 10,
  selectedModel: ModelType = 'exponential_continuous'
): VehicleAnalysisResult {
  const breakdown = calculateWearBreakdown(vehicle);
  const wearMultiplier = breakdown.combinedMultiplier;
  const salvageValue = Math.round(vehicle.initialPrice * (vehicle.salvageValuePct / 100));

  const projections: YearProjection[] = [];
  let accumulatedOpEx = 0;
  let previousNominal = vehicle.initialPrice;
  let isFasecoldaMatched = true;

  // Calculamos proyecciones año a año desde año 1 hasta maxProjectionYears
  for (let t = 1; t <= maxProjectionYears; t++) {
    const yearVal = calculateYearValue(vehicle, t, selectedModel, wearMultiplier);
    const nominalValue = yearVal.nominalValue;
    const accountingBookValue = yearVal.accountingBookValue;
    if (!yearVal.isFasecoldaMatched) isFasecoldaMatched = false;
    
    // Pérdida de capital acumulada: V0 - Vt
    const accumulatedDepreciationVal = Math.max(0, vehicle.initialPrice - nominalValue);
    const accumulatedDepreciationPct = Number(((accumulatedDepreciationVal / vehicle.initialPrice) * 100).toFixed(2));
    
    // Pérdida de capital marginal del año t
    const annualDepreciationVal = Math.max(0, previousNominal - nominalValue);
    const annualDepreciationPct = previousNominal > 0 
      ? Number(((annualDepreciationVal / previousNominal) * 100).toFixed(2))
      : 0;
    previousNominal = nominalValue;

    // Ajuste por inflación para valor real deflactado
    const inflationFactor = Math.pow(1 + vehicle.expectedInflationPct / 100, t);
    const realPriceDeflated = Math.round(nominalValue / inflationFactor);

    // Métricas operativas y kilometraje
    const accumulatedMileage = vehicle.annualMileageKm * t;
    const depreciationPerKm = vehicle.annualMileageKm > 0 
      ? Number((annualDepreciationVal / vehicle.annualMileageKm).toFixed(2)) 
      : 0;
    const monthlyDepreciationVal = Math.round(annualDepreciationVal / 12);

    // Costos Operativos Puros del Año (OpEx)
    // El mantenimiento preventivo crece con el envejecimiento mecánico
    const annualMaintenanceCost = Math.round(
      vehicle.annualMaintenanceBaseCost * Math.pow(1 + vehicle.maintenanceInflationRatePct / 100, t - 1)
    );
    const annualFuelCost = Math.round(vehicle.annualMileageKm * vehicle.fuelCostPerKm);
    const annualTaxesAndInsurance = vehicle.annualInsuranceCost + vehicle.annualTaxCost;
    
    // OpEx puro anual (Sin incluir depreciación aquí para evitar doble conteo en TCO)
    const annualOpEx = annualMaintenanceCost + annualFuelCost + annualTaxesAndInsurance;
    accumulatedOpEx += annualOpEx;

    // Costo Total de Propiedad Acumulado (TCO):
    // TCO(t) = Pérdida Neta de Capital (V0 - Vt) + Gastos Operativos Acumulados
    const accumulatedTCO = accumulatedDepreciationVal + accumulatedOpEx;

    // Costo Medio Anual Acumulado (Modelo Terborgh):
    // AAC(t) = TCO(t) / t
    const averageAnnualCost = Number((accumulatedTCO / t).toFixed(2));

    // Escudo fiscal contable anual (Ahorro en impuesto de renta corporativo)
    const annualAccountingDeprec = t <= 5 ? (vehicle.initialPrice - salvageValue) / 5 : 0;
    const taxShieldSavings = Math.round(annualAccountingDeprec * (vehicle.corporateTaxShieldPct / 100));

    // Factor de desgaste dinámico año t
    const currentWearFactor = Number((wearMultiplier * (1 - 0.015 * t)).toFixed(3));

    projections.push({
      year: t,
      nominalPrice: nominalValue,
      realPriceDeflated,
      accumulatedDepreciationVal,
      accumulatedDepreciationPct,
      annualDepreciationVal,
      annualDepreciationPct,
      depreciationPerKm,
      monthlyDepreciationVal,
      annualMaintenanceCost,
      annualOpEx,
      annualOperatingCost: annualOpEx, // Compatibilidad
      accumulatedOpEx,
      accumulatedTCO,
      averageAnnualCost,
      accountingBookValue,
      taxShieldSavings,
      wearFactor: currentWearFactor,
      accumulatedMileage
    });
  }

  // Determinación Rigurosa del Año Óptimo de Reemplazo (Curva de Terborgh / Asset Replacement Model)
  // El año donde el Costo Medio Anual Acumulado (AAC = accumulatedTCO / t) alcanza su mínimo estricto
  let optimalReplacementYear = 5;
  let minAverageAnnualCost = Infinity;

  projections.forEach((proj) => {
    if (proj.averageAnnualCost < minAverageAnnualCost) {
      minAverageAnnualCost = proj.averageAnnualCost;
      optimalReplacementYear = proj.year;
    }
  });

  // Manejo de vehículo 0 km (currentAgeYears = 0)
  const userAge = vehicle.currentAgeYears ?? 5;
  let currentEstValue: number;
  let targetYearEstimatedValue: number;
  let totalDeprecAtTarget: number;
  let totalTCOAtTarget: number;

  if (userAge === 0) {
    currentEstValue = vehicle.initialPrice;
    targetYearEstimatedValue = vehicle.initialPrice;
    totalDeprecAtTarget = 0;
    totalTCOAtTarget = 0;
  } else {
    const targetIndex = Math.min(Math.max(1, userAge), maxProjectionYears) - 1;
    const targetYearProj = projections[targetIndex] ?? projections[0];
    currentEstValue = targetYearProj.nominalPrice;
    targetYearEstimatedValue = targetYearProj.nominalPrice;
    totalDeprecAtTarget = targetYearProj.accumulatedDepreciationVal;
    totalTCOAtTarget = targetYearProj.accumulatedTCO;
  }

  // Tasa efectiva anual de decaimiento compuesta
  const totalYears = maxProjectionYears;
  const lastNominal = projections[projections.length - 1]?.nominalPrice ?? vehicle.initialPrice;
  const effectiveAnnualDecayRatePct = Number(
    ((1 - Math.pow(Math.max(0.01, lastNominal) / vehicle.initialPrice, 1 / totalYears)) * 100).toFixed(2)
  );

  return {
    vehicle,
    currentEstimatedValue: currentEstValue,
    targetYearEstimatedValue,
    projections,
    optimalReplacementYear,
    totalDepreciationAtTargetYear: totalDeprecAtTarget,
    totalTCOAtTargetYear: totalTCOAtTarget,
    effectiveAnnualDecayRatePct,
    salvageValue,
    combinedWearMultiplier: wearMultiplier,
    isFasecoldaMatched,
    breakdown
  };
}

/**
 * Formatea valores monetarios en moneda local (COP) o USD
 */
export function formatCurrency(amount: number, currency: 'COP' | 'USD' = 'COP'): string {
  if (currency === 'COP') {
    return new Intl.NumberFormat('es-CO', {
      style: 'currency',
      currency: 'COP',
      maximumFractionDigits: 0
    }).format(amount);
  }
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0
  }).format(amount);
}

/**
 * Formatea números con separador de miles
 */
export function formatNumber(value: number): string {
  return new Intl.NumberFormat('es-CO').format(value);
}

const MARKET_GAP_SOURCE_LABEL = 'Referencia Local SIC/Fasecolda + Mercado Curado';

/**
 * Estima parámetros operativos anuales (seguros, impuestos, mantenimiento y combustible)
 * según la estructura tributaria y de costos colombiana.
 */
function estimateOperationalParameters(
  priceV0: number,
  fuelType: FuelType,
  category?: OfficialSicFasecoldaVehicle['category']
): {
  annualInsuranceCost: number;
  annualTaxCost: number;
  annualMaintenanceBaseCost: number;
  maintenanceInflationRatePct: number;
  fuelCostPerKm: number;
} {
  const safePrice = Number.isFinite(priceV0) && priceV0 > 0 ? priceV0 : 60000000;
  const annualInsuranceCost = Math.round(safePrice * 0.031);

  let taxRate = 0.015;
  if (safePrice > 121000000) taxRate = 0.035;
  else if (safePrice > 54000000) taxRate = 0.025;
  const annualTaxCost = Math.round(safePrice * taxRate);

  let annualMaintenanceBaseCost = 1350000;
  let maintenanceInflationRatePct = 10;
  if (category === 'Premium') {
    annualMaintenanceBaseCost = 4600000;
    maintenanceInflationRatePct = 16;
  } else if (category === 'Camioneta Pick-Up') {
    annualMaintenanceBaseCost = 2200000;
    maintenanceInflationRatePct = 11;
  } else if (category === 'SUV Mediana') {
    annualMaintenanceBaseCost = 2100000;
    maintenanceInflationRatePct = 11;
  } else if (category === 'Hatchback') {
    annualMaintenanceBaseCost = 1100000;
    maintenanceInflationRatePct = 9;
  }

  let fuelCostPerKm = 440;
  if (fuelType === 'electrico') fuelCostPerKm = 65;
  else if (fuelType === 'hibrido') fuelCostPerKm = 270;
  else if (fuelType === 'diesel') fuelCostPerKm = 360;

  return {
    annualInsuranceCost,
    annualTaxCost,
    annualMaintenanceBaseCost,
    maintenanceInflationRatePct,
    fuelCostPerKm
  };
}

/**
 * Contrasta la valoración actuarial teórica contra las referencias curadas del mercado usado
 * y calcula la banda sugerida de negociación.
 */
export function calculateMarketGapAnalysis(
  vehicle: VehicleParameters,
  analysis: VehicleAnalysisResult,
  options?: { referenceYear?: number; customMarketPrice?: number }
): MarketGapAnalysis | null {
  const referenceYear =
    typeof options?.referenceYear === 'number' && Number.isFinite(options.referenceYear)
      ? Math.round(options.referenceYear)
      : 2026;
  const modelYear = Number.isFinite(vehicle.modelYear)
    ? Math.round(vehicle.modelYear)
    : referenceYear - 1;
  const evaluatedAgeYears = Math.max(1, Math.min(10, referenceYear - modelYear));

  const rawActuarialValue =
    analysis.projections.find(p => p.year === evaluatedAgeYears)?.nominalPrice ??
    analysis.targetYearEstimatedValue;
  const actuarialValue =
    Number.isFinite(rawActuarialValue) && rawActuarialValue > 0 ? Math.round(rawActuarialValue) : 0;

  const matched = findFasecoldaVehicle(vehicle);
  const customPrice = options?.customMarketPrice;
  const hasCustomPrice = typeof customPrice === 'number' && Number.isFinite(customPrice) && customPrice > 0;

  let marketMedianValue: number;
  let marketP25Value: number;
  let marketP75Value: number;

  if (hasCustomPrice) {
    marketMedianValue = Math.round(customPrice);
    marketP25Value = Math.round(marketMedianValue * 0.92);
    marketP75Value = Math.round(marketMedianValue * 1.08);
  } else if (matched?.marketSnapshot?.yearBenchmarks?.length) {
    const benchmarks = matched.marketSnapshot.yearBenchmarks;
    const exact = benchmarks.find(b => b.year === modelYear);
    if (exact) {
      marketMedianValue = exact.median;
      marketP25Value = exact.p25;
      marketP75Value = exact.p75;
    } else {
      const nearest = benchmarks.reduce((best, curr) =>
        Math.abs(curr.year - modelYear) < Math.abs(best.year - modelYear) ? curr : best
      );
      const nearestAge = Math.max(1, Math.min(10, referenceYear - nearest.year));
      const retSeries = matched.historicalRetentionPct;
      const targetRet = retSeries[evaluatedAgeYears - 1] ?? retSeries[retSeries.length - 1] ?? 50;
      const nearestRet = retSeries[nearestAge - 1] ?? retSeries[retSeries.length - 1] ?? 50;
      const scale = nearestRet > 0 ? targetRet / nearestRet : 1;

      marketMedianValue = Math.round(nearest.median * scale);
      marketP25Value = Math.round(nearest.p25 * scale);
      marketP75Value = Math.round(nearest.p75 * scale);
    }
  } else if (matched && matched.historicalRetentionPct.length > 0) {
    const retPct =
      matched.historicalRetentionPct[
        Math.min(evaluatedAgeYears - 1, matched.historicalRetentionPct.length - 1)
      ] ?? 50;
    marketMedianValue = Math.round(matched.referencePriceNew * (retPct / 100));
    marketP25Value = Math.round(marketMedianValue * 0.94);
    marketP75Value = Math.round(marketMedianValue * 1.06);
  } else {
    return null;
  }

  const gapAmount = Math.round(marketMedianValue - actuarialValue);
  const gapPct =
    actuarialValue > 0 ? Number(((gapAmount / actuarialValue) * 100).toFixed(1)) : 0;

  let marketPosition: MarketGapAnalysis['marketPosition'] = 'alineado';
  if (gapPct <= -4) {
    marketPosition = 'subvalorado_actuarial';
  } else if (gapPct >= 4) {
    marketPosition = 'sobrevalorado_mercado';
  }

  const apertura = Math.round(marketMedianValue * 0.93);
  const rawObjetivo = Math.round(marketMedianValue * 0.965);
  const objetivo = marketMedianValue > 0 ? Math.max(apertura + 1, rawObjetivo) : 0;
  const rawTope = Math.round(Math.max(marketMedianValue, marketP75Value * 0.98));
  const tope = marketMedianValue > 0 ? Math.max(objetivo + 1, rawTope) : 0;

  return {
    actuarialValue,
    marketMedianValue,
    marketP25Value,
    marketP75Value,
    referenceYear,
    evaluatedAgeYears,
    gapAmount,
    gapPct,
    marketPosition,
    negotiationBand: {
      apertura,
      objetivo,
      tope
    },
    sourceLabel: MARKET_GAP_SOURCE_LABEL
  };
}

/**
 * Construye VehicleParameters desde un anuncio usado preservando siempre el precio 0 km (V0)
 * para evitar doble depreciación del precio solicitado.
 */
export function buildVehicleParametersFromUsedListing(params: {
  brand: string;
  line: string;
  modelYear: number;
  askingPrice: number;
  mileageKm: number;
  fuelType?: FuelType;
  fasecoldaCode?: string;
  referenceYear?: number;
}): {
  vehicle: VehicleParameters;
  estimatedNewPriceV0: number;
  isCatalogMatch: boolean;
} {
  const referenceYear =
    typeof params.referenceYear === 'number' && Number.isFinite(params.referenceYear)
      ? Math.round(params.referenceYear)
      : 2026;
  const modelYear =
    Number.isFinite(params.modelYear) && params.modelYear > 1900
      ? Math.round(params.modelYear)
      : referenceYear - 3;
  const ageYears = Math.max(1, referenceYear - modelYear);

  const hasSearchKey = Boolean(
    params.fasecoldaCode?.trim() || (params.brand?.trim() && params.line?.trim())
  );
  const matched = hasSearchKey
    ? findFasecoldaVehicle({
        brand: params.brand,
        line: params.line,
        fasecoldaCode: params.fasecoldaCode
      })
    : undefined;

  const isCatalogMatch = Boolean(matched);
  let estimatedNewPriceV0: number;
  let fuelType: FuelType;
  let firstYearDropPct: number;
  let annualDepreciationRatePct: number;
  let salvageValuePct: number;
  let fasecoldaCode: string | undefined;

  if (matched) {
    // Integridad actuarial: V0 proviene siempre del precio nuevo 0 km, nunca del askingPrice usado
    estimatedNewPriceV0 = matched.referencePriceNew;
    fuelType = matched.fuelType;
    firstYearDropPct = Number((100 - (matched.historicalRetentionPct[0] ?? 86)).toFixed(1));
    annualDepreciationRatePct = matched.typicalAnnualDecayPct;
    salvageValuePct = matched.category === 'Premium' ? 12 : 16;
    fasecoldaCode = matched.code;
  } else {
    const finiteAsking =
      Number.isFinite(params.askingPrice) && params.askingPrice > 0
        ? params.askingPrice
        : 60000000;
    const safeAsking = Math.max(1000000, finiteAsking);
    const retention = Math.min(0.95, Math.max(0.25, 0.86 * Math.pow(0.9, Math.max(0, ageYears - 1))));
    estimatedNewPriceV0 = Math.round(safeAsking / retention);
    fuelType = params.fuelType ?? 'gasolina';
    firstYearDropPct = 14.0;
    annualDepreciationRatePct = 10.0;
    salvageValuePct = 15;
    fasecoldaCode = undefined;
  }

  const operational = estimateOperationalParameters(
    estimatedNewPriceV0,
    fuelType,
    matched?.category
  );

  const finiteMileage =
    Number.isFinite(params.mileageKm) && params.mileageKm > 0
      ? params.mileageKm
      : ageYears * 15000;
  const annualMileageKm = Math.min(200000, Math.max(1000, Math.round(finiteMileage / ageYears)));

  const cleanBrand = matched?.brand ?? (params.brand.trim() || 'Vehículo');
  const cleanLine = matched?.line ?? (params.line.trim() || 'Referencia');
  const slug = `${cleanBrand}-${cleanLine}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

  const vehicle: VehicleParameters = {
    id: matched ? `veh-used-${matched.code.toLowerCase()}` : `veh-used-${slug || 'custom'}`,
    name: `${cleanBrand} ${cleanLine}`,
    brand: cleanBrand,
    line: cleanLine,
    modelYear,
    initialPrice: estimatedNewPriceV0,
    currentAgeYears: Math.min(10, ageYears),
    fasecoldaCode,
    firstYearDropPct,
    annualDepreciationRatePct,
    salvageValuePct,
    annualMileageKm,
    maintenance: 'bueno',
    usageType: 'particular',
    accidentHistory: 'sin_siniestros',
    fuelType,
    expectedInflationPct: 5.5,
    corporateTaxShieldPct: 35,
    ...operational
  };

  return {
    vehicle,
    estimatedNewPriceV0,
    isCatalogMatch
  };
}
