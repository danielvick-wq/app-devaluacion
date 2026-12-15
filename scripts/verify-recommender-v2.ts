import assert from 'node:assert/strict';
import {
  getBudgetRecommendations,
  getFilterOptionViabilityCounts
} from '../src/lib/recommendationEngine.ts';

// 1. Used mode at $75M finds used models within budget and preserves V0
const usedRec = getBudgetRecommendations({
  budget: 75000000,
  currency: 'COP',
  tolerancePct: 0.15,
  mode: 'used',
  priority: 'balanced'
});
assert.ok(usedRec.totalMatches >= 5, 'Debe encontrar >= 5 opciones usadas en $75M');
assert.ok(usedRec.primaryRecommendation !== null);
assert.equal(usedRec.primaryRecommendation.listingMode, 'used');
assert.ok(usedRec.primaryRecommendation.matchedYear && usedRec.primaryRecommendation.matchedYear >= 2021);
assert.ok(
  usedRec.primaryRecommendation.vehicleParams.initialPrice >=
    usedRec.primaryRecommendation.referenceMarketPrice
);

// 2. Both mode + extended filters (useCase + transmission + passengers)
const bothRec = getBudgetRecommendations({
  budget: 130000000,
  currency: 'COP',
  mode: 'both',
  useCase: 'familia',
  transmission: 'automatico',
  minPassengers: 5
});
assert.ok(bothRec.totalMatches >= 3);
for (const c of bothRec.allCandidates) {
  assert.ok(c.officialVehicle.useCases.includes('familia'));
  assert.equal(c.officialVehicle.transmission, 'automatico');
  assert.ok(c.officialVehicle.passengers >= 5);
}

// 3. Viability counts
const counts = getFilterOptionViabilityCounts({
  budget: 95000000,
  currency: 'COP',
  mode: 'used'
});
assert.ok(counts.totalMatches > 0);
assert.ok((counts.transmissions.automatico ?? 0) > 0);
assert.ok((counts.useCases.ciudad ?? 0) > 0);

// 4. Review Focus #5: Zero-match filter combination yields exact 0 counts cleanly
const emptyRec = getBudgetRecommendations({
  budget: 25000000,
  currency: 'COP',
  mode: 'new',
  selectedFuel: 'electrico',
  minPassengers: 7
});
assert.equal(emptyRec.totalMatches, 0);
assert.equal(emptyRec.primaryRecommendation, null);
assert.equal(emptyRec.allCandidates.length, 0);

const zeroCounts = getFilterOptionViabilityCounts({
  budget: 25000000,
  currency: 'COP',
  mode: 'new',
  selectedFuel: 'electrico',
  minPassengers: 7
});
assert.equal(zeroCounts.totalMatches, 0);
assert.equal(zeroCounts.categories['SUV Mediana'] ?? 0, 0);

console.log('✅ Verificación de recomendador híbrido y viabilidad de filtros aprobada.');
