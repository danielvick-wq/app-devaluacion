import assert from 'node:assert/strict';
import {
  parseListingInput,
  appraiseUsedListing,
  getMarketRadarSummary,
  getMarketRadarOpportunities,
  calculateFinancialViability
} from '../src/lib/marketValuationEngine.ts';

// 1. Slug URL parsing
const parsedSlug = parseListingInput('https://carro.mercadolibre.com.co/MCO-12345-toyota-corolla-2022-hybrid-_JM');
assert.equal(parsedSlug.portalDetected, 'MercadoLibre');
assert.equal(parsedSlug.brand, 'Toyota');
assert.ok(parsedSlug.line?.toLowerCase().includes('corolla'));
assert.equal(parsedSlug.modelYear, 2022);

// 2. Free text with price, km, city
const parsedText = parseListingInput('Vendo Mazda CX-30 2023 con 28.000 km en Medellín por $98.000.000');
assert.equal(parsedText.brand, 'Mazda');
assert.equal(parsedText.modelYear, 2023);
assert.equal(parsedText.mileageKm, 28000);
assert.equal(parsedText.price, 98000000);
assert.equal(parsedText.city, 'Medellín');

// 3. Review Focus #3: Opaque URL safe parse
const parsedOpaque = parseListingInput('https://carro.mercadolibre.com.co/MCO-2422242853');
assert.equal(parsedOpaque.portalDetected, 'MercadoLibre');
assert.equal(parsedOpaque.parsedFieldsCount, 0);

// 4. Opportunity vs Caro appraisal
const opp = appraiseUsedListing({
  brand: 'Toyota',
  line: 'Corolla Cross HEV',
  modelYear: 2022,
  askingPrice: 78000000,
  mileageKm: 40000
});
assert.equal(opp.verdict, 'oportunidad');
assert.ok(opp.globalScore >= 75);

const expensive = appraiseUsedListing({
  brand: 'Toyota',
  line: 'Corolla Cross HEV',
  modelYear: 2022,
  askingPrice: 130000000,
  mileageKm: 40000
});
assert.equal(expensive.verdict, 'caro');
const priceComp = expensive.components.find(c => c.key === 'precio');
assert.ok(priceComp && priceComp.score < 40);

// 5. Review Focus #2 & #4: Unlisted and extreme/zero inputs
const extreme = appraiseUsedListing({
  brand: 'Subaru',
  line: 'Crosstrek',
  modelYear: 2022,
  askingPrice: 0,
  mileageKm: 0
});
assert.equal(extreme.isCatalogMatch, false);
assert.ok(Number.isFinite(extreme.globalScore) && extreme.globalScore >= 0 && extreme.globalScore <= 100);
assert.ok(Number.isFinite(extreme.negotiationBand.objetivo));

// 6. Review Focus #4: Financial viability edge clamping
const zeroIncome = calculateFinancialViability({
  vehiclePrice: 90000000,
  downPayment: 100000000,
  termMonths: 48,
  annualInterestRatePct: 16,
  monthlyNetIncome: 0,
  estimatedMonthlyOpEx: 900000,
  estimatedMonthlyDepreciation: 700000
});
assert.equal(zeroIncome.financedAmount, 0);
assert.equal(zeroIncome.monthlyPayment, 0);
assert.equal(zeroIncome.viabilityStatus, 'riesgo');
assert.ok(Number.isFinite(zeroIncome.paymentToIncomePct));

// 7. Radar summary & opportunities
const summary = getMarketRadarSummary();
assert.ok(summary.totalModels >= 75);
const radarItems = getMarketRadarOpportunities();
assert.ok(radarItems.length >= 10);
assert.ok(radarItems[0].opportunityScore >= radarItems[radarItems.length - 1].opportunityScore);

// 8. Additional edge cases: TuCarro, shorthand units, disambiguation, radar filters, viability tiers
const parsedTuCarro = parseListingInput('https://carro.tucarro.com.co/MCO-987654-mazda-3-2022-45k-km-90M-bogota');
assert.equal(parsedTuCarro.portalDetected, 'TuCarro');
assert.equal(parsedTuCarro.brand, 'Mazda');
assert.ok(parsedTuCarro.line?.includes('Mazda 3'));
assert.equal(parsedTuCarro.modelYear, 2022);
assert.equal(parsedTuCarro.mileageKm, 45000);
assert.equal(parsedTuCarro.price, 90000000);
assert.equal(parsedTuCarro.city, 'Bogotá');

const parsedHyphenatedMillones = parseListingInput('https://carro.mercadolibre.com.co/MCO-123-toyota-corolla-2022-45000-km-90-millones-bogota');
assert.equal(parsedHyphenatedMillones.portalDetected, 'MercadoLibre');
assert.equal(parsedHyphenatedMillones.brand, 'Toyota');
assert.ok(parsedHyphenatedMillones.line?.toLowerCase().includes('corolla'));
assert.equal(parsedHyphenatedMillones.modelYear, 2022);
assert.equal(parsedHyphenatedMillones.mileageKm, 45000);
assert.equal(parsedHyphenatedMillones.price, 90000000);
assert.equal(parsedHyphenatedMillones.city, 'Bogotá');

const parsedMillionsKm = parseListingInput('Renault Duster 2021 45k km en Cali 75 millones');
assert.equal(parsedMillionsKm.brand, 'Renault');
assert.ok(parsedMillionsKm.line?.includes('Duster'));
assert.equal(parsedMillionsKm.mileageKm, 45000);
assert.equal(parsedMillionsKm.price, 75000000);
assert.equal(parsedMillionsKm.city, 'Cali');

const filteredRadar = getMarketRadarOpportunities({ category: 'SUV Compacta', maxBudget: 95000000, minScore: 60 });
assert.ok(filteredRadar.length > 0);
assert.ok(filteredRadar.every(r => r.category === 'SUV Compacta' && r.streetP25Price <= 95000000 && r.opportunityScore >= 60));

const holgado = calculateFinancialViability({
  vehiclePrice: 60000000,
  downPayment: 30000000,
  termMonths: 48,
  annualInterestRatePct: 14,
  monthlyNetIncome: 12000000,
  estimatedMonthlyOpEx: 700000,
  estimatedMonthlyDepreciation: 500000
});
assert.equal(holgado.viabilityStatus, 'holgado');

// 9. Regression: Suzuki Vitara vs Grand Vitara & Mazda CX-30 Grand Touring disambiguation
const suzukiVitaraAppraisal = appraiseUsedListing({
  brand: 'Suzuki',
  line: 'Vitara',
  modelYear: 2022,
  askingPrice: 72000000,
  mileageKm: 40000
});
assert.equal(suzukiVitaraAppraisal.matchedVehicleCode, 'FAS-SUZ-VIT-ALL');

const suzukiGrandVitaraAppraisal = appraiseUsedListing({
  brand: 'Suzuki',
  line: 'Grand Vitara',
  modelYear: 2024,
  askingPrice: 112000000,
  mileageKm: 15000
});
assert.equal(suzukiGrandVitaraAppraisal.matchedVehicleCode, 'FAS-SUZ-GV-HEV');

const parsedSuzukiVitara = parseListingInput('Vendo Suzuki Vitara 2022 40.000 km Bogotá $72.000.000');
assert.equal(parsedSuzukiVitara.brand, 'Suzuki');
assert.ok(parsedSuzukiVitara.line?.startsWith('Vitara'));

const parsedSuzukiGrandVitara = parseListingInput('Suzuki Grand Vitara 2024 15.000 km Medellín $112.000.000');
assert.equal(parsedSuzukiGrandVitara.brand, 'Suzuki');
assert.ok(parsedSuzukiGrandVitara.line?.startsWith('Grand Vitara'));

const mazdaCx30Plain = appraiseUsedListing({
  brand: 'Mazda',
  line: 'CX-30',
  modelYear: 2023,
  askingPrice: 98000000,
  mileageKm: 28000
});
assert.equal(mazdaCx30Plain.matchedVehicleCode, 'FAS-MAZ-CX30');

const mazdaCx30GrandTouring = appraiseUsedListing({
  brand: 'Mazda',
  line: 'CX-30 Grand Touring',
  modelYear: 2023,
  askingPrice: 98000000,
  mileageKm: 28000
});
assert.equal(mazdaCx30GrandTouring.matchedVehicleCode, 'FAS-MAZ-CX30');

const hyundaiGrandI10 = appraiseUsedListing({
  brand: 'Hyundai',
  line: 'Grand i10',
  modelYear: 2023,
  askingPrice: 52000000,
  mileageKm: 25000
});
assert.equal(hyundaiGrandI10.matchedVehicleCode, 'FAS-HYU-I10-SED');

console.log('✅ Verificación de motor de tasación, parser, radar y viabilidad aprobada.');
