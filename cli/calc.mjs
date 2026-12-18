#!/usr/bin/env node
/**
 * Glassware Works Procurement Calculator CLI
 * Usage examples:
 *   node cli/calc.mjs par --venue fine-dining --seats 100
 *   node cli/calc.mjs cbm --cartons 120 --pcs 48 --dims 44x34x28 --weight 15.5 --container 20GP
 *   node cli/calc.mjs landed --pieces 5000 --fob 1.35 --cbm 12.5 --mode lcl --freight 115 --duty 12 --local 650 --sell 4.90
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  calculateParLevel,
  calculateCartonLogistics,
  calculateLandedCost
} from '../src/calculator.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const benchmarks = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, '../data/benchmarks.json'), 'utf8')
);

function parseArgs(argv) {
  const [command, ...rest] = argv;
  const flags = {};
  for (let i = 0; i < rest.length; i += 1) {
    const token = rest[i];
    if (token.startsWith('--')) {
      const key = token.slice(2);
      const next = rest[i + 1];
      if (next && !next.startsWith('--')) {
        flags[key] = next;
        i += 1;
      } else {
        flags[key] = true;
      }
    }
  }
  return { command, flags };
}

function printHelp() {
  console.log(`
Glassware Works Procurement Calculator CLI (https://glasswareworks.com/)

Commands:
  par     Calculate hospitality glassware par level & annual breakage replacement
          --venue <fine-dining|casual-restaurant|cocktail-bar|hotel-banquet|specialty-cafe>
          --seats <number>  [--buffer <pct>]

  cbm     Calculate export cartons, CBM, weight & ISO container utilization
          --cartons <number> --pcs <pcsPerCarton> --dims <LxWxH_cm> --weight <kgPerCarton>
          [--container <20GP|40GP|40HQ>] [--pallet <eur|us>]

  landed  Calculate wholesale glassware landed cost per usable piece
          --pieces <number> --fob <usd> --cbm <number> --mode <lcl|fcl> --freight <usd>
          [--duty <pct>] [--local <usd>] [--insurance <pct>] [--setup <usd>]
          [--breakage <pct>] [--sell <usd>]

Add --json to any command for machine-readable JSON output.
`);
}

const { command, flags } = parseArgs(process.argv.slice(2));

if (!command || command === 'help' || command === '--help' || command === '-h') {
  printHelp();
  process.exit(0);
}

if (command === 'par') {
  const venueKey = flags.venue || 'fine-dining';
  const preset = benchmarks.venuePresets[venueKey];
  if (!preset) {
    console.error(
      `Unknown venue "${venueKey}". Valid presets: ${Object.keys(benchmarks.venuePresets).join(', ')}`
    );
    process.exit(1);
  }
  const result = calculateParLevel({
    seats: Number(flags.seats ?? preset.defaultSeats),
    openingBufferPct: Number(flags.buffer ?? preset.openingBufferPct),
    items: preset.items
  });

  if (flags.json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log(`\nHospitality Par Level — ${preset.label} (${result.seats} seats, ${result.openingBufferPct}% buffer)`);
    console.table(
      result.items.map((item) => ({
        SKU: item.name,
        'Par/Seat': item.multiplierPerSeat,
        'Opening Pcs': item.actualOpeningPieces,
        'Opening Ctns': item.openingCartons,
        'Annual Repl. Pcs': item.annualReplacementPieces,
        'Qtrly Ctns': item.quarterlyReorderCartons
      }))
    );
    console.log(`Total Opening: ${result.totals.openingPieces.toLocaleString()} pcs (${result.totals.openingCartons} cartons)`);
    console.log(`Annual Breakage Replacement: ${result.totals.annualReplacementPieces.toLocaleString()} pcs (${result.totals.weightedBreakagePct}%)`);
    console.log(`Sourcing Tier: ${result.moqStatus.sourcingTier}`);
    console.log('Catalog & RFQ: https://glasswareworks.com/pages/contact\n');
  }
  process.exit(0);
}

if (command === 'cbm') {
  const [lengthCm, widthCm, heightCm] = String(flags.dims || '44x34x28')
    .toLowerCase()
    .split('x')
    .map(Number);
  const result = calculateCartonLogistics({
    containerType: flags.container || '40HQ',
    palletStandard: flags.pallet || 'eur',
    lines: [
      {
        name: flags.name || 'Commercial Glassware SKU',
        cartons: Number(flags.cartons ?? 100),
        pcsPerCarton: Number(flags.pcs ?? 48),
        lengthCm,
        widthCm,
        heightCm,
        grossWeightKg: Number(flags.weight ?? 15.5)
      }
    ]
  });

  if (flags.json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log(`\nExport Carton & Container Estimate — ${result.container.label}`);
    console.log(`Total Cartons:      ${result.totals.cartons} (${result.totals.pieces.toLocaleString()} pcs)`);
    console.log(`Total Volume:       ${result.totals.cbm} CBM (${result.utilization.volumeUtilizationPct}% of ${result.container.usableCbm} CBM usable)`);
    console.log(`Total Gross Weight: ${result.totals.weightKg} kg (${result.utilization.weightUtilizationPct}% of ${result.container.maxPayloadKg} kg payload)`);
    console.log(`Cargo Density:      ${result.totals.cargoDensityKgPerCbm} kg/CBM`);
    console.log(`Limiting Factor:    ${result.utilization.limitingFactor}`);
    console.log(`Recommended Mode:   ${result.utilization.recommendedMode}`);
    console.log(`Estimated Pallets:  ${result.totals.estimatedPallets} (${result.palletStandard})`);
    console.log('Formal packing quote: https://glasswareworks.com/pages/contact\n');
  }
  process.exit(0);
}

if (command === 'landed') {
  const result = calculateLandedCost({
    orderPieces: Number(flags.pieces ?? 5000),
    fobUnitPriceUsd: Number(flags.fob ?? 1.35),
    totalCbm: Number(flags.cbm ?? 12.5),
    freightMode: flags.mode === 'fcl' ? 'fcl' : 'lcl',
    freightRateUsd: Number(flags.freight ?? 115),
    originAndDestChargesUsd: Number(flags.local ?? 650),
    importDutyPct: Number(flags.duty ?? 12),
    insurancePct: Number(flags.insurance ?? 0.5),
    customSetupCostUsd: Number(flags.setup ?? 0),
    transitBreakageReservePct: Number(flags.breakage ?? 1.5),
    targetSellingPriceUsd: Number(flags.sell ?? 0)
  });

  if (flags.json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log('\nWholesale Glassware Landed Cost Estimate');
    console.log(`Order Quantity:       ${result.inputs.orderPieces.toLocaleString()} pcs (${result.unitEconomics.sellablePieces.toLocaleString()} usable after ${result.inputs.transitBreakageReservePct}% reserve)`);
    console.log(`Merchandise FOB:      $${result.breakdown.merchandiseFobUsd.toLocaleString()}`);
    console.log(`Ocean Freight:        $${result.breakdown.oceanFreightUsd.toLocaleString()} (${result.unitEconomics.freightSharePct}%)`);
    console.log(`Import Duty & Ins.:   $${(result.breakdown.importDutyUsd + result.breakdown.insuranceUsd).toFixed(2)}`);
    console.log(`Port / Local / Setup: $${(result.breakdown.originAndDestChargesUsd + result.breakdown.customSetupCostUsd).toFixed(2)}`);
    console.log(`Total Landed Cost:    $${result.breakdown.totalLandedCostUsd.toLocaleString()}`);
    console.log(`Effective / Usable:   $${result.unitEconomics.effectiveLandedPerUsablePieceUsd.toFixed(3)} (${result.unitEconomics.costMultiplierOverFob}x FOB)`);
    if (result.inputs.targetSellingPriceUsd > 0) {
      console.log(`Target Sell Price:    $${result.inputs.targetSellingPriceUsd.toFixed(2)} -> Gross Margin ${result.unitEconomics.grossMarginPct}%`);
    }
    console.log(`OEM MOQ Eligible:     ${result.moqEligibleForOem ? 'Yes (5,000+ pcs)' : 'Stock order tier (< 5,000 pcs)'}\n`);
  }
  process.exit(0);
}

console.error(`Unknown command "${command}". Run "node cli/calc.mjs --help".`);
process.exit(1);
