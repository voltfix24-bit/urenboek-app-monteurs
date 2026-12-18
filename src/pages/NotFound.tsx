import { Link, useLocation } from "react-router-dom";
import { useEffect } from "react";
import { SearchX } from "lucide-react";
import { MonteurKaal } from "@/components/monteur/MonteurShell";
import { LegeToestand } from "@/components/monteur/MonteurUI";
import { useAuth } from "@/hooks/useAuth";
import { isMonteurStijl } from "@/lib/monteurStijl";

const NotFound = () => {
  const location = useLocation();
  const { session, isManager, isUitvoerder } = useAuth();

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
  }, [location.pathname]);

  // Kantoor (manager/uitvoerder) houdt het lichte scherm; alle anderen en niet-ingelogde bezoekers zien de monteursstijl.
  if (session && !isMonteurStijl({ isManager, isUitvoerder })) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-muted">
        <div className="text-center">
          <h1 className="mb-4 text-4xl font-bold">404</h1>
          <p className="mb-4 text-xl text-muted-foreground">Deze pagina bestaat niet</p>
          <Link to="/" className="text-primary underline hover:text-primary/90">Terug naar het begin</Link>
        </div>
      </div>
    );
  }

  return (
    <MonteurKaal midden>
      <LegeToestand icon={SearchX} titel="Deze pagina bestaat niet" tekst="De link klopt niet of de pagina is verplaatst."
        actie={<Link to="/" className="md-btn-primair w-full">Terug naar het begin</Link>} />
    </MonteurKaal>
  );
};

export default NotFound;
