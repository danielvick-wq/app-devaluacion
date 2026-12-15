import assert from 'node:assert/strict';
import {
  analyzeVehicleDepreciation,
  buildVehicleParametersFromUsedListing,
  calculateMarketGapAnalysis
} from '../src/lib/depreciationEngine.ts';

// 1. Review Focus #1: Used listing preserves V0 and never double-depreciates askingPrice
const corollaUsed = buildVehicleParametersFromUsedListing({
  brand: 'Toyota',
  line: 'Corolla Cross HEV',
  modelYear: 2022,
  askingPrice: 98000000,
  mileageKm: 48000,
  fasecoldaCode: 'FAS-TOY-COR-CRS',
  referenceYear: 2026
});
assert.equal(corollaUsed.isCatalogMatch, true);
assert.equal(corollaUsed.vehicle.initialPrice, 135000000);
assert.equal(corollaUsed.estimatedNewPriceV0, 135000000);
assert.equal(corollaUsed.vehicle.modelYear, 2022);
assert.equal(corollaUsed.vehicle.currentAgeYears, 4);
assert.equal(corollaUsed.vehicle.annualMileageKm, 12000);

// 2. Review Focus #2: Unlisted model reverse-estimates finite V0 without NaN
const unlisted = buildVehicleParametersFromUsedListing({
  brand: 'Subaru',
  line: 'Crosstrek',
  modelYear: 2023,
  askingPrice: 105000000,
  mileageKm: 30000,
  referenceYear: 2026
});
assert.equal(unlisted.isCatalogMatch, false);
assert.ok(Number.isFinite(unlisted.estimatedNewPriceV0) && unlisted.estimatedNewPriceV0 > 105000000);
assert.equal(unlisted.vehicle.currentAgeYears, 3);
assert.equal(unlisted.vehicle.initialPrice, unlisted.estimatedNewPriceV0);

// 3. Market gap analysis band & invariants
const analysis = analyzeVehicleDepreciation(corollaUsed.vehicle, 10, 'exponential_continuous');
const gap = calculateMarketGapAnalysis(corollaUsed.vehicle, analysis, { referenceYear: 2026 });
assert.ok(gap !== null);
assert.equal(gap.referenceYear, 2026);
assert.equal(gap.evaluatedAgeYears, 4);
assert.ok(gap.negotiationBand.apertura < gap.negotiationBand.objetivo);
assert.ok(gap.negotiationBand.objetivo < gap.negotiationBand.tope);
assert.ok(['subvalorado_actuarial', 'alineado', 'sobrevalorado_mercado'].includes(gap.marketPosition));

// 4. Unlisted vehicle with no customMarketPrice returns null cleanly
const unlistedAnalysis = analyzeVehicleDepreciation(unlisted.vehicle, 10, 'exponential_continuous');
assert.equal(calculateMarketGapAnalysis(unlisted.vehicle, unlistedAnalysis, { referenceYear: 2026 }), null);

console.log('✅ Verificación de brecha de mercado y mapeo seguro de V0 aprobada.');
