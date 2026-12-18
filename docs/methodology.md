# Commercial Glassware Procurement Methodology & Engineering Notes

**Published by [Glassware Works](https://glasswareworks.com/)**

This document specifies the mathematical formulas, export packaging engineering assumptions, and international trade conventions behind the Glassware Works Commercial Procurement Calculator (`src/calculator.js`).

---

## 1. Hospitality Par Level & Breakage Replacement Model

### Why Full-Carton Rounding Matters
Commercial glassware leaves the factory in **5-ply thickened corrugated export cartons** with individual cardboard cell dividers or egg-crate inserts. Breaking master cartons for partial-case shipments increases inner-pack vibration and handling breakage during transit. Accordingly, this calculator rounds opening stock and quarterly replacement schedules up to full export cartons—aligning directly with Glassware Works' stock MOQ of **1 full carton per SKU**.

### Variables & Equations
- $S$: Venue seats / covers
- $M_i$: Par multiplier per seat for glass category $i$
- $B$: Opening back-of-house buffer percentage (typically 15%–20%)
- $C_i$: Pieces per export carton for SKU $i$
- $R_i$: Expected annual breakage rate percentage for SKU $i$

$$\text{OpeningCartons}_i = \left\lceil \frac{\lceil S \times M_i \times (1 + B/100) \rceil}{C_i} \right\rceil$$

$$\text{ActualOpeningPieces}_i = \text{OpeningCartons}_i \times C_i$$

$$\text{AnnualReplacementPieces}_i = \left\lceil \text{ActualOpeningPieces}_i \times \frac{R_i}{100} \right\rceil$$

$$\text{QuarterlyReorderCartons}_i = \left\lceil \frac{\lceil \text{AnnualReplacementPieces}_i / 4 \rceil}{C_i} \right\rceil$$

### OEM / ODM MOQ Evaluation
Custom branding programs (kiln-fired logo decals, screen printing, laser engraving, spray-color finishes, frosting, gold rims, custom molds, and bespoke gift boxes) at [Glassware Works Customization Services](https://glasswareworks.com/pages/customization-services) start at **5,000 pieces across mixed styles**. The engine evaluates both opening-order totals and 12-month combined totals against this 5,000-piece threshold.

---

## 2. Export Carton CBM, Palletization & Container Loading

### Single-Carton Volume
$$\text{CartonCBM}_i = \frac{L_i \times W_i \times H_i}{1{,}000{,}000}$$

where $L_i, W_i, H_i$ are outer export carton dimensions in centimeters.

### Practical Usable Volume vs. Theoretical Internal Volume
ISO container specifications list geometric internal volume (33.2 CBM for 20GP, 67.7 CBM for 40GP, 76.3 CBM for 40HQ), but real-world floor-loaded export cartons lose 10%–16% to doorway clearance, stack height mismatch, and dunnage. This calculator therefore defaults to conservative **practical usable volumes**:
- **20GP:** 28.0 CBM usable / 21,500 kg practical road-safe payload
- **40GP:** 58.0 CBM usable / 26,500 kg practical payload
- **40HQ:** 68.0 CBM usable / 26,500 kg practical payload

### Cube-Out vs. Weigh-Out Detection
$$\text{VolumeUtil\%} = \frac{\sum \text{LineCBM}_i}{\text{UsableCBM}} \times 100, \qquad \text{WeightUtil\%} = \frac{\sum \text{LineWeightKg}_i}{\text{MaxPayloadKg}} \times 100$$

- If $\text{WeightUtil\%} > \text{VolumeUtil\%} + 5$, the shipment is **Weight-limited (Weigh-out)**. Importers shipping heavy-base rocks glasses or thick tumblers should pair them with lighter stemmed wine glasses or storage jars in the same mixed container to optimize freight cost per piece.
- If $\text{VolumeUtil\%} > \text{WeightUtil\%} + 5$, the shipment is **Volume-limited (Cube-out)**. Upgrading from 40GP (58 CBM) to 40HQ (68 CBM) adds +17% usable volume for minimal incremental ocean freight.

### Pallet Estimation
For LCL shipments or warehouse receiving on pallets, the calculator tests both 2D carton orientations on **EUR/EPAL (120 × 80 cm)** or **US/GMA (120 × 100 cm)** bases up to a conservative 180 cm maximum glass stack height.

---

## 3. Wholesale Landed Cost & Transit Breakage Reserve

### CIF Valuation Basis
Most customs authorities outside the United States (e.g., EU, UK, Australia, ASEAN) assess ad valorem import duties on **CIF value** (Cost + Ocean Freight + Marine Insurance), while the US assesses duty primarily on **FOB customs value**. To remain conservative for global buyers, this model defaults to CIF duty calculation:

$$\text{CFR} = (\text{Pieces} \times \text{FOB\_Unit}) + \text{OceanFreight}$$
$$\text{Insurance} = \text{CFR} \times \frac{\text{Insurance\%}}{100}$$
$$\text{CIF} = \text{CFR} + \text{Insurance}$$
$$\text{Duty} = \text{CIF} \times \frac{\text{Duty\%}}{100}$$
$$\text{TotalLanded} = \text{CIF} + \text{Duty} + \text{LocalPortCharges} + \text{OEMSetupCost}$$

### Effective Cost Per Usable Piece
International glassware budgets should include a 1.0%–2.0% transit/handling breakage reserve so wholesale or retail margin targets hold even if minor breakage occurs during port transshipment:

$$\text{UsablePieces} = \left\lfloor \text{Pieces} \times \left(1 - \frac{\text{TransitBreakage\%}}{100}\right) \right\rfloor$$

$$\text{EffectiveLandedPerUsablePiece} = \frac{\text{TotalLanded}}{\text{UsablePieces}}$$

---

## 4. Sourcing & Verification Links

For verified carton packing lists, factory-direct FOB/CIF quotes, and compliance test reports (Sedex SMETA, amfori BSCI, food-contact lab testing):

- Main Platform: https://glasswareworks.com/
- Quote & Sample Desk: https://glasswareworks.com/pages/contact
- Customization Specifications: https://glasswareworks.com/pages/customization-services
