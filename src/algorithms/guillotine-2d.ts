/** Dimensions in one integer unit, e.g. tenths of a millimetre. */
export interface SheetSize {
  width: number;
  height: number;
}

export interface GuillotineOptions {
  /** Material removed by each cut, in the same unit as the parts. Defaults to zero. */
  kerf?: number;
  /** Permit a quarter-turn of each part. Defaults to false. */
  allowRotation?: boolean;
}

/** Top-left coordinates and final dimensions, indexed into the original parts list. */
export interface GuillotinePlacement extends SheetSize {
  partIndex: number;
  x: number;
  y: number;
  rotated: boolean;
}

export interface GuillotineSheet {
  placements: GuillotinePlacement[];
  usedArea: number;
  wasteArea: number;
}

export interface GuillotinePlan {
  sheets: GuillotineSheet[];
  totalArea: number;
  usedArea: number;
  wasteArea: number;
  wastePercent: number;
}

interface Space extends SheetSize {
  sheet: GuillotineSheet;
  x: number;
  y: number;
}

function validateSize(size: SheetSize, label: string): void {
  if (!Number.isSafeInteger(size.width) || size.width <= 0 ||
      !Number.isSafeInteger(size.height) || size.height <= 0) {
    throw new Error(`${label} dimensions must be positive safe integers`);
  }
}

function bestFit(spaces: Space[], part: SheetSize, allowRotation: boolean) {
  let best: { index: number; width: number; height: number; rotated: boolean } | undefined;
  const orientations = allowRotation && part.width !== part.height ? [false, true] : [false];
  let shortest = Infinity;
  let longest = Infinity;
  for (const [index, space] of spaces.entries()) {
    for (const rotated of orientations) {
      const width = rotated ? part.height : part.width;
      const height = rotated ? part.width : part.height;
      const dx = space.width - width;
      const dy = space.height - height;
      if (dx < 0 || dy < 0) continue;
      const short = Math.min(dx, dy);
      const long = Math.max(dx, dy);
      if (short < shortest || (short === shortest && long < longest)) {
        best = { index, width, height, rotated };
        shortest = short;
        longest = long;
      }
    }
  }
  return best;
}

/**
 * Pack one rectangle per part, largest area first, using best short side fit.
 * Ties prefer less long-side slack, then the first space and unrotated orientation.
 * Open a sheet only when no existing space fits. This heuristic need not be optimal.
 * Waste includes kerf and unused stock. No cut allowance is needed at a sheet edge.
 */
export function packGuillotine2D(
  stock: SheetSize,
  parts: readonly SheetSize[],
  { kerf = 0, allowRotation = false }: GuillotineOptions = {},
): GuillotinePlan {
  validateSize(stock, "Sheet");
  if (!Number.isSafeInteger(kerf) || kerf < 0) {
    throw new Error("Kerf must be a non-negative safe integer");
  }
  if (typeof allowRotation !== "boolean") throw new Error("allowRotation must be a boolean");
  const area = stock.width * stock.height;
  if (!Number.isSafeInteger(area)) throw new Error("Sheet area exceeds safe integer range");
  const order = parts.map((part, partIndex) => {
    validateSize(part, `Part ${partIndex}`);
    return { part, partIndex, area: part.width * part.height };
  }).sort((a, b) => b.area - a.area);

  const sheets: GuillotineSheet[] = [];
  const spaces: Space[] = [];
  let usedArea = 0;
  for (const { part, partIndex, area: partArea } of order) {
    let fit = bestFit(spaces, part, allowRotation);
    if (!fit) {
      const sheet: GuillotineSheet = { placements: [], usedArea: 0, wasteArea: area };
      sheets.push(sheet);
      if (!Number.isSafeInteger(sheets.length * area)) {
        throw new Error("Total area exceeds safe integer range");
      }
      const fresh = { sheet, x: 0, y: 0, width: stock.width, height: stock.height };
      fit = bestFit([fresh], part, allowRotation);
      if (!fit) throw new Error(`Part ${partIndex} does not fit on a sheet`);
      fit.index = spaces.length;
      spaces.push(fresh);
    }

    const { index, width, height, rotated } = fit;
    const [{ sheet, x, y, width: w, height: h }] = spaces.splice(index, 1);
    sheet.placements.push({ partIndex, x, y, width, height, rotated });
    sheet.usedArea += partArea;
    sheet.wasteArea -= partArea;
    usedArea += partArea;

    // Split along the shorter leftover axis. Only one offcut spans the full space.
    const right = w - width - kerf;
    const below = h - height - kerf;
    const horizontal = right <= below;
    if (right > 0) {
      spaces.push({ sheet, x: x + width + kerf, y, width: right, height: horizontal ? height : h });
    }
    if (below > 0) {
      spaces.push({ sheet, x, y: y + height + kerf, width: horizontal ? w : width, height: below });
    }
  }
  const totalArea = sheets.length * area;
  const wasteArea = totalArea - usedArea;
  const wastePercent = totalArea ? (wasteArea / totalArea) * 100 : 0;
  return { sheets, totalArea, usedArea, wasteArea, wastePercent };
}
