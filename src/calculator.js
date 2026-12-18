/**
 * Glassware Works — Commercial Glassware Procurement Calculation Engine
 * Official repository utility published by Glassware Works (https://glasswareworks.com/)
 * Pure ES Module (zero external dependencies) for browser & Node.js.
 */

export const CONTAINERS = Object.freeze({
  '20GP': {
    code: '20GP',
    label: "20' Standard (20GP)",
    theoreticalCbm: 33.2,
    usableCbm: 28.0,
    maxPayloadKg: 21500
  },
  '40GP': {
    code: '40GP',
    label: "40' Standard (40GP)",
    theoreticalCbm: 67.7,
    usableCbm: 58.0,
    maxPayloadKg: 26500
  },
  '40HQ': {
    code: '40HQ',
    label: "40' High Cube (40HQ)",
    theoreticalCbm: 76.3,
    usableCbm: 68.0,
    maxPayloadKg: 26500
  }
});

export const PALLET_STANDARDS = Object.freeze({
  eur: { label: 'EUR / EPAL (120 x 80 cm)', lengthCm: 120, widthCm: 80, maxStackHeightCm: 180 },
  us: { label: 'US / GMA (120 x 100 cm)', lengthCm: 120, widthCm: 100, maxStackHeightCm: 180 }
});

export const MOQ_RULES = Object.freeze({
  stockCartonMin: 1,
  customOemPiecesMin: 5000
});

/**
 * Clamp and parse a numeric value safely.
 */
export function toNonNegativeNumber(value, fallback = 0) {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return fallback;
  return num;
}

export function roundTo(value, decimals = 2) {
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

/**
 * Module 1: Hospitality Glassware Par Level & Annual Breakage Replacement
 *
 * @param {object} input
 * @param {number} input.seats - Number of venue seats / covers
 * @param {number} [input.openingBufferPct=15] - Back-of-house / peak-service buffer (%)
 * @param {Array<object>} input.items - Array of glassware SKU rows
 * @returns {object} Detailed line-item and aggregate procurement plan
 */
export function calculateParLevel({ seats, openingBufferPct = 15, items = [] }) {
  const safeSeats = Math.max(0, Math.floor(toNonNegativeNumber(seats, 0)));
  const safeBufferPct = Math.min(200, toNonNegativeNumber(openingBufferPct, 15));

  const calculatedItems = items.map((item) => {
    const multiplier = toNonNegativeNumber(item.multiplierPerSeat, 0);
    const breakagePct = Math.min(100, toNonNegativeNumber(item.annualBreakagePct, 25));
    const pcsPerCarton = Math.max(1, Math.floor(toNonNegativeNumber(item.pcsPerCarton, 24)));

    const rawOpeningPieces = safeSeats * multiplier * (1 + safeBufferPct / 100);
    const baseOpeningPieces = Math.ceil(rawOpeningPieces);
    const openingCartons = baseOpeningPieces > 0 ? Math.ceil(baseOpeningPieces / pcsPerCarton) : 0;
    const actualOpeningPieces = openingCartons * pcsPerCarton;

    const annualReplacementPieces = Math.ceil(actualOpeningPieces * (breakagePct / 100));
    const annualReplacementCartons =
      annualReplacementPieces > 0 ? Math.ceil(annualReplacementPieces / pcsPerCarton) : 0;

    const quarterlyReorderPieces = Math.ceil(annualReplacementPieces / 4);
    const quarterlyReorderCartons =
      quarterlyReorderPieces > 0 ? Math.ceil(quarterlyReorderPieces / pcsPerCarton) : 0;

    const firstYearTotalPieces = actualOpeningPieces + annualReplacementPieces;
    const firstYearTotalCartons = openingCartons + annualReplacementCartons;

    return {
      name: item.name || 'Glassware SKU',
      categoryUrl: item.categoryUrl || 'https://glasswareworks.com/',
      multiplierPerSeat: multiplier,
      annualBreakagePct: breakagePct,
      pcsPerCarton,
      lengthCm: toNonNegativeNumber(item.lengthCm, 45),
      widthCm: toNonNegativeNumber(item.widthCm, 35),
      heightCm: toNonNegativeNumber(item.heightCm, 28),
      grossWeightKg: toNonNegativeNumber(item.grossWeightKg, 12),
      baseOpeningPieces,
      openingCartons,
      actualOpeningPieces,
      annualReplacementPieces,
      annualReplacementCartons,
      quarterlyReorderPieces,
      quarterlyReorderCartons,
      firstYearTotalPieces,
      firstYearTotalCartons
    };
  });

  const totals = calculatedItems.reduce(
    (acc, row) => {
      acc.openingPieces += row.actualOpeningPieces;
      acc.openingCartons += row.openingCartons;
      acc.annualReplacementPieces += row.annualReplacementPieces;
      acc.annualReplacementCartons += row.annualReplacementCartons;
      acc.quarterlyReorderPieces += row.quarterlyReorderPieces;
      acc.quarterlyReorderCartons += row.quarterlyReorderCartons;
      acc.firstYearTotalPieces += row.firstYearTotalPieces;
      acc.firstYearTotalCartons += row.firstYearTotalCartons;
      return acc;
    },
    {
      openingPieces: 0,
      openingCartons: 0,
      annualReplacementPieces: 0,
      annualReplacementCartons: 0,
      quarterlyReorderPieces: 0,
      quarterlyReorderCartons: 0,
      firstYearTotalPieces: 0,
      firstYearTotalCartons: 0
    }
  );

  const weightedBreakagePct =
    totals.openingPieces > 0
      ? roundTo((totals.annualReplacementPieces / totals.openingPieces) * 100, 1)
      : 0;

  const oemQualifiedOpening = totals.openingPieces >= MOQ_RULES.customOemPiecesMin;
  const oemQualifiedAnnual = totals.firstYearTotalPieces >= MOQ_RULES.customOemPiecesMin;

  let sourcingTier = 'Stock Full-Carton Program (MOQ: 1 carton / SKU)';
  if (oemQualifiedOpening) {
    sourcingTier = 'Custom OEM / ODM Eligible on Opening Order (5,000+ pcs mixed styles)';
  } else if (oemQualifiedAnnual) {
    sourcingTier = 'Stock Opening + OEM Eligible if Combined with Annual Blanket Order (5,000+ pcs)';
  }

  return {
    seats: safeSeats,
    openingBufferPct: safeBufferPct,
    items: calculatedItems,
    totals: {
      ...totals,
      weightedBreakagePct
    },
    moqStatus: {
      oemQualifiedOpening,
      oemQualifiedAnnual,
      piecesToOemMoq: Math.max(0, MOQ_RULES.customOemPiecesMin - totals.openingPieces),
      sourcingTier
    }
  };
}

/**
 * Estimate cartons per pallet using basic 2D non-mixed layer orientations.
 */
export function estimateCartonsPerPallet(lengthCm, widthCm, heightCm, palletKey = 'eur') {
  const pallet = PALLET_STANDARDS[palletKey] || PALLET_STANDARDS.eur;
  const l = toNonNegativeNumber(lengthCm, 0);
  const w = toNonNegativeNumber(widthCm, 0);
  const h = toNonNegativeNumber(heightCm, 0);
  if (l <= 0 || w <= 0 || h <= 0) return 0;

  const orientationA = Math.floor(pallet.lengthCm / l) * Math.floor(pallet.widthCm / w);
  const orientationB = Math.floor(pallet.lengthCm / w) * Math.floor(pallet.widthCm / l);
  const perLayer = Math.max(orientationA, orientationB, 1);
  const layers = Math.max(1, Math.floor(pallet.maxStackHeightCm / h));
  return perLayer * layers;
}

/**
 * Module 2: Export Carton, CBM & Container Loading Calculator
 *
 * @param {object} input
 * @param {Array<object>} input.lines - SKU packing lines
 * @param {string} [input.containerType='40HQ'] - '20GP' | '40GP' | '40HQ'
 * @param {string} [input.palletStandard='eur'] - 'eur' | 'us'
 * @returns {object}
 */
export function calculateCartonLogistics({
  lines = [],
  containerType = '40HQ',
  palletStandard = 'eur'
}) {
  const container = CONTAINERS[containerType] || CONTAINERS['40HQ'];
  const pallet = PALLET_STANDARDS[palletStandard] || PALLET_STANDARDS.eur;

  const calculatedLines = lines.map((line) => {
    const cartons = Math.max(0, Math.floor(toNonNegativeNumber(line.cartons, 0)));
    const pcsPerCarton = Math.max(1, Math.floor(toNonNegativeNumber(line.pcsPerCarton, 24)));
    const lengthCm = toNonNegativeNumber(line.lengthCm, 0);
    const widthCm = toNonNegativeNumber(line.widthCm, 0);
    const heightCm = toNonNegativeNumber(line.heightCm, 0);
    const grossWeightKg = toNonNegativeNumber(line.grossWeightKg, 0);

    const cartonCbm = (lengthCm * widthCm * heightCm) / 1_000_000;
    const totalPieces = cartons * pcsPerCarton;
    const totalCbm = cartons * cartonCbm;
    const totalWeightKg = cartons * grossWeightKg;
    const cartonsPerPallet = estimateCartonsPerPallet(lengthCm, widthCm, heightCm, palletStandard);
    const estimatedPallets = cartonsPerPallet > 0 ? totalCbm > 0 ? cartons / cartonsPerPallet : 0 : 0;

    return {
      name: line.name || 'Glassware SKU',
      cartons,
      pcsPerCarton,
      lengthCm,
      widthCm,
      heightCm,
      grossWeightKg,
      cartonCbm: roundTo(cartonCbm, 4),
      totalPieces,
      totalCbm: roundTo(totalCbm, 3),
      totalWeightKg: roundTo(totalWeightKg, 1),
      cartonsPerPallet,
      estimatedPallets: roundTo(estimatedPallets, 2)
    };
  });

  const totals = calculatedLines.reduce(
    (acc, row) => {
      acc.cartons += row.cartons;
      acc.pieces += row.totalPieces;
      acc.cbm += row.totalCbm;
      acc.weightKg += row.totalWeightKg;
      acc.rawPallets += row.estimatedPallets;
      return acc;
    },
    { cartons: 0, pieces: 0, cbm: 0, weightKg: 0, rawPallets: 0 }
  );

  const totalCbm = roundTo(totals.cbm, 3);
  const totalWeightKg = roundTo(totals.weightKg, 1);
  const totalWeightTons = roundTo(totalWeightKg / 1000, 2);
  const cargoDensityKgPerCbm = totalCbm > 0 ? roundTo(totalWeightKg / totalCbm, 1) : 0;

  const volumeUtilizationPct =
    container.usableCbm > 0 ? roundTo((totalCbm / container.usableCbm) * 100, 1) : 0;
  const weightUtilizationPct =
    container.maxPayloadKg > 0 ? roundTo((totalWeightKg / container.maxPayloadKg) * 100, 1) : 0;

  const containersRequiredByVolume = totalCbm > 0 ? Math.ceil(totalCbm / container.usableCbm) : 0;
  const containersRequiredByWeight =
    totalWeightKg > 0 ? Math.ceil(totalWeightKg / container.maxPayloadKg) : 0;
  const containersRequired = Math.max(containersRequiredByVolume, containersRequiredByWeight);

  let limitingFactor = 'Balanced';
  if (totalCbm === 0 && totalWeightKg === 0) {
    limitingFactor = 'None';
  } else if (weightUtilizationPct > volumeUtilizationPct + 5) {
    limitingFactor = 'Weight-limited (Weigh-out)';
  } else if (volumeUtilizationPct > weightUtilizationPct + 5) {
    limitingFactor = 'Volume-limited (Cube-out)';
  }

  // Recommend optimal shipping mode across all standard container sizes
  let recommendedMode = 'Add carton quantities to estimate shipping mode';
  if (totalCbm > 0 || totalWeightKg > 0) {
    if (totalCbm < 15 && totalWeightKg < 10000) {
      recommendedMode = 'LCL Consolidated Sea Freight (< 15 CBM)';
    } else if (
      totalCbm <= CONTAINERS['20GP'].usableCbm &&
      totalWeightKg <= CONTAINERS['20GP'].maxPayloadKg
    ) {
      recommendedMode = "1 x 20' Standard (20GP) FCL";
    } else if (
      totalCbm <= CONTAINERS['40GP'].usableCbm &&
      totalWeightKg <= CONTAINERS['40GP'].maxPayloadKg
    ) {
      recommendedMode = "1 x 40' Standard (40GP) FCL";
    } else if (
      totalCbm <= CONTAINERS['40HQ'].usableCbm &&
      totalWeightKg <= CONTAINERS['40HQ'].maxPayloadKg
    ) {
      recommendedMode = "1 x 40' High Cube (40HQ) FCL";
    } else {
      const hqCount = Math.max(
        Math.ceil(totalCbm / CONTAINERS['40HQ'].usableCbm),
        Math.ceil(totalWeightKg / CONTAINERS['40HQ'].maxPayloadKg)
      );
      recommendedMode = `${hqCount} x 40' High Cube (40HQ) FCL`;
    }
  }

  return {
    container,
    palletStandard: pallet.label,
    lines: calculatedLines,
    totals: {
      cartons: totals.cartons,
      pieces: totals.pieces,
      cbm: totalCbm,
      weightKg: totalWeightKg,
      weightTons: totalWeightTons,
      cargoDensityKgPerCbm,
      estimatedPallets: totals.rawPallets > 0 ? Math.ceil(totals.rawPallets) : 0
    },
    utilization: {
      volumeUtilizationPct,
      weightUtilizationPct,
      limitingFactor,
      containersRequired,
      remainingCbmSingleContainer: roundTo(Math.max(0, container.usableCbm - totalCbm), 2),
      remainingPayloadKgSingleContainer: roundTo(
        Math.max(0, container.maxPayloadKg - totalWeightKg),
        1
      ),
      exceedsSingleContainer: volumeUtilizationPct > 100 || weightUtilizationPct > 100,
      recommendedMode
    }
  };
}

/**
 * Module 3: Wholesale Glassware Landed Cost & Margin Calculator
 *
 * @param {object} input
 * @returns {object}
 */
export function calculateLandedCost({
  orderPieces = 0,
  fobUnitPriceUsd = 0,
  totalCbm = 0,
  freightMode = 'lcl',
  freightRateUsd = 0,
  originAndDestChargesUsd = 0,
  importDutyPct = 0,
  insurancePct = 0.5,
  customSetupCostUsd = 0,
  transitBreakageReservePct = 1.5,
  targetSellingPriceUsd = 0
}) {
  const pieces = Math.max(0, Math.floor(toNonNegativeNumber(orderPieces, 0)));
  const fobUnit = toNonNegativeNumber(fobUnitPriceUsd, 0);
  const cbm = toNonNegativeNumber(totalCbm, 0);
  const rate = toNonNegativeNumber(freightRateUsd, 0);
  const localCharges = toNonNegativeNumber(originAndDestChargesUsd, 0);
  const dutyPct = Math.min(200, toNonNegativeNumber(importDutyPct, 0));
  const insPct = Math.min(20, toNonNegativeNumber(insurancePct, 0.5));
  const setupCost = toNonNegativeNumber(customSetupCostUsd, 0);
  const breakagePct = Math.min(50, toNonNegativeNumber(transitBreakageReservePct, 1.5));
  const sellPrice = toNonNegativeNumber(targetSellingPriceUsd, 0);

  const merchandiseFobUsd = pieces * fobUnit;
  const oceanFreightUsd = freightMode === 'fcl' ? rate : cbm * rate;
  const cfrValueUsd = merchandiseFobUsd + oceanFreightUsd;
  const insuranceUsd = cfrValueUsd * (insPct / 100);
  const cifValueUsd = cfrValueUsd + insuranceUsd;
  const importDutyUsd = cifValueUsd * (dutyPct / 100);

  const totalLandedCostUsd =
    merchandiseFobUsd + oceanFreightUsd + insuranceUsd + importDutyUsd + localCharges + setupCost;

  const grossLandedPerPieceUsd = pieces > 0 ? totalLandedCostUsd / pieces : 0;
  const sellablePieces = pieces > 0 ? Math.max(1, Math.floor(pieces * (1 - breakagePct / 100))) : 0;
  const breakageAllowancePieces = Math.max(0, pieces - sellablePieces);
  const effectiveLandedPerUsablePieceUsd =
    sellablePieces > 0 ? totalLandedCostUsd / sellablePieces : 0;

  const freightSharePct =
    totalLandedCostUsd > 0 ? (oceanFreightUsd / totalLandedCostUsd) * 100 : 0;
  const dutySharePct = totalLandedCostUsd > 0 ? (importDutyUsd / totalLandedCostUsd) * 100 : 0;
  const fobSharePct = totalLandedCostUsd > 0 ? (merchandiseFobUsd / totalLandedCostUsd) * 100 : 0;
  const costMultiplierOverFob = fobUnit > 0 ? effectiveLandedPerUsablePieceUsd / fobUnit : 0;

  const grossProfitPerPieceUsd =
    sellPrice > 0 ? sellPrice - effectiveLandedPerUsablePieceUsd : 0;
  const grossMarginPct = sellPrice > 0 ? (grossProfitPerPieceUsd / sellPrice) * 100 : 0;
  const markupPct =
    sellPrice > 0 && effectiveLandedPerUsablePieceUsd > 0
      ? (grossProfitPerPieceUsd / effectiveLandedPerUsablePieceUsd) * 100
      : 0;

  return {
    inputs: {
      orderPieces: pieces,
      fobUnitPriceUsd: fobUnit,
      totalCbm: cbm,
      freightMode,
      freightRateUsd: rate,
      originAndDestChargesUsd: localCharges,
      importDutyPct: dutyPct,
      insurancePct: insPct,
      customSetupCostUsd: setupCost,
      transitBreakageReservePct: breakagePct,
      targetSellingPriceUsd: sellPrice
    },
    breakdown: {
      merchandiseFobUsd: roundTo(merchandiseFobUsd, 2),
      oceanFreightUsd: roundTo(oceanFreightUsd, 2),
      insuranceUsd: roundTo(insuranceUsd, 2),
      cifValueUsd: roundTo(cifValueUsd, 2),
      importDutyUsd: roundTo(importDutyUsd, 2),
      originAndDestChargesUsd: roundTo(localCharges, 2),
      customSetupCostUsd: roundTo(setupCost, 2),
      totalLandedCostUsd: roundTo(totalLandedCostUsd, 2)
    },
    unitEconomics: {
      grossLandedPerPieceUsd: roundTo(grossLandedPerPieceUsd, 4),
      sellablePieces,
      breakageAllowancePieces,
      effectiveLandedPerUsablePieceUsd: roundTo(effectiveLandedPerUsablePieceUsd, 4),
      costMultiplierOverFob: roundTo(costMultiplierOverFob, 2),
      fobSharePct: roundTo(fobSharePct, 1),
      freightSharePct: roundTo(freightSharePct, 1),
      dutySharePct: roundTo(dutySharePct, 1),
      grossProfitPerPieceUsd: roundTo(grossProfitPerPieceUsd, 2),
      grossMarginPct: roundTo(grossMarginPct, 1),
      markupPct: roundTo(markupPct, 1)
    },
    moqEligibleForOem: pieces >= MOQ_RULES.customOemPiecesMin
  };
}

/**
 * Format a clean, copy-ready B2B RFQ specification brief for Glassware Works.
 */
export function formatRfqBrief({ parResult, logisticsResult, landedResult, destinationPort = '' }) {
  const lines = [
    'GLASSWARE PROCUREMENT SPECIFICATION BRIEF',
    'Prepared via Glassware Works Procurement Calculator (https://glasswareworks.com/)',
    `Date: ${new Date().toISOString().slice(0, 10)}`,
    destinationPort ? `Destination Country / Port: ${destinationPort}` : null,
    ''
  ].filter((v) => v !== null);

  if (parResult && parResult.totals.openingPieces > 0) {
    lines.push('1. HOSPITALITY PAR LEVEL & REPLACEMENT ESTIMATE');
    lines.push(`- Venue Capacity: ${parResult.seats} seats (${parResult.openingBufferPct}% opening buffer)`);
    lines.push(
      `- Opening Order: ${parResult.totals.openingPieces.toLocaleString()} pcs (${parResult.totals.openingCartons} full cartons)`
    );
    lines.push(
      `- Projected Annual Breakage Replacement: ${parResult.totals.annualReplacementPieces.toLocaleString()} pcs (${parResult.totals.weightedBreakagePct}% weighted rate)`
    );
    lines.push(`- Sourcing Tier: ${parResult.moqStatus.sourcingTier}`);
    lines.push('');
  }

  if (logisticsResult && logisticsResult.totals.cartons > 0) {
    lines.push('2. EXPORT CARTON & CONTAINER LOADING SUMMARY');
    for (const row of logisticsResult.lines) {
      if (row.cartons <= 0) continue;
      lines.push(
        `- ${row.name}: ${row.cartons} cartons (${row.totalPieces.toLocaleString()} pcs @ ${row.pcsPerCarton}/ctn) | ${row.totalCbm} CBM | ${row.totalWeightKg} kg`
      );
    }
    lines.push(
      `- Total Shipment: ${logisticsResult.totals.cartons} cartons | ${logisticsResult.totals.pieces.toLocaleString()} pcs | ${logisticsResult.totals.cbm} CBM | ${logisticsResult.totals.weightKg} kg (${logisticsResult.totals.cargoDensityKgPerCbm} kg/CBM)`
    );
    lines.push(
      `- Selected Container (${logisticsResult.container.code}): ${logisticsResult.utilization.volumeUtilizationPct}% Volume / ${logisticsResult.utilization.weightUtilizationPct}% Weight — ${logisticsResult.utilization.limitingFactor}`
    );
    lines.push(`- Recommended Freight Mode: ${logisticsResult.utilization.recommendedMode}`);
    lines.push('');
  }

  if (landedResult && landedResult.inputs.orderPieces > 0) {
    lines.push('3. PRELIMINARY LANDED COST BUDGET');
    lines.push(
      `- Order Volume: ${landedResult.inputs.orderPieces.toLocaleString()} pcs @ $${landedResult.inputs.fobUnitPriceUsd.toFixed(2)} FOB`
    );
    lines.push(`- Estimated Total Landed Cost: $${landedResult.breakdown.totalLandedCostUsd.toLocaleString()}`);
    lines.push(
      `- Effective Landed Cost / Usable Piece (incl. ${landedResult.inputs.transitBreakageReservePct}% transit reserve): $${landedResult.unitEconomics.effectiveLandedPerUsablePieceUsd.toFixed(2)}`
    );
    lines.push('');
  }

  lines.push('Submit this brief for formal factory pricing & sample coordination:');
  lines.push('https://glasswareworks.com/pages/contact');

  return lines.join('\n');
}
