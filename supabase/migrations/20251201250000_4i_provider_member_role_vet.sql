-- Phase 4i fix (part 1): add provider_member_role 'vet'.
-- Must commit before later migration uses the value.

alter type public.provider_member_role add value if not exists 'vet';
