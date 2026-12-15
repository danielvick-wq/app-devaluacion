import assert from 'node:assert/strict';
import { FASECOLDA_SIC_DATABASE } from '../src/data/sicFasecoldaData.ts';

assert.ok(FASECOLDA_SIC_DATABASE.length >= 75, `Esperados >= 75 modelos, encontrados ${FASECOLDA_SIC_DATABASE.length}`);

const seenCodes = new Set<string>();
for (const v of FASECOLDA_SIC_DATABASE) {
  assert.ok(!seenCodes.has(v.code), `Código duplicado: ${v.code}`);
  seenCodes.add(v.code);
  assert.ok(v.transmission === 'automatico' || v.transmission === 'mecanico' || v.transmission === 'cvt', `Falta transmission en ${v.code}`);
  assert.ok(v.passengers >= 2 && v.passengers <= 9, `Pasajeros inválidos en ${v.code}`);
  assert.ok(Array.isArray(v.useCases) && v.useCases.length > 0, `Falta useCases en ${v.code}`);
  assert.ok(v.marketSnapshot && v.marketSnapshot.yearBenchmarks.length >= 5, `Falta marketSnapshot >=5 años en ${v.code}`);
  for (const b of v.marketSnapshot.yearBenchmarks) {
    assert.ok(b.min <= b.p25 && b.p25 <= b.median && b.median <= b.p75 && b.p75 <= b.max, `Cuartiles desordenados en ${v.code} año ${b.year}`);
    assert.ok(b.sampleCount > 0 && b.typicalKm >= 0, `Muestra/km inválido en ${v.code}`);
  }
  assert.ok(Array.isArray(v.knownIssues) && v.knownIssues.length >= 1, `Faltan knownIssues en ${v.code}`);
}
console.log(`✅ Base enriquecida verificada: ${FASECOLDA_SIC_DATABASE.length} vehículos válidos.`);
