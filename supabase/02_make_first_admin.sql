-- Run this after you have created your own account and confirmed your email.
-- Replace the email below with the exact email used for your first ConceptHub account.
do $$
declare
  v_email text := 'REPLACE_WITH_YOUR_SIGNUP_EMAIL';
  v_changed int;
begin
  if v_email = 'REPLACE_WITH_YOUR_SIGNUP_EMAIL' or position('@' in v_email)=0 then
    raise exception 'Edit v_email in this file before running it.';
  end if;
  update public.profiles
     set is_admin=true
   where lower(email)=lower(v_email);
  get diagnostics v_changed = row_count;
  if v_changed=0 then
    raise exception 'No profile found for %. Sign up first and check the email address.', v_email;
  end if;
  raise notice 'Admin access enabled for %.', v_email;
end $$;
