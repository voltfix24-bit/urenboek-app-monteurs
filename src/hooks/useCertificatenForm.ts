import { foutTekst } from "@/lib/foutmelding";
import { useState, useEffect, useRef } from "react";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { CERT_CONFIG } from "@/lib/certificaten";

export interface CertState {
  checked: boolean;
  niveaus: string[];
  vervaldatum: string;
  gebieden: string[];
  existingFileUrl: string | null;
}

export const MAX_FILE_SIZE = 10 * 1024 * 1024;
export const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic", "application/pdf"];
export const IS_TOUCH = typeof navigator !== "undefined" && navigator.maxTouchPoints > 0;

/**
 * Certificaten invullen, valideren, bewijs uploaden en opslaan.
 * Gedeeld door het bestaande formulier en het donkere monteursformulier, zodat de regels één keer bestaan.
 */
export function useCertificatenForm(medewerker_id: string, onSaved: () => void, initialType?: string) {
  const [state, setState] = useState<Record<string, CertState>>({});
  const [uploads, setUploads] = useState<Record<string, File | null>>({});
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [showPoortInfo, setShowPoortInfo] = useState(false);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState<Record<string, boolean>>({});
  const fileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const cameraInputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const initialTypeRef = useRef<string | undefined>(initialType);

  useEffect(() => {
    loadExisting();
  }, [medewerker_id]);

  const loadExisting = async () => {
    const { data } = await supabase.from("certificaten").select("*").eq("medewerker_id", medewerker_id);
    const initial: Record<string, CertState> = {};
    for (const cfg of CERT_CONFIG) {
      initial[cfg.type] = { checked: false, niveaus: [], vervaldatum: "", gebieden: [], existingFileUrl: null };
    }
    if (data) {
      for (const cert of data) {
        const t = cert.type as string;
        if (!initial[t]) continue;
        initial[t].checked = true;
        if (cert.subtype && !initial[t].niveaus.includes(cert.subtype)) {
          initial[t].niveaus.push(cert.subtype);
        }
        if (cert.vervaldatum) initial[t].vervaldatum = cert.vervaldatum;
        if (cert.ggi_gebieden) {
          for (const g of cert.ggi_gebieden as string[]) {
            if (!initial[t].gebieden.includes(g)) initial[t].gebieden.push(g);
          }
        }
        if (cert.bestand_url && !initial[t].existingFileUrl) {
          initial[t].existingFileUrl = cert.bestand_url;
        }
      }
    }
    // Pre-select the requested type (e.g., from clicking a missing card)
    const t = initialTypeRef.current;
    if (t && initial[t] && !initial[t].checked) {
      initial[t].checked = true;
    }
    setState(initial);
    setLoading(false);
    if (t) {
      // Scroll the matching card into view after render
      setTimeout(() => {
        document.getElementById(`cert-card-${t}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 100);
    }
  };

  const toggle = (type: string) => {
    setState(s => ({
      ...s,
      [type]: { ...s[type], checked: !s[type]?.checked }
    }));
    setErrors(e => { const n = { ...e }; delete n[type]; return n; });
  };

  const setNiveau = (type: string, niveau: string) => {
    setState(s => {
      const cur = s[type]?.niveaus || [];
      return { ...s, [type]: { ...s[type], niveaus: cur.includes(niveau) ? cur.filter(n => n !== niveau) : [...cur, niveau] } };
    });
    setErrors(e => { const n = { ...e }; delete n[type]; return n; });
  };

  const setDatum = (type: string, datum: string) => {
    setState(s => ({ ...s, [type]: { ...s[type], vervaldatum: datum } }));
    setErrors(e => { const n = { ...e }; delete n[type]; return n; });
  };

  const setGebied = (type: string, code: string) => {
    setState(s => {
      const cur = s[type]?.gebieden || [];
      return { ...s, [type]: { ...s[type], gebieden: cur.includes(code) ? cur.filter(g => g !== code) : [...cur, code] } };
    });
    setErrors(e => { const n = { ...e }; delete n[type]; return n; });
  };

  const handleFileSelect = (type: string, file: File | null) => {
    if (!file) return;
    if (file.size > MAX_FILE_SIZE) {
      toast.error("Het bestand is te groot. Kies een bestand van maximaal 10 MB.");
      return;
    }
    if (!ALLOWED_TYPES.includes(file.type)) {
      toast.error("Kies een foto (JPG, PNG, HEIC) of een PDF.");
      return;
    }
    setUploads(u => ({ ...u, [type]: file }));
  };

  const removeUpload = (type: string) => {
    setUploads(u => ({ ...u, [type]: null }));
  };

  const openSignedUrl = async (path: string) => {
    const { data } = await supabase.storage.from("certificaten").createSignedUrl(path, 3600);
    if (data?.signedUrl) window.open(data.signedUrl, "_blank");
  };

  const validate = (): boolean => {
    const errs: Record<string, string> = {};
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const maxFuture = new Date(); maxFuture.setFullYear(maxFuture.getFullYear() + 20);

    // Per-veld certificaat schema
    const certSchema = z.object({
      niveaus: z.array(z.string()),
      vervaldatum: z.string(),
      gebieden: z.array(z.string()),
    });

    for (const cfg of CERT_CONFIG) {
      const s = state[cfg.type];
      if (!s?.checked) continue;

      // Basis schema parse (vangt onverwachte types af)
      const parsed = certSchema.safeParse({
        niveaus: s.niveaus,
        vervaldatum: s.vervaldatum,
        gebieden: s.gebieden,
      });
      if (!parsed.success) {
        errs[cfg.type] = "Ongeldige invoer";
        continue;
      }

      if (cfg.heeftNiveau && s.niveaus.length === 0) {
        errs[cfg.type] = "Kies minimaal één niveau.";
        continue;
      }
      if (cfg.heeftGebieden && s.gebieden.length === 0) {
        errs[cfg.type] = "Kies minimaal één gebied.";
        continue;
      }
      if (cfg.heeftVervaldatum) {
        if (!s.vervaldatum) {
          errs[cfg.type] = "Vul in tot wanneer het certificaat geldig is.";
          continue;
        }
        // Datum-formaat & range
        const datePattern = /^\d{4}-\d{2}-\d{2}$/;
        if (!datePattern.test(s.vervaldatum)) {
          errs[cfg.type] = "Vul een geldige datum in.";
          continue;
        }
        const d = new Date(s.vervaldatum);
        if (Number.isNaN(d.getTime())) {
          errs[cfg.type] = "Vul een geldige datum in.";
          continue;
        }
        if (d < today) {
          errs[cfg.type] = "De vervaldatum ligt in het verleden.";
          continue;
        }
        if (d > maxFuture) {
          errs[cfg.type] = "De vervaldatum ligt te ver in de toekomst. Controleer het jaartal.";
          continue;
        }
      }
    }

    setErrors(errs);

    if (Object.keys(errs).length > 0) {
      const aantal = Object.keys(errs).length;
      toast.error(
        aantal === 1
          ? "Vul eerst de ontbrekende velden in."
          : `Bij ${aantal} certificaten ontbreekt nog iets of klopt een veld niet.`
      );
      // Scroll eerste fout in beeld
      const firstErrorType = Object.keys(errs)[0];
      setTimeout(() => {
        document.getElementById(`cert-card-${firstErrorType}`)?.scrollIntoView({
          behavior: "smooth",
          block: "center",
        });
      }, 50);
      return false;
    }
    return true;
  };

  const uploadFile = async (type: string, file: File): Promise<string | null> => {
    const ext = file.name.split(".").pop() || "bin";
    const path = `${medewerker_id}/${type}/${Date.now()}.${ext}`;
    const { error } = await supabase.storage.from("certificaten").upload(path, file, { upsert: true });
    if (error) {
      console.error("Upload error:", error);
      return null;
    }
    return path;
  };

  const handleSave = async () => {
    if (!validate()) return;
    setSaving(true);

    const checkedTypes = CERT_CONFIG.filter(c => state[c.type]?.checked).map(c => c.type);
    const uncheckedTypes = CERT_CONFIG.filter(c => !state[c.type]?.checked).map(c => c.type);

    // Delete existing certs for all types
    const allTypes = [...checkedTypes, ...uncheckedTypes];
    if (allTypes.length > 0) {
      await supabase.from("certificaten").delete().eq("medewerker_id", medewerker_id).in("type", allTypes);
    }

    // Upload files first
    const uploadedPaths: Record<string, string> = {};
    for (const type of checkedTypes) {
      const file = uploads[type];
      if (file) {
        setUploading(u => ({ ...u, [type]: true }));
        const path = await uploadFile(type, file);
        if (path) uploadedPaths[type] = path;
        setUploading(u => ({ ...u, [type]: false }));
      }
    }

    const inserts: any[] = [];
    for (const cfg of CERT_CONFIG) {
      const s = state[cfg.type];
      if (!s?.checked) continue;
      const bestand_url = uploadedPaths[cfg.type] || s.existingFileUrl || null;

      if (cfg.heeftNiveau && s.niveaus.length > 0) {
        for (const niveau of s.niveaus) {
          inserts.push({ medewerker_id, type: cfg.type, subtype: niveau, naam: `${cfg.label} - ${niveau}`, vervaldatum: s.vervaldatum || null, bestand_url });
        }
      } else if (cfg.heeftGebieden && s.gebieden.length > 0) {
        const gebiedLabels = s.gebieden.map(g => cfg.gebieden?.find(gb => gb.code === g)?.label || g);
        inserts.push({ medewerker_id, type: cfg.type, naam: `GGI - ${gebiedLabels.join(", ")}`, ggi_gebieden: s.gebieden, vervaldatum: null, bestand_url });
      } else if (cfg.type === "POORT") {
        inserts.push({ medewerker_id, type: cfg.type, naam: cfg.kortLabel || cfg.label, vervaldatum: null, bestand_url });
      } else {
        inserts.push({ medewerker_id, type: cfg.type, naam: cfg.label, vervaldatum: s.vervaldatum || null, bestand_url });
      }
    }

    if (inserts.length > 0) {
      const { error } = await supabase.from("certificaten").insert(inserts);
      if (error) { toast.error(foutTekst(error, "De certificaten zijn niet opgeslagen. Probeer het opnieuw.")); setSaving(false); return; }
    }

    toast.success("Certificaten opgeslagen");
    setSaving(false);
    onSaved();
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  return { state, uploads, saving, errors, showPoortInfo, setShowPoortInfo, loading, uploading, fileInputRefs, cameraInputRefs, toggle, setNiveau, setDatum, setGebied, handleFileSelect, removeUpload, openSignedUrl, handleSave, formatFileSize };
}
