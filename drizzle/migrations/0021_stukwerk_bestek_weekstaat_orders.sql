-- 1. Catalogus (prijsvrij)
CREATE TABLE public.stukwerk_bestekcodes (
  opdrachtgever_id uuid NOT NULL REFERENCES public.opdrachtgevers(id) ON DELETE CASCADE,
  code text NOT NULL CHECK (code ~ '^[A-Z][0-9]{6}$'),
  omschrijving text NOT NULL,
  eenheid text NOT NULL CHECK (eenheid IN ('stuk','set','meter')),
  uitleg text,
  prijslijst text NOT NULL,
  volgorde integer NOT NULL DEFAULT 0,
  actief boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (opdrachtgever_id, code)
);
GRANT SELECT ON public.stukwerk_bestekcodes TO authenticated;
GRANT ALL ON public.stukwerk_bestekcodes TO service_role;
ALTER TABLE public.stukwerk_bestekcodes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Bestekcodes voor manager of eigen stukwerk" ON public.stukwerk_bestekcodes FOR SELECT TO authenticated
USING ((select public.has_role((select auth.uid()), 'manager'::public.app_role))
  OR opdrachtgever_id IN (SELECT sm.opdrachtgever_id FROM public.stukwerk_medewerkers sm JOIN public.profiles p ON p.id = sm.medewerker_id WHERE sm.actief AND p.user_id = (select auth.uid())));

INSERT INTO public.stukwerk_bestekcodes (opdrachtgever_id, code, omschrijving, eenheid, uitleg, prijslijst, volgorde)
SELECT o.id, v.code, v.omschrijving, v.eenheid, v.uitleg, 'Circet Nederland – Alliander Wijkgestuurde aanpak Laagspanning Montage 01-10-2025 v1.0', v.volgorde
FROM (SELECT DISTINCT opdrachtgever_id AS id FROM public.stukwerk_medewerkers) o
CROSS JOIN (VALUES
  ('B411010','Huisaansluiting overzetten (HAS) t/m 3×80 A','stuk','Bij vervanging van de hoofdkabel. Inclusief demonteren van de aansluitkabel, eindmof, aftakmof, verlengen tot 1 m en verbandmof. Meer dan 1 m verlengen is een afwijking, niet automatisch meerwerk.',10),
  ('B411020','OV-aansluiting overzetten','stuk','Bij vervanging van de hoofdkabel. Inclusief demonteren van de aansluitkabel, eindmof, aftakmof, verlengen tot 1 m en verbandmof. Meer dan 1 m verlengen is een afwijking, niet automatisch meerwerk.',20),
  ('B410010','LS-verbindings- of aftakmof hoofdkabel t/m 50 mm²','stuk',NULL,30),
  ('B410020','LS-verbindings- of aftakmof hoofdkabel >50 mm²','stuk',NULL,40),
  ('B410030','LS-eindmof monteren','stuk',NULL,50),
  ('B412010','LS-eindsluiting 4×150 mm² Al monteren','stuk','Inclusief railafscherming, invoer in de kast, (de)montage van rek of OV-rail en eventueel de veilighedenstrook.',60),
  ('B410040','MS-verbindingsmof 1×3×240 mm² Al','stuk',NULL,70),
  ('B410050','MS-overgangsmof XLPE 3×240 → 3×1×240 mm²','stuk',NULL,80),
  ('B410060','MS-verbindingsmoffen 3×1×630 mm² Al','set','Per set van 3 enkelfase.',90),
  ('B410070','MS-eindmof met aarding 1×3×240 mm² Al','stuk',NULL,100),
  ('B410080','MS-eindmoffen met aarding 3×1×630 mm² Al','set','Per set van 3 enkelfase.',110),
  ('B410090','MS-overgangsmof GPLK → XLPE','stuk',NULL,120),
  ('B412020','MS-eindsluitingen 3×1×240 mm² Al monteren','set','Per set van 3 enkelfase.',130),
  ('B412030','MS-eindsluitingen 3×1×630 mm² Al monteren','set','Per set van 3 enkelfase.',140),
  ('B412040','MS-eindsluitingen 3×1×240 mm² Al demonteren','set','Per set van 3 enkelfase.',150),
  ('B412050','MS-eindsluitingen 3×1×630 mm² Al demonteren','set','Per set van 3 enkelfase.',160),
  ('B416010','Kabel verwijderen en verschroten','meter','Inclusief toezicht, registratie van begin en eind, knippen in stukken van maximaal 2 m en koude demontage van eindsluitingen. Exclusief grondwerk en afvoer.',170),
  ('B418010','LS-kabel invoeren in station','stuk','Inclusief grondwerk volgens bestek en waterdicht afdichten. Exclusief levering van doorvoeringen. Civiel apart afstemmen.',180),
  ('B418020','Drie 1-fase-MS-kabels invoeren in station','set','Inclusief grondwerk volgens bestek en waterdicht afdichten. Exclusief levering van doorvoeringen. Civiel apart afstemmen.',190),
  ('B418030','Gat boren in fundering','stuk','Alleen aanvullend op B418010 of B418020 als er geen doorvoergat is (Ø150, fundering 300–500 mm).',200),
  ('B418040','Kabels ingraven als ring','set','Tijdelijk, als invoeren nog niet kan. Een set is 3×1-fase of 1×3-fase, inclusief later opgraven en herstel volgens bestek. Civiel afstemmen.',210)
) AS v(code, omschrijving, eenheid, uitleg, volgorde);

-- 2. Prijslijst (apart van R-codes en uurtarieven); medewerker_id NULL = verkoop
CREATE TABLE public.stukwerk_bestek_tarieven (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  opdrachtgever_id uuid NOT NULL,
  medewerker_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  code text NOT NULL,
  geldig_vanaf date NOT NULL,
  tarief numeric(12,2) NOT NULL CHECK (tarief > 0),
  created_by uuid REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT stukwerk_bestek_tarieven_code_fk FOREIGN KEY (opdrachtgever_id, code) REFERENCES public.stukwerk_bestekcodes(opdrachtgever_id, code),
  CONSTRAINT stukwerk_bestek_tarieven_uniek UNIQUE NULLS NOT DISTINCT (opdrachtgever_id, medewerker_id, code, geldig_vanaf)
);
CREATE INDEX stukwerk_bestek_tarieven_medewerker_idx ON public.stukwerk_bestek_tarieven (medewerker_id);
GRANT SELECT, INSERT, DELETE ON public.stukwerk_bestek_tarieven TO authenticated;
GRANT ALL ON public.stukwerk_bestek_tarieven TO service_role;
ALTER TABLE public.stukwerk_bestek_tarieven ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Managers lezen stukwerktarieven" ON public.stukwerk_bestek_tarieven FOR SELECT TO authenticated USING ((select public.has_role((select auth.uid()), 'manager'::public.app_role)));
CREATE POLICY "Managers voegen stukwerktarieven toe" ON public.stukwerk_bestek_tarieven FOR INSERT TO authenticated WITH CHECK ((select public.has_role((select auth.uid()), 'manager'::public.app_role)));
CREATE POLICY "Managers verwijderen stukwerktarieven" ON public.stukwerk_bestek_tarieven FOR DELETE TO authenticated USING ((select public.has_role((select auth.uid()), 'manager'::public.app_role)));

-- 3. Getekend contract + prijsvrijgave (afgeschermd; schrijven alleen via functies)
CREATE TABLE public.stukwerk_contracten (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  medewerker_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  opdrachtgever_id uuid NOT NULL REFERENCES public.opdrachtgevers(id) ON DELETE CASCADE,
  bestand_pad text,
  bestand_naam text,
  getekend_op date,
  geupload_door uuid REFERENCES public.profiles(id),
  geupload_op timestamptz,
  prijzen_tonen boolean NOT NULL DEFAULT false,
  prijzen_tonen_door uuid REFERENCES public.profiles(id),
  prijzen_tonen_op timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (medewerker_id, opdrachtgever_id),
  CHECK (NOT prijzen_tonen OR bestand_pad IS NOT NULL)
);
CREATE INDEX stukwerk_contracten_opdrachtgever_idx ON public.stukwerk_contracten (opdrachtgever_id);
GRANT SELECT ON public.stukwerk_contracten TO authenticated;
GRANT ALL ON public.stukwerk_contracten TO service_role;
ALTER TABLE public.stukwerk_contracten ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Managers lezen stukwerkcontracten" ON public.stukwerk_contracten FOR SELECT TO authenticated USING ((select public.has_role((select auth.uid()), 'manager'::public.app_role)));

-- 4. Weekstaten
CREATE TABLE public.stukwerk_weekstaten (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  medewerker_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  opdrachtgever_id uuid NOT NULL REFERENCES public.opdrachtgevers(id) ON DELETE CASCADE,
  week_start date NOT NULL CHECK (extract(isodow from week_start) = 1),
  status text NOT NULL DEFAULT 'ingediend' CHECK (status IN ('ingediend','goedgekeurd','teruggezet')),
  ingediend_op timestamptz NOT NULL DEFAULT now(),
  beoordeeld_door uuid REFERENCES public.profiles(id),
  beoordeeld_op timestamptz,
  toelichting text,
  UNIQUE (medewerker_id, opdrachtgever_id, week_start)
);
GRANT SELECT ON public.stukwerk_weekstaten TO authenticated;
GRANT ALL ON public.stukwerk_weekstaten TO service_role;
ALTER TABLE public.stukwerk_weekstaten ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Eigen weekstaten of manager" ON public.stukwerk_weekstaten FOR SELECT TO authenticated
USING (medewerker_id IN (SELECT p.id FROM public.profiles p WHERE p.user_id = (select auth.uid())) OR (select public.has_role((select auth.uid()), 'manager'::public.app_role)));

-- 5. Bestekregels (aantallen, nooit bedragen)
CREATE TABLE public.stukwerk_bestek_regels (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  planning_id uuid REFERENCES public.planning(id) ON DELETE SET NULL,
  medewerker_id uuid NOT NULL REFERENCES public.profiles(id),
  project_id uuid NOT NULL REFERENCES public.projects(id),
  opdrachtgever_id uuid NOT NULL,
  datum date NOT NULL,
  code text NOT NULL,
  locatie text,
  specificatie text NOT NULL DEFAULT '',
  bron text NOT NULL CHECK (bron IN ('kantoor','monteur')),
  gepland numeric(10,2) CHECK (gepland > 0),
  uitgevoerd numeric(10,2) CHECK (uitgevoerd >= 0),
  ingevuld_op timestamptz,
  reden_minder text,
  afwijking text,
  meerwerk_gemeld boolean,
  meerwerk_gemeld_bij text,
  meerwerk_status text NOT NULL DEFAULT 'nvt' CHECK (meerwerk_status IN ('nvt','open','goedgekeurd','afgewezen')),
  meerwerk_door uuid REFERENCES public.profiles(id),
  meerwerk_op timestamptz,
  status text NOT NULL DEFAULT 'gepland' CHECK (status IN ('gepland','ingevuld','goedgekeurd','afgewezen')),
  goedgekeurd_aantal numeric(10,2) CHECK (goedgekeurd_aantal >= 0),
  correctie_toelichting text,
  beoordeeld_door uuid REFERENCES public.profiles(id),
  beoordeeld_op timestamptz,
  foto_pad text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT stukwerk_bestek_regels_code_fk FOREIGN KEY (opdrachtgever_id, code) REFERENCES public.stukwerk_bestekcodes(opdrachtgever_id, code)
);
CREATE UNIQUE INDEX stukwerk_bestek_regels_uniek ON public.stukwerk_bestek_regels (planning_id, code, specificatie) WHERE planning_id IS NOT NULL;
CREATE INDEX stukwerk_bestek_regels_medewerker_idx ON public.stukwerk_bestek_regels (medewerker_id, datum);
CREATE INDEX stukwerk_bestek_regels_project_idx ON public.stukwerk_bestek_regels (project_id);
GRANT SELECT ON public.stukwerk_bestek_regels TO authenticated;
GRANT ALL ON public.stukwerk_bestek_regels TO service_role;
ALTER TABLE public.stukwerk_bestek_regels ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Eigen bestekregels of manager" ON public.stukwerk_bestek_regels FOR SELECT TO authenticated
USING (medewerker_id IN (SELECT p.id FROM public.profiles p WHERE p.user_id = (select auth.uid())) OR (select public.has_role((select auth.uid()), 'manager'::public.app_role)));

-- 6. Bevroren tarieven per goedgekeurde regel (alleen managers)
CREATE TABLE public.stukwerk_bestek_bedragen (
  regel_id uuid PRIMARY KEY REFERENCES public.stukwerk_bestek_regels(id) ON DELETE CASCADE,
  inkoop_tarief numeric(12,2) NOT NULL,
  verkoop_tarief numeric(12,2) NOT NULL,
  bevroren_door uuid REFERENCES public.profiles(id),
  bevroren_op timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.stukwerk_bestek_bedragen TO authenticated;
GRANT ALL ON public.stukwerk_bestek_bedragen TO service_role;
ALTER TABLE public.stukwerk_bestek_bedragen ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Managers lezen bevroren bedragen" ON public.stukwerk_bestek_bedragen FOR SELECT TO authenticated USING ((select public.has_role((select auth.uid()), 'manager'::public.app_role)));

-- 7. Orders (inkoop voor de monteur) en productiestaten (verkoop richting opdrachtgever)
CREATE TABLE public.stukwerk_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  soort text NOT NULL CHECK (soort IN ('inkoop','productiestaat')),
  nummer text NOT NULL UNIQUE,
  weekstaat_id uuid NOT NULL REFERENCES public.stukwerk_weekstaten(id),
  medewerker_id uuid NOT NULL REFERENCES public.profiles(id),
  opdrachtgever_id uuid NOT NULL REFERENCES public.opdrachtgevers(id),
  week_start date NOT NULL,
  status text NOT NULL DEFAULT 'concept' CHECK (status IN ('concept','verzonden','akkoord','afgewezen','gefactureerd')),
  vrijgegeven_op timestamptz,
  verzonden_op timestamptz,
  besluit_op timestamptz,
  afwijs_reden text,
  inkoopordernummer_opdrachtgever text,
  factuur_referentie text,
  gefactureerd_op timestamptz,
  aangemaakt_door uuid REFERENCES public.profiles(id),
  aangemaakt_op timestamptz NOT NULL DEFAULT now(),
  UNIQUE (weekstaat_id, soort)
);
CREATE INDEX stukwerk_orders_medewerker_idx ON public.stukwerk_orders (medewerker_id);
GRANT SELECT ON public.stukwerk_orders TO authenticated;
GRANT ALL ON public.stukwerk_orders TO service_role;
ALTER TABLE public.stukwerk_orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Managers lezen stukwerkorders" ON public.stukwerk_orders FOR SELECT TO authenticated USING ((select public.has_role((select auth.uid()), 'manager'::public.app_role)));

CREATE TABLE public.stukwerk_order_regels (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.stukwerk_orders(id) ON DELETE CASCADE,
  regel_id uuid NOT NULL REFERENCES public.stukwerk_bestek_regels(id),
  datum date NOT NULL,
  project_nummer text,
  project_naam text,
  locatie text,
  code text NOT NULL,
  omschrijving text NOT NULL,
  specificatie text NOT NULL DEFAULT '',
  eenheid text NOT NULL,
  aantal numeric(10,2) NOT NULL,
  tarief numeric(12,2) NOT NULL,
  bedrag numeric(14,2) NOT NULL,
  UNIQUE (order_id, regel_id)
);
CREATE INDEX stukwerk_order_regels_regel_idx ON public.stukwerk_order_regels (regel_id);
GRANT SELECT ON public.stukwerk_order_regels TO authenticated;
GRANT ALL ON public.stukwerk_order_regels TO service_role;
ALTER TABLE public.stukwerk_order_regels ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Managers lezen stukwerkorderregels" ON public.stukwerk_order_regels FOR SELECT TO authenticated USING ((select public.has_role((select auth.uid()), 'manager'::public.app_role)));

-- 8. Opslag: contracten alleen managers; foto's eigen monteur + managers
CREATE POLICY "Managers lezen stukwerkcontractbestanden" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'stukwerk-contracten' AND (select public.has_role((select auth.uid()), 'manager'::public.app_role)));
CREATE POLICY "Managers uploaden stukwerkcontractbestanden" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'stukwerk-contracten' AND (select public.has_role((select auth.uid()), 'manager'::public.app_role)));
CREATE POLICY "Managers verwijderen stukwerkcontractbestanden" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'stukwerk-contracten' AND (select public.has_role((select auth.uid()), 'manager'::public.app_role)));
CREATE POLICY "Stukwerkfoto lezen eigen of manager" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'stukwerk-fotos' AND ((storage.foldername(name))[1] IN (SELECT p.id::text FROM public.profiles p WHERE p.user_id = (select auth.uid())) OR (select public.has_role((select auth.uid()), 'manager'::public.app_role))));
CREATE POLICY "Stukwerkfoto uploaden eigen" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'stukwerk-fotos' AND (storage.foldername(name))[1] IN (SELECT p.id::text FROM public.profiles p WHERE p.user_id = (select auth.uid())));
CREATE POLICY "Stukwerkfoto verwijderen eigen" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'stukwerk-fotos' AND (storage.foldername(name))[1] IN (SELECT p.id::text FROM public.profiles p WHERE p.user_id = (select auth.uid())));

-- 9. Interne hulpfuncties (niet aanroepbaar door gebruikers)
CREATE FUNCTION public.stukwerk_prijzen_vrij(_medewerker_id uuid, _opdrachtgever_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.stukwerk_contracten c
    JOIN public.stukwerk_medewerkers sm ON sm.medewerker_id = c.medewerker_id AND sm.opdrachtgever_id = c.opdrachtgever_id AND sm.actief
    WHERE c.medewerker_id = _medewerker_id AND c.opdrachtgever_id = _opdrachtgever_id
      AND c.prijzen_tonen AND c.bestand_pad IS NOT NULL
      AND c.bestand_pad LIKE c.medewerker_id::text || '/' || c.opdrachtgever_id::text || '/%'
      AND EXISTS (SELECT 1 FROM storage.objects o WHERE o.bucket_id = 'stukwerk-contracten' AND o.name = c.bestand_pad)
  )
$$;
CREATE FUNCTION public.stukwerk_bestek_tarief(_opdrachtgever_id uuid, _medewerker_id uuid, _code text, _datum date) RETURNS numeric
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT t.tarief FROM public.stukwerk_bestek_tarieven t
   WHERE t.opdrachtgever_id = _opdrachtgever_id AND t.code = _code AND t.medewerker_id IS NOT DISTINCT FROM _medewerker_id AND t.geldig_vanaf <= _datum
   ORDER BY t.geldig_vanaf DESC LIMIT 1
$$;
CREATE FUNCTION public.stukwerk_week_status(_medewerker_id uuid, _opdrachtgever_id uuid, _datum date) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT w.status FROM public.stukwerk_weekstaten w
   WHERE w.medewerker_id = _medewerker_id AND w.opdrachtgever_id = _opdrachtgever_id AND w.week_start = date_trunc('week', _datum)::date
$$;
CREATE FUNCTION public.stukwerk_aantal_ok(_eenheid text, _aantal numeric) RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT _aantal IS NOT NULL AND _aantal >= 0 AND
    CASE WHEN _eenheid = 'meter' THEN _aantal <= 99999 AND round(_aantal, 2) = _aantal ELSE _aantal <= 999 AND trunc(_aantal) = _aantal END
$$;

-- Afgeronde regels kunnen niet meer wijzigen
CREATE FUNCTION public.stukwerk_bestek_regel_bescherm() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _m uuid; _o uuid; _d date;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.planning_id IS NULL AND (to_jsonb(NEW) - 'planning_id') = (to_jsonb(OLD) - 'planning_id') THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN _m := NEW.medewerker_id; _o := NEW.opdrachtgever_id; _d := NEW.datum;
  ELSE _m := OLD.medewerker_id; _o := OLD.opdrachtgever_id; _d := OLD.datum;
    IF EXISTS (SELECT 1 FROM public.stukwerk_order_regels x WHERE x.regel_id = OLD.id) THEN
      RAISE EXCEPTION 'Deze post staat al op een order of productiestaat en kan niet meer wijzigen.' USING ERRCODE = '23514';
    END IF;
    IF TG_OP = 'UPDATE' AND (NEW.medewerker_id, NEW.opdrachtgever_id, NEW.datum, NEW.code, NEW.project_id) IS DISTINCT FROM (OLD.medewerker_id, OLD.opdrachtgever_id, OLD.datum, OLD.code, OLD.project_id) THEN
      RAISE EXCEPTION 'Medewerker, datum, project en bestekcode van een post liggen vast.' USING ERRCODE = '23514';
    END IF;
  END IF;
  IF public.stukwerk_week_status(_m, _o, _d) = 'goedgekeurd' THEN
    RAISE EXCEPTION 'De weekstaat van deze week is goedgekeurd. Zet de weekstaat eerst terug.' USING ERRCODE = '23514';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER stukwerk_bestek_regel_bescherm BEFORE INSERT OR UPDATE OR DELETE ON public.stukwerk_bestek_regels FOR EACH ROW EXECUTE FUNCTION public.stukwerk_bestek_regel_bescherm();

-- Geen dubbele telling: een klus met bestekregels wordt niet ook per type doorgegeven
CREATE FUNCTION public.stukwerk_melding_geen_bestek() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.planning_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.stukwerk_bestek_regels r WHERE r.planning_id = NEW.planning_id) THEN
    RAISE EXCEPTION 'Deze klus vul je in per bestekpost. Open de klus opnieuw.' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER stukwerk_melding_geen_bestek BEFORE INSERT OR UPDATE ON public.stukwerk_meldingen FOR EACH ROW EXECUTE FUNCTION public.stukwerk_melding_geen_bestek();

-- 10. Contract en prijsvrijgave (manager)
CREATE FUNCTION public.stukwerk_contract_koppelen_v1(_medewerker_id uuid, _opdrachtgever_id uuid, _pad text, _naam text, _getekend_op date) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _profiel uuid; _oud text;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'manager'::public.app_role) THEN RAISE EXCEPTION 'Alleen managers' USING ERRCODE = '42501'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.stukwerk_medewerkers sm WHERE sm.medewerker_id = _medewerker_id AND sm.opdrachtgever_id = _opdrachtgever_id AND sm.actief) THEN
    RAISE EXCEPTION 'Deze medewerker heeft geen actieve stukwerkinstelling bij deze opdrachtgever.' USING ERRCODE = '23514';
  END IF;
  IF _pad IS NULL OR _pad NOT LIKE _medewerker_id::text || '/' || _opdrachtgever_id::text || '/%'
     OR NOT EXISTS (SELECT 1 FROM storage.objects o WHERE o.bucket_id = 'stukwerk-contracten' AND o.name = _pad) THEN
    RAISE EXCEPTION 'Het contractbestand is niet gevonden. Upload het opnieuw.' USING ERRCODE = '23514';
  END IF;
  IF _getekend_op IS NULL OR _getekend_op > (CURRENT_TIMESTAMP AT TIME ZONE 'Europe/Amsterdam')::date THEN
    RAISE EXCEPTION 'Vul de datum in waarop het contract is getekend. Die kan niet in de toekomst liggen.' USING ERRCODE = '23514';
  END IF;
  SELECT id INTO _profiel FROM public.profiles WHERE user_id = auth.uid() LIMIT 1;
  SELECT bestand_pad INTO _oud FROM public.stukwerk_contracten WHERE medewerker_id = _medewerker_id AND opdrachtgever_id = _opdrachtgever_id FOR UPDATE;
  INSERT INTO public.stukwerk_contracten (medewerker_id, opdrachtgever_id, bestand_pad, bestand_naam, getekend_op, geupload_door, geupload_op)
  VALUES (_medewerker_id, _opdrachtgever_id, _pad, left(COALESCE(NULLIF(btrim(_naam), ''), 'contract'), 200), _getekend_op, _profiel, now())
  ON CONFLICT (medewerker_id, opdrachtgever_id) DO UPDATE SET
    bestand_pad = EXCLUDED.bestand_pad, bestand_naam = EXCLUDED.bestand_naam, getekend_op = EXCLUDED.getekend_op,
    geupload_door = EXCLUDED.geupload_door, geupload_op = EXCLUDED.geupload_op,
    prijzen_tonen = false, prijzen_tonen_door = NULL, prijzen_tonen_op = NULL, updated_at = now();
  RETURN CASE WHEN _oud IS DISTINCT FROM _pad THEN _oud END;
END $$;

CREATE FUNCTION public.stukwerk_contract_verwijderen_v1(_medewerker_id uuid, _opdrachtgever_id uuid) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _oud text;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'manager'::public.app_role) THEN RAISE EXCEPTION 'Alleen managers' USING ERRCODE = '42501'; END IF;
  SELECT bestand_pad INTO _oud FROM public.stukwerk_contracten WHERE medewerker_id = _medewerker_id AND opdrachtgever_id = _opdrachtgever_id FOR UPDATE;
  UPDATE public.stukwerk_contracten SET bestand_pad = NULL, bestand_naam = NULL, getekend_op = NULL, geupload_door = NULL, geupload_op = NULL,
    prijzen_tonen = false, prijzen_tonen_door = NULL, prijzen_tonen_op = NULL, updated_at = now()
   WHERE medewerker_id = _medewerker_id AND opdrachtgever_id = _opdrachtgever_id;
  RETURN _oud;
END $$;

CREATE FUNCTION public.stukwerk_prijzen_tonen_v1(_medewerker_id uuid, _opdrachtgever_id uuid, _aan boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _profiel uuid; _c record;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'manager'::public.app_role) THEN RAISE EXCEPTION 'Alleen managers' USING ERRCODE = '42501'; END IF;
  SELECT * INTO _c FROM public.stukwerk_contracten WHERE medewerker_id = _medewerker_id AND opdrachtgever_id = _opdrachtgever_id FOR UPDATE;
  IF COALESCE(_aan, false) THEN
    IF NOT FOUND OR _c.bestand_pad IS NULL
       OR _c.bestand_pad NOT LIKE _medewerker_id::text || '/' || _opdrachtgever_id::text || '/%'
       OR NOT EXISTS (SELECT 1 FROM storage.objects o WHERE o.bucket_id = 'stukwerk-contracten' AND o.name = _c.bestand_pad) THEN
      RAISE EXCEPTION 'Upload eerst het getekende contract. Daarna kun je de stukprijzen tonen.' USING ERRCODE = '23514';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.stukwerk_medewerkers sm WHERE sm.medewerker_id = _medewerker_id AND sm.opdrachtgever_id = _opdrachtgever_id AND sm.actief) THEN
      RAISE EXCEPTION 'Deze medewerker heeft geen actieve stukwerkinstelling bij deze opdrachtgever.' USING ERRCODE = '23514';
    END IF;
  ELSIF NOT FOUND THEN RETURN;
  END IF;
  SELECT id INTO _profiel FROM public.profiles WHERE user_id = auth.uid() LIMIT 1;
  UPDATE public.stukwerk_contracten SET prijzen_tonen = COALESCE(_aan, false),
    prijzen_tonen_door = CASE WHEN COALESCE(_aan, false) THEN _profiel END,
    prijzen_tonen_op = CASE WHEN COALESCE(_aan, false) THEN now() END, updated_at = now()
   WHERE id = _c.id;
END $$;

-- 11. Bestekregels plannen (manager)
CREATE FUNCTION public.stukwerk_bestek_regel_opslaan_v1(_planning_id uuid, _regel_id uuid, _code text, _gepland numeric, _locatie text, _specificatie text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _pl record; _eenheid text; _id uuid; _spec text := left(btrim(COALESCE(_specificatie, '')), 200);
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'manager'::public.app_role) THEN RAISE EXCEPTION 'Alleen managers' USING ERRCODE = '42501'; END IF;
  SELECT p.id, p.medewerker_id, p.project_id, p.datum, p.notitie, p.werklocatie, pr.opdrachtgever_id INTO _pl
    FROM public.planning p JOIN public.projects pr ON pr.id = p.project_id
   WHERE p.id = _planning_id AND p.external_deleted_at IS NULL;
  IF NOT FOUND OR NOT public.is_stukwerk(_pl.medewerker_id, _pl.project_id) THEN RAISE EXCEPTION 'Deze klus is geen stukwerk.' USING ERRCODE = '23514'; END IF;
  IF COALESCE(_pl.notitie, '') ~* 'bloktotaal' AND EXISTS (
    SELECT 1 FROM public.planning p2 WHERE p2.medewerker_id = _pl.medewerker_id AND p2.project_id = _pl.project_id
       AND p2.datum > _pl.datum AND p2.external_deleted_at IS NULL AND btrim(COALESCE(p2.notitie, '')) = btrim(COALESCE(_pl.notitie, ''))) THEN
    RAISE EXCEPTION 'Bij een bloktotaal plan je de posten op de laatste geplande dag.' USING ERRCODE = '23514';
  END IF;
  IF EXISTS (SELECT 1 FROM public.stukwerk_meldingen m WHERE m.planning_id = _planning_id) THEN
    RAISE EXCEPTION 'Voor deze klus zijn al aantallen per type doorgegeven. Bestekposten toevoegen zou dubbel tellen.' USING ERRCODE = '23514';
  END IF;
  IF public.stukwerk_week_status(_pl.medewerker_id, _pl.opdrachtgever_id, _pl.datum) IN ('ingediend','goedgekeurd') THEN
    RAISE EXCEPTION 'De weekstaat van deze week is al ingediend. Zet de weekstaat eerst terug.' USING ERRCODE = '23514';
  END IF;
  IF _regel_id IS NULL THEN
    SELECT c.eenheid INTO _eenheid FROM public.stukwerk_bestekcodes c WHERE c.opdrachtgever_id = _pl.opdrachtgever_id AND c.code = _code AND c.actief;
  ELSE
    SELECT c.eenheid INTO _eenheid FROM public.stukwerk_bestek_regels r JOIN public.stukwerk_bestekcodes c ON c.opdrachtgever_id = r.opdrachtgever_id AND c.code = r.code
     WHERE r.id = _regel_id AND r.planning_id = _planning_id;
  END IF;
  IF _eenheid IS NULL THEN RAISE EXCEPTION 'Onbekende bestekcode.' USING ERRCODE = '22023'; END IF;
  IF COALESCE(_gepland, 0) <= 0 OR NOT public.stukwerk_aantal_ok(_eenheid, _gepland) THEN
    RAISE EXCEPTION 'Vul een geldig gepland aantal in (hele stuks of sets; meters met maximaal twee decimalen).' USING ERRCODE = '22023';
  END IF;
  BEGIN
    IF _regel_id IS NULL THEN
      INSERT INTO public.stukwerk_bestek_regels (planning_id, medewerker_id, project_id, opdrachtgever_id, datum, code, locatie, specificatie, bron, gepland)
      VALUES (_pl.id, _pl.medewerker_id, _pl.project_id, _pl.opdrachtgever_id, _pl.datum, _code,
              left(COALESCE(NULLIF(btrim(COALESCE(_locatie, '')), ''), _pl.werklocatie), 300), _spec, 'kantoor', _gepland)
      RETURNING id INTO _id;
    ELSE
      UPDATE public.stukwerk_bestek_regels r SET gepland = _gepland,
        locatie = left(COALESCE(NULLIF(btrim(COALESCE(_locatie, '')), ''), _pl.werklocatie), 300), specificatie = _spec,
        meerwerk_status = CASE WHEN r.uitgevoerd IS NOT NULL AND r.uitgevoerd > _gepland THEN CASE WHEN r.meerwerk_status = 'nvt' THEN 'open' ELSE r.meerwerk_status END ELSE 'nvt' END,
        updated_at = now()
       WHERE r.id = _regel_id AND r.planning_id = _planning_id AND r.bron = 'kantoor' AND r.status IN ('gepland','ingevuld')
      RETURNING r.id INTO _id;
      IF _id IS NULL THEN RAISE EXCEPTION 'Deze post is al beoordeeld en kan niet meer wijzigen.' USING ERRCODE = '23514'; END IF;
    END IF;
  EXCEPTION WHEN unique_violation THEN
    RAISE EXCEPTION 'Deze post staat al bij deze klus. Pas het aantal aan of vul een specificatie in.' USING ERRCODE = '23514';
  END;
  RETURN _id;
END $$;

CREATE FUNCTION public.stukwerk_bestek_regel_verwijderen_v1(_regel_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'manager'::public.app_role) THEN RAISE EXCEPTION 'Alleen managers' USING ERRCODE = '42501'; END IF;
  DELETE FROM public.stukwerk_bestek_regels WHERE id = _regel_id AND bron = 'kantoor' AND uitgevoerd IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'Deze post is al ingevuld en kan niet meer weg. Wijs hem af bij de beoordeling.' USING ERRCODE = '23514'; END IF;
END $$;

-- 12. Invullen door de monteur: één invoer per klus
CREATE FUNCTION public.stukwerk_bestek_invullen_v1(_planning_id uuid, _regels jsonb, _meerwerk_gemeld boolean, _gemeld_bij text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _pl record; _e jsonb; _r record; _id uuid; _code text; _eenheid text; _uit numeric; _gepland numeric;
  _reden text; _afw text; _spec text; _foto text; _meer boolean; _minder boolean; _gezien uuid[] := '{}';
  _bij text := NULLIF(btrim(COALESCE(_gemeld_bij, '')), '');
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Niet geautoriseerd' USING ERRCODE = '28000'; END IF;
  SELECT p.id, p.medewerker_id, p.project_id, p.datum, p.werklocatie, pr.opdrachtgever_id INTO _pl
    FROM public.planning p JOIN public.projects pr ON pr.id = p.project_id
   WHERE p.id = _planning_id AND p.external_deleted_at IS NULL
     AND p.medewerker_id IN (SELECT pf.id FROM public.profiles pf WHERE pf.user_id = auth.uid());
  IF NOT FOUND THEN RAISE EXCEPTION 'Deze klus staat niet in jouw planning.' USING ERRCODE = '42501'; END IF;
  IF NOT public.is_stukwerk(_pl.medewerker_id, _pl.project_id) THEN RAISE EXCEPTION 'Deze klus is geen stukwerk.' USING ERRCODE = '42501'; END IF;
  IF _pl.datum > (CURRENT_TIMESTAMP AT TIME ZONE 'Europe/Amsterdam')::date THEN
    RAISE EXCEPTION 'Invullen kan pas op de geplande dag of daarna.' USING ERRCODE = '23514';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext('stukwerk_melding:' || _planning_id::text));
  IF public.stukwerk_week_status(_pl.medewerker_id, _pl.opdrachtgever_id, _pl.datum) IN ('ingediend','goedgekeurd') THEN
    RAISE EXCEPTION 'Je weekstaat is al ingediend. Wijzigen kan niet meer.' USING ERRCODE = '23514';
  END IF;
  IF EXISTS (SELECT 1 FROM public.stukwerk_bestek_regels r WHERE r.planning_id = _planning_id
              AND (r.status IN ('goedgekeurd','afgewezen') OR r.meerwerk_status IN ('goedgekeurd','afgewezen'))) THEN
    RAISE EXCEPTION 'Kantoor heeft deze klus al afgehandeld. Wijzigen kan niet meer.' USING ERRCODE = '23514';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.stukwerk_bestek_regels r WHERE r.planning_id = _planning_id AND r.bron = 'kantoor') THEN
    RAISE EXCEPTION 'Voor deze klus staan nog geen bestekposten gepland.' USING ERRCODE = '23514';
  END IF;
  IF _regels IS NULL OR jsonb_typeof(_regels) <> 'array' OR jsonb_array_length(_regels) = 0 OR jsonb_array_length(_regels) > 40 THEN
    RAISE EXCEPTION 'Geen aantallen ingevuld.' USING ERRCODE = '22023';
  END IF;

  FOR _e IN SELECT * FROM jsonb_array_elements(_regels) LOOP
    IF COALESCE(_e->>'uitgevoerd', '') !~ '^\d{1,5}(\.\d{1,2})?$' THEN RAISE EXCEPTION 'Ongeldig aantal.' USING ERRCODE = '22023'; END IF;
    _uit := (_e->>'uitgevoerd')::numeric;
    _reden := NULLIF(btrim(COALESCE(_e->>'reden_minder', '')), '');
    _afw := NULLIF(btrim(COALESCE(_e->>'afwijking', '')), '');
    _foto := NULLIF(btrim(COALESCE(_e->>'foto_pad', '')), '');
    IF COALESCE(_e->>'id', '') <> '' THEN
      IF (_e->>'id') !~* '^[0-9a-f-]{36}$' THEN RAISE EXCEPTION 'Ongeldige post.' USING ERRCODE = '22023'; END IF;
      SELECT r.id, r.code, r.gepland, r.specificatie INTO _r FROM public.stukwerk_bestek_regels r WHERE r.id = (_e->>'id')::uuid AND r.planning_id = _planning_id FOR UPDATE;
      IF NOT FOUND THEN RAISE EXCEPTION 'Deze post hoort niet bij deze klus.' USING ERRCODE = '42501'; END IF;
      _id := _r.id; _code := _r.code; _gepland := _r.gepland; _spec := _r.specificatie;
    ELSE
      _id := NULL; _code := _e->>'code'; _gepland := NULL; _spec := left(btrim(COALESCE(_e->>'specificatie', '')), 200);
    END IF;
    SELECT c.eenheid INTO _eenheid FROM public.stukwerk_bestekcodes c WHERE c.opdrachtgever_id = _pl.opdrachtgever_id AND c.code = _code AND (c.actief OR _id IS NOT NULL);
    IF _eenheid IS NULL THEN RAISE EXCEPTION 'Onbekende bestekcode.' USING ERRCODE = '22023'; END IF;
    IF NOT public.stukwerk_aantal_ok(_eenheid, _uit) THEN
      RAISE EXCEPTION 'Ongeldig aantal bij %: hele stuks of sets, meters met maximaal twee decimalen.', _code USING ERRCODE = '22023';
    END IF;
    IF _id IS NULL AND _uit <= 0 THEN RAISE EXCEPTION 'Een extra post heeft een aantal groter dan nul.' USING ERRCODE = '22023'; END IF;
    _minder := _gepland IS NOT NULL AND _uit < _gepland;
    _meer := _uit > COALESCE(_gepland, 0);
    IF _minder AND _reden IS NULL THEN RAISE EXCEPTION 'Vul bij elke post met minder werk kort de reden in.' USING ERRCODE = '23514'; END IF;
    IF _meer AND _meerwerk_gemeld IS NULL THEN RAISE EXCEPTION 'Geef aan of je het extra werk hebt gemeld.' USING ERRCODE = '23514'; END IF;
    IF _meer AND _meerwerk_gemeld AND _bij IS NULL THEN RAISE EXCEPTION 'Vul in bij wie je het hebt gemeld.' USING ERRCODE = '23514'; END IF;
    IF _foto IS NOT NULL AND (_foto NOT LIKE _pl.medewerker_id::text || '/' || _planning_id::text || '/%'
        OR NOT EXISTS (SELECT 1 FROM storage.objects o WHERE o.bucket_id = 'stukwerk-fotos' AND o.name = _foto)) THEN
      RAISE EXCEPTION 'De foto is niet gevonden. Voeg hem opnieuw toe.' USING ERRCODE = '23514';
    END IF;
    IF _id IS NULL THEN
      BEGIN
        INSERT INTO public.stukwerk_bestek_regels (planning_id, medewerker_id, project_id, opdrachtgever_id, datum, code, locatie, specificatie, bron,
          uitgevoerd, ingevuld_op, afwijking, meerwerk_gemeld, meerwerk_gemeld_bij, meerwerk_status, status, foto_pad)
        VALUES (_pl.id, _pl.medewerker_id, _pl.project_id, _pl.opdrachtgever_id, _pl.datum, _code, left(_pl.werklocatie, 300), _spec, 'monteur',
          _uit, now(), left(_afw, 500), _meerwerk_gemeld, CASE WHEN _meerwerk_gemeld THEN left(_bij, 120) END, 'open', 'ingevuld', _foto)
        RETURNING id INTO _id;
      EXCEPTION WHEN unique_violation THEN
        RAISE EXCEPTION 'Post % staat al in de lijst. Pas daar het aantal aan of vul een specificatie in.', _code USING ERRCODE = '23514';
      END;
    ELSE
      UPDATE public.stukwerk_bestek_regels SET uitgevoerd = _uit, ingevuld_op = now(),
        reden_minder = CASE WHEN _minder THEN left(_reden, 500) END, afwijking = left(_afw, 500),
        meerwerk_gemeld = CASE WHEN _meer THEN _meerwerk_gemeld END,
        meerwerk_gemeld_bij = CASE WHEN _meer AND _meerwerk_gemeld THEN left(_bij, 120) END,
        meerwerk_status = CASE WHEN _meer THEN 'open' ELSE 'nvt' END, meerwerk_door = NULL, meerwerk_op = NULL,
        status = 'ingevuld', foto_pad = _foto, updated_at = now()
       WHERE id = _id;
    END IF;
    IF _id = ANY(_gezien) THEN RAISE EXCEPTION 'Een post staat dubbel in de invoer.' USING ERRCODE = '22023'; END IF;
    _gezien := _gezien || _id;
  END LOOP;

  IF EXISTS (SELECT 1 FROM public.stukwerk_bestek_regels r WHERE r.planning_id = _planning_id AND r.bron = 'kantoor' AND NOT (r.id = ANY(_gezien))) THEN
    RAISE EXCEPTION 'Vul bij elke geplande post een aantal in, ook als het nul is.' USING ERRCODE = '23514';
  END IF;
  DELETE FROM public.stukwerk_bestek_regels r WHERE r.planning_id = _planning_id AND r.bron = 'monteur' AND NOT (r.id = ANY(_gezien));
END $$;

-- 13. Beoordelen door kantoor
CREATE FUNCTION public.stukwerk_bestek_meerwerk_v1(_regel_id uuid, _status text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _r record; _profiel uuid;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'manager'::public.app_role) THEN RAISE EXCEPTION 'Alleen managers' USING ERRCODE = '42501'; END IF;
  IF _status NOT IN ('open','goedgekeurd','afgewezen') THEN RAISE EXCEPTION 'Ongeldige status' USING ERRCODE = '22023'; END IF;
  SELECT * INTO _r FROM public.stukwerk_bestek_regels WHERE id = _regel_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Post niet gevonden' USING ERRCODE = 'P0002'; END IF;
  IF _r.uitgevoerd IS NULL OR _r.uitgevoerd <= COALESCE(_r.gepland, 0) THEN RAISE EXCEPTION 'Deze post heeft geen extra werk.' USING ERRCODE = '23514'; END IF;
  IF _r.status IN ('goedgekeurd','afgewezen') THEN RAISE EXCEPTION 'Zet eerst de beoordeling van deze post terug.' USING ERRCODE = '23514'; END IF;
  IF _status <> 'open' AND _r.meerwerk_gemeld IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'De melding bij de uitvoerder staat nog open.' USING ERRCODE = '23514';
  END IF;
  SELECT id INTO _profiel FROM public.profiles WHERE user_id = auth.uid() LIMIT 1;
  UPDATE public.stukwerk_bestek_regels SET meerwerk_status = _status,
    meerwerk_door = CASE WHEN _status = 'open' THEN NULL ELSE _profiel END,
    meerwerk_op = CASE WHEN _status = 'open' THEN NULL ELSE now() END, updated_at = now()
   WHERE id = _regel_id;
END $$;

CREATE FUNCTION public.stukwerk_bestek_beoordelen_v1(_regel_id uuid, _besluit text, _aantal numeric, _toelichting text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _r record; _profiel uuid; _eenheid text; _std numeric; _n numeric; _inkoop numeric; _verkoop numeric;
  _uitleg text := NULLIF(btrim(COALESCE(_toelichting, '')), '');
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'manager'::public.app_role) THEN RAISE EXCEPTION 'Alleen managers' USING ERRCODE = '42501'; END IF;
  IF _besluit NOT IN ('open','goedgekeurd','afgewezen') THEN RAISE EXCEPTION 'Ongeldig besluit' USING ERRCODE = '22023'; END IF;
  SELECT * INTO _r FROM public.stukwerk_bestek_regels WHERE id = _regel_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Post niet gevonden' USING ERRCODE = 'P0002'; END IF;
  IF _r.uitgevoerd IS NULL THEN RAISE EXCEPTION 'Deze post is nog niet ingevuld.' USING ERRCODE = '23514'; END IF;
  SELECT id INTO _profiel FROM public.profiles WHERE user_id = auth.uid() LIMIT 1;

  IF _besluit = 'open' THEN
    UPDATE public.stukwerk_bestek_regels SET status = 'ingevuld', goedgekeurd_aantal = NULL, correctie_toelichting = NULL, beoordeeld_door = NULL, beoordeeld_op = NULL, updated_at = now() WHERE id = _regel_id;
    DELETE FROM public.stukwerk_bestek_bedragen WHERE regel_id = _regel_id;
    RETURN;
  END IF;
  IF _besluit = 'afgewezen' THEN
    IF _uitleg IS NULL THEN RAISE EXCEPTION 'Geef een toelichting bij het afwijzen.' USING ERRCODE = '23514'; END IF;
    UPDATE public.stukwerk_bestek_regels SET status = 'afgewezen', goedgekeurd_aantal = 0, correctie_toelichting = left(_uitleg, 500), beoordeeld_door = _profiel, beoordeeld_op = now(), updated_at = now() WHERE id = _regel_id;
    DELETE FROM public.stukwerk_bestek_bedragen WHERE regel_id = _regel_id;
    RETURN;
  END IF;

  IF _r.uitgevoerd > COALESCE(_r.gepland, 0) AND _r.meerwerk_status NOT IN ('goedgekeurd','afgewezen') THEN
    RAISE EXCEPTION 'Beoordeel eerst het meerwerk.' USING ERRCODE = '23514';
  END IF;
  _std := CASE WHEN _r.uitgevoerd > COALESCE(_r.gepland, 0) AND _r.meerwerk_status = 'afgewezen' THEN COALESCE(_r.gepland, 0) ELSE _r.uitgevoerd END;
  _n := COALESCE(_aantal, _std);
  SELECT c.eenheid INTO _eenheid FROM public.stukwerk_bestekcodes c WHERE c.opdrachtgever_id = _r.opdrachtgever_id AND c.code = _r.code;
  IF NOT public.stukwerk_aantal_ok(_eenheid, _n) THEN RAISE EXCEPTION 'Ongeldig aantal.' USING ERRCODE = '22023'; END IF;
  IF _n <> _std AND _uitleg IS NULL THEN RAISE EXCEPTION 'Geef een toelichting bij de correctie.' USING ERRCODE = '23514'; END IF;
  IF _n > COALESCE(_r.gepland, 0) AND _r.meerwerk_status <> 'goedgekeurd' THEN
    RAISE EXCEPTION 'Meer dan gepland kan alleen na goedgekeurd meerwerk.' USING ERRCODE = '23514';
  END IF;
  IF _n > 0 THEN
    _inkoop := public.stukwerk_bestek_tarief(_r.opdrachtgever_id, _r.medewerker_id, _r.code, _r.datum);
    _verkoop := public.stukwerk_bestek_tarief(_r.opdrachtgever_id, NULL, _r.code, _r.datum);
    IF _inkoop IS NULL OR _verkoop IS NULL THEN
      RAISE EXCEPTION 'Voor bestekcode % ontbreekt op % het %. Vul dat eerst in bij Tarieven.', _r.code, to_char(_r.datum, 'DD-MM-YYYY'),
        CASE WHEN _inkoop IS NULL AND _verkoop IS NULL THEN 'inkoop- en verkooptarief' WHEN _inkoop IS NULL THEN 'inkooptarief van deze monteur' ELSE 'verkooptarief' END
        USING ERRCODE = '23514';
    END IF;
  END IF;
  UPDATE public.stukwerk_bestek_regels SET status = 'goedgekeurd', goedgekeurd_aantal = _n, correctie_toelichting = left(_uitleg, 500), beoordeeld_door = _profiel, beoordeeld_op = now(), updated_at = now() WHERE id = _regel_id;
  IF _n > 0 THEN
    INSERT INTO public.stukwerk_bestek_bedragen (regel_id, inkoop_tarief, verkoop_tarief, bevroren_door) VALUES (_regel_id, _inkoop, _verkoop, _profiel)
    ON CONFLICT (regel_id) DO UPDATE SET inkoop_tarief = EXCLUDED.inkoop_tarief, verkoop_tarief = EXCLUDED.verkoop_tarief, bevroren_door = EXCLUDED.bevroren_door, bevroren_op = now();
  ELSE
    DELETE FROM public.stukwerk_bestek_bedragen WHERE regel_id = _regel_id;
  END IF;
END $$;

-- 14. Weekstaat
CREATE FUNCTION public.stukwerk_weekstaat_indienen_v1(_opdrachtgever_id uuid, _week_start date) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _m uuid; _id uuid; _status text;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Niet geautoriseerd' USING ERRCODE = '28000'; END IF;
  SELECT sm.medewerker_id INTO _m FROM public.stukwerk_medewerkers sm JOIN public.profiles p ON p.id = sm.medewerker_id
   WHERE p.user_id = auth.uid() AND sm.opdrachtgever_id = _opdrachtgever_id AND sm.actief LIMIT 1;
  IF _m IS NULL THEN RAISE EXCEPTION 'Je werkt niet op stukwerk voor deze opdrachtgever.' USING ERRCODE = '42501'; END IF;
  IF _week_start IS NULL OR extract(isodow from _week_start) <> 1 THEN RAISE EXCEPTION 'Ongeldige week.' USING ERRCODE = '22023'; END IF;
  IF _week_start > (CURRENT_TIMESTAMP AT TIME ZONE 'Europe/Amsterdam')::date THEN RAISE EXCEPTION 'Deze week is nog niet begonnen.' USING ERRCODE = '23514'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('stukwerk_weekstaat:' || _m::text || _week_start::text));
  IF NOT EXISTS (SELECT 1 FROM public.stukwerk_bestek_regels r WHERE r.medewerker_id = _m AND r.opdrachtgever_id = _opdrachtgever_id AND r.datum BETWEEN _week_start AND _week_start + 6) THEN
    RAISE EXCEPTION 'Er staan deze week geen bestekposten.' USING ERRCODE = '23514';
  END IF;
  IF EXISTS (SELECT 1 FROM public.stukwerk_bestek_regels r WHERE r.medewerker_id = _m AND r.opdrachtgever_id = _opdrachtgever_id AND r.datum BETWEEN _week_start AND _week_start + 6 AND r.uitgevoerd IS NULL) THEN
    RAISE EXCEPTION 'Vul eerst alle geplande posten van deze week in.' USING ERRCODE = '23514';
  END IF;
  SELECT id, status INTO _id, _status FROM public.stukwerk_weekstaten WHERE medewerker_id = _m AND opdrachtgever_id = _opdrachtgever_id AND week_start = _week_start FOR UPDATE;
  IF _id IS NULL THEN
    INSERT INTO public.stukwerk_weekstaten (medewerker_id, opdrachtgever_id, week_start) VALUES (_m, _opdrachtgever_id, _week_start) RETURNING id INTO _id;
  ELSIF _status = 'teruggezet' THEN
    UPDATE public.stukwerk_weekstaten SET status = 'ingediend', ingediend_op = now(), beoordeeld_door = NULL, beoordeeld_op = NULL WHERE id = _id;
  ELSE
    RAISE EXCEPTION 'Deze weekstaat is al ingediend.' USING ERRCODE = '23514';
  END IF;
  RETURN _id;
END $$;

CREATE FUNCTION public.stukwerk_weekstaat_beoordelen_v1(_weekstaat_id uuid, _besluit text, _toelichting text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _w record; _profiel uuid; _uitleg text := NULLIF(btrim(COALESCE(_toelichting, '')), '');
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'manager'::public.app_role) THEN RAISE EXCEPTION 'Alleen managers' USING ERRCODE = '42501'; END IF;
  IF _besluit NOT IN ('goedgekeurd','teruggezet') THEN RAISE EXCEPTION 'Ongeldig besluit' USING ERRCODE = '22023'; END IF;
  SELECT * INTO _w FROM public.stukwerk_weekstaten WHERE id = _weekstaat_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Weekstaat niet gevonden' USING ERRCODE = 'P0002'; END IF;
  SELECT id INTO _profiel FROM public.profiles WHERE user_id = auth.uid() LIMIT 1;
  IF _besluit = 'teruggezet' THEN
    IF _w.status = 'teruggezet' THEN RETURN; END IF;
    IF _uitleg IS NULL THEN RAISE EXCEPTION 'Geef een toelichting bij het terugzetten.' USING ERRCODE = '23514'; END IF;
    IF EXISTS (SELECT 1 FROM public.stukwerk_orders o WHERE o.weekstaat_id = _weekstaat_id) THEN
      RAISE EXCEPTION 'Voor deze week bestaat al een order of productiestaat. Terugzetten kan niet meer.' USING ERRCODE = '23514';
    END IF;
  ELSE
    IF _w.status <> 'ingediend' THEN RAISE EXCEPTION 'Alleen een ingediende weekstaat kan worden goedgekeurd.' USING ERRCODE = '23514'; END IF;
    IF EXISTS (SELECT 1 FROM public.stukwerk_bestek_regels r WHERE r.medewerker_id = _w.medewerker_id AND r.opdrachtgever_id = _w.opdrachtgever_id
                AND r.datum BETWEEN _w.week_start AND _w.week_start + 6 AND r.status NOT IN ('goedgekeurd','afgewezen')) THEN
      RAISE EXCEPTION 'Beoordeel eerst alle posten van deze week.' USING ERRCODE = '23514';
    END IF;
  END IF;
  UPDATE public.stukwerk_weekstaten SET status = _besluit, beoordeeld_door = _profiel, beoordeeld_op = now(), toelichting = left(_uitleg, 500) WHERE id = _weekstaat_id;
END $$;

-- 15. Order (inkoop) en productiestaat (verkoop): eenmalig uit goedgekeurde regels
CREATE FUNCTION public.stukwerk_order_maken_v1(_weekstaat_id uuid, _soort text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _w record; _profiel uuid; _id uuid; _prefix text; _jaar text; _volg int; _n int;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'manager'::public.app_role) THEN RAISE EXCEPTION 'Alleen managers' USING ERRCODE = '42501'; END IF;
  IF _soort NOT IN ('inkoop','productiestaat') THEN RAISE EXCEPTION 'Ongeldige soort' USING ERRCODE = '22023'; END IF;
  SELECT * INTO _w FROM public.stukwerk_weekstaten WHERE id = _weekstaat_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Weekstaat niet gevonden' USING ERRCODE = 'P0002'; END IF;
  IF _w.status <> 'goedgekeurd' THEN RAISE EXCEPTION 'Keur eerst de weekstaat goed.' USING ERRCODE = '23514'; END IF;
  IF EXISTS (SELECT 1 FROM public.stukwerk_orders o WHERE o.weekstaat_id = _weekstaat_id AND o.soort = _soort) THEN
    RAISE EXCEPTION 'Voor deze week is dit document al gemaakt.' USING ERRCODE = '23514';
  END IF;
  IF EXISTS (SELECT 1 FROM public.stukwerk_bestek_regels r LEFT JOIN public.stukwerk_bestek_bedragen b ON b.regel_id = r.id
              WHERE r.medewerker_id = _w.medewerker_id AND r.opdrachtgever_id = _w.opdrachtgever_id AND r.datum BETWEEN _w.week_start AND _w.week_start + 6
                AND r.status = 'goedgekeurd' AND r.goedgekeurd_aantal > 0 AND b.regel_id IS NULL) THEN
    RAISE EXCEPTION 'Bij een goedgekeurde post ontbreekt het vastgelegde tarief. Zet de post terug en keur hem opnieuw goed.' USING ERRCODE = '23514';
  END IF;
  SELECT count(*) INTO _n FROM public.stukwerk_bestek_regels r
   WHERE r.medewerker_id = _w.medewerker_id AND r.opdrachtgever_id = _w.opdrachtgever_id AND r.datum BETWEEN _w.week_start AND _w.week_start + 6
     AND r.status = 'goedgekeurd' AND r.goedgekeurd_aantal > 0;
  IF _n = 0 THEN RAISE EXCEPTION 'Deze week heeft geen goedgekeurde productie.' USING ERRCODE = '23514'; END IF;
  _prefix := CASE WHEN _soort = 'inkoop' THEN 'SW' ELSE 'PS' END;
  _jaar := to_char(_w.week_start, 'IYYY');
  PERFORM pg_advisory_xact_lock(hashtext('stukwerk_order_nummer'));
  SELECT COALESCE(max(substring(nummer from '\d+$')::int), 0) + 1 INTO _volg FROM public.stukwerk_orders WHERE nummer LIKE _prefix || '-' || _jaar || '-%';
  SELECT id INTO _profiel FROM public.profiles WHERE user_id = auth.uid() LIMIT 1;
  INSERT INTO public.stukwerk_orders (soort, nummer, weekstaat_id, medewerker_id, opdrachtgever_id, week_start, aangemaakt_door)
  VALUES (_soort, _prefix || '-' || _jaar || '-' || lpad(_volg::text, 4, '0'), _weekstaat_id, _w.medewerker_id, _w.opdrachtgever_id, _w.week_start, _profiel)
  RETURNING id INTO _id;
  INSERT INTO public.stukwerk_order_regels (order_id, regel_id, datum, project_nummer, project_naam, locatie, code, omschrijving, specificatie, eenheid, aantal, tarief, bedrag)
  SELECT _id, r.id, r.datum, pr.nummer, pr.naam, r.locatie, r.code, c.omschrijving, r.specificatie, c.eenheid, r.goedgekeurd_aantal,
         CASE WHEN _soort = 'inkoop' THEN b.inkoop_tarief ELSE b.verkoop_tarief END,
         round(r.goedgekeurd_aantal * CASE WHEN _soort = 'inkoop' THEN b.inkoop_tarief ELSE b.verkoop_tarief END, 2)
    FROM public.stukwerk_bestek_regels r
    JOIN public.stukwerk_bestek_bedragen b ON b.regel_id = r.id
    JOIN public.stukwerk_bestekcodes c ON c.opdrachtgever_id = r.opdrachtgever_id AND c.code = r.code
    JOIN public.projects pr ON pr.id = r.project_id
   WHERE r.medewerker_id = _w.medewerker_id AND r.opdrachtgever_id = _w.opdrachtgever_id AND r.datum BETWEEN _w.week_start AND _w.week_start + 6
     AND r.status = 'goedgekeurd' AND r.goedgekeurd_aantal > 0;
  RETURN _id;
END $$;

CREATE FUNCTION public.stukwerk_order_vrijgeven_v1(_order_id uuid, _aan boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'manager'::public.app_role) THEN RAISE EXCEPTION 'Alleen managers' USING ERRCODE = '42501'; END IF;
  UPDATE public.stukwerk_orders SET vrijgegeven_op = CASE WHEN COALESCE(_aan, false) THEN COALESCE(vrijgegeven_op, now()) END WHERE id = _order_id AND soort = 'inkoop';
  IF NOT FOUND THEN RAISE EXCEPTION 'Inkooporder niet gevonden' USING ERRCODE = 'P0002'; END IF;
END $$;

CREATE FUNCTION public.stukwerk_order_status_v1(_order_id uuid, _status text, _referentie text, _toelichting text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _o record; _ref text := NULLIF(btrim(COALESCE(_referentie, '')), ''); _uitleg text := NULLIF(btrim(COALESCE(_toelichting, '')), '');
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'manager'::public.app_role) THEN RAISE EXCEPTION 'Alleen managers' USING ERRCODE = '42501'; END IF;
  SELECT * INTO _o FROM public.stukwerk_orders WHERE id = _order_id AND soort = 'productiestaat' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Productiestaat niet gevonden' USING ERRCODE = 'P0002'; END IF;
  IF _status = 'verzonden' AND _o.status IN ('concept','afgewezen') THEN
    UPDATE public.stukwerk_orders SET status = 'verzonden', verzonden_op = now(), besluit_op = NULL, afwijs_reden = NULL WHERE id = _order_id;
  ELSIF _status = 'akkoord' AND _o.status = 'verzonden' THEN
    IF _ref IS NULL THEN RAISE EXCEPTION 'Vul het inkoopordernummer in dat je van de opdrachtgever hebt ontvangen.' USING ERRCODE = '23514'; END IF;
    UPDATE public.stukwerk_orders SET status = 'akkoord', besluit_op = now(), inkoopordernummer_opdrachtgever = left(_ref, 80) WHERE id = _order_id;
  ELSIF _status = 'afgewezen' AND _o.status = 'verzonden' THEN
    IF _uitleg IS NULL THEN RAISE EXCEPTION 'Vul de reden van de afwijzing in.' USING ERRCODE = '23514'; END IF;
    UPDATE public.stukwerk_orders SET status = 'afgewezen', besluit_op = now(), afwijs_reden = left(_uitleg, 500) WHERE id = _order_id;
  ELSIF _status = 'gefactureerd' AND _o.status = 'akkoord' THEN
    IF _ref IS NULL THEN RAISE EXCEPTION 'Vul de factuurreferentie in.' USING ERRCODE = '23514'; END IF;
    UPDATE public.stukwerk_orders SET status = 'gefactureerd', gefactureerd_op = now(), factuur_referentie = left(_ref, 80) WHERE id = _order_id;
  ELSE
    RAISE EXCEPTION 'Deze stap kan nu niet. De volgorde is: verzonden, akkoord of afgewezen, daarna gefactureerd.' USING ERRCODE = '23514';
  END IF;
END $$;

-- 16. Smalle leesfuncties voor de monteur: elke aanroep controleert de vrijgave opnieuw
CREATE FUNCTION public.stukwerk_mijn_prijsstatus_v1() RETURNS TABLE(opdrachtgever_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT sm.opdrachtgever_id FROM public.stukwerk_medewerkers sm
   WHERE sm.actief AND auth.uid() IS NOT NULL
     AND sm.medewerker_id IN (SELECT pf.id FROM public.profiles pf WHERE pf.user_id = auth.uid())
     AND public.stukwerk_prijzen_vrij(sm.medewerker_id, sm.opdrachtgever_id)
$$;

CREATE FUNCTION public.stukwerk_mijn_bedragen_v1(_van date, _tot date) RETURNS TABLE(regel_id uuid, tarief numeric, bedrag numeric)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT r.id, x.tarief, round(x.tarief * COALESCE(r.goedgekeurd_aantal, r.uitgevoerd), 2)
    FROM public.stukwerk_bestek_regels r
    LEFT JOIN public.stukwerk_bestek_bedragen b ON b.regel_id = r.id
    CROSS JOIN LATERAL (SELECT COALESCE(b.inkoop_tarief, public.stukwerk_bestek_tarief(r.opdrachtgever_id, r.medewerker_id, r.code, r.datum)) AS tarief) x
   WHERE auth.uid() IS NOT NULL
     AND r.medewerker_id IN (SELECT pf.id FROM public.profiles pf WHERE pf.user_id = auth.uid())
     AND r.datum BETWEEN _van AND _tot
     AND public.stukwerk_prijzen_vrij(r.medewerker_id, r.opdrachtgever_id)
$$;

CREATE FUNCTION public.stukwerk_mijn_orders_v1() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'id', o.id, 'nummer', o.nummer, 'week_start', o.week_start, 'vrijgegeven_op', o.vrijgegeven_op, 'aangemaakt_op', o.aangemaakt_op,
      'regels', (SELECT COALESCE(jsonb_agg(jsonb_build_object('datum', x.datum, 'project_nummer', x.project_nummer, 'project_naam', x.project_naam, 'locatie', x.locatie,
                   'code', x.code, 'omschrijving', x.omschrijving, 'specificatie', x.specificatie, 'eenheid', x.eenheid, 'aantal', x.aantal, 'tarief', x.tarief, 'bedrag', x.bedrag)
                   ORDER BY x.datum, x.code), '[]'::jsonb) FROM public.stukwerk_order_regels x WHERE x.order_id = o.id)
    ) ORDER BY o.week_start DESC), '[]'::jsonb)
    FROM public.stukwerk_orders o
   WHERE auth.uid() IS NOT NULL AND o.soort = 'inkoop' AND o.vrijgegeven_op IS NOT NULL
     AND o.medewerker_id IN (SELECT pf.id FROM public.profiles pf WHERE pf.user_id = auth.uid())
     AND public.stukwerk_prijzen_vrij(o.medewerker_id, o.opdrachtgever_id)
$$;

-- 17. Rechten op functies
REVOKE ALL ON FUNCTION public.stukwerk_prijzen_vrij(uuid, uuid), public.stukwerk_bestek_tarief(uuid, uuid, text, date), public.stukwerk_week_status(uuid, uuid, date),
  public.stukwerk_aantal_ok(text, numeric), public.stukwerk_bestek_regel_bescherm(), public.stukwerk_melding_geen_bestek() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.stukwerk_contract_koppelen_v1(uuid, uuid, text, text, date), public.stukwerk_contract_verwijderen_v1(uuid, uuid), public.stukwerk_prijzen_tonen_v1(uuid, uuid, boolean),
  public.stukwerk_bestek_regel_opslaan_v1(uuid, uuid, text, numeric, text, text), public.stukwerk_bestek_regel_verwijderen_v1(uuid), public.stukwerk_bestek_invullen_v1(uuid, jsonb, boolean, text),
  public.stukwerk_bestek_meerwerk_v1(uuid, text), public.stukwerk_bestek_beoordelen_v1(uuid, text, numeric, text), public.stukwerk_weekstaat_indienen_v1(uuid, date),
  public.stukwerk_weekstaat_beoordelen_v1(uuid, text, text), public.stukwerk_order_maken_v1(uuid, text), public.stukwerk_order_vrijgeven_v1(uuid, boolean),
  public.stukwerk_order_status_v1(uuid, text, text, text), public.stukwerk_mijn_prijsstatus_v1(), public.stukwerk_mijn_bedragen_v1(date, date), public.stukwerk_mijn_orders_v1() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.stukwerk_contract_koppelen_v1(uuid, uuid, text, text, date), public.stukwerk_contract_verwijderen_v1(uuid, uuid), public.stukwerk_prijzen_tonen_v1(uuid, uuid, boolean),
  public.stukwerk_bestek_regel_opslaan_v1(uuid, uuid, text, numeric, text, text), public.stukwerk_bestek_regel_verwijderen_v1(uuid), public.stukwerk_bestek_invullen_v1(uuid, jsonb, boolean, text),
  public.stukwerk_bestek_meerwerk_v1(uuid, text), public.stukwerk_bestek_beoordelen_v1(uuid, text, numeric, text), public.stukwerk_weekstaat_indienen_v1(uuid, date),
  public.stukwerk_weekstaat_beoordelen_v1(uuid, text, text), public.stukwerk_order_maken_v1(uuid, text), public.stukwerk_order_vrijgeven_v1(uuid, boolean),
  public.stukwerk_order_status_v1(uuid, text, text, text), public.stukwerk_mijn_prijsstatus_v1(), public.stukwerk_mijn_bedragen_v1(date, date), public.stukwerk_mijn_orders_v1() TO authenticated, service_role;