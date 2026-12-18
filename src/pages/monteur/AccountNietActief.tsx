import { Link } from "react-router-dom";
import { Hourglass } from "lucide-react";
import { MonteurShell } from "@/components/monteur/MonteurShell";
import { LegeToestand } from "@/components/monteur/MonteurUI";

/** Onboarding-accounts zien planning en uren pas nadat een manager het account heeft geverifieerd. */
export default function AccountNietActief({ titel }: { titel: string }) {
  return (
    <MonteurShell titel={titel}>
      <div className="pt-4">
        <LegeToestand icon={Hourglass} titel="Account nog niet actief"
          tekst="Je ziet je planning en uren zodra een manager je account heeft goedgekeurd."
          actie={<Link to="/onboarding-welkom" className="md-btn-primair w-full">Profiel afronden</Link>} />
      </div>
    </MonteurShell>
  );
}
