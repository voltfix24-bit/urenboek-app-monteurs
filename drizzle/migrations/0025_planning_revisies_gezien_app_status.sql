CREATE SEQUENCE IF NOT EXISTS public.planning_revisie_seq;

CREATE TABLE public.planning_revisies (
  medewerker_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  datum date NOT NULL,
  revisie bigint NOT NULL,
  soort text NOT NULL CHECK (soort IN ('gewijzigd','vervallen')),
  gewijzigd_op timestamptz NOT NULL DEFAULT now(),
  txid bigint NOT NULL,
  PRIMARY KEY (medewerker_id, datum)
);
COMMENT ON TABLE public.planning_revisies IS 'Per medewerker en dag de laatste wijziging van de gepubliceerde planning (alleen metadata). Alleen geschreven door triggers op planning.';

CREATE TABLE public.planning_gezien (
  medewerker_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  datum date NOT NULL,
  revisie bigint NOT NULL,
  gezien_op timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (medewerker_id, datum)
);
COMMENT ON TABLE public.planning_gezien IS 'Welke planningsrevisie van een eigen dag de medewerker heeft geopend. Alleen geschreven via planning_dag_gezien_v1 en planning_alles_gezien_v1.';

CREATE TABLE public.medewerker_app_status (
  medewerker_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  app_versie text CHECK (app_versie IS NULL OR app_versie ~ '^[0-9A-Za-z._-]{1,40}$'),
  versie_gemeld_op timestamptz,
  planning_sync_op timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.medewerker_app_status IS 'Laatst gemelde appversie en laatste geslaagde planningssync per medewerker; geen toestelgegevens. Alleen geschreven via meld_app_status_v1.';

ALTER TABLE public.planning_revisies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.planning_gezien ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.medewerker_app_status ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Eigen planningsrevisies lezen" ON public.planning_revisies FOR SELECT TO authenticated
  USING (medewerker_id IN (SELECT p.id FROM public.profiles p WHERE p.user_id = auth.uid()));
CREATE POLICY "Managers lezen planningsrevisies" ON public.planning_revisies FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'manager'::public.app_role));
CREATE POLICY "Onderaannemer leest revisies eigen monteurs" ON public.planning_revisies FOR SELECT TO authenticated
  USING (public.is_onderaannemer_van(auth.uid(), medewerker_id));

CREATE POLICY "Eigen bekeken-status lezen" ON public.planning_gezien FOR SELECT TO authenticated
  USING (medewerker_id IN (SELECT p.id FROM public.profiles p WHERE p.user_id = auth.uid()));
CREATE POLICY "Managers lezen bekeken-status" ON public.planning_gezien FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'manager'::public.app_role));

CREATE POLICY "Eigen app-status lezen" ON public.medewerker_app_status FOR SELECT TO authenticated
  USING (medewerker_id IN (SELECT p.id FROM public.profiles p WHERE p.user_id = auth.uid()));
CREATE POLICY "Managers lezen app-status" ON public.medewerker_app_status FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'manager'::public.app_role));

REVOKE ALL ON TABLE public.planning_revisies, public.planning_gezien, public.medewerker_app_status FROM PUBLIC, anon, authenticated;
GRANT SELECT (medewerker_id, datum, revisie, soort, gewijzigd_op) ON public.planning_revisies TO authenticated;
GRANT SELECT ON public.planning_gezien, public.medewerker_app_status TO authenticated;
REVOKE ALL ON SEQUENCE public.planning_revisie_seq FROM PUBLIC, anon, authenticated;

-- Eén revisie per medewerker en dag per transactie, voor elke schrijfbron van de gepubliceerde planning.
CREATE OR REPLACE FUNCTION public.planning_revisie_bijhouden()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  _m uuid[];
  _d date[];
BEGIN
  IF TG_OP = 'INSERT' THEN
    SELECT array_agg(s.medewerker_id), array_agg(s.datum) INTO _m, _d
      FROM (SELECT DISTINCT n.medewerker_id, n.datum FROM new_rows n) s;
  ELSIF TG_OP = 'DELETE' THEN
    SELECT array_agg(s.medewerker_id), array_agg(s.datum) INTO _m, _d
      FROM (SELECT DISTINCT o.medewerker_id, o.datum FROM old_rows o) s;
  ELSE
    SELECT array_agg(s.medewerker_id), array_agg(s.datum) INTO _m, _d
      FROM (
        SELECT n.medewerker_id, n.datum FROM new_rows n JOIN old_rows o ON o.id = n.id
         WHERE (n.medewerker_id, n.datum, n.project_id, n.starttijd, n.eindtijd, n.activiteit, n.werklocatie, n.contactpersoon, n.contact_telefoon, n.collega_ids, n.notitie, n.external_deleted_at)
               IS DISTINCT FROM
               (o.medewerker_id, o.datum, o.project_id, o.starttijd, o.eindtijd, o.activiteit, o.werklocatie, o.contactpersoon, o.contact_telefoon, o.collega_ids, o.notitie, o.external_deleted_at)
        UNION
        SELECT o.medewerker_id, o.datum FROM new_rows n JOIN old_rows o ON o.id = n.id
         WHERE (n.medewerker_id, n.datum, n.project_id, n.starttijd, n.eindtijd, n.activiteit, n.werklocatie, n.contactpersoon, n.contact_telefoon, n.collega_ids, n.notitie, n.external_deleted_at)
               IS DISTINCT FROM
               (o.medewerker_id, o.datum, o.project_id, o.starttijd, o.eindtijd, o.activiteit, o.werklocatie, o.contactpersoon, o.contact_telefoon, o.collega_ids, o.notitie, o.external_deleted_at)
      ) s;
  END IF;

  IF _m IS NULL THEN
    RETURN NULL;
  END IF;

  INSERT INTO public.planning_revisies AS r (medewerker_id, datum, revisie, soort, gewijzigd_op, txid)
  SELECT g.m, g.d, nextval('public.planning_revisie_seq'),
         CASE WHEN EXISTS (SELECT 1 FROM public.planning p WHERE p.medewerker_id = g.m AND p.datum = g.d AND p.external_deleted_at IS NULL)
              THEN 'gewijzigd' ELSE 'vervallen' END,
         now(), txid_current()
    FROM unnest(_m, _d) AS g(m, d)
   WHERE EXISTS (SELECT 1 FROM public.profiles pf WHERE pf.id = g.m)
  ON CONFLICT (medewerker_id, datum) DO UPDATE
     SET revisie = CASE WHEN r.txid = EXCLUDED.txid THEN r.revisie ELSE EXCLUDED.revisie END,
         soort = EXCLUDED.soort,
         gewijzigd_op = EXCLUDED.gewijzigd_op,
         txid = EXCLUDED.txid
   WHERE r.txid <> EXCLUDED.txid OR r.soort <> EXCLUDED.soort;
  RETURN NULL;
END $$;

CREATE TRIGGER planning_revisie_na_insert AFTER INSERT ON public.planning
  REFERENCING NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION public.planning_revisie_bijhouden();
CREATE TRIGGER planning_revisie_na_update AFTER UPDATE ON public.planning
  REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION public.planning_revisie_bijhouden();
CREATE TRIGGER planning_revisie_na_delete AFTER DELETE ON public.planning
  REFERENCING OLD TABLE AS old_rows FOR EACH STATEMENT EXECUTE FUNCTION public.planning_revisie_bijhouden();

-- Zet de bestaande gelezen-status alleen als elke wijziging vanaf vandaag is bekeken en de laatste publicatie door een revisie is gedekt.
CREATE OR REPLACE FUNCTION public.planning_gelezen_bijwerken(_mid uuid)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  UPDATE public.planning_gelezen g SET gelezen_op = now()
   WHERE g.medewerker_id = _mid
     AND g.laatst_gepubliceerd_op IS NOT NULL
     AND (g.gelezen_op IS NULL OR g.gelezen_op < g.laatst_gepubliceerd_op)
     AND g.laatst_gepubliceerd_op <= (SELECT max(r.gewijzigd_op) FROM public.planning_revisies r WHERE r.medewerker_id = _mid)
     AND NOT EXISTS (
       SELECT 1 FROM public.planning_revisies r
         LEFT JOIN public.planning_gezien z ON z.medewerker_id = r.medewerker_id AND z.datum = r.datum
        WHERE r.medewerker_id = _mid
          AND r.datum >= (now() AT TIME ZONE 'Europe/Amsterdam')::date
          AND COALESCE(z.revisie, 0) < r.revisie);
$$;

CREATE OR REPLACE FUNCTION public.planning_dag_gezien_v1(_datum date, _revisie bigint)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  _mid uuid;
  _nu bigint;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Niet ingelogd' USING ERRCODE = '42501'; END IF;
  IF _datum IS NULL OR _revisie IS NULL THEN RAISE EXCEPTION 'Ongeldige invoer' USING ERRCODE = '22023'; END IF;
  SELECT id INTO _mid FROM public.profiles WHERE user_id = auth.uid() LIMIT 1;
  IF _mid IS NULL THEN RAISE EXCEPTION 'Geen profiel gevonden' USING ERRCODE = '42501'; END IF;

  SELECT r.revisie INTO _nu FROM public.planning_revisies r WHERE r.medewerker_id = _mid AND r.datum = _datum FOR SHARE;
  IF _nu IS NULL THEN RETURN jsonb_build_object('ok', false, 'reden', 'onbekend'); END IF;
  IF _nu <> _revisie THEN RETURN jsonb_build_object('ok', false, 'reden', 'nieuwere_versie', 'revisie', _nu); END IF;

  INSERT INTO public.planning_gezien AS z (medewerker_id, datum, revisie, gezien_op)
  VALUES (_mid, _datum, _revisie, now())
  ON CONFLICT (medewerker_id, datum) DO UPDATE SET revisie = EXCLUDED.revisie, gezien_op = EXCLUDED.gezien_op
   WHERE z.revisie < EXCLUDED.revisie;
  PERFORM public.planning_gelezen_bijwerken(_mid);
  RETURN jsonb_build_object('ok', true, 'revisie', _revisie);
END $$;

CREATE OR REPLACE FUNCTION public.planning_alles_gezien_v1(_tot_revisie bigint)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  _mid uuid;
  _n int;
  _open int;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Niet ingelogd' USING ERRCODE = '42501'; END IF;
  IF _tot_revisie IS NULL THEN RAISE EXCEPTION 'Ongeldige invoer' USING ERRCODE = '22023'; END IF;
  SELECT id INTO _mid FROM public.profiles WHERE user_id = auth.uid() LIMIT 1;
  IF _mid IS NULL THEN RAISE EXCEPTION 'Geen profiel gevonden' USING ERRCODE = '42501'; END IF;

  INSERT INTO public.planning_gezien AS z (medewerker_id, datum, revisie, gezien_op)
  SELECT r.medewerker_id, r.datum, r.revisie, now()
    FROM public.planning_revisies r
   WHERE r.medewerker_id = _mid AND r.revisie <= _tot_revisie
  ON CONFLICT (medewerker_id, datum) DO UPDATE SET revisie = EXCLUDED.revisie, gezien_op = EXCLUDED.gezien_op
   WHERE z.revisie < EXCLUDED.revisie;
  GET DIAGNOSTICS _n = ROW_COUNT;
  PERFORM public.planning_gelezen_bijwerken(_mid);

  SELECT count(*)::int INTO _open
    FROM public.planning_revisies r
    LEFT JOIN public.planning_gezien g ON g.medewerker_id = r.medewerker_id AND g.datum = r.datum
   WHERE r.medewerker_id = _mid
     AND r.datum >= (now() AT TIME ZONE 'Europe/Amsterdam')::date
     AND COALESCE(g.revisie, 0) < r.revisie;
  RETURN jsonb_build_object('ok', true, 'aantal', _n, 'open', _open);
END $$;

CREATE OR REPLACE FUNCTION public.meld_app_status_v1(_versie text, _planning_gesynct boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  _mid uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Niet ingelogd' USING ERRCODE = '42501'; END IF;
  IF _versie IS NULL OR _versie !~ '^[0-9A-Za-z._-]{1,40}$' THEN RAISE EXCEPTION 'Ongeldige versie' USING ERRCODE = '22023'; END IF;
  SELECT id INTO _mid FROM public.profiles WHERE user_id = auth.uid() LIMIT 1;
  IF _mid IS NULL THEN RAISE EXCEPTION 'Geen profiel gevonden' USING ERRCODE = '42501'; END IF;

  INSERT INTO public.medewerker_app_status AS s (medewerker_id, app_versie, versie_gemeld_op, planning_sync_op, updated_at)
  VALUES (_mid, _versie, now(), CASE WHEN COALESCE(_planning_gesynct, false) THEN now() END, now())
  ON CONFLICT (medewerker_id) DO UPDATE
     SET app_versie = EXCLUDED.app_versie,
         versie_gemeld_op = EXCLUDED.versie_gemeld_op,
         planning_sync_op = COALESCE(EXCLUDED.planning_sync_op, s.planning_sync_op),
         updated_at = now();
END $$;

CREATE OR REPLACE FUNCTION public.get_app_status_overzicht_v1()
RETURNS TABLE(medewerker_id uuid, app_versie text, versie_gemeld_op timestamptz, planning_sync_op timestamptz,
              wijzigingen_open integer, wijzigingen_totaal integer, laatste_wijziging_op timestamptz, laatst_gezien_op timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT pf.id, s.app_versie, s.versie_gemeld_op, s.planning_sync_op,
         (SELECT count(*)::int FROM public.planning_revisies r
            LEFT JOIN public.planning_gezien z ON z.medewerker_id = r.medewerker_id AND z.datum = r.datum
           WHERE r.medewerker_id = pf.id AND r.datum >= (now() AT TIME ZONE 'Europe/Amsterdam')::date AND COALESCE(z.revisie, 0) < r.revisie),
         (SELECT count(*)::int FROM public.planning_revisies r
           WHERE r.medewerker_id = pf.id AND r.datum >= (now() AT TIME ZONE 'Europe/Amsterdam')::date),
         (SELECT max(r.gewijzigd_op) FROM public.planning_revisies r
           WHERE r.medewerker_id = pf.id AND r.datum >= (now() AT TIME ZONE 'Europe/Amsterdam')::date),
         (SELECT max(z.gezien_op) FROM public.planning_gezien z WHERE z.medewerker_id = pf.id)
    FROM public.profiles pf
    LEFT JOIN public.medewerker_app_status s ON s.medewerker_id = pf.id
   WHERE public.has_role(auth.uid(), 'manager'::public.app_role);
$$;

REVOKE ALL ON FUNCTION public.planning_revisie_bijhouden() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.planning_gelezen_bijwerken(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.planning_dag_gezien_v1(date, bigint) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.planning_alles_gezien_v1(bigint) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.meld_app_status_v1(text, boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_app_status_overzicht_v1() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.planning_dag_gezien_v1(date, bigint) TO authenticated;
GRANT EXECUTE ON FUNCTION public.planning_alles_gezien_v1(bigint) TO authenticated;
GRANT EXECUTE ON FUNCTION public.meld_app_status_v1(text, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_app_status_overzicht_v1() TO authenticated;

ALTER PUBLICATION supabase_realtime ADD TABLE public.planning_revisies;