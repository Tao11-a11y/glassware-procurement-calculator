import {
  calculateParLevel,
  calculateCartonLogistics,
  calculateLandedCost,
  formatRfqBrief
} from './src/calculator.js';

let benchmarks = null;

const state = {
  activeModule: 'par',
  par: {
    venueId: 'fine-dining',
    seats: 80,
    openingBufferPct: 20,
    items: []
  },
  cbm: {
    containerType: '40HQ',
    palletStandard: 'eur',
    lines: []
  },
  landed: {
    orderPieces: 5000,
    fobUnitPriceUsd: 1.35,
    totalCbm: 12.5,
    freightMode: 'lcl',
    freightRateUsd: 115,
    originAndDestChargesUsd: 650,
    importDutyPct: 12,
    insurancePct: 0.5,
    customSetupCostUsd: 350,
    transitBreakageReservePct: 1.5,
    targetSellingPriceUsd: 4.9
  },
  destinationPort: ''
};

let lastResults = {
  par: null,
  cbm: null,
  landed: null
};

function fmtInt(n) {
  return Math.round(n).toLocaleString('en-US');
}

function fmtUsd(n, decimals = 2) {
  return `$${Number(n).toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  })}`;
}

function escapeHtml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

async function loadBenchmarks() {
  const res = await fetch('./data/benchmarks.json');
  if (!res.ok) throw new Error(`Failed to load benchmarks: ${res.status}`);
  return res.json();
}

function populateVenuePresets() {
  const select = document.getElementById('par-venue-select');
  select.innerHTML = '';
  for (const preset of Object.values(benchmarks.venuePresets)) {
    const opt = document.createElement('option');
    opt.value = preset.id;
    opt.textContent = preset.label;
    select.appendChild(opt);
  }
  applyVenuePreset(state.par.venueId);
}

function applyVenuePreset(venueId) {
  const preset = benchmarks.venuePresets[venueId];
  if (!preset) return;
  state.par.venueId = venueId;
  state.par.seats = preset.defaultSeats;
  state.par.openingBufferPct = preset.openingBufferPct;
  state.par.items = preset.items.map((item) => ({ ...item }));

  document.getElementById('par-venue-select').value = venueId;
  document.getElementById('par-seats').value = preset.defaultSeats;
  document.getElementById('par-buffer').value = preset.openingBufferPct;
  document.getElementById('par-preset-note').textContent = preset.description;

  renderParTable();
  recomputeAll();
}

function populateArchetypeSelect() {
  const select = document.getElementById('cbm-archetype-select');
  select.innerHTML = '';
  for (const spec of benchmarks.standardCartonArchetypes) {
    const opt = document.createElement('option');
    opt.value = spec.id;
    opt.textContent = `${spec.name} (${spec.pcsPerCarton}/ctn)`;
    select.appendChild(opt);
  }
}

function seedInitialCbmLines() {
  const [tumbler, wine, rocks] = benchmarks.standardCartonArchetypes;
  state.cbm.lines = [
    { ...tumbler, cartons: 140 },
    { ...wine, cartons: 180 },
    { ...rocks, cartons: 120 }
  ];
  renderCbmTable();
}

function renderParTable() {
  const tbody = document.getElementById('par-tbody');
  const result = calculateParLevel(state.par);
  lastResults.par = result;

  tbody.innerHTML = result.items
    .map(
      (item, idx) => `
      <tr data-row="${idx}">
        <td>
          <input type="text" data-field="name" value="${escapeHtml(item.name)}" aria-label="Glassware SKU name" />
        </td>
        <td class="num">
          <input type="number" data-field="multiplierPerSeat" min="0" max="20" step="0.1" value="${item.multiplierPerSeat}" aria-label="Par multiplier per seat" />
        </td>
        <td class="num">
          <input type="number" data-field="annualBreakagePct" min="0" max="100" step="1" value="${item.annualBreakagePct}" aria-label="Annual breakage percent" />
        </td>
        <td class="num">
          <input type="number" data-field="pcsPerCarton" min="1" max="500" step="1" value="${item.pcsPerCarton}" aria-label="Pieces per carton" />
        </td>
        <td class="num calc-cell">
          ${fmtInt(item.actualOpeningPieces)} pcs
          <span class="calc-sub">${item.openingCartons} ctns</span>
        </td>
        <td class="num calc-cell">
          ${fmtInt(item.annualReplacementPieces)} pcs
          <span class="calc-sub">${item.quarterlyReorderCartons} ctns/qtr</span>
        </td>
        <td class="action-col">
          <button type="button" class="icon-remove" data-remove-par="${idx}" title="Remove row" aria-label="Remove glassware line">&times;</button>
        </td>
      </tr>
    `
    )
    .join('');
}

function updateParCalculatedCells() {
  const result = calculateParLevel(state.par);
  lastResults.par = result;
  const rows = document.querySelectorAll('#par-tbody tr');
  result.items.forEach((item, idx) => {
    const tr = rows[idx];
    if (!tr) return;
    const cells = tr.querySelectorAll('.calc-cell');
    if (cells[0]) {
      cells[0].innerHTML = `${fmtInt(item.actualOpeningPieces)} pcs<span class="calc-sub">${item.openingCartons} ctns</span>`;
    }
    if (cells[1]) {
      cells[1].innerHTML = `${fmtInt(item.annualReplacementPieces)} pcs<span class="calc-sub">${item.quarterlyReorderCartons} ctns/qtr</span>`;
    }
  });
}

function renderCbmTable() {
  const tbody = document.getElementById('cbm-tbody');
  const result = calculateCartonLogistics(state.cbm);
  lastResults.cbm = result;

  tbody.innerHTML = result.lines
    .map(
      (line, idx) => `
      <tr data-row="${idx}">
        <td>
          <input type="text" data-field="name" value="${escapeHtml(line.name)}" aria-label="SKU name" />
        </td>
        <td class="num">
          <input type="number" data-field="cartons" min="0" step="1" value="${line.cartons}" aria-label="Carton count" />
        </td>
        <td class="num">
          <input type="number" data-field="pcsPerCarton" min="1" step="1" value="${line.pcsPerCarton}" aria-label="Pieces per carton" />
        </td>
        <td class="num">
          <input type="number" data-field="lengthCm" min="1" step="0.5" value="${line.lengthCm}" aria-label="Carton length in cm" />
        </td>
        <td class="num">
          <input type="number" data-field="widthCm" min="1" step="0.5" value="${line.widthCm}" aria-label="Carton width in cm" />
        </td>
        <td class="num">
          <input type="number" data-field="heightCm" min="1" step="0.5" value="${line.heightCm}" aria-label="Carton height in cm" />
        </td>
        <td class="num">
          <input type="number" data-field="grossWeightKg" min="0" step="0.1" value="${line.grossWeightKg}" aria-label="Gross weight per carton in kg" />
        </td>
        <td class="num calc-cell">
          ${line.totalCbm.toFixed(2)} CBM
          <span class="calc-sub">${fmtInt(line.totalPieces)} pcs</span>
        </td>
        <td class="action-col">
          <button type="button" class="icon-remove" data-remove-cbm="${idx}" title="Remove row" aria-label="Remove SKU line">&times;</button>
        </td>
      </tr>
    `
    )
    .join('');
}

function updateCbmCalculatedCells() {
  const result = calculateCartonLogistics(state.cbm);
  lastResults.cbm = result;
  const rows = document.querySelectorAll('#cbm-tbody tr');
  result.lines.forEach((line, idx) => {
    const tr = rows[idx];
    if (!tr) return;
    const cell = tr.querySelector('.calc-cell');
    if (cell) {
      cell.innerHTML = `${line.totalCbm.toFixed(2)} CBM<span class="calc-sub">${fmtInt(line.totalPieces)} pcs</span>`;
    }
  });
}

function renderLandedBreakdown(result) {
  const total = result.breakdown.totalLandedCostUsd;
  const segments = [
    { label: 'Merchandise FOB', value: result.breakdown.merchandiseFobUsd, color: '#145374' },
    { label: 'Ocean Freight', value: result.breakdown.oceanFreightUsd, color: '#1f7a6e' },
    {
      label: 'Import Duty & Insurance',
      value: result.breakdown.importDutyUsd + result.breakdown.insuranceUsd,
      color: '#4d606d'
    },
    {
      label: 'Port / Local & OEM Setup',
      value: result.breakdown.originAndDestChargesUsd + result.breakdown.customSetupCostUsd,
      color: '#b45309'
    }
  ];

  const bar = document.getElementById('landed-stack-bar');
  const legend = document.getElementById('landed-stack-legend');

  bar.innerHTML = segments
    .map((seg) => {
      const pct = total > 0 ? (seg.value / total) * 100 : 0;
      return `<div class="stack-seg" style="width:${pct.toFixed(2)}%;background:${seg.color}" title="${seg.label}: ${fmtUsd(seg.value)} (${pct.toFixed(1)}%)"></div>`;
    })
    .join('');

  legend.innerHTML = segments
    .map((seg) => {
      const pct = total > 0 ? ((seg.value / total) * 100).toFixed(1) : '0.0';
      return `<li><span class="swatch" style="background:${seg.color}"></span>${seg.label}: <strong>${fmtUsd(seg.value)}</strong> (${pct}%)</li>`;
    })
    .join('');
}

function renderLedger() {
  const titleEl = document.getElementById('ledger-title');
  const badgeEl = document.getElementById('ledger-badge');
  const primaryEl = document.getElementById('ledger-primary');
  const visualEl = document.getElementById('ledger-visual');
  const metricsEl = document.getElementById('ledger-metrics');

  badgeEl.classList.remove('is-warn');

  if (state.activeModule === 'par') {
    const r = lastResults.par;
    titleEl.textContent = 'Hospitality Stock Ledger';
    badgeEl.textContent = r.moqStatus.oemQualifiedOpening
      ? 'OEM MOQ Qualified'
      : 'Stock Carton Tier';

    const oemPct = Math.min(100, Math.round((r.totals.openingPieces / 5000) * 100));

    primaryEl.innerHTML = `
      <div class="kpi-box">
        <span class="kpi-label">Opening Order</span>
        <span class="kpi-value">${fmtInt(r.totals.openingPieces)}</span>
        <span class="kpi-sub">${fmtInt(r.totals.openingCartons)} full export cartons</span>
      </div>
      <div class="kpi-box">
        <span class="kpi-label">Annual Replacement</span>
        <span class="kpi-value">${fmtInt(r.totals.annualReplacementPieces)}</span>
        <span class="kpi-sub">${r.totals.weightedBreakagePct}% weighted breakage</span>
      </div>
    `;

    visualEl.innerHTML = `
      <div class="gauge-group">
        <div>
          <div class="gauge-row-head">
            <span>Custom OEM / Logo MOQ (5,000 pcs)</span>
            <strong>${oemPct}%</strong>
          </div>
          <div class="gauge-track">
            <div class="gauge-fill ${r.moqStatus.oemQualifiedOpening ? 'is-teal' : ''}" style="width:${oemPct}%"></div>
          </div>
          <p class="gauge-caption">${escapeHtml(r.moqStatus.sourcingTier)}</p>
        </div>
      </div>
    `;

    metricsEl.innerHTML = `
      <div class="metric-row"><dt>Venue Capacity</dt><dd>${fmtInt(r.seats)} seats</dd></div>
      <div class="metric-row"><dt>Quarterly Reorder</dt><dd>${fmtInt(r.totals.quarterlyReorderPieces)} pcs (${r.totals.quarterlyReorderCartons} ctns)</dd></div>
      <div class="metric-row"><dt>12-Month Total Volume</dt><dd>${fmtInt(r.totals.firstYearTotalPieces)} pcs (${r.totals.firstYearTotalCartons} ctns)</dd></div>
      <div class="metric-row"><dt>Pieces to 5,000 OEM Tier</dt><dd>${r.moqStatus.piecesToOemMoq === 0 ? 'Qualified' : `${fmtInt(r.moqStatus.piecesToOemMoq)} pcs`}</dd></div>
    `;
    return;
  }

  if (state.activeModule === 'cbm') {
    const r = lastResults.cbm;
    titleEl.textContent = `${r.container.code} Load Ledger`;
    badgeEl.textContent = r.utilization.limitingFactor;
    if (r.utilization.exceedsSingleContainer || r.utilization.limitingFactor.includes('Weigh-out')) {
      badgeEl.classList.add('is-warn');
    }

    const volWidth = Math.min(100, r.utilization.volumeUtilizationPct);
    const wtWidth = Math.min(100, r.utilization.weightUtilizationPct);
    const volWarn = r.utilization.volumeUtilizationPct > 100;
    const wtWarn = r.utilization.weightUtilizationPct > 100;

    primaryEl.innerHTML = `
      <div class="kpi-box">
        <span class="kpi-label">Total Shipment CBM</span>
        <span class="kpi-value">${r.totals.cbm.toFixed(2)}</span>
        <span class="kpi-sub">${fmtInt(r.totals.cartons)} cartons / ${fmtInt(r.totals.pieces)} pcs</span>
      </div>
      <div class="kpi-box">
        <span class="kpi-label">Total Gross Weight</span>
        <span class="kpi-value">${fmtInt(r.totals.weightKg)} kg</span>
        <span class="kpi-sub">${r.totals.cargoDensityKgPerCbm} kg/CBM density</span>
      </div>
    `;

    visualEl.innerHTML = `
      <div class="gauge-group">
        <div>
          <div class="gauge-row-head">
            <span>Volume Utilization (${r.container.usableCbm} CBM usable)</span>
            <strong>${r.utilization.volumeUtilizationPct}%</strong>
          </div>
          <div class="gauge-track">
            <div class="gauge-fill ${volWarn ? 'is-warn' : ''}" style="width:${volWidth}%"></div>
          </div>
        </div>
        <div>
          <div class="gauge-row-head">
            <span>Payload Utilization (${fmtInt(r.container.maxPayloadKg)} kg max)</span>
            <strong>${r.utilization.weightUtilizationPct}%</strong>
          </div>
          <div class="gauge-track">
            <div class="gauge-fill ${wtWarn ? 'is-warn' : 'is-teal'}" style="width:${wtWidth}%"></div>
          </div>
        </div>
        <p class="gauge-caption">Recommended: <strong>${escapeHtml(r.utilization.recommendedMode)}</strong></p>
      </div>
    `;

    metricsEl.innerHTML = `
      <div class="metric-row"><dt>Containers Needed (${r.container.code})</dt><dd>${r.utilization.containersRequired}</dd></div>
      <div class="metric-row"><dt>Remaining Usable Volume</dt><dd>${r.utilization.remainingCbmSingleContainer.toFixed(2)} CBM</dd></div>
      <div class="metric-row"><dt>Remaining Payload</dt><dd>${fmtInt(r.utilization.remainingPayloadKgSingleContainer)} kg</dd></div>
      <div class="metric-row"><dt>Estimated Pallets</dt><dd>${r.totals.estimatedPallets} (${r.palletStandard.split(' ')[0]})</dd></div>
    `;
    return;
  }

  // Landed cost ledger
  const r = lastResults.landed;
  titleEl.textContent = 'Landed Cost Ledger';
  badgeEl.textContent = r.moqEligibleForOem ? 'OEM Tier (5k+)' : 'Stock Tier';

  primaryEl.innerHTML = `
    <div class="kpi-box">
      <span class="kpi-label">Effective / Usable Pc</span>
      <span class="kpi-value">${fmtUsd(r.unitEconomics.effectiveLandedPerUsablePieceUsd, 2)}</span>
      <span class="kpi-sub">${r.unitEconomics.costMultiplierOverFob}x FOB unit price</span>
    </div>
    <div class="kpi-box">
      <span class="kpi-label">Total Landed Budget</span>
      <span class="kpi-value">${fmtUsd(r.breakdown.totalLandedCostUsd, 0)}</span>
      <span class="kpi-sub">${fmtInt(r.unitEconomics.sellablePieces)} usable pcs</span>
    </div>
  `;

  const marginDisplay =
    r.inputs.targetSellingPriceUsd > 0
      ? `
      <div class="gauge-group">
        <div>
          <div class="gauge-row-head">
            <span>Projected Gross Margin at ${fmtUsd(r.inputs.targetSellingPriceUsd)}</span>
            <strong>${r.unitEconomics.grossMarginPct}%</strong>
          </div>
          <div class="gauge-track">
            <div class="gauge-fill ${r.unitEconomics.grossMarginPct < 25 ? 'is-warn' : 'is-teal'}" style="width:${Math.max(0, Math.min(100, r.unitEconomics.grossMarginPct))}%"></div>
          </div>
          <p class="gauge-caption">Gross profit ${fmtUsd(r.unitEconomics.grossProfitPerPieceUsd)}/pc (${r.unitEconomics.markupPct}% markup)</p>
        </div>
      </div>`
      : '';

  visualEl.innerHTML = marginDisplay;

  metricsEl.innerHTML = `
    <div class="metric-row"><dt>Merchandise FOB</dt><dd>${fmtUsd(r.breakdown.merchandiseFobUsd)}</dd></div>
    <div class="metric-row"><dt>Ocean Freight (${r.unitEconomics.freightSharePct}%)</dt><dd>${fmtUsd(r.breakdown.oceanFreightUsd)}</dd></div>
    <div class="metric-row"><dt>CIF Duty + Insurance</dt><dd>${fmtUsd(r.breakdown.importDutyUsd + r.breakdown.insuranceUsd)}</dd></div>
    <div class="metric-row"><dt>Port, Local &amp; OEM Setup</dt><dd>${fmtUsd(r.breakdown.originAndDestChargesUsd + r.breakdown.customSetupCostUsd)}</dd></div>
    <div class="metric-row"><dt>Transit Breakage Buffer</dt><dd>${fmtInt(r.unitEconomics.breakageAllowancePieces)} pcs (${r.inputs.transitBreakageReservePct}%)</dd></div>
  `;
}

function recomputeAll() {
  lastResults.par = calculateParLevel(state.par);
  lastResults.cbm = calculateCartonLogistics(state.cbm);
  lastResults.landed = calculateLandedCost(state.landed);
  renderLandedBreakdown(lastResults.landed);
  renderLedger();
}

function switchModule(moduleId) {
  state.activeModule = moduleId;
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    const active = btn.dataset.module === moduleId;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-selected', String(active));
  });
  document.querySelectorAll('.module-panel').forEach((panel) => {
    const active = panel.id === `panel-${moduleId}`;
    panel.classList.toggle('is-active', active);
    panel.hidden = !active;
  });
  renderLedger();
}

function syncLandedInputsToDom() {
  document.getElementById('landed-pieces').value = state.landed.orderPieces;
  document.getElementById('landed-fob').value = state.landed.fobUnitPriceUsd;
  document.getElementById('landed-cbm').value = state.landed.totalCbm;
  document.getElementById('landed-freight-mode').value = state.landed.freightMode;
  document.getElementById('landed-freight-rate').value = state.landed.freightRateUsd;
  document.getElementById('landed-local').value = state.landed.originAndDestChargesUsd;
  document.getElementById('landed-duty').value = state.landed.importDutyPct;
  document.getElementById('landed-insurance').value = state.landed.insurancePct;
  document.getElementById('landed-setup').value = state.landed.customSetupCostUsd;
  document.getElementById('landed-breakage').value = state.landed.transitBreakageReservePct;
  document.getElementById('landed-sell').value = state.landed.targetSellingPriceUsd;
  document.getElementById('landed-freight-label').textContent =
    state.landed.freightMode === 'fcl'
      ? 'Flat container freight (USD)'
      : 'Ocean freight rate (USD / CBM)';
}

function exportActiveCsv() {
  let rows = [];
  let filename = 'glassware-works-estimate.csv';

  if (state.activeModule === 'par') {
    filename = 'glassware-works-par-level.csv';
    rows = [
      ['SKU', 'ParPerSeat', 'AnnualBreakagePct', 'PcsPerCarton', 'OpeningCartons', 'OpeningPieces', 'AnnualReplacementPieces', 'QuarterlyReorderCartons'],
      ...lastResults.par.items.map((i) => [
        i.name,
        i.multiplierPerSeat,
        i.annualBreakagePct,
        i.pcsPerCarton,
        i.openingCartons,
        i.actualOpeningPieces,
        i.annualReplacementPieces,
        i.quarterlyReorderCartons
      ])
    ];
  } else if (state.activeModule === 'cbm') {
    filename = 'glassware-works-carton-cbm.csv';
    rows = [
      ['SKU', 'Cartons', 'PcsPerCarton', 'TotalPieces', 'LengthCm', 'WidthCm', 'HeightCm', 'CartonCBM', 'TotalCBM', 'GrossWeightKgPerCtn', 'TotalWeightKg'],
      ...lastResults.cbm.lines.map((l) => [
        l.name,
        l.cartons,
        l.pcsPerCarton,
        l.totalPieces,
        l.lengthCm,
        l.widthCm,
        l.heightCm,
        l.cartonCbm,
        l.totalCbm,
        l.grossWeightKg,
        l.totalWeightKg
      ])
    ];
  } else {
    filename = 'glassware-works-landed-cost.csv';
    const b = lastResults.landed.breakdown;
    const u = lastResults.landed.unitEconomics;
    rows = [
      ['Metric', 'Value'],
      ['OrderPieces', lastResults.landed.inputs.orderPieces],
      ['UsablePiecesAfterBreakageReserve', u.sellablePieces],
      ['MerchandiseFOB_USD', b.merchandiseFobUsd],
      ['OceanFreight_USD', b.oceanFreightUsd],
      ['MarineInsurance_USD', b.insuranceUsd],
      ['ImportDuty_USD', b.importDutyUsd],
      ['PortLocalCharges_USD', b.originAndDestChargesUsd],
      ['OEMSetupCost_USD', b.customSetupCostUsd],
      ['TotalLandedCost_USD', b.totalLandedCostUsd],
      ['EffectiveLandedPerUsablePiece_USD', u.effectiveLandedPerUsablePieceUsd],
      ['GrossMarginPct', u.grossMarginPct]
    ];
  }

  const csvContent = rows
    .map((r) => r.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(','))
    .join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function bindEvents() {
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchModule(btn.dataset.module));
  });

  // Par level top controls
  document.getElementById('par-venue-select').addEventListener('change', (e) => {
    applyVenuePreset(e.target.value);
  });

  document.getElementById('par-seats').addEventListener('input', (e) => {
    state.par.seats = Number(e.target.value);
    updateParCalculatedCells();
    renderLedger();
  });

  document.getElementById('par-buffer').addEventListener('input', (e) => {
    state.par.openingBufferPct = Number(e.target.value);
    updateParCalculatedCells();
    renderLedger();
  });

  document.getElementById('par-tbody').addEventListener('input', (e) => {
    const tr = e.target.closest('tr');
    if (!tr) return;
    const idx = Number(tr.dataset.row);
    const field = e.target.dataset.field;
    if (!field || !state.par.items[idx]) return;
    state.par.items[idx][field] =
      field === 'name' ? e.target.value : Number(e.target.value);
    updateParCalculatedCells();
    renderLedger();
  });

  document.getElementById('par-tbody').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-remove-par]');
    if (!btn) return;
    const idx = Number(btn.dataset.removePar);
    state.par.items.splice(idx, 1);
    renderParTable();
    recomputeAll();
  });

  document.getElementById('par-add-row').addEventListener('click', () => {
    state.par.items.push({
      name: 'Custom Glassware SKU',
      multiplierPerSeat: 1.5,
      annualBreakagePct: 25,
      pcsPerCarton: 36,
      lengthCm: 45,
      widthCm: 35,
      heightCm: 28,
      grossWeightKg: 14.0
    });
    renderParTable();
    recomputeAll();
  });

  document.getElementById('par-send-cbm').addEventListener('click', () => {
    state.cbm.lines = lastResults.par.items.map((item) => ({
      name: item.name,
      cartons: item.openingCartons,
      pcsPerCarton: item.pcsPerCarton,
      lengthCm: item.lengthCm,
      widthCm: item.widthCm,
      heightCm: item.heightCm,
      grossWeightKg: item.grossWeightKg
    }));
    renderCbmTable();
    recomputeAll();
    switchModule('cbm');
  });

  // CBM controls
  document.getElementById('cbm-container').addEventListener('change', (e) => {
    state.cbm.containerType = e.target.value;
    recomputeAll();
  });

  document.getElementById('cbm-pallet').addEventListener('change', (e) => {
    state.cbm.palletStandard = e.target.value;
    recomputeAll();
  });

  document.getElementById('cbm-add-archetype').addEventListener('click', () => {
    const selectedId = document.getElementById('cbm-archetype-select').value;
    const spec = benchmarks.standardCartonArchetypes.find((s) => s.id === selectedId);
    if (!spec) return;
    state.cbm.lines.push({ ...spec, cartons: 60 });
    renderCbmTable();
    recomputeAll();
  });

  document.getElementById('cbm-add-blank').addEventListener('click', () => {
    state.cbm.lines.push({
      name: 'Custom Export Carton',
      cartons: 50,
      pcsPerCarton: 24,
      lengthCm: 46,
      widthCm: 35,
      heightCm: 26,
      grossWeightKg: 11.5
    });
    renderCbmTable();
    recomputeAll();
  });

  document.getElementById('cbm-tbody').addEventListener('input', (e) => {
    const tr = e.target.closest('tr');
    if (!tr) return;
    const idx = Number(tr.dataset.row);
    const field = e.target.dataset.field;
    if (!field || !state.cbm.lines[idx]) return;
    state.cbm.lines[idx][field] =
      field === 'name' ? e.target.value : Number(e.target.value);
    updateCbmCalculatedCells();
    renderLedger();
  });

  document.getElementById('cbm-tbody').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-remove-cbm]');
    if (!btn) return;
    const idx = Number(btn.dataset.removeCbm);
    state.cbm.lines.splice(idx, 1);
    renderCbmTable();
    recomputeAll();
  });

  document.getElementById('cbm-send-landed').addEventListener('click', () => {
    state.landed.orderPieces = lastResults.cbm.totals.pieces;
    state.landed.totalCbm = Number(lastResults.cbm.totals.cbm.toFixed(2));
    if (lastResults.cbm.totals.cbm >= 15) {
      state.landed.freightMode = 'fcl';
      state.landed.freightRateUsd = lastResults.cbm.totals.cbm <= 28 ? 2200 : 3200;
    } else {
      state.landed.freightMode = 'lcl';
      state.landed.freightRateUsd = 115;
    }
    syncLandedInputsToDom();
    recomputeAll();
    switchModule('landed');
  });

  // Landed cost inputs
  const landedBindings = [
    ['landed-pieces', 'orderPieces'],
    ['landed-fob', 'fobUnitPriceUsd'],
    ['landed-cbm', 'totalCbm'],
    ['landed-freight-rate', 'freightRateUsd'],
    ['landed-local', 'originAndDestChargesUsd'],
    ['landed-duty', 'importDutyPct'],
    ['landed-insurance', 'insurancePct'],
    ['landed-setup', 'customSetupCostUsd'],
    ['landed-breakage', 'transitBreakageReservePct'],
    ['landed-sell', 'targetSellingPriceUsd']
  ];

  landedBindings.forEach(([elId, key]) => {
    document.getElementById(elId).addEventListener('input', (e) => {
      state.landed[key] = Number(e.target.value);
      recomputeAll();
    });
  });

  document.getElementById('landed-freight-mode').addEventListener('change', (e) => {
    state.landed.freightMode = e.target.value;
    if (state.landed.freightMode === 'fcl' && state.landed.freightRateUsd < 500) {
      state.landed.freightRateUsd = 2800;
    } else if (state.landed.freightMode === 'lcl' && state.landed.freightRateUsd > 500) {
      state.landed.freightRateUsd = 115;
    }
    syncLandedInputsToDom();
    recomputeAll();
  });

  document.getElementById('rfq-destination').addEventListener('input', (e) => {
    state.destinationPort = e.target.value.trim();
  });

  // Universal ledger actions
  document.getElementById('btn-copy-rfq').addEventListener('click', async () => {
    const brief = formatRfqBrief({
      parResult: lastResults.par,
      logisticsResult: lastResults.cbm,
      landedResult: lastResults.landed,
      destinationPort: state.destinationPort
    });
    const feedback = document.getElementById('copy-feedback');
    try {
      await navigator.clipboard.writeText(brief);
      feedback.textContent = 'RFQ specification brief copied to clipboard.';
    } catch {
      feedback.textContent = 'Clipboard unavailable; brief printed to browser console.';
      console.info(brief);
    }
    setTimeout(() => {
      feedback.textContent = '';
    }, 3500);
  });

  document.getElementById('btn-export-csv').addEventListener('click', exportActiveCsv);
}

async function init() {
  benchmarks = await loadBenchmarks();
  populateVenuePresets();
  populateArchetypeSelect();
  seedInitialCbmLines();
  syncLandedInputsToDom();
  bindEvents();
  recomputeAll();
}

init().catch((err) => {
  console.error('Calculator initialization failed:', err);
});
