CREATE OR REPLACE FUNCTION public.get_mijn_planning_v1(_van date, _tot date)
RETURNS TABLE(id uuid, datum date, starttijd time, eindtijd time, project_id uuid, project_naam text, project_nummer text, straat text, postcode text, stad text, adres text, werklocatie text, contactpersoon text, contact_telefoon text, activiteit text, collega_ids uuid[], updated_at timestamptz, opdrachtgever_id uuid, opdrachtgever_naam text, opdrachtgever_rang integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH rang AS (
    SELECT o.id, (row_number() OVER (ORDER BY o.created_at, o.id))::int - 1 AS r FROM opdrachtgevers o
  )
  SELECT p.id, p.datum, p.starttijd, p.eindtijd, p.project_id, pr.naam, pr.nummer, pr.straat, pr.postcode, pr.stad, pr.adres,
         p.werklocatie, p.contactpersoon, p.contact_telefoon, p.activiteit, p.collega_ids, p.updated_at,
         o.id, o.naam, rang.r
  FROM planning p
  JOIN projects pr ON pr.id = p.project_id
  LEFT JOIN opdrachtgevers o ON o.id = pr.opdrachtgever_id
  LEFT JOIN rang ON rang.id = o.id
  WHERE p.medewerker_id IN (SELECT pf.id FROM profiles pf WHERE pf.user_id = auth.uid())
    AND p.datum BETWEEN _van AND _tot
    AND p.external_deleted_at IS NULL
  ORDER BY p.datum, p.starttijd;
$$;
REVOKE ALL ON FUNCTION public.get_mijn_planning_v1(date, date) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_mijn_planning_v1(date, date) TO authenticated;