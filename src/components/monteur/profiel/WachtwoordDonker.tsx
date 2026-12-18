import { useWachtwoordWijzigen } from "@/components/profiel/WachtwoordWijzigen";
import { Invoer, Veld } from "@/components/monteur/MonteurUI";

/** Wachtwoord wijzigen in de monteursstijl; dezelfde regels als het bestaande formulier. */
export function WachtwoordDonker({ onKlaar }: { onKlaar?: () => void }) {
  const w = useWachtwoordWijzigen(onKlaar);
  return (
    <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); w.handleChange(); }}>
      <Veld id="ww-nieuw" label="Nieuw wachtwoord" hint="Minimaal 8 tekens.">
        <Invoer id="ww-nieuw" type="password" autoComplete="new-password" value={w.newPw} onChange={(e) => w.setNewPw(e.target.value)} />
      </Veld>
      <Veld id="ww-herhaal" label="Herhaal nieuw wachtwoord">
        <Invoer id="ww-herhaal" type="password" autoComplete="new-password" value={w.confirmPw} onChange={(e) => w.setConfirmPw(e.target.value)} />
      </Veld>
      <button type="submit" disabled={w.saving || !w.newPw || !w.confirmPw} className="md-btn-primair w-full">{w.saving ? "Bezig..." : "Wachtwoord wijzigen"}</button>
    </form>
  );
}
