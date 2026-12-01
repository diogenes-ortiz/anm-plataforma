-- ═══════════════════════════════════════════════════════════════════════════
-- ANM · Socios internos
-- Crea la fila 'socios' (tareas y notas que ven SOLO los socios) y hace que la
-- base solo se la entregue a quienes tienen rol owner o socio en anm_access.
-- Correr una vez en Supabase → SQL Editor → New query → pegar → Run.
-- ═══════════════════════════════════════════════════════════════════════════
insert into public.anm_state (id, data) values ('socios', '{}'::jsonb) on conflict (id) do nothing;

-- Mientras no se corra el paso B (fase1b), las otras filas siguen como están.
drop policy if exists "anm leer"      on public.anm_state;
drop policy if exists "anm crear"     on public.anm_state;
drop policy if exists "anm modificar" on public.anm_state;
create policy "anm leer" on public.anm_state for select to anon, authenticated
  using (case when id = 'socios' then coalesce(public.anm_role() in ('owner','socio'), false) else true end);
create policy "anm crear" on public.anm_state for insert to anon, authenticated
  with check (id in ('main','ops','growth','team') or (id = 'socios' and coalesce(public.anm_role() in ('owner','socio'), false)));
create policy "anm modificar" on public.anm_state for update to anon, authenticated
  using (id in ('main','ops','growth','team') or (id = 'socios' and coalesce(public.anm_role() in ('owner','socio'), false)))
  with check (id in ('main','ops','growth','team') or (id = 'socios' and coalesce(public.anm_role() in ('owner','socio'), false)));

-- Para cuando se corra el paso B: la misma regla dentro de anm_puede
create or replace function public.anm_puede(fila text) returns boolean
language sql stable security definer set search_path = public as $$
  select case
    when fila in ('main','socios') then coalesce(public.anm_role() in ('owner','socio'), false)
    when fila = 'growth' then coalesce(public.anm_role() in ('owner','socio','equipo','ventas'), false)
    when fila = 'ops'    then coalesce(public.anm_role() in ('owner','socio','equipo','invitado'), false)
    when fila = 'team'   then public.anm_role() is not null
    else false end;
$$;

select id from public.anm_state order by id;
