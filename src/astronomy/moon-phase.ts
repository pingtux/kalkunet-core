export type MoonPhaseName =
  | "New Moon"
  | "Waxing Crescent"
  | "First Quarter"
  | "Waxing Gibbous"
  | "Full Moon"
  | "Waning Gibbous"
  | "Last Quarter"
  | "Waning Crescent";

export interface MoonPhaseInfo {
  dateIso: string;
  ageDays: number;
  cycleFraction: number;
  illuminationPercent: number;
  phaseName: MoonPhaseName;
}

const SYNODIC_MONTH = 29.53058867;
// Known astronomical New Moon epoch: 2000-01-06T18:14:00Z (J2000 reference)
const KNOWN_NEW_MOON_MS = Date.UTC(2000, 0, 6, 18, 14, 0);

/**
 * Compute lunar age, illumination percentage, and phase name for any UTC Date.
 */
export function calculateMoonPhase(date: Date = new Date()): MoonPhaseInfo {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    throw new Error("Invalid Date provided to calculateMoonPhase.");
  }

  const daysSinceEpoch = (date.getTime() - KNOWN_NEW_MOON_MS) / 86_400_000;
  const rawAge = daysSinceEpoch % SYNODIC_MONTH;
  const ageDays = rawAge < 0 ? rawAge + SYNODIC_MONTH : rawAge;
  const cycleFraction = ageDays / SYNODIC_MONTH;
  const illuminationPercent = Math.round(((1 - Math.cos(2 * Math.PI * cycleFraction)) / 2) * 1000) / 10;

  let phaseName: MoonPhaseName;
  if (cycleFraction < 0.03 || cycleFraction >= 0.97) phaseName = "New Moon";
  else if (cycleFraction < 0.22) phaseName = "Waxing Crescent";
  else if (cycleFraction < 0.28) phaseName = "First Quarter";
  else if (cycleFraction < 0.47) phaseName = "Waxing Gibbous";
  else if (cycleFraction < 0.53) phaseName = "Full Moon";
  else if (cycleFraction < 0.72) phaseName = "Waning Gibbous";
  else if (cycleFraction < 0.78) phaseName = "Last Quarter";
  else phaseName = "Waning Crescent";

  return {
    dateIso: date.toISOString(),
    ageDays: Math.round(ageDays * 100) / 100,
    cycleFraction: Math.round(cycleFraction * 10000) / 10000,
    illuminationPercent,
    phaseName,
  };
}
