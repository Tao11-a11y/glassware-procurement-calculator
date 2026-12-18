import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  calculateParLevel,
  calculateCartonLogistics,
  calculateLandedCost,
  estimateCartonsPerPallet,
  formatRfqBrief
} from '../src/calculator.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const benchmarks = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, '../data/benchmarks.json'), 'utf8')
);

test('Module 1: Par level rounds to full cartons and computes annual replacement accurately', () => {
  const result = calculateParLevel({
    seats: 100,
    openingBufferPct: 20,
    items: [
      {
        name: 'Red Wine Glass (18 oz)',
        multiplierPerSeat: 2.5,
        annualBreakagePct: 35,
        pcsPerCarton: 24
      }
    ]
  });

  // 100 * 2.5 * 1.2 = 300 pcs -> ceil(300/24) = 13 cartons -> 312 actual pcs
  assert.equal(result.items[0].baseOpeningPieces, 300);
  assert.equal(result.items[0].openingCartons, 13);
  assert.equal(result.items[0].actualOpeningPieces, 312);
  // 312 * 0.35 = 109.2 -> ceil = 110 replacement pcs
  assert.equal(result.items[0].annualReplacementPieces, 110);
  assert.equal(result.totals.openingPieces, 312);
  assert.equal(result.moqStatus.oemQualifiedOpening, false);
});

test('Module 1: Flags OEM MOQ qualification at 5,000+ opening pieces', () => {
  const result = calculateParLevel({
    seats: 800,
    openingBufferPct: 15,
    items: benchmarks.venuePresets['hotel-banquet'].items
  });

  assert.ok(result.totals.openingPieces >= 5000);
  assert.equal(result.moqStatus.oemQualifiedOpening, true);
  assert.equal(result.moqStatus.piecesToOemMoq, 0);
});

test('Module 2: Computes carton CBM, weight, and detects cube-out for stemware', () => {
  const result = calculateCartonLogistics({
    containerType: '40HQ',
    palletStandard: 'eur',
    lines: [
      {
        name: '16 oz Stemmed Wine Glass',
        cartons: 1400,
        pcsPerCarton: 24,
        lengthCm: 50,
        widthCm: 35,
        heightCm: 26,
        grossWeightKg: 7.6
      }
    ]
  });

  // 50*35*26 / 1,000,000 = 0.0455 CBM/ctn -> 1400 * 0.0455 = 63.7 CBM
  assert.equal(result.lines[0].cartonCbm, 0.0455);
  assert.equal(result.totals.cbm, 63.7);
  assert.equal(result.totals.weightKg, 10640);
  assert.equal(result.utilization.limitingFactor, 'Volume-limited (Cube-out)');
  assert.equal(result.utilization.recommendedMode, "1 x 40' High Cube (40HQ) FCL");
});

test('Module 2: Detects weigh-out for dense heavy-base rocks glasses in 20GP', () => {
  const result = calculateCartonLogistics({
    containerType: '20GP',
    lines: [
      {
        name: '11 oz Heavy-Base Rocks Glass',
        cartons: 1400,
        pcsPerCarton: 36,
        lengthCm: 34,
        widthCm: 25,
        heightCm: 20,
        grossWeightKg: 17.0
      }
    ]
  });

  // 34*25*20 = 0.017 CBM * 1400 = 23.8 CBM (< 28 CBM)
  // Weight = 23,800 kg (> 21,500 kg payload)
  assert.equal(result.totals.cbm, 23.8);
  assert.equal(result.totals.weightKg, 23800);
  assert.equal(result.utilization.limitingFactor, 'Weight-limited (Weigh-out)');
  assert.equal(result.utilization.exceedsSingleContainer, true);
});

test('Module 2: Pallet estimator chooses better carton footprint orientation', () => {
  const count = estimateCartonsPerPallet(40, 30, 30, 'eur');
  // 120/40 * 80/30 = 3 * 2 = 6; 120/30 * 80/40 = 4 * 2 = 8 -> best is 8 per layer * 6 layers = 48
  assert.equal(count, 48);
});

test('Module 3: Landed cost accurately includes LCL freight, CIF insurance, duty, and breakage reserve', () => {
  const result = calculateLandedCost({
    orderPieces: 5000,
    fobUnitPriceUsd: 1.2,
    totalCbm: 10,
    freightMode: 'lcl',
    freightRateUsd: 120,
    originAndDestChargesUsd: 600,
    importDutyPct: 10,
    insurancePct: 0.5,
    customSetupCostUsd: 300,
    transitBreakageReservePct: 2,
    targetSellingPriceUsd: 4.5
  });

  // FOB = 6000, Freight = 1200, CFR = 7200, Ins = 36, CIF = 7236, Duty = 723.60
  // Total = 6000 + 1200 + 36 + 723.60 + 600 + 300 = 8859.60
  // Sellable = floor(5000 * 0.98) = 4900 -> Effective = 8859.60 / 4900 = 1.8081
  assert.equal(result.breakdown.merchandiseFobUsd, 6000);
  assert.equal(result.breakdown.oceanFreightUsd, 1200);
  assert.equal(result.breakdown.insuranceUsd, 36);
  assert.equal(result.breakdown.importDutyUsd, 723.6);
  assert.equal(result.breakdown.totalLandedCostUsd, 8859.6);
  assert.equal(result.unitEconomics.sellablePieces, 4900);
  assert.equal(result.unitEconomics.effectiveLandedPerUsablePieceUsd, 1.8081);
  assert.equal(result.moqEligibleForOem, true);
  assert.ok(result.unitEconomics.grossMarginPct > 55);
});

test('RFQ Brief formatter produces structured attribution with Glassware Works contact link', () => {
  const parResult = calculateParLevel({
    seats: 60,
    openingBufferPct: 15,
    items: benchmarks.venuePresets['cocktail-bar'].items
  });
  const brief = formatRfqBrief({ parResult, destinationPort: 'Los Angeles, US' });
  assert.match(brief, /Glassware Works/);
  assert.match(brief, /https:\/\/glasswareworks\.com\/pages\/contact/);
  assert.match(brief, /Los Angeles, US/);
});
