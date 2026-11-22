-- Validator — schema (proyecto de Supabase nuevo para el venture)
-- Corre esto completo en el SQL Editor de tu proyecto de Supabase
-- (Project → SQL Editor → New query → pega y ejecuta). Es idempotente:
-- se puede volver a correr entero sin romper nada.
--
-- Reglas aprendidas en semanas anteriores, aplicadas desde el inicio:
-- 1. Ninguna policy de `profiles` consulta `profiles` (recursión infinita,
--    bug real de w06): todas usan my_org_id(), security definer.
-- 2. Supabase da EXECUTE a anon/authenticated por default privileges en
--    funciones nuevas de `public`: revocar solo de `public` NO basta (bug
--    real de w08). Toda función revoca de `public, anon` explícitamente y
--    solo concede a `authenticated` si es un RPC.
-- 3. Policies con `to authenticated` explícito: sin rol, anon recibe
--    "permission denied for my_org_id" en vez de [] (w08).

-- ============================================================
-- Feature 1: organizaciones (mismo patrón que w09-w11). Esta semana una
-- sola persona (quien funda) carga y revisa (Blueprint, condición 2): no
-- hay columna de rol ni flujo de segunda revisión.
-- ============================================================

create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  join_code text not null unique check (join_code ~ '^[A-Z2-9]{3}-[A-Z2-9]{3}$'),
  created_at timestamptz not null default now()
);

alter table public.organizations enable row level security;

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  org_id uuid not null references public.organizations (id) on delete cascade,
  email text not null,
  display_name text,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

-- SECURITY DEFINER a propósito: rompe el ciclo de RLS de profiles.
create or replace function public.my_org_id()
returns uuid
language sql
security definer
stable
set search_path = public
as $$
  select org_id from public.profiles where id = auth.uid();
$$;

revoke all on function public.my_org_id() from public, anon;
grant execute on function public.my_org_id() to authenticated;

drop policy if exists "members select own org profiles" on public.profiles;
create policy "members select own org profiles"
  on public.profiles for select
  to authenticated
  using (org_id = public.my_org_id());

drop policy if exists "members select own org" on public.organizations;
create policy "members select own org"
  on public.organizations for select
  to authenticated
  using (id = public.my_org_id());

-- Sin policies de escritura en organizations/profiles: create_org() y
-- join_org() (security definer) son la única puerta.
revoke all on public.organizations, public.profiles from anon;
revoke insert, update, delete, truncate on public.organizations, public.profiles from authenticated;

create or replace function public.generar_join_code()
returns text
language plpgsql
as $$
declare
  alfabeto text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; -- sin O/0, I/1
  salida text := '';
  i int;
begin
  for i in 1..6 loop
    if i = 4 then
      salida := salida || '-';
    end if;
    salida := salida || substr(alfabeto, 1 + floor(random() * length(alfabeto))::int, 1);
  end loop;
  return salida;
end;
$$;

revoke all on function public.generar_join_code() from public, anon, authenticated;

create or replace function public.create_org(p_name text)
returns table (org_id uuid, join_code text)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org_id uuid;
  v_code text;
  v_intentos int := 0;
begin
  if auth.uid() is null then
    raise exception 'Se requiere sesión.';
  end if;

  if exists (select 1 from public.profiles where id = auth.uid()) then
    raise exception 'Ya perteneces a una organización.';
  end if;

  loop
    v_code := public.generar_join_code();
    begin
      insert into public.organizations (name, join_code) values (trim(p_name), v_code)
        returning id into v_org_id;
      exit;
    exception when unique_violation then
      v_intentos := v_intentos + 1;
      if v_intentos >= 5 then
        raise exception 'No se pudo generar un código único. Intenta de nuevo.';
      end if;
    end;
  end loop;

  insert into public.profiles (id, org_id, email, display_name)
  values (
    auth.uid(),
    v_org_id,
    auth.jwt() ->> 'email',
    auth.jwt() -> 'user_metadata' ->> 'full_name'
  );

  return query select v_org_id, v_code;
end;
$$;

revoke all on function public.create_org(text) from public, anon;
grant execute on function public.create_org(text) to authenticated;

create or replace function public.join_org(p_join_code text)
returns table (org_id uuid)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Se requiere sesión.';
  end if;

  if exists (select 1 from public.profiles where id = auth.uid()) then
    raise exception 'Ya perteneces a una organización.';
  end if;

  select o.id into v_org_id from public.organizations o where o.join_code = upper(trim(p_join_code));
  if v_org_id is null then
    raise exception 'Código no encontrado. Verifica que esté bien escrito.';
  end if;

  insert into public.profiles (id, org_id, email, display_name)
  values (
    auth.uid(),
    v_org_id,
    auth.jwt() ->> 'email',
    auth.jwt() -> 'user_metadata' ->> 'full_name'
  );

  return query select v_org_id;
end;
$$;

revoke all on function public.join_org(text) from public, anon;
grant execute on function public.join_org(text) to authenticated;

-- ============================================================
-- Feature 1: tablas de evidencia, hallazgos y decisiones. Se crean desde
-- ahora con RLS y solo lectura dentro de la propia org; las puertas de
-- escritura llegan con su feature (carga en la 2, hallazgos en la 3,
-- decisiones en la 4). Hasta entonces el cliente no escribe nada.
-- ============================================================

-- Cada carga aceptada es una fila nueva. Nunca se actualiza ni se borra
-- (Feature 2 agrega el trigger que lo impide).
create table if not exists public.evidence_versions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  uploaded_by uuid not null references auth.users (id),
  uploaded_at timestamptz not null default now(),
  source_filename text not null check (char_length(source_filename) between 1 and 200),
  -- Filas válidas, cada una con su número de fila en el archivo original
  -- (procedencia: archivo + fila + quién + cuándo).
  raw_rows jsonb not null check (jsonb_typeof(raw_rows) = 'array'),
  -- Filas rechazadas con su motivo: se reportan, nunca se tiran en silencio.
  invalid_rows jsonb not null default '[]'::jsonb check (jsonb_typeof(invalid_rows) = 'array'),
  -- sha256 del contenido normalizado: detecta una recarga idéntica.
  content_sha256 text not null check (content_sha256 ~ '^[0-9a-f]{64}$'),
  is_example boolean not null default false
);

alter table public.evidence_versions enable row level security;
create index if not exists evidence_versions_org_fecha on public.evidence_versions (org_id, uploaded_at);

create table if not exists public.findings (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  evidence_version_id uuid not null references public.evidence_versions (id) on delete cascade,
  type text not null check (type in ('missing_supplier', 'value_conflict', 'late_revision', 'possible_duplicate')),
  sku text not null check (char_length(sku) between 1 and 64),
  supplier text check (char_length(supplier) between 1 and 120),
  details jsonb not null default '{}'::jsonb check (jsonb_typeof(details) = 'object'),
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'discarded')),
  created_at timestamptz not null default now()
);

alter table public.findings enable row level security;
create index if not exists findings_org_status on public.findings (org_id, status);

-- Una fila por decisión. Un cambio de opinión es una fila nueva que apunta
-- al mismo hallazgo (Feature 4 agrega la inmutabilidad y la puerta).
create table if not exists public.decisions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  finding_id uuid not null references public.findings (id) on delete cascade,
  decided_by uuid not null references auth.users (id),
  decision text not null check (decision in ('confirmed', 'discarded')),
  -- Al menos una letra o dígito, máximo 1000. Una nota de puros espacios,
  -- saltos de línea, nbsp o caracteres invisibles se rechaza (dos bugs
  -- reales de w11: btrim() dejaba pasar un salto de línea con tab, y
  -- luego notas de nbsp/zero-width).
  note text not null check (note ~ '[0-9A-Za-zÀ-ÖØ-öø-ɏ]' and char_length(note) <= 1000),
  decided_at timestamptz not null default now()
);

alter table public.decisions enable row level security;
create index if not exists decisions_finding on public.decisions (finding_id, decided_at);

drop policy if exists "members select own org versions" on public.evidence_versions;
create policy "members select own org versions"
  on public.evidence_versions for select
  to authenticated
  using (org_id = public.my_org_id());

drop policy if exists "members select own org findings" on public.findings;
create policy "members select own org findings"
  on public.findings for select
  to authenticated
  using (org_id = public.my_org_id());

drop policy if exists "members select own org decisions" on public.decisions;
create policy "members select own org decisions"
  on public.decisions for select
  to authenticated
  using (org_id = public.my_org_id());

-- RLS más privilegios: si alguien apagara el RLS de una tabla por error,
-- anon seguiría sin leerla, y authenticated sin escribirla.
revoke all on public.evidence_versions, public.findings, public.decisions from anon;
revoke insert, update, delete, truncate on public.evidence_versions, public.findings, public.decisions from authenticated;

-- ============================================================
-- Feature 2: carga y versionado append-only.
-- La única puerta de escritura es registrar_version() (security definer).
-- La base vuelve a validar cada fila (aunque la server action ya lo hizo)
-- y calcula ella misma la huella del contenido: un cliente que llame al
-- RPC directo no puede saltarse la validación ni inventar la huella.
-- ============================================================

-- Orden exacto de las versiones dentro de una org. uploaded_at no basta:
-- dos inserciones en la misma transacción comparten now(), y el motor de
-- hallazgos (Feature 3) necesita saber cuál es la última sin empates.
alter table public.evidence_versions add column if not exists seq bigint generated always as identity;
create unique index if not exists evidence_versions_seq on public.evidence_versions (seq);
create index if not exists evidence_versions_org_seq on public.evidence_versions (org_id, seq);
-- true si las filas válidas son idénticas a la versión anterior de la org.
-- La calcula el trigger de inserción, nunca el cliente.
alter table public.evidence_versions add column if not exists identical_to_previous boolean not null default false;

-- Devuelve null si las filas son válidas; si no, el motivo.
create or replace function public.validar_filas_evidencia(p_rows jsonb, p_invalid jsonb)
returns text
language plpgsql
immutable
set search_path = public
as $$
declare
  r jsonb;
  claves text[];
  vistos text[] := '{}';
  clave text;
  fecha date;
begin
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_typeof(p_invalid) is distinct from 'array' then
    return 'raw_rows e invalid_rows deben ser arreglos';
  end if;
  if jsonb_array_length(p_rows) < 1 then
    return 'una versión necesita al menos una fila válida';
  end if;
  if jsonb_array_length(p_rows) + jsonb_array_length(p_invalid) > 1000 then
    return 'más de 1000 filas';
  end if;

  for r in select * from jsonb_array_elements(p_rows) loop
    if jsonb_typeof(r) is distinct from 'object' then
      return 'cada fila debe ser un objeto';
    end if;
    select array_agg(k order by k) into claves from jsonb_object_keys(r) k;
    if claves is distinct from array['evidence_folio', 'fila', 'material', 'packaging_revision_date', 'sku', 'supplier', 'weight_g'] then
      return 'fila con columnas distintas a las esperadas';
    end if;
    -- Cada cast va en su propio `if`, después de revisar el tipo: SQL no
    -- garantiza el orden de evaluación de un `or`.
    if jsonb_typeof(r -> 'fila') is distinct from 'number' or (r ->> 'fila') !~ '^[0-9]{1,5}$' then
      return 'número de fila inválido';
    end if;
    if (r ->> 'fila')::int < 2 then
      return 'número de fila inválido';
    end if;
    if jsonb_typeof(r -> 'sku') is distinct from 'string' or (r ->> 'sku') !~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$' then
      return 'sku inválido en la fila ' || (r ->> 'fila');
    end if;
    if jsonb_typeof(r -> 'supplier') is distinct from 'string' or (r ->> 'supplier') !~ '\S' or char_length(r ->> 'supplier') > 120
       or (r ->> 'supplier') ~ '^[=+@-]' or (r ->> 'supplier') ~ '[\x01-\x08\x0b-\x1f\x7f]' then
      return 'supplier inválido en la fila ' || (r ->> 'fila');
    end if;
    if jsonb_typeof(r -> 'weight_g') is distinct from 'number' then
      return 'weight_g inválido en la fila ' || (r ->> 'fila');
    end if;
    if (r ->> 'weight_g')::numeric <= 0 or (r ->> 'weight_g')::numeric > 1000000 then
      return 'weight_g inválido en la fila ' || (r ->> 'fila');
    end if;
    if jsonb_typeof(r -> 'material') is distinct from 'string' or (r ->> 'material') !~ '\S' or char_length(r ->> 'material') > 60
       or (r ->> 'material') ~ '^[=+@-]' or (r ->> 'material') ~ '[\x01-\x08\x0b-\x1f\x7f]' then
      return 'material inválido en la fila ' || (r ->> 'fila');
    end if;
    if jsonb_typeof(r -> 'packaging_revision_date') is distinct from 'string' or (r ->> 'packaging_revision_date') !~ '^\d{4}-\d{2}-\d{2}$' then
      return 'packaging_revision_date inválida en la fila ' || (r ->> 'fila');
    end if;
    begin
      fecha := (r ->> 'packaging_revision_date')::date;
    exception when others then
      return 'packaging_revision_date no existe en la fila ' || (r ->> 'fila');
    end;
    if to_char(fecha, 'YYYY-MM-DD') <> (r ->> 'packaging_revision_date') or fecha < date '2000-01-01' then
      return 'packaging_revision_date inválida en la fila ' || (r ->> 'fila');
    end if;
    if jsonb_typeof(r -> 'evidence_folio') is distinct from 'string' or (r ->> 'evidence_folio') !~ '^[A-Za-z0-9][A-Za-z0-9/._-]{0,63}$' then
      return 'evidence_folio inválido en la fila ' || (r ->> 'fila');
    end if;
    clave := lower(r ->> 'sku') || '|' || lower(r ->> 'supplier');
    if clave = any(vistos) then
      return 'SKU + proveedor repetido en la fila ' || (r ->> 'fila');
    end if;
    vistos := vistos || clave;
  end loop;

  for r in select * from jsonb_array_elements(p_invalid) loop
    -- `is distinct from`, no `<>`: si falta la clave, jsonb_typeof da NULL
    -- y `NULL <> 'string'` es NULL, que el `if` trata como falso (bug real
    -- encontrado por test:schema).
    if jsonb_typeof(r) is distinct from 'object' or jsonb_typeof(r -> 'fila') is distinct from 'number'
       or jsonb_typeof(r -> 'motivo') is distinct from 'string'
       or char_length(r ->> 'motivo') not between 1 and 500 then
      return 'cada fila rechazada debe tener fila y motivo';
    end if;
  end loop;
  return null;
end;
$$;

revoke all on function public.validar_filas_evidencia(jsonb, jsonb) from public, anon, authenticated;

-- Huella del contenido: sha256 de las filas sin su número de fila, en
-- orden canónico (el texto de jsonb ordena las claves). Mismos datos =
-- misma huella, aunque cambien el orden de filas o los saltos de línea.
create or replace function public.huella_evidencia(p_rows jsonb)
returns text
language sql
immutable
set search_path = public
as $$
  select encode(sha256(convert_to(coalesce(
    (select jsonb_agg(r - 'fila' order by (r - 'fila')::text) from jsonb_array_elements(p_rows) r),
    '[]'::jsonb)::text, 'UTF8')), 'hex');
$$;

revoke all on function public.huella_evidencia(jsonb) from public, anon, authenticated;

-- Append-only, también para el service role y el SQL Editor: ninguna
-- versión se edita ni se borra, nunca.
create or replace function public.evidencia_inmutable()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  raise exception 'evidence_versions es append-only: una versión no se edita ni se borra (sube una nueva).'
    using errcode = 'P0001';
end;
$$;

revoke all on function public.evidencia_inmutable() from public, anon, authenticated;

drop trigger if exists evidence_versions_sin_update_delete on public.evidence_versions;
create trigger evidence_versions_sin_update_delete
  before update or delete on public.evidence_versions
  for each row execute function public.evidencia_inmutable();

drop trigger if exists evidence_versions_sin_truncate on public.evidence_versions;
create trigger evidence_versions_sin_truncate
  before truncate on public.evidence_versions
  for each statement execute function public.evidencia_inmutable();

-- Toda inserción (por el RPC o desde el SQL Editor) pasa por la misma
-- validación y la misma huella.
create or replace function public.evidencia_validar_insert()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_motivo text := public.validar_filas_evidencia(new.raw_rows, new.invalid_rows);
begin
  if v_motivo is not null then
    raise exception 'Versión rechazada: %', v_motivo using errcode = 'P0001';
  end if;
  new.content_sha256 := public.huella_evidencia(new.raw_rows);
  -- ¿Mismas filas que la última versión de la org? Se guarda igual (toda
  -- carga válida es una versión); la marca es lo que usa el motor de
  -- hallazgos (Feature 3) para no generar nada nuevo.
  new.identical_to_previous := coalesce((
    select e.content_sha256 = new.content_sha256 from public.evidence_versions e
      where e.org_id = new.org_id order by e.seq desc limit 1), false);
  return new;
end;
$$;

revoke all on function public.evidencia_validar_insert() from public, anon, authenticated;

drop trigger if exists evidence_versions_validar on public.evidence_versions;
create trigger evidence_versions_validar
  before insert on public.evidence_versions
  for each row execute function public.evidencia_validar_insert();

-- registrar_version() (la única puerta de escritura de versiones) se
-- define en la sección de la Feature 3: desde entonces también guarda los
-- hallazgos en la misma transacción. Toda carga válida es una versión
-- nueva, aunque sea idéntica a la última (bug real de w11, nace corregido
-- aquí y con su prueba de regresión en test:schema).

-- ============================================================
-- Feature 3: motor de hallazgos. El motor es código (lib/validador.ts);
-- la base guarda la versión y sus hallazgos en UNA transacción, nunca
-- deja que un hallazgo nazca resuelto y nunca deja cambiar su estado
-- salvo por una decisión humana (Feature 4).
-- ============================================================

-- Huella de cada hallazgo (tipo + SKU + proveedor + valores en juego): el
-- mismo hallazgo no se crea dos veces en una organización.
alter table public.findings add column if not exists fingerprint text;
alter table public.findings alter column fingerprint set not null;
alter table public.findings drop constraint if exists findings_fingerprint_check;
alter table public.findings add constraint findings_fingerprint_check check (char_length(fingerprint) between 1 and 1000);
create unique index if not exists findings_org_fingerprint on public.findings (org_id, fingerprint);
create index if not exists findings_version on public.findings (evidence_version_id);

-- Un hallazgo siempre nace pendiente (también desde el SQL Editor), nunca
-- se borra, y lo único que puede cambiar es su estado, y solo desde el
-- trigger de decisiones (Feature 4), que enciende validador.desde_decision
-- dentro de su propia transacción.
create or replace function public.hallazgo_protegido()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    if new.status is distinct from 'pending' then
      raise exception 'Un hallazgo siempre nace pendiente.' using errcode = 'P0001';
    end if;
    return new;
  end if;
  if tg_op = 'UPDATE' then
    if coalesce(current_setting('validador.desde_decision', true), '') <> 'on' then
      raise exception 'El estado de un hallazgo solo cambia con una decisión humana con nota.' using errcode = 'P0001';
    end if;
    if (new.id, new.org_id, new.evidence_version_id, new.type, new.sku, new.supplier, new.details, new.fingerprint, new.created_at)
       is distinct from
       (old.id, old.org_id, old.evidence_version_id, old.type, old.sku, old.supplier, old.details, old.fingerprint, old.created_at) then
      raise exception 'De un hallazgo solo puede cambiar el estado.' using errcode = 'P0001';
    end if;
    return new;
  end if;
  raise exception 'Los hallazgos no se borran.' using errcode = 'P0001';
end;
$$;

revoke all on function public.hallazgo_protegido() from public, anon, authenticated;

drop trigger if exists findings_protegidos on public.findings;
create trigger findings_protegidos
  before insert or update or delete on public.findings
  for each row execute function public.hallazgo_protegido();

drop trigger if exists findings_sin_truncate on public.findings;
create trigger findings_sin_truncate
  before truncate on public.findings
  for each statement execute function public.hallazgo_protegido();

-- registrar_version ahora también guarda los hallazgos que calculó el
-- motor, en la misma transacción que la versión. p_base_seq es el seq de
-- la última versión que el motor vio: si otra carga entró en medio, se
-- rechaza (la server action vuelve a calcular y reintenta) en vez de
-- guardar hallazgos calculados contra un historial viejo.
drop function if exists public.registrar_version(text, jsonb, jsonb, boolean);
drop function if exists public.registrar_version(text, jsonb, jsonb, boolean, jsonb, bigint);
create function public.registrar_version(
  p_source_filename text,
  p_raw_rows jsonb,
  p_invalid_rows jsonb,
  p_is_example boolean,
  p_findings jsonb,
  p_base_seq bigint
)
returns table (version_id uuid, identical_to_previous boolean, uploaded_at timestamptz, findings_created int)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org uuid := public.my_org_id();
  v_id uuid;
  v_identica boolean;
  v_fecha timestamptz;
  v_motivo text;
  v_ultimo bigint;
  v_creados int := 0;
  v_n int;
  h jsonb;
begin
  if auth.uid() is null or v_org is null then
    raise exception 'Se requiere sesión y organización.' using errcode = 'P0001';
  end if;
  if p_raw_rows is null or p_invalid_rows is null or p_source_filename is null or p_findings is null then
    raise exception 'Faltan datos de la carga.' using errcode = 'P0001';
  end if;
  -- Validar antes de tomar el candado: una carga inválida se rechaza sin
  -- hacer esperar a nadie.
  v_motivo := public.validar_filas_evidencia(p_raw_rows, p_invalid_rows);
  if v_motivo is not null then
    raise exception 'Versión rechazada: %', v_motivo using errcode = 'P0001';
  end if;
  if jsonb_typeof(p_findings) is distinct from 'array' or jsonb_array_length(p_findings) > 3000 then
    raise exception 'Hallazgos inválidos: deben ser un arreglo de máximo 3000.' using errcode = 'P0001';
  end if;
  for h in select * from jsonb_array_elements(p_findings) loop
    if jsonb_typeof(h) is distinct from 'object'
       or (h ->> 'type') is null or (h ->> 'type') not in ('missing_supplier', 'value_conflict', 'late_revision', 'possible_duplicate')
       or jsonb_typeof(h -> 'sku') is distinct from 'string'
       or jsonb_typeof(h -> 'supplier') is distinct from 'string'
       or jsonb_typeof(h -> 'details') is distinct from 'object'
       or jsonb_typeof(h -> 'fingerprint') is distinct from 'string'
       or char_length((h -> 'details')::text) > 20000 then
      raise exception 'Hallazgo inválido: %', left(h::text, 200) using errcode = 'P0001';
    end if;
    -- El cliente no decide el estado: ni siquiera se acepta la clave.
    if h ? 'status' then
      raise exception 'Un hallazgo no puede traer estado: nace pendiente.' using errcode = 'P0001';
    end if;
  end loop;

  -- Una carga a la vez por org.
  perform pg_advisory_xact_lock(hashtext('carga:' || v_org::text));

  select max(e.seq) into v_ultimo from public.evidence_versions e where e.org_id = v_org;
  if v_ultimo is distinct from p_base_seq then
    raise exception 'CAMBIO_CONCURRENTE: otra carga entró mientras se calculaban los hallazgos.' using errcode = 'P0001';
  end if;

  insert into public.evidence_versions (org_id, uploaded_by, source_filename, raw_rows, invalid_rows, content_sha256, is_example)
  values (v_org, auth.uid(), btrim(p_source_filename), p_raw_rows, p_invalid_rows, repeat('0', 64), coalesce(p_is_example, false))
  returning id, evidence_versions.identical_to_previous, evidence_versions.uploaded_at into v_id, v_identica, v_fecha;

  -- Una versión idéntica a la anterior no genera hallazgos, aunque el
  -- cliente mande alguno.
  if not v_identica then
    for h in select * from jsonb_array_elements(p_findings) loop
      insert into public.findings (org_id, evidence_version_id, type, sku, supplier, details, fingerprint)
      values (v_org, v_id, h ->> 'type', h ->> 'sku', h ->> 'supplier', h -> 'details', h ->> 'fingerprint')
      on conflict (org_id, fingerprint) do nothing;
      get diagnostics v_n = row_count;
      v_creados := v_creados + v_n;
    end loop;
  end if;

  return query select v_id, v_identica, v_fecha, v_creados;
end;
$$;

revoke all on function public.registrar_version(text, jsonb, jsonb, boolean, jsonb, bigint) from public, anon;
grant execute on function public.registrar_version(text, jsonb, jsonb, boolean, jsonb, bigint) to authenticated;

-- ============================================================
-- Feature 4: revisión humana y bitácora de decisiones.
-- Una decisión = una fila nueva en `decisions`, nunca editada ni borrada.
-- El estado del hallazgo SIEMPRE es el de su última decisión (o pending
-- si no tiene): lo pone un trigger de `decisions`, así que se cumple por
-- cualquier camino de inserción, incluido el SQL Editor.
-- ============================================================

-- La nota ya tiene su check estricto desde la Feature 1 (al menos una
-- letra o dígito): en w11 hubo que reemplazarlo aquí con NOT VALID
-- porque el proyecto ya tenía una nota invisible guardada.

-- Antes de insertar: el org_id de la decisión es el del hallazgo (no lo
-- elige quien inserta) y la nota se guarda sin espacios sobrantes.
create or replace function public.decision_antes_de_insertar()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_org uuid;
begin
  select f.org_id into v_org from public.findings f where f.id = new.finding_id;
  if v_org is null then
    raise exception 'El hallazgo no existe.' using errcode = 'P0001';
  end if;
  if new.org_id is distinct from v_org then
    raise exception 'La decisión no corresponde a la organización del hallazgo.' using errcode = 'P0001';
  end if;
  -- btrim() solo quita espacios, no saltos de línea ni tabs (bug real:
  -- una nota "\n\t" pasaba). Se quita todo espacio en blanco.
  new.note := regexp_replace(new.note, '^[\s\u00A0\u1680\u2000-\u200F\u2028-\u202F\u205F-\u206F\u3000\uFEFF]+|[\s\u00A0\u1680\u2000-\u200F\u2028-\u202F\u205F-\u206F\u3000\uFEFF]+$', '', 'g');
  return new;
end;
$$;

revoke all on function public.decision_antes_de_insertar() from public, anon, authenticated;

drop trigger if exists decisions_validar on public.decisions;
create trigger decisions_validar
  before insert on public.decisions
  for each row execute function public.decision_antes_de_insertar();

-- Después de insertar: el hallazgo toma el estado de esta decisión. La
-- bandera validador.desde_decision es la única llave que acepta el trigger
-- de findings (Feature 3); se enciende y se apaga aquí mismo, para que no
-- quede encendida en el resto de la transacción.
create or replace function public.decision_aplica_estado()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform set_config('validador.desde_decision', 'on', true);
  update public.findings set status = new.decision where id = new.finding_id;
  perform set_config('validador.desde_decision', 'off', true);
  return new;
end;
$$;

revoke all on function public.decision_aplica_estado() from public, anon, authenticated;

drop trigger if exists decisions_aplica_estado on public.decisions;
create trigger decisions_aplica_estado
  after insert on public.decisions
  for each row execute function public.decision_aplica_estado();

-- Append-only, también para el service role y el SQL Editor.
create or replace function public.decision_inmutable()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  raise exception 'decisions es append-only: una decisión no se edita ni se borra (registra una nueva).'
    using errcode = 'P0001';
end;
$$;

revoke all on function public.decision_inmutable() from public, anon, authenticated;

drop trigger if exists decisions_sin_update_delete on public.decisions;
create trigger decisions_sin_update_delete
  before update or delete on public.decisions
  for each row execute function public.decision_inmutable();

drop trigger if exists decisions_sin_truncate on public.decisions;
create trigger decisions_sin_truncate
  before truncate on public.decisions
  for each statement execute function public.decision_inmutable();

-- La única puerta para el cliente. decided_by y org_id los pone la base;
-- la nota es obligatoria (además del check de la tabla).
create or replace function public.registrar_decision(p_finding_id uuid, p_decision text, p_note text)
returns table (decision_id uuid, status text, decided_at timestamptz)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org uuid := public.my_org_id();
  v_id uuid;
  v_fecha timestamptz;
begin
  if auth.uid() is null or v_org is null then
    raise exception 'Se requiere sesión y organización.' using errcode = 'P0001';
  end if;
  if p_decision is null or p_decision not in ('confirmed', 'discarded') then
    raise exception 'La decisión debe ser confirmar o descartar.' using errcode = 'P0001';
  end if;
  -- `\S`: al menos un carácter que no sea espacio, salto de línea o tab.
  -- Al menos una letra o un dígito: una nota de puros espacios raros o
  -- caracteres invisibles (nbsp, ancho cero) se veía vacía y se aceptaba
  -- (bug de la prueba mecánica).
  if p_note is null or p_note !~ '[0-9A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u024F]' then
    raise exception 'La nota es obligatoria.' using errcode = 'P0001';
  end if;
  if char_length(regexp_replace(p_note, '^[\s\u00A0\u1680\u2000-\u200F\u2028-\u202F\u205F-\u206F\u3000\uFEFF]+|[\s\u00A0\u1680\u2000-\u200F\u2028-\u202F\u205F-\u206F\u3000\uFEFF]+$', '', 'g')) > 1000 then
    raise exception 'La nota tiene más de 1000 caracteres.' using errcode = 'P0001';
  end if;
  -- Bloquea el hallazgo: dos decisiones simultáneas quedan en orden.
  perform 1 from public.findings f where f.id = p_finding_id and f.org_id = v_org for update;
  if not found then
    -- Mismo mensaje si no existe o es de otra org: no se revela cuál.
    raise exception 'Hallazgo no encontrado.' using errcode = 'P0001';
  end if;

  insert into public.decisions (org_id, finding_id, decided_by, decision, note)
  values (v_org, p_finding_id, auth.uid(), p_decision, p_note)
  returning id, decisions.decided_at into v_id, v_fecha;

  return query select v_id, p_decision, v_fecha;
end;
$$;

revoke all on function public.registrar_decision(uuid, text, text) from public, anon;
grant execute on function public.registrar_decision(uuid, text, text) to authenticated;

-- ============================================================
-- Feature 5: límite de frecuencia del lector de IA. Cada llamada se cobra
-- a la llave del proyecto y cualquiera con Google puede crear una org: sin
-- límite, alguien podría llamar sin parar (bug real de la prueba mecánica
-- de w10; aquí entra desde el inicio). Vive en la base porque en Vercel
-- cada llamada puede caer en una función distinta.
-- ============================================================

create table if not exists public.lector_llamadas (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  org_id uuid not null references public.organizations (id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.lector_llamadas enable row level security;
-- Sin policies y sin privilegios: el cliente no la lee ni la escribe. Solo
-- registrar_llamada_lector() (security definer).
revoke all on public.lector_llamadas from anon, authenticated;

create index if not exists lector_llamadas_user_fecha on public.lector_llamadas (user_id, created_at);
create index if not exists lector_llamadas_org_fecha on public.lector_llamadas (org_id, created_at);

-- true si la llamada está permitida (y la registra), false si se alcanzó
-- el límite: 10 por hora por persona y 30 por día por organización.
create or replace function public.registrar_llamada_lector()
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org uuid := public.my_org_id();
begin
  if auth.uid() is null or v_org is null then
    raise exception 'Se requiere sesión y organización.' using errcode = 'P0001';
  end if;

  -- Una llamada a la vez por org: dos pestañas no pasan el límite juntas.
  perform pg_advisory_xact_lock(hashtext('lector:' || v_org::text));

  -- Minimización de datos: no se guarda más de un día de registros.
  delete from public.lector_llamadas where created_at < now() - interval '1 day';

  if (select count(*) from public.lector_llamadas
        where user_id = auth.uid() and created_at > now() - interval '1 hour') >= 10
     or (select count(*) from public.lector_llamadas
        where org_id = v_org and created_at > now() - interval '1 day') >= 30 then
    return false;
  end if;

  insert into public.lector_llamadas (user_id, org_id) values (auth.uid(), v_org);
  return true;
end;
$$;

revoke all on function public.registrar_llamada_lector() from public, anon;
grant execute on function public.registrar_llamada_lector() to authenticated;

-- ============================================================
-- Semana 13: registro de eventos (stack floor: instrumentación mínima).
-- Una fila cada vez que alguien ve el mensaje "tienes N hallazgos
-- pendientes de cargas anteriores" tras una carga (upload_seen_pending).
-- Sin UI esta semana. Sin datos personales: ni persona, ni correo, ni
-- nombres de archivo; solo la org y el número de pendientes.
-- Append-only: nadie la edita ni la borra, tampoco el SQL Editor (mismo
-- patrón que evidence_versions). El cliente solo lee la de su org; la
-- única puerta de escritura es registrar_evento() (security definer).
-- ============================================================

-- Una primera versión local (nunca corrida en producción, salvo que se
-- haya corrido el 2026-11-08 antes de este cambio) guardaba user_id: si la
-- tabla tiene esa forma vieja se reemplaza. Solo podía tener eventos de
-- prueba.
do $$
begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'eventos' and column_name = 'user_id') then
    drop table public.eventos;
  end if;
end;
$$;

create table if not exists public.eventos (
  id bigint generated always as identity primary key,
  org_id uuid not null references public.organizations (id),
  tipo text not null check (tipo in ('upload_seen_pending')),
  -- La carga que mostró el mensaje: un evento por carga (unique abajo).
  evidence_version_id uuid not null references public.evidence_versions (id),
  -- upload_seen_pending: {"org_id": "...", "pendientes": N}, N > 0. Sin
  -- pendientes no hay mensaje, y sin mensaje no hay evento.
  detalle jsonb not null default '{}'::jsonb constraint eventos_detalle_check check (
    jsonb_typeof(detalle) = 'object'
    and (tipo <> 'upload_seen_pending' or (
      detalle ? 'pendientes'
      and jsonb_typeof(detalle -> 'pendientes') = 'number'
      and (detalle ->> 'pendientes')::numeric > 0
      and (detalle ->> 'pendientes')::numeric = trunc((detalle ->> 'pendientes')::numeric)
      and detalle ->> 'org_id' = org_id::text
    ))
  ),
  creado_en timestamptz not null default now(),
  unique (evidence_version_id, tipo)
);

alter table public.eventos enable row level security;

create index if not exists eventos_org_fecha on public.eventos (org_id, creado_en);

drop policy if exists "members select own org eventos" on public.eventos;
create policy "members select own org eventos"
  on public.eventos for select
  to authenticated
  using (org_id = public.my_org_id());

revoke all on public.eventos from anon;
revoke insert, update, delete, truncate on public.eventos from authenticated;

create or replace function public.evento_inmutable()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  raise exception 'eventos es append-only: un evento no se edita ni se borra.'
    using errcode = 'P0001';
end;
$$;

revoke all on function public.evento_inmutable() from public, anon, authenticated;

drop trigger if exists eventos_sin_update_delete on public.eventos;
create trigger eventos_sin_update_delete
  before update or delete on public.eventos
  for each row execute function public.evento_inmutable();

drop trigger if exists eventos_sin_truncate on public.eventos;
create trigger eventos_sin_truncate
  before truncate on public.eventos
  for each statement execute function public.evento_inmutable();

-- Registra el evento de una carga propia. La versión tiene que ser de la
-- org de la sesión y haberla subido esa misma persona (el mensaje solo lo
-- ve quien subió); la persona se revisa pero no se guarda. true si se
-- registró, false si esa carga ya tenía su evento.
create or replace function public.registrar_evento(p_tipo text, p_evidence_version_id uuid, p_pendientes integer)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org uuid := public.my_org_id();
  v_id bigint;
begin
  if auth.uid() is null or v_org is null then
    raise exception 'Se requiere sesión y organización.' using errcode = 'P0001';
  end if;
  if p_tipo is null or p_tipo not in ('upload_seen_pending') then
    raise exception 'Tipo de evento desconocido.' using errcode = 'P0001';
  end if;
  if p_pendientes is null or p_pendientes <= 0 then
    raise exception 'Sin hallazgos pendientes no hay evento.' using errcode = 'P0001';
  end if;
  perform 1 from public.evidence_versions v
    where v.id = p_evidence_version_id and v.org_id = v_org and v.uploaded_by = auth.uid();
  if not found then
    -- Mismo mensaje si no existe, es de otra org o la subió otra persona.
    raise exception 'Versión no encontrada.' using errcode = 'P0001';
  end if;

  insert into public.eventos (org_id, tipo, evidence_version_id, detalle)
  values (v_org, p_tipo, p_evidence_version_id, jsonb_build_object('org_id', v_org, 'pendientes', p_pendientes))
  on conflict (evidence_version_id, tipo) do nothing
  returning id into v_id;

  return v_id is not null;
end;
$$;

revoke all on function public.registrar_evento(text, uuid, integer) from public, anon;
grant execute on function public.registrar_evento(text, uuid, integer) to authenticated;

-- ============================================================
-- Semana 14, Feature 1: evidencia de precio (pricing_evidence).
-- Cada señal de precio es una fila con su estado: direct (lo dijo la
-- persona usuaria), relayed (lo reportó la persona usuaria de parte de
-- quien decide) o paid (hubo un pago real). Son datos del venture, no de
-- un cliente: org_id es nullable y null = Validator.
-- Lectura pública (las páginas /pricing y /about no piden sesión).
-- Escritura: solo quien funda, desde el SQL Editor (service role). Ni anon
-- ni ninguna cuenta autenticada inserta.
-- Append-only, también para el SQL Editor: una corrección es una fila
-- nueva, nunca una edición (mismo patrón que eventos).
-- Cláusula de sombra: el estado de una señal no se mejora en silencio. Una
-- fila "paid" exige una referencia de pago real, y solo "paid" la lleva.
-- Los datos reales se siembran aparte: sql/seed-pricing-evidence.sql.
-- ============================================================

create table if not exists public.pricing_evidence (
  id bigint generated always as identity primary key,
  org_id uuid references public.organizations (id),
  amount_mxn numeric(12, 2) not null constraint pricing_evidence_amount_check check (amount_mxn > 0),
  state text not null constraint pricing_evidence_state_check check (state in ('direct', 'relayed', 'paid')),
  -- Quién lo dijo y cuándo, p. ej. "Usuario #3, sesión de la semana 13".
  source text not null constraint pricing_evidence_source_check check (
    char_length(source) <= 300 and regexp_replace(source, '[^[:alnum:]]', '', 'g') <> ''
  ),
  note text constraint pricing_evidence_note_check check (note is null or char_length(note) <= 1000),
  -- La prueba del pago (folio de la transferencia, id del cobro). Sin ella
  -- no hay "paid"; con ella no hay otro estado.
  payment_reference text constraint pricing_evidence_payment_check check (
    (state = 'paid') = (payment_reference is not null and regexp_replace(payment_reference, '[^[:alnum:]]', '', 'g') <> '')
  ),
  created_at timestamptz not null default now()
);

alter table public.pricing_evidence enable row level security;

drop policy if exists "public read pricing_evidence" on public.pricing_evidence;
create policy "public read pricing_evidence"
  on public.pricing_evidence for select
  to anon, authenticated
  using (true);

revoke all on public.pricing_evidence from anon, authenticated;
grant select on public.pricing_evidence to anon, authenticated;

create or replace function public.pricing_evidence_inmutable()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  raise exception 'pricing_evidence es append-only: una corrección es una fila nueva, nunca una edición.'
    using errcode = 'P0001';
end;
$$;

revoke all on function public.pricing_evidence_inmutable() from public, anon, authenticated;

drop trigger if exists pricing_evidence_sin_update_delete on public.pricing_evidence;
create trigger pricing_evidence_sin_update_delete
  before update or delete on public.pricing_evidence
  for each row execute function public.pricing_evidence_inmutable();

drop trigger if exists pricing_evidence_sin_truncate on public.pricing_evidence;
create trigger pricing_evidence_sin_truncate
  before truncate on public.pricing_evidence
  for each statement execute function public.pricing_evidence_inmutable();

-- ============================================================
-- Semana 15: interes_distribucion (captura pública de /interes).
-- Un desconocido que vio P1, P2 o L2 deja su contacto sin crear cuenta.
-- Insert-only desde el cliente: ni anon ni una cuenta con sesión pueden
-- leer, editar ni borrar. Los resultados se leen solo desde el SQL Editor
-- (service role). Mismo espíritu append-only que pricing_evidence, pero
-- sin triggers: quien funda sí puede borrar desde el SQL Editor (p. ej. la
-- fila de la prueba mecánica, o un contacto que pida que lo borren).
-- Las restricciones de largo y formato también viven aquí: la anon key es
-- pública, así que la validación del formulario se puede saltar con un
-- POST directo a la API.
-- ============================================================

create table if not exists public.interes_distribucion (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  pieza text not null check (pieza in ('p1','p2','l2','otra')),
  contacto text not null,
  nombre text,
  respuesta_abierta text,
  canal text not null default 'desconocido'
);

-- WhatsApp: 10-13 dígitos (ya normalizado, sin espacios ni +). Correo:
-- algo@algo.algo, sin espacios. Mismos límites que lib/interes.ts.
alter table public.interes_distribucion drop constraint if exists interes_contacto_check;
alter table public.interes_distribucion add constraint interes_contacto_check check (
  char_length(contacto) <= 120 and (
    contacto ~ '^[0-9]{10,13}$'
    or contacto ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
  )
);
alter table public.interes_distribucion drop constraint if exists interes_nombre_check;
alter table public.interes_distribucion add constraint interes_nombre_check check (
  nombre is null or char_length(nombre) <= 80
);
alter table public.interes_distribucion drop constraint if exists interes_respuesta_check;
alter table public.interes_distribucion add constraint interes_respuesta_check check (
  respuesta_abierta is null or char_length(respuesta_abierta) <= 500
);
alter table public.interes_distribucion drop constraint if exists interes_canal_check;
alter table public.interes_distribucion add constraint interes_canal_check check (
  char_length(canal) <= 40
);

alter table public.interes_distribucion enable row level security;

-- anon Y authenticated: si alguien con sesión de Validator abre /interes,
-- el cliente de Supabase manda su JWT y el rol es authenticated, no anon.
-- Con la política solo "to anon" ese envío fallaría.
drop policy if exists "insert_publico" on public.interes_distribucion;
create policy "insert_publico" on public.interes_distribucion
  for insert to anon, authenticated with check (true);

-- Sin select, update ni delete (ni truncate, references, trigger) desde el
-- cliente. El insert se da solo sobre las columnas del formulario: id,
-- created_at y canal los pone la base, así nadie puede fechar un envío
-- en el pasado con un POST directo.
revoke all on public.interes_distribucion from anon, authenticated;
grant insert (pieza, contacto, nombre, respuesta_abierta)
  on public.interes_distribucion to anon, authenticated;
