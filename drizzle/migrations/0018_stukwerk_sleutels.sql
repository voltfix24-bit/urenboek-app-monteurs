
CREATE OR REPLACE FUNCTION public.get_stukwerk_sleutels_v1()
RETURNS TABLE(medewerker_id uuid, project_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT sm.medewerker_id, pr.id
  FROM public.stukwerk_medewerkers sm
  JOIN public.projects pr ON pr.opdrachtgever_id = sm.opdrachtgever_id
  WHERE sm.actief AND auth.uid() IS NOT NULL AND (
    public.has_role(auth.uid(), 'manager'::public.app_role)
    OR public.has_role(auth.uid(), 'uitvoerder'::public.app_role)
    OR public.has_role(auth.uid(), 'wv'::public.app_role)
    OR sm.medewerker_id IN (SELECT pf.id FROM public.profiles pf WHERE pf.user_id = auth.uid())
  );
$$;
REVOKE EXECUTE ON FUNCTION public.get_stukwerk_sleutels_v1() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_stukwerk_sleutels_v1() TO authenticated, service_role;
