ALTER TABLE public.stukwerk_orders DROP CONSTRAINT stukwerk_orders_status_check;
ALTER TABLE public.stukwerk_orders ADD CONSTRAINT stukwerk_orders_status_check CHECK (status IN ('concept','verzonden','akkoord','afgewezen','inkooporder_ontvangen','gefactureerd'));
ALTER TABLE public.stukwerk_orders ADD COLUMN inkooporder_ontvangen_op timestamptz;
ALTER TABLE public.stukwerk_orders ADD CONSTRAINT stukwerk_orders_factuur_na_po CHECK (status <> 'gefactureerd' OR inkoopordernummer_opdrachtgever IS NOT NULL);

CREATE OR REPLACE FUNCTION public.stukwerk_order_status_v1(_order_id uuid, _status text, _referentie text, _toelichting text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _o record; _ref text := NULLIF(btrim(COALESCE(_referentie, '')), ''); _uitleg text := NULLIF(btrim(COALESCE(_toelichting, '')), '');
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'manager'::public.app_role) THEN RAISE EXCEPTION 'Alleen managers' USING ERRCODE = '42501'; END IF;
  SELECT * INTO _o FROM public.stukwerk_orders WHERE id = _order_id AND soort = 'productiestaat' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Productiestaat niet gevonden' USING ERRCODE = 'P0002'; END IF;
  IF _status = 'verzonden' AND _o.status IN ('concept','afgewezen') THEN
    UPDATE public.stukwerk_orders SET status = 'verzonden', verzonden_op = now(), besluit_op = NULL, afwijs_reden = NULL WHERE id = _order_id;
  ELSIF _status = 'akkoord' AND _o.status = 'verzonden' THEN
    UPDATE public.stukwerk_orders SET status = 'akkoord', besluit_op = now() WHERE id = _order_id;
  ELSIF _status = 'afgewezen' AND _o.status = 'verzonden' THEN
    IF _uitleg IS NULL THEN RAISE EXCEPTION 'Vul de reden van de afwijzing in.' USING ERRCODE = '23514'; END IF;
    UPDATE public.stukwerk_orders SET status = 'afgewezen', besluit_op = now(), afwijs_reden = left(_uitleg, 500) WHERE id = _order_id;
  ELSIF _status = 'inkooporder_ontvangen' AND _o.status = 'akkoord' THEN
    IF _ref IS NULL THEN RAISE EXCEPTION 'Vul het inkoopordernummer in dat je van de opdrachtgever hebt ontvangen.' USING ERRCODE = '23514'; END IF;
    UPDATE public.stukwerk_orders SET status = 'inkooporder_ontvangen', inkooporder_ontvangen_op = now(), inkoopordernummer_opdrachtgever = left(_ref, 80) WHERE id = _order_id;
  ELSIF _status = 'gefactureerd' AND _o.status = 'inkooporder_ontvangen' THEN
    IF _o.inkoopordernummer_opdrachtgever IS NULL THEN RAISE EXCEPTION 'Leg eerst het ontvangen inkoopordernummer vast.' USING ERRCODE = '23514'; END IF;
    IF _ref IS NULL THEN RAISE EXCEPTION 'Vul de factuurreferentie in.' USING ERRCODE = '23514'; END IF;
    UPDATE public.stukwerk_orders SET status = 'gefactureerd', gefactureerd_op = now(), factuur_referentie = left(_ref, 80) WHERE id = _order_id;
  ELSE
    RAISE EXCEPTION 'Deze stap kan nu niet. De volgorde is: verzonden, akkoord of afgewezen, inkooporder ontvangen, daarna gefactureerd.' USING ERRCODE = '23514';
  END IF;
END $$;

CREATE FUNCTION public.stukwerk_mijn_prijslijst_v1() RETURNS TABLE(opdrachtgever_id uuid, code text, omschrijving text, eenheid text, volgorde integer, tarief numeric, geldig_vanaf date)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT c.opdrachtgever_id, c.code, c.omschrijving, c.eenheid, c.volgorde, t.tarief, t.geldig_vanaf
    FROM public.stukwerk_medewerkers sm
    JOIN public.stukwerk_bestekcodes c ON c.opdrachtgever_id = sm.opdrachtgever_id AND c.actief
    LEFT JOIN LATERAL (
      SELECT x.tarief, x.geldig_vanaf FROM public.stukwerk_bestek_tarieven x
       WHERE x.opdrachtgever_id = c.opdrachtgever_id AND x.code = c.code AND x.medewerker_id = sm.medewerker_id
         AND x.geldig_vanaf <= (CURRENT_TIMESTAMP AT TIME ZONE 'Europe/Amsterdam')::date
       ORDER BY x.geldig_vanaf DESC LIMIT 1) t ON true
   WHERE sm.actief AND auth.uid() IS NOT NULL
     AND sm.medewerker_id IN (SELECT pf.id FROM public.profiles pf WHERE pf.user_id = auth.uid())
     AND public.stukwerk_prijzen_vrij(sm.medewerker_id, sm.opdrachtgever_id)
   ORDER BY c.opdrachtgever_id, c.volgorde
$$;
REVOKE ALL ON FUNCTION public.stukwerk_mijn_prijslijst_v1() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.stukwerk_mijn_prijslijst_v1() TO authenticated, service_role;