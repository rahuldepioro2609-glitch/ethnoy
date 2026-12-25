-- Narrowly scoped SECURITY DEFINER routine for Organisation (role = 'center') password reset.
-- Keeps direct UPDATE (password_hash) on public.users revoked from eltnoy_app so
-- Official / Super Admin password hashes remain strictly protected.
CREATE OR REPLACE FUNCTION public.reset_organization_password_hash(
  p_user_id text,
  p_password_hash text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  rows_updated integer;
BEGIN
  IF p_user_id IS NULL OR char_length(btrim(p_user_id)) = 0
     OR p_password_hash IS NULL OR char_length(p_password_hash) <> 60
     OR left(p_password_hash, 4) NOT IN ('$2a$', '$2b$', '$2y$') THEN
    RAISE EXCEPTION 'invalid organization password reset arguments';
  END IF;

  UPDATE public.users
     SET password_hash = p_password_hash
   WHERE id = p_user_id
     AND role = 'center'
     AND is_super_admin = false;
  GET DIAGNOSTICS rows_updated = ROW_COUNT;
  RETURN rows_updated = 1;
END;
$$;
