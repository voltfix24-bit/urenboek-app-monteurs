// Wat kantoor bij een stukwerkklus moet nakijken. Zuiver: leest alleen, telt niets en verandert niets.
import type { KantoorKlus } from "@/hooks/useStukwerk";
import { mofcodeSignalen, type MofcodeSignaal, type StukwerkPlan } from "./notitie";
import { blokStatus, effectiefPlan, type BlokStatus } from "./regels";

export interface KlusControle {
  plan: StukwerkPlan | null; blok: BlokStatus | null;
  /** Dag van een blok dat op de laatste dag telt: hier staat geen controle. */
  wachtBlok: boolean;
  /** Kantoor moet het geplande aantal controleren en aanvullen; één keer per blok, op de laatste dag. */
  controleren: boolean;
  /** Mofcodes die niet aansluiten op het geplande aantal: alleen een signaal. */
  mofcodes: MofcodeSignaal[];
}

/** Wat kantoor bij deze klus moet nakijken. */
export function klusControle(klus: KantoorKlus, alle: KantoorKlus[]): KlusControle {
  const plan = klus.rij ? effectiefPlan(klus.rij) : null;
  const blok = klus.rij ? blokStatus(klus.rij, alle.filter((k) => k.rij && k.medewerker_id === klus.medewerker_id).map((k) => k.rij!)) : null;
  const wachtBlok = !!blok && !blok.isLaatsteDag && !klus.melding;
  return { plan, blok, wachtBlok, controleren: !!plan?.controleren && !wachtBlok, mofcodes: plan && !wachtBlok ? mofcodeSignalen(plan) : [] };
}
