CREATE FUNCTION public.stukwerk_weekstaat_meerwerk_gemeld() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.status = 'ingediend' AND EXISTS (
    SELECT 1 FROM public.stukwerk_bestek_regels r
     WHERE r.medewerker_id = NEW.medewerker_id AND r.opdrachtgever_id = NEW.opdrachtgever_id
       AND r.datum BETWEEN NEW.week_start AND NEW.week_start + 6
       AND r.uitgevoerd > COALESCE(r.gepland, 0) AND r.meerwerk_gemeld IS DISTINCT FROM true) THEN
    RAISE EXCEPTION 'Meld eerst het extra werk bij de uitvoerder en vul in bij wie. Daarna kun je de weekstaat indienen.' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.stukwerk_weekstaat_meerwerk_gemeld() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER stukwerk_weekstaat_meerwerk_gemeld BEFORE INSERT OR UPDATE OF status ON public.stukwerk_weekstaten FOR EACH ROW EXECUTE FUNCTION public.stukwerk_weekstaat_meerwerk_gemeld();

CREATE INDEX stukwerk_bestek_regels_code_idx ON public.stukwerk_bestek_regels (opdrachtgever_id, code);
CREATE INDEX stukwerk_bestek_regels_beoordeeld_door_idx ON public.stukwerk_bestek_regels (beoordeeld_door);
CREATE INDEX stukwerk_bestek_regels_meerwerk_door_idx ON public.stukwerk_bestek_regels (meerwerk_door);
CREATE INDEX stukwerk_bestek_tarieven_code_idx ON public.stukwerk_bestek_tarieven (opdrachtgever_id, code);
CREATE INDEX stukwerk_bestek_tarieven_created_by_idx ON public.stukwerk_bestek_tarieven (created_by);
CREATE INDEX stukwerk_bestek_bedragen_bevroren_door_idx ON public.stukwerk_bestek_bedragen (bevroren_door);
CREATE INDEX stukwerk_orders_weekstaat_idx ON public.stukwerk_orders (weekstaat_id);
CREATE INDEX stukwerk_orders_opdrachtgever_idx ON public.stukwerk_orders (opdrachtgever_id);
CREATE INDEX stukwerk_orders_aangemaakt_door_idx ON public.stukwerk_orders (aangemaakt_door);
CREATE INDEX stukwerk_weekstaten_opdrachtgever_idx ON public.stukwerk_weekstaten (opdrachtgever_id);
CREATE INDEX stukwerk_weekstaten_beoordeeld_door_idx ON public.stukwerk_weekstaten (beoordeeld_door);
CREATE INDEX stukwerk_contracten_geupload_door_idx ON public.stukwerk_contracten (geupload_door);
CREATE INDEX stukwerk_contracten_prijzen_tonen_door_idx ON public.stukwerk_contracten (prijzen_tonen_door);