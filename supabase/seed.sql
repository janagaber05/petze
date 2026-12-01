-- =============================================================================
-- Phase 2g seed from src/data/*; money in piastres (EGP×100); password petze123 for all demo users.
--
-- Applied by `supabase db reset` after migrations 2a–2f. Representative subset
-- of the mocks (not every row). All ids are deterministic via seed.seed_uuid().
--
-- SAFETY: aborts unless petze.env=local (set by seed_env.sql via local config sql_paths)
-- AND auth.users is empty (db reset always starts empty; a real project never is).
-- NEVER run against a linked/remote project. NEVER use --include-seed on db push.
--
-- Strategy
--   1. auth.users + auth.identities inserted with ALL triggers active so
--      handle_new_user creates profiles (+ wallets) as customer.
--   2. Role / is_verified elevation + wallet credit run under
--      session_replication_role = replica (bypasses trust-column triggers).
--   3. Everything else runs with a service_role JWT claim (transaction-local)
--      so trust guards pass but business triggers stay ON:
--      owner-member triggers, public_location jitter (salt minted by trigger),
--      message preview/unread counters.
--
-- Demo logins (password petze123):
--   jana@petze.app (customer) · kitchen@pawskitchen.eg (vendor)
--   clinic@pawsandclaws.eg (service_provider) · admin@petze.eg (admin)
--   moderator@petze.eg (moderator) · password petze123 for all seed users
--   nour / hassan / omar / layla / sara @petze.app (peer sellers / chat)
-- =============================================================================

begin;

-- Abort unless this is a local Supabase stack (petze.env set by seed_env.sql in sql_paths).
-- Also abort if auth.users already has rows: db reset starts empty; a real project never is.
do $$
declare
  v_user_count bigint;
begin
  if current_setting('petze.env', true) is distinct from 'local' then
    raise exception
      'Refusing to run seed.sql: petze.env=% (expected local). NEVER seed a linked/remote project; never use --include-seed on db push.',
      coalesce(current_setting('petze.env', true), '<unset>');
  end if;

  select count(*) into v_user_count from auth.users;
  if v_user_count > 0 then
    raise exception
      'Refusing to run seed.sql: auth.users already has % row(s). Seed is for empty local resets only.',
      v_user_count;
  end if;
end
$$;

set local search_path = seed, public, extensions;

-- -----------------------------------------------------------------------------
-- Seed helpers in schema `seed` (dropped at end of this file)
-- -----------------------------------------------------------------------------

create schema if not exists seed;

-- seed helper: stable uuid from a text key (same value across db resets)
create or replace function seed.seed_uuid(p_key text)
returns uuid
language sql
immutable
as $$
  select md5('petze-seed:' || p_key)::uuid
$$;

-- seed helper: geography point from (lng, lat)
create or replace function seed.seed_point(p_lng double precision, p_lat double precision)
returns extensions.geography
language sql
immutable
as $$
  select extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography
$$;

-- seed helper: 7-day hours jsonb [{day, open, close, closed}] (Fri may differ)
create or replace function seed.seed_week_hours(
  p_open text,
  p_close text,
  p_fri_open text default null
)
returns jsonb
language sql
immutable
as $$
  select jsonb_agg(
    jsonb_build_object(
      'day', t.d,
      'open', case when t.d = 'fri' then coalesce(p_fri_open, p_open) else p_open end,
      'close', p_close,
      'closed', false
    )
    order by t.ord
  )
  from unnest(array['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'])
    with ordinality as t(d, ord)
$$;

revoke all on function seed.seed_uuid(text) from public, anon, authenticated;
revoke all on function seed.seed_point(double precision, double precision)
  from public, anon, authenticated;
revoke all on function seed.seed_week_hours(text, text, text)
  from public, anon, authenticated;
revoke all on schema seed from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 1. Auth users + identities (triggers ON → profiles + wallets auto-created)
-- -----------------------------------------------------------------------------

create temp table _seed_users on commit drop as
select *
from (
  values
    ('jana',     'jana@petze.app',          'Jana',   'Gaber',    '+201141120002'),
    ('vendor',   'kitchen@pawskitchen.eg',  'Karim',  'Mostafa',  '+201004102201'),
    ('provider', 'clinic@pawsandclaws.eg',  'Hana',   'Karim',    '+201001112233'),
    ('admin',    'admin@petze.eg',          'Petze',  'Admin',    '+201000000001'),
    ('mod',      'moderator@petze.eg',      'Petze',  'Moderator','+201000000002'),
    ('nour',     'nour@petze.app',          'Nour',   'Ahmed',    '+201005550188'),
    ('hassan',   'hassan@petze.app',        'Hassan', 'Radwan',   '+201112223344'),
    ('omar',     'omar@petze.app',          'Omar',   'Khaled',   '+201223334455'),
    ('layla',    'layla@petze.app',         'Layla',  'Mansour',  '+201006660171'),
    ('sara',     'sara@petze.app',          'Sara',   'Tarek',    '+201117770182')
) as u (k, email, first_name, last_name, phone);

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change,
  email_change_token_current, phone_change, phone_change_token, reauthentication_token
)
select
  '00000000-0000-0000-0000-000000000000'::uuid,
  seed.seed_uuid('user:' || u.k),
  'authenticated',
  'authenticated',
  u.email,
  extensions.crypt('petze123', extensions.gen_salt('bf')),
  now(),
  '{"provider":"email","providers":["email"]}'::jsonb,
  jsonb_build_object(
    'first_name', u.first_name,
    'last_name', u.last_name,
    'phone', u.phone,
    'email_verified', true
  ),
  now(),
  now(),
  '', '', '', '', '', '', '', ''
from _seed_users u;

insert into auth.identities (
  id, user_id, provider_id, identity_data, provider,
  last_sign_in_at, created_at, updated_at
)
select
  seed.seed_uuid('identity:' || u.k),
  seed.seed_uuid('user:' || u.k),
  seed.seed_uuid('user:' || u.k)::text,
  jsonb_build_object(
    'sub', seed.seed_uuid('user:' || u.k)::text,
    'email', u.email,
    'email_verified', true,
    'phone_verified', false
  ),
  'email',
  now(),
  now(),
  now()
from _seed_users u;

-- -----------------------------------------------------------------------------
-- 2. Geography: country + cities (areas.js, "digla" duplicate skipped)
-- -----------------------------------------------------------------------------

insert into public.countries (id, code, name_en, name_ar, currency_code, phone_code)
values (seed.seed_uuid('country:EG'), 'EG', 'Egypt', 'مصر', 'EGP', '+20');

-- Coordinates: adminSettings zones where known; other areas are approximate centers.
insert into public.cities (id, country_id, slug, name_en, name_ar, location, sort_order)
select
  seed.seed_uuid('city:' || c.slug),
  seed.seed_uuid('country:EG'),
  c.slug, c.en, c.ar,
  seed.seed_point(c.lng, c.lat),
  c.ord
from (
  values
    ('maadi',           'Maadi',           'المعادي',          29.9600, 31.2700,  1),
    ('zahraa-maadi',    'Zahraa Maadi',    'زهراء المعادي',    29.9632, 31.2788,  2),
    ('degla',           'Degla',           'دجلة',             29.9495, 31.2768,  3),
    ('basateen',        'Basateen',        'البساتين',         29.9726, 31.2857,  4),
    ('autostrad',       'Autostrad',       'الأوتوستراد',      29.9925, 31.2893,  5),
    ('helwan',          'Helwan',          'حلوان',            29.8500, 31.3342,  6),
    ('new-cairo',       'New Cairo',       'القاهرة الجديدة',  30.0300, 31.4700,  7),
    ('nasr-city',       'Nasr City',       'مدينة نصر',        30.0500, 31.3400,  8),
    ('heliopolis',      'Heliopolis',      'مصر الجديدة',      30.0900, 31.3200,  9),
    ('zamalek',         'Zamalek',         'الزمالك',          30.0600, 31.2200, 10),
    ('mohandessin',     'Mohandessin',     'المهندسين',        30.0500, 31.2000, 11),
    ('dokki',           'Dokki',           'الدقي',            30.0400, 31.2100, 12),
    ('giza',            'Giza',            'الجيزة',           30.0131, 31.2089, 13),
    ('6th-of-october',  '6th of October',  '6 أكتوبر',         29.9500, 30.9100, 14),
    ('sheikh-zayed',    'Sheikh Zayed',    'الشيخ زايد',       30.0194, 30.9719, 15),
    ('cairo',           'Cairo',           'القاهرة',          30.0444, 31.2357, 16),
    ('new-maadi',       'New Maadi',       'المعادي الجديدة',  29.9611, 31.2754, 17)
) as c (slug, en, ar, lat, lng, ord);

-- -----------------------------------------------------------------------------
-- 3. Breeds (breeds.js → species mapping; cockatiel = bird)
-- -----------------------------------------------------------------------------

insert into public.breeds (id, species, slug, name_en, name_ar, sort_order)
select
  seed.seed_uuid('breed:' || b.slug),
  b.species::public.pet_species,
  b.slug, b.en, b.ar, b.ord
from (
  values
    ('dog',   'golden',             'Golden Retriever',     'جولدن ريتريفر',          1),
    ('dog',   'labrador',           'Labrador',             'لابرادور',               2),
    ('dog',   'german-shepherd',    'German Shepherd',      'جيرمن شيبرد',            3),
    ('dog',   'husky',              'Siberian Husky',       'هاسكي سيبيري',           4),
    ('dog',   'bulldog',            'French Bulldog',       'فرنش بولدوغ',            5),
    ('dog',   'poodle',             'Poodle',               'بودل',                   6),
    ('dog',   'beagle',             'Beagle',               'بيغل',                   7),
    ('cat',   'persian',            'Persian',              'شيرازي',                 8),
    ('cat',   'siamese',            'Siamese',              'سيامي',                  9),
    ('cat',   'british-shorthair',  'British Shorthair',    'بريطاني قصير الشعر',    10),
    ('cat',   'domestic-shorthair', 'Domestic shorthair',   'قط منزلي قصير الشعر',   11),
    ('cat',   'domestic',           'Domestic',             'منزلي',                 12),
    ('other', 'mixed',              'Mixed',                'خليط',                  13),
    ('dog',   'lab-mix',            'Lab mix',              'لاب خليط',              14),
    ('bird',  'cockatiel',          'Cockatiel',            'كوكتيل',                15),
    ('dog',   'cavalier',           'Cavalier',             'كافاليير',              16),
    ('dog',   'pug',                'Pug',                  'بج',                    17),
    ('dog',   'malamute',           'Alaskan Malamute',     'مالاموت ألاسكي',        18)
) as b (species, slug, en, ar, ord);

-- -----------------------------------------------------------------------------
-- 4. Elevate roles / verification + wallet credit (replica role: no user triggers)
-- -----------------------------------------------------------------------------

set local session_replication_role = replica;

update public.profiles p
set
  role = x.role::public.app_role,
  is_verified = x.verified,
  avatar_url = x.avatar,
  city_id = seed.seed_uuid('city:' || x.city),
  language_chosen = true,
  welcome_done = true,
  onboarding_done = true,
  location_allowed = true,
  notifications_allowed = true
from (
  values
    ('jana',     'customer',         true,  '/photos/avatar.jpg',     'maadi'),
    ('vendor',   'vendor',           true,  '/photos/seller1.jpg',    'maadi'),
    ('provider', 'service_provider', true,  '/photos/vet-hana.jpg',   'maadi'),
    ('admin',    'admin',            true,  null,                     'cairo'),
    ('mod',      'moderator',        true,  null,                     'cairo'),
    ('nour',     'customer',         true,  '/photos/seller2.jpg',    'nasr-city'),
    ('hassan',   'customer',         true,  '/photos/seller3.jpg',    'maadi'),
    ('omar',     'customer',         true,  '/photos/seller3.jpg',    'heliopolis'),
    ('layla',    'customer',         true,  '/photos/seller1.jpg',    'zamalek'),
    ('sara',     'customer',         false, '/photos/seller4.jpg',    'new-cairo')
) as x (k, role, verified, avatar, city)
where p.id = seed.seed_uuid('user:' || x.k);

-- Jana wallet: 120 EGP = 12000 piastres (wallet row created by profiles trigger)
update public.wallets
set balance_amount = 12000
where profile_id = seed.seed_uuid('user:jana');

insert into public.wallet_transactions (
  id, wallet_id, tx_type, amount, balance_after, currency, title_en, title_ar,
  created_at
)
select
  seed.seed_uuid('wallet_tx:jana:topup'),
  w.id, 'topup', 12000, 12000, 'EGP',
  'Wallet top-up', 'شحن المحفظة',
  now() - interval '3 days'
from public.wallets w
where w.profile_id = seed.seed_uuid('user:jana');

set local session_replication_role = origin;

-- Service-role claim (transaction-local): trust-column guards pass, other triggers stay ON.
select set_config('request.jwt.claims', '{"role":"service_role"}', true);

-- -----------------------------------------------------------------------------
-- 5. Addresses (Jana)
-- -----------------------------------------------------------------------------

insert into public.addresses (
  id, profile_id, city_id, label, street, building, floor, apartment, landmark,
  phone, is_default, out_of_zone, location, map_image_url
)
values
  (
    seed.seed_uuid('address:jana:home'), seed.seed_uuid('user:jana'),
    seed.seed_uuid('city:maadi'), 'home', 'St. 9', '12', '4', '4',
    'Near the bakery', '+201141120002', true, false,
    seed.seed_point(31.2745, 29.9610), '/photos/food-b.jpg'
  ),
  (
    seed.seed_uuid('address:jana:work'), seed.seed_uuid('user:jana'),
    seed.seed_uuid('city:6th-of-october'), 'work', 'Smart Village Rd', 'B2', '1',
    'Reception', 'Gate 3', '+201141120002', false, false,
    seed.seed_point(31.0169, 30.0713), '/photos/food-c.jpg'
  );

-- -----------------------------------------------------------------------------
-- 6. Service providers (needed before pet medical history FK)
-- -----------------------------------------------------------------------------

insert into public.service_providers (
  id, slug, owner_id, provider_type, name_en, name_ar, type_label_en, type_label_ar,
  specialty_en, specialty_ar, description_en, description_ar, cover_url, logo_url,
  is_verified, open_status, is_open_24h, is_sos_network, is_emergency_available,
  offers_home_visits, city_id, area_label, address_line, location, phone, whatsapp,
  pet_types, tags, rating_avg, rating_count, is_active
)
select
  seed.seed_uuid('provider:' || v.slug),
  v.slug,
  seed.seed_uuid('user:provider'),
  v.ptype::public.provider_type,
  v.name_en, v.name_ar, v.label_en, v.label_ar,
  v.spec_en, v.spec_ar, v.desc_en, v.desc_ar, v.photo, v.photo,
  true,
  v.open_status::public.provider_open_status,
  v.open24, v.sos, v.emergency, v.home_visits,
  seed.seed_uuid('city:maadi'), 'Maadi', v.address,
  seed.seed_point(v.lng, v.lat),
  v.phone, v.whatsapp, v.pet_types, v.tags, v.rating, v.reviews, true
from (
  values
    (
      'vet-paws', 'vet', 'Paws & Claws Clinic', 'عيادة باوز آند كلوز',
      'Vet clinic', 'عيادة بيطرية', 'Cats & dogs', 'قطط وكلاب',
      'Full-service vet clinic in Maadi known for calm exam rooms, same-day vaccines, and clear treatment plans for cats and dogs.',
      'عيادة بيطرية متكاملة في المعادي بغرف فحص هادئة وتطعيمات في نفس اليوم وخطط علاج واضحة للقطط والكلاب.',
      '/photos/clinic1.jpg', 'emergency', true, true, true, true,
      'Road 9, Maadi, Cairo', 31.2688, 29.9618, '+201001112233', '201001112233',
      array['Dogs', 'Cats'], array['Home visits', 'Emergency', 'Arabic & English'], 4.90, 210
    ),
    (
      'groom-fluff', 'groomer', 'Fluff & Buff', 'فلاف آند باف',
      'Groomer', 'صالون عناية', 'Dogs & cats', 'كلاب وقطط',
      'Gentle grooming for dogs and cats: baths, haircuts, and nail trims.',
      'عناية لطيفة بالكلاب والقطط: استحمام وقص شعر وتقليم أظافر.',
      '/photos/clinic-d.jpg', 'open', false, false, false, false,
      'Road 12, Maadi, Cairo', 31.2702, 29.9594, '+201009998877', '201009998877',
      array['Dogs', 'Cats'], array['Arabic & English'], 4.80, 120
    ),
    (
      'shelter-hope', 'shelter', 'Hope Animal Shelter', 'ملجأ الأمل للحيوانات',
      'Shelter', 'ملجأ', 'Rescue & adopt', 'إنقاذ وتبنّي',
      'Verified rescue shelter in Maadi. Adoption, foster, and street rescue for dogs and cats.',
      'ملجأ إنقاذ موثّق في المعادي. تبنٍّ ورعاية مؤقتة وإنقاذ للكلاب والقطط.',
      '/photos/mix.jpg', 'open', false, false, false, false,
      'Zahraa Maadi, Cairo', 31.2789, 29.9589, '+201082223344', '201082223344',
      array['Dogs', 'Cats'], array['Adoption', 'Arabic & English'], 4.90, 140
    )
) as v (
  slug, ptype, name_en, name_ar, label_en, label_ar, spec_en, spec_ar, desc_en, desc_ar,
  photo, open_status, open24, sos, emergency, home_visits,
  address, lng, lat, phone, whatsapp, pet_types, tags, rating, reviews
);

insert into public.provider_service_groups (id, provider_id, slug, name_en, name_ar, sort_order)
select
  seed.seed_uuid('psg:' || g.provider || ':' || g.slug),
  seed.seed_uuid('provider:' || g.provider),
  g.slug, g.en, g.ar, g.ord
from (
  values
    ('vet-paws',    'care',      'Clinic care',     'رعاية العيادة',  1),
    ('groom-fluff', 'grooming',  'Grooming',        'العناية بالشعر', 1)
) as g (provider, slug, en, ar, ord);

insert into public.provider_services (
  id, provider_id, group_id, slug, name_en, name_ar, price_from_amount, duration_label,
  sort_order
)
select
  seed.seed_uuid('ps:' || s.provider || ':' || s.slug),
  seed.seed_uuid('provider:' || s.provider),
  seed.seed_uuid('psg:' || s.provider || ':' || s.grp),
  s.slug, s.en, s.ar, s.price, s.duration, s.ord
from (
  values
    ('vet-paws',    'care',     'vaccines',   'Vaccines',   'تطعيمات',       30000, '20 min', 1),
    ('vet-paws',    'care',     'surgery',    'Surgery',    'جراحة',        250000, null,     2),
    ('vet-paws',    'care',     'xray',       'X-ray',      'أشعة',          40000, '30 min', 3),
    ('groom-fluff', 'grooming', 'bath',       'Bath',       'استحمام',       25000, '60 min', 1),
    ('groom-fluff', 'grooming', 'haircut',    'Haircut',    'قص الشعر',      35000, '90 min', 2),
    ('groom-fluff', 'grooming', 'nail-trim',  'Nail trim',  'تقليم الأظافر', 10000, '15 min', 3)
) as s (provider, grp, slug, en, ar, price, duration, ord);

insert into public.provider_working_hours (
  id, provider_id, day, is_open, open_time, close_time
)
select
  seed.seed_uuid('pwh:' || p.slug || ':' || d::text),
  seed.seed_uuid('provider:' || p.slug),
  d, true,
  (case when d = 'fri' then p.fri_open else p.open_t end)::time,
  (case when d = 'fri' then p.fri_close else p.close_t end)::time
from (
  values
    ('vet-paws',     '00:00', '23:59', '00:00', '23:59'),
    ('groom-fluff',  '09:00', '22:00', '10:00', '18:00'),
    ('shelter-hope', '09:00', '22:00', '10:00', '18:00')
) as p (slug, open_t, close_t, fri_open, fri_close)
cross join unnest(enum_range(null::public.weekday)) as d;

insert into public.adoption_pets (
  id, provider_id, name, species, breed_other, gender, age_label, age_months,
  photo_url, description_en, description_ar, requirements, is_vaccinated, status
)
values
  (
    seed.seed_uuid('adoption_pet:mia'), seed.seed_uuid('provider:shelter-hope'),
    'Mia', 'cat', 'Domestic shorthair', 'female', '6 months', 6, '/photos/mia.jpg',
    'Sweet, playful kitten rescued from the street. Litter trained and good with kids.',
    'قطة صغيرة لطيفة ومرحة تم إنقاذها من الشارع. متدرّبة على الصندوق وتحب الأطفال.',
    array['Home visit before handover', 'Signed adoption contract'], true, 'available'
  ),
  (
    seed.seed_uuid('adoption_pet:buddy'), seed.seed_uuid('provider:shelter-hope'),
    'Buddy', 'dog', 'Mixed', 'male', '18 months', 18, '/photos/buddy.jpg',
    'Calm, friendly dog who walks well on a leash. Looking for a home with a yard.',
    'كلب هادئ وودود يمشي جيدًا بالرباط. يبحث عن بيت فيه حديقة.',
    array['Yard or daily walks', 'Follow-up check-in'], true, 'available'
  );

-- -----------------------------------------------------------------------------
-- 7. Pets (Jana: luna + max) with health data
-- -----------------------------------------------------------------------------

insert into public.pets (
  id, owner_id, slug, name, species, breed_id, gender, birth_date, color,
  is_neutered, has_microchip, microchip_number, photo_url, avatar_url, bio_en,
  personality, city_id
)
values
  (
    seed.seed_uuid('pet:luna'), seed.seed_uuid('user:jana'), 'luna', 'Luna', 'dog',
    seed.seed_uuid('breed:husky'), 'female', '2024-03-12', 'Black & white',
    true, true, '985112004567890', '/photos/husky1.jpg', '/photos/luna-face.jpg',
    'Luna is a playful husky who loves morning walks along the Nile and stealing socks. She''s great with kids and always ready for a run.',
    array['Friendly', 'Energetic', 'Good with kids'], seed.seed_uuid('city:maadi')
  ),
  (
    seed.seed_uuid('pet:max'), seed.seed_uuid('user:jana'), 'max', 'Max', 'dog',
    seed.seed_uuid('breed:golden'), 'male', '2023-06-08', 'Golden',
    true, true, '985112009221334', '/photos/max.jpg', '/photos/max.jpg',
    'Max is a gentle giant who lives for belly rubs and beach days. Calm at home, unstoppable when a ball appears.',
    array['Gentle', 'Loyal', 'Foodie'], seed.seed_uuid('city:maadi')
  );

insert into public.pet_allergies (id, pet_id, name_en, name_ar)
values
  (seed.seed_uuid('allergy:luna:chicken'), seed.seed_uuid('pet:luna'), 'Chicken', 'دجاج'),
  (seed.seed_uuid('allergy:luna:pollen'),  seed.seed_uuid('pet:luna'), 'Pollen', 'حبوب اللقاح');

insert into public.pet_conditions (id, pet_id, name_en, name_ar)
values
  (seed.seed_uuid('condition:luna:seasonal'), seed.seed_uuid('pet:luna'),
   'Seasonal allergies', 'حساسية موسمية');

-- status is computed by pet_vaccinations_v: due_on in future = due, past = overdue
insert into public.pet_vaccinations (
  id, pet_id, name_en, name_ar, administered_on, due_on, vet_name
)
values
  (seed.seed_uuid('vax:luna:rabies'), seed.seed_uuid('pet:luna'), 'Rabies', 'داء الكلب',
   null::date, current_date + 14, 'Dr. Hana Karim'),
  (seed.seed_uuid('vax:luna:dhpp'), seed.seed_uuid('pet:luna'), 'DHPP', 'الرباعي',
   '2025-08-02', null, 'Dr. Hana Karim'),
  (seed.seed_uuid('vax:luna:bordetella'), seed.seed_uuid('pet:luna'), 'Bordetella', 'بورديتيلا',
   '2025-01-18', null, 'Dr. Hana Karim'),
  (seed.seed_uuid('vax:luna:lepto'), seed.seed_uuid('pet:luna'), 'Leptospirosis', 'اللبتوسبيرا',
   null, '2024-10-04', null);

insert into public.pet_weights (id, pet_id, recorded_on, weight_grams)
select
  seed.seed_uuid('weight:' || w.pet || ':' || w.d),
  seed.seed_uuid('pet:' || w.pet),
  w.d::date, w.g
from (
  values
    ('luna', '2026-05-15', 16800), ('luna', '2026-06-15', 17100), ('luna', '2026-07-15', 17400),
    ('luna', '2026-08-15', 17600), ('luna', '2026-09-15', 17900), ('luna', '2026-10-15', 18000),
    ('max',  '2026-05-15', 27200), ('max',  '2026-06-15', 27400), ('max',  '2026-07-15', 27600),
    ('max',  '2026-08-15', 27800), ('max',  '2026-09-15', 28000), ('max',  '2026-10-15', 28000)
) as w (pet, d, g);

insert into public.pet_medical_history (
  id, pet_id, record_type, occurred_on, vet_name, note_en, is_verified,
  verified_by_provider_id
)
values
  (seed.seed_uuid('history:luna:h1'), seed.seed_uuid('pet:luna'), 'vaccination',
   '2025-08-02', 'Dr. Hana Karim', 'DHPP booster — all clear.', true,
   seed.seed_uuid('provider:vet-paws')),
  (seed.seed_uuid('history:luna:h2'), seed.seed_uuid('pet:luna'), 'check_up',
   '2025-05-14', 'Dr. Ahmed Samir', 'Healthy weight, coat looking great.', true,
   seed.seed_uuid('provider:vet-paws')),
  (seed.seed_uuid('history:luna:h3'), seed.seed_uuid('pet:luna'), 'vaccination',
   '2025-01-18', 'Dr. Hana Karim', 'Bordetella given before kennel stay.', true,
   seed.seed_uuid('provider:vet-paws'));

insert into public.pet_documents (
  id, pet_id, title_en, title_ar, doc_type, file_url, preview_url, issued_on
)
values
  (seed.seed_uuid('doc:luna:vaccination'), seed.seed_uuid('pet:luna'),
   'Vaccination card', 'كارت التطعيمات', 'pdf', 'pets/luna/vaccination-card.pdf',
   '/photos/clinic1.jpg', '2025-08-02'),
  (seed.seed_uuid('doc:luna:adoption'), seed.seed_uuid('pet:luna'),
   'Adoption certificate', 'شهادة التبني', 'image', 'pets/luna/adoption-certificate.jpg',
   '/photos/luna.jpg', '2024-03-12'),
  (seed.seed_uuid('doc:luna:microchip'), seed.seed_uuid('pet:luna'),
   'Microchip certificate', 'شهادة الميكروشيب', 'pdf', 'pets/luna/microchip-certificate.pdf',
   '/photos/clinic2.jpg', '2024-03-20'),
  (seed.seed_uuid('doc:max:microchip'), seed.seed_uuid('pet:max'),
   'Microchip certificate', 'شهادة الميكروشيب', 'pdf', 'pets/max/microchip-certificate.pdf',
   '/photos/clinic3.jpg', '2023-06-15');

-- -----------------------------------------------------------------------------
-- 8. Stores (owned by vendor) — verified, Maadi
-- -----------------------------------------------------------------------------

insert into public.stores (
  id, slug, owner_id, store_type, name_en, name_ar, specialty_en, specialty_ar,
  cover_url, logo_url, is_verified, open_status, city_id, address_line, location,
  phone, delivery_fee_amount, min_order_amount, eta_min_minutes, eta_max_minutes,
  hours, offers
)
select
  seed.seed_uuid('store:' || s.slug),
  s.slug,
  seed.seed_uuid('user:vendor'),
  s.stype::public.store_type,
  s.name_en, s.name_ar, s.spec_en, s.spec_ar, s.cover, s.logo,
  true, 'open', seed.seed_uuid('city:maadi'), s.address,
  seed.seed_point(s.lng, s.lat),
  s.phone, s.fee, s.min_order, s.eta_min, s.eta_max,
  s.hours, s.offers
from (
  values
    (
      'paws-kitchen', 'pet_kitchen', 'Paws Kitchen', 'باوز كيتشن',
      'Fresh cooked meals', 'وجبات طازجة مطهوة', '/photos/food.jpg', '/photos/seller1.jpg',
      '12 St. 9, Maadi, Cairo', 31.2741, 29.9609, '+201004102201',
      1500, 10000, 25, 35, seed.seed_week_hours('10:00', '23:00', '12:00'),
      array['20% off first order', 'Free delivery over 300 EGP']
    ),
    (
      'pet-mart', 'pet_store', 'Pet Mart Maadi', 'بت مارت المعادي',
      'Food & accessories', 'أغذية وإكسسوارات', '/photos/food-b.jpg', '/photos/seller2.jpg',
      '45 Road 9, Maadi, Cairo', 31.2699, 29.9577, '+201004102202',
      2000, 8000, 20, 30, seed.seed_week_hours('09:00', '22:00'),
      array['20% off first order', 'Free delivery over 300 EGP']
    ),
    (
      'nile-pharmacy', 'pharmacy', 'Nile Pet Pharmacy', 'صيدلية النيل البيطرية',
      'Pet medicines & care', 'أدوية ورعاية للحيوانات', '/photos/food-c.jpg', '/photos/seller2.jpg',
      '22 Road 9, Maadi, Cairo', 31.2724, 29.9593, '+201004102203',
      2000, 5000, 30, 45, seed.seed_week_hours('09:00', '22:00', '12:00'),
      array['Rx review in 15 min']
    ),
    (
      'nilegold-kennel', 'kennel', 'Nile Gold Kennels', 'نايل جولد كينيلز',
      'Golden & Labrador puppies', 'جراء جولدن ولابرادور', '/photos/feature-pup.jpg', '/photos/buddy.jpg',
      'Street 9, Zahraa Maadi, Cairo', 31.2721, 29.9588, '+201004102201',
      0, 0, null, null, seed.seed_week_hours('10:00', '18:00', '12:00'),
      '{}'::text[]
    )
) as s (
  slug, stype, name_en, name_ar, spec_en, spec_ar, cover, logo, address, lng, lat, phone,
  fee, min_order, eta_min, eta_max, hours, offers
);

-- Owner membership is created by trigger stores_insert_owner_member; keep explicit for clarity.
insert into public.store_members (id, store_id, profile_id, member_role)
select
  seed.seed_uuid('store_member:' || s.slug),
  seed.seed_uuid('store:' || s.slug),
  seed.seed_uuid('user:vendor'),
  'owner'
from (values ('paws-kitchen'), ('pet-mart'), ('nile-pharmacy'), ('nilegold-kennel')) as s (slug)
on conflict (store_id, profile_id) do nothing;

insert into public.product_categories (id, store_id, slug, name_en, name_ar, sort_order, layout)
select
  seed.seed_uuid('pcat:' || c.store || ':' || c.slug),
  seed.seed_uuid('store:' || c.store),
  c.slug, c.en, c.ar, c.ord, c.layout
from (
  values
    ('paws-kitchen',  'dog',     'Dog meals',     'وجبات الكلاب',    1, 'list'),
    ('paws-kitchen',  'cat',     'Cat meals',     'وجبات القطط',     2, 'list'),
    ('paws-kitchen',  'treats',  'Treats',        'مكافآت',          3, 'list'),
    ('paws-kitchen',  'bundles', 'Bundles',       'باقات',           4, 'list'),
    ('pet-mart',      'dry',     'Dry food',      'طعام جاف',        1, 'list'),
    ('pet-mart',      'wet',     'Wet food',      'طعام رطب',        2, 'list'),
    ('pet-mart',      'toys',    'Toys',          'ألعاب',           3, 'list'),
    ('nile-pharmacy', 'rx',      'Prescription',  'بروشتة',          1, 'cards'),
    ('nile-pharmacy', 'otc',     'OTC',           'بدون روشتة',      2, 'cards')
) as c (store, slug, en, ar, ord, layout);

-- Paws Kitchen: portion option schema (price deltas in piastres)
with k (o) as (
  select '{"groups":[{"key":"portion","required":true,"choices":[{"key":"single","price_delta_amount":0},{"key":"daily","price_delta_amount":4000},{"key":"weekly","price_delta_amount":16000}]}]}'::jsonb
)
insert into public.products (
  id, store_id, category_id, slug, name_en, name_ar, description_en, price_amount,
  compare_at_amount, image_url, tags, pet_type, is_bestseller, options,
  stock_unlimited, sort_order
)
select
  seed.seed_uuid('product:paws-kitchen:' || v.slug),
  seed.seed_uuid('store:paws-kitchen'),
  seed.seed_uuid('pcat:paws-kitchen:' || v.cat),
  v.slug, v.name_en, v.name_ar, v.descr, v.price, v.compare, v.image, v.tags,
  v.pet_type::public.product_pet_type, v.bestseller,
  case when v.has_opts then k.o else '{}'::jsonb end,
  true, v.ord
from (
  values
    ('pk-chicken-bowl', 'dog', 'Chicken & rice bowl', 'وعاء دجاج وأرز',
     'Slow-cooked chicken with brown rice and carrots. Ideal daily meal.',
     18000, 22000, '/photos/food.jpg', array['Bestseller', 'Vet approved'], 'dog', true, true, 1),
    ('pk-beef-stew', 'dog', 'Beef stew pack', 'علبة يخنة لحم',
     'Hearty beef chunks with sweet potato and peas for active dogs.',
     21000, null, '/photos/food-b.jpg', array['Bestseller'], 'dog', true, true, 2),
    ('pk-turkey-lite', 'dog', 'Turkey light bowl', 'وعاء ديك رومي خفيف',
     'Lean turkey with zucchini and quinoa. Lower calorie for seniors.',
     19000, null, '/photos/food-d.jpg', array['Vet approved'], 'dog', false, true, 3),
    ('pk-salmon-cat', 'cat', 'Salmon kitty bowl', 'وعاء سلمون للقطط',
     'Flaked salmon with pumpkin puree. Gentle on sensitive tummies.',
     16000, null, '/photos/food-c.jpg', array['Grain free'], 'cat', true, true, 1),
    ('pk-liver-bites', 'treats', 'Liver training bites', 'قطع كبد للتدريب',
     'Soft liver cubes for training. No artificial colors.',
     8500, null, '/photos/food-d.jpg', array['Bestseller'], 'dog', true, false, 1),
    ('pk-week-dog', 'bundles', 'Dog week bundle', 'باقة أسبوع للكلاب',
     '7 mixed fresh meals for one medium dog. Fridge-ready packs.',
     98000, 119000, '/photos/food.jpg', array['Bestseller'], 'dog', true, false, 1)
) as v (
  slug, cat, name_en, name_ar, descr, price, compare, image, tags, pet_type,
  bestseller, has_opts, ord
)
cross join k;

-- Pet Mart: weight option schema on dry food
with k (o) as (
  select '{"groups":[{"key":"weight","required":true,"choices":[{"key":"1kg","price_delta_amount":0},{"key":"3kg","price_delta_amount":42000},{"key":"7kg","price_delta_amount":98000}]}]}'::jsonb
)
insert into public.products (
  id, store_id, category_id, slug, name_en, name_ar, description_en, price_amount,
  compare_at_amount, image_url, tags, pet_type, is_bestseller, options,
  stock_qty, low_stock_at, sort_order
)
select
  seed.seed_uuid('product:pet-mart:' || v.slug),
  seed.seed_uuid('store:pet-mart'),
  seed.seed_uuid('pcat:pet-mart:' || v.cat),
  v.slug, v.name_en, v.name_ar, v.descr, v.price, v.compare, v.image, v.tags,
  v.pet_type::public.product_pet_type, v.bestseller,
  case when v.has_opts then k.o else '{}'::jsonb end,
  v.stock, 5, v.ord
from (
  values
    ('pm-rc-adult', 'dry', 'Royal Canin Adult', 'رويال كانين للبالغين',
     'Complete dry food for medium adult dogs. Digestive care formula.',
     48000, 56000, '/photos/food-b.jpg', array['Bestseller', 'Vet approved'], 'dog', true, true, 60, 1),
    ('pm-proplan', 'dry', 'Pro Plan Sensitive', 'برو بلان للحساسية',
     'Salmon dry formula for skin and coat support.',
     52000, null, '/photos/food.jpg', array['Grain free'], 'dog', false, true, 40, 2),
    ('pm-whiskas-tuna', 'wet', 'Whiskas Tuna pouch', 'ويسكاس تونة',
     'Savory tuna in gravy. Everyday wet meal for adult cats.',
     3500, null, '/photos/food-c.jpg', array['Bestseller'], 'cat', true, false, 200, 1),
    ('pm-cesar', 'wet', 'Cesar Classic tray', 'سيزار كلاسيك',
     'Chicken and vegetables in a soft pâté dogs finish fast.',
     4500, null, '/photos/food-d.jpg', '{}'::text[], 'dog', false, false, 150, 2),
    ('pm-kong', 'toys', 'KONG Classic', 'كونج كلاسيك',
     'Durable rubber chew toy. Stuff with treats for longer play.',
     32000, null, '/photos/food-d.jpg', array['Bestseller'], 'dog', true, false, 35, 1),
    ('pm-wand', 'toys', 'Feather wand', 'عصا ريش',
     'Interactive wand with replaceable feathers for indoor cats.',
     11000, null, '/photos/food-b.jpg', '{}'::text[], 'cat', false, false, 25, 2)
) as v (
  slug, cat, name_en, name_ar, descr, price, compare, image, tags, pet_type,
  bestseller, has_opts, stock, ord
)
cross join k;

insert into public.products (
  id, store_id, category_id, slug, name_en, name_ar, price_amount, image_url, tags,
  requires_prescription, stock_qty, low_stock_at, stock_unit, sort_order
)
select
  seed.seed_uuid('product:nile-pharmacy:' || v.slug),
  seed.seed_uuid('store:nile-pharmacy'),
  seed.seed_uuid('pcat:nile-pharmacy:' || v.cat),
  v.slug, v.name_en, v.name_ar, v.price, v.image, v.tags, v.rx, v.stock, 10, 'pcs', v.ord
from (
  values
    ('np-amox', 'rx',  'Amoxicillin 250mg', 'أموكسيسيلين 250 مجم', 18000, '/photos/food-c.jpg', array['Rx'],  true,  40, 1),
    ('np-ear',  'rx',  'Ear drops',         'قطرة أذن',             9500, '/photos/food-b.jpg', array['Rx'],  true,  25, 2),
    ('np-flea', 'otc', 'Flea spot-on',      'لصقة طاردة للبراغيث', 32000, '/photos/food.jpg',   array['OTC'], false, 80, 1),
    ('np-vit',  'otc', 'Joint vitamins',    'فيتامينات المفاصل',   21000, '/photos/food-d.jpg', array['OTC'], false, 60, 2)
) as v (slug, cat, name_en, name_ar, price, image, tags, rx, stock, ord);

insert into public.pharmacists (
  id, store_id, name, license_number, license_expires_on, is_license_verified,
  is_on_shift, phone
)
values (
  seed.seed_uuid('pharmacist:nile:mona'), seed.seed_uuid('store:nile-pharmacy'),
  'Dr. Mona Fathy', 'EG-PH-20418', '2027-09-30', true, true, '+201004102203'
);

insert into public.pharmacy_batches (id, store_id, product_id, batch_code, qty, expires_on)
values
  (seed.seed_uuid('batch:np-amox:1'), seed.seed_uuid('store:nile-pharmacy'),
   seed.seed_uuid('product:nile-pharmacy:np-amox'), 'AMX-2611', 40, '2027-03-31'),
  (seed.seed_uuid('batch:np-ear:1'), seed.seed_uuid('store:nile-pharmacy'),
   seed.seed_uuid('product:nile-pharmacy:np-ear'), 'EAR-2608', 25, '2027-06-30');

-- Platform promo (referenced by the "Free delivery weekend" broadcast)
-- is_public=true → label appears on promotions_public_v; code stays private
insert into public.promotions (
  id, scope, code, name_en, name_ar, offer_label_en, offer_label_ar, discount_type,
  discount_value, min_order_amount, applies_to, usage_limit, starts_at, ends_at, is_public
)
values (
  seed.seed_uuid('promo:PETZE30'), 'platform', 'PETZE30', 'Weekend offer', 'عرض نهاية الأسبوع',
  '30 EGP off orders above 150 EGP', 'خصم 30 ج.م على الطلبات فوق 150 ج.م', 'fixed',
  3000, 15000, 'all', 1000, now() - interval '3 days', now() + interval '60 days', true
);

-- Expired platform promo (for preview_promo / checkout negative tests)
insert into public.promotions (
  id, scope, code, name_en, name_ar, offer_label_en, offer_label_ar, discount_type,
  discount_value, min_order_amount, applies_to, usage_limit, starts_at, ends_at, is_public
)
values (
  seed.seed_uuid('promo:OLD10'), 'platform', 'OLD10', 'Expired offer', 'عرض منتهي',
  '10 EGP off (expired)', 'خصم 10 ج.م (منتهي)', 'fixed',
  1000, 0, 'all', 1000, now() - interval '60 days', now() - interval '7 days', false
);

-- Platform fees: service 5 EGP, default delivery 15 EGP, commission % by store type
insert into public.platform_fee_settings (
  id, service_fee_amount, delivery_fee_default_amount, commission_by_type, updated_by
)
values (
  seed.seed_uuid('platform_fees'), 500, 1500,
  '{"pet_store":12,"pet_kitchen":12,"pharmacy":10,"kennel":8}'::jsonb,
  seed.seed_uuid('user:admin')
);

-- -----------------------------------------------------------------------------
-- 9. Kennel: Nile Gold (vendor-owned, verified) + breeds / parents / litters
-- -----------------------------------------------------------------------------

insert into public.kennels (
  id, owner_id, store_id, slug, name_en, name_ar, cover_url, logo_url, is_verified,
  city_id, address_line, location, phone, whatsapp, years_active, about_en, about_ar,
  visiting_hours
)
values (
  seed.seed_uuid('kennel:nilegold'), seed.seed_uuid('user:vendor'),
  seed.seed_uuid('store:nilegold-kennel'), 'kennel-nilegold',
  'Nile Gold Kennels', 'نايل جولد كينيلز', '/photos/feature-pup.jpg', '/photos/buddy.jpg', true,
  seed.seed_uuid('city:maadi'), 'Street 9, Zahraa Maadi, Cairo',
  seed.seed_point(31.2721, 29.9588), '+201004102201', '201004102201', 8,
  'Family kennel focused on temperament-first goldens and labs for Cairo homes.',
  'مزرعة عائلية تركّز على الطباع الهادئة لجولدن ولابرادور للبيوت في القاهرة.',
  '[{"day_en":"Sat–Thu","day_ar":"السبت–الخميس","hours_en":"10 AM – 6 PM","hours_ar":"10 ص – 6 م"},{"day_en":"Fri","day_ar":"الجمعة","hours_en":"12 PM – 5 PM","hours_ar":"12 م – 5 م"}]'::jsonb
);

insert into public.kennel_breeds (kennel_id, breed_id)
values
  (seed.seed_uuid('kennel:nilegold'), seed.seed_uuid('breed:golden')),
  (seed.seed_uuid('kennel:nilegold'), seed.seed_uuid('breed:labrador'));

insert into public.kennel_parents (id, kennel_id, name, role, breed_id, photo_url, health_tags)
values
  (seed.seed_uuid('kparent:vp-luna'), seed.seed_uuid('kennel:nilegold'), 'Luna', 'dam',
   seed.seed_uuid('breed:golden'), '/photos/buddy.jpg', array['Hip scored', 'Eye clear', 'DNA panel']),
  (seed.seed_uuid('kparent:vp-max'), seed.seed_uuid('kennel:nilegold'), 'Max', 'sire',
   seed.seed_uuid('breed:golden'), '/photos/max.jpg', array['Hip scored', 'Elbow clear']),
  (seed.seed_uuid('kparent:vp-bella'), seed.seed_uuid('kennel:nilegold'), 'Bella', 'dam',
   seed.seed_uuid('breed:labrador'), '/photos/lab.jpg', array['Hip scored', 'Eye clear']),
  (seed.seed_uuid('kparent:vp-rex'), seed.seed_uuid('kennel:nilegold'), 'Rex', 'sire',
   seed.seed_uuid('breed:labrador'), '/photos/rex.jpg', array['Elbow clear', 'DNA panel']);

insert into public.litters (
  id, kennel_id, name_en, name_ar, dam_id, sire_id, breed_id, birth_date,
  total_count, available_count
)
values
  (seed.seed_uuid('litter:golden-sep'), seed.seed_uuid('kennel:nilegold'),
   'Golden litter · Sep 2026', 'دفعة جولدن · سبتمبر 2026',
   seed.seed_uuid('kparent:vp-luna'), seed.seed_uuid('kparent:vp-max'),
   seed.seed_uuid('breed:golden'), '2026-09-20', 6, 3),
  (seed.seed_uuid('litter:lab-sep'), seed.seed_uuid('kennel:nilegold'),
   'Labrador litter · Sep 2026', 'دفعة لابرادور · سبتمبر 2026',
   seed.seed_uuid('kparent:vp-bella'), seed.seed_uuid('kparent:vp-rex'),
   seed.seed_uuid('breed:labrador'), '2026-09-22', 4, 2);

-- -----------------------------------------------------------------------------
-- 10. Marketplace listings (public_location + salt minted by trigger from location)
-- -----------------------------------------------------------------------------

-- Individual sellers: golden (nour), adopt-golden (hassan), husky (omar, sold)
insert into public.listings (
  id, slug, seller_profile_id, seller_kind, listing_type, status, title_en, title_ar,
  description_en, description_ar, species, breed_id, gender, age_months, price_amount,
  city_id, location, is_vaccinated, has_microchip, vet_checked, traits,
  adoption_requirements, looking_for, views_count, published_at, created_at
)
select
  seed.seed_uuid('listing:' || v.slug),
  v.slug,
  seed.seed_uuid('user:' || v.seller),
  'individual',
  v.ltype::public.listing_type,
  v.status::public.listing_status,
  v.title_en, v.title_ar, v.descr_en, v.descr_ar,
  'dog',
  seed.seed_uuid('breed:' || v.breed),
  v.gender::public.pet_gender,
  v.age, v.price,
  seed.seed_uuid('city:' || v.city),
  seed.seed_point(v.lng, v.lat),
  true, v.microchip, v.vet_checked, v.traits, v.reqs, '{}'::text[],
  v.views,
  now() - make_interval(hours => v.hours_ago),
  now() - make_interval(hours => v.hours_ago)
from (
  values
    (
      'golden', 'nour', 'sale', 'available', 'Golden Retriever', 'جولدن ريتريفر',
      'Sweet golden retriever puppy raised indoors with kids and other dogs. Fully vaccinated for his age, dewormed, and ready for a loving home. Pedigree papers available on meeting.',
      'جرو جولدن ريتريفر لطيف تربّى داخل البيت مع الأطفال والكلاب. مُطعَّم ومُعالج من الديدان وجاهز لبيت محب.',
      'golden', 'male', 3, 350000, 'nasr-city', 31.3380, 30.0560, true, true,
      array['Vaccinated', 'Dewormed', 'Pedigree papers', 'Litter trained'], '{}'::text[], 128, 2
    ),
    (
      'adopt-golden', 'hassan', 'adoption', 'available', 'Golden Retriever', 'جولدن ريتريفر',
      'Gentle adult golden looking for a forever home. Great with children, crate trained, and calm indoors. We are relocating abroad and want her with a family that can give her a yard and daily walks.',
      'جولدن بالغة هادئة تبحث عن بيت دائم. ممتازة مع الأطفال ومدرّبة على القفص. سنسافر للخارج ونريدها مع عائلة توفر لها حديقة ونزهات يومية.',
      'golden', 'female', 24, 0, 'maadi', 31.2790, 29.9560, true, true,
      array['Vaccinated', 'Dewormed', 'House trained', 'Good with kids'],
      array['Home visit required before handover', 'Small adoption fee covers remaining vaccines', 'Signed adoption contract with follow-up check-in'],
      64, 24
    ),
    (
      'husky', 'omar', 'sale', 'sold', 'Siberian Husky', 'هاسكي سيبيري',
      'Beautiful husky puppy, sold to a verified Petze member.',
      'جرو هاسكي جميل تم بيعه لعضو موثّق في بيتزي.',
      'husky', 'female', 8, 500000, 'heliopolis', 31.3250, 30.0900, true, false,
      array['Vaccinated', 'Microchipped'], '{}'::text[], 310, 5
    )
) as v (
  slug, seller, ltype, status, title_en, title_ar, descr_en, descr_ar, breed, gender, age,
  price, city, lng, lat, microchip, vet_checked, traits, reqs, views, hours_ago
);

-- Kennel listing (Nile Gold golden puppy from Luna × Max)
insert into public.listings (
  id, slug, seller_profile_id, seller_kind, kennel_id, litter_id, dam_id, sire_id,
  listing_type, status, title_en, title_ar, description_en, description_ar, species,
  breed_id, gender, age_months, price_amount, city_id, location, is_vaccinated,
  has_microchip, microchip_number, vet_checked, health_guarantee, health_guarantee_days,
  traits, views_count, published_at, created_at
)
values (
  seed.seed_uuid('listing:kennel-gold-1'), 'kennel-gold-1', seed.seed_uuid('user:vendor'),
  'kennel', seed.seed_uuid('kennel:nilegold'), seed.seed_uuid('litter:golden-sep'),
  seed.seed_uuid('kparent:vp-luna'), seed.seed_uuid('kparent:vp-max'),
  'sale', 'available', 'Golden Retriever Puppy', 'جرو جولدن ريتريفر',
  'Kennel-raised golden puppy from health-tested parents. 14-day health guarantee included.',
  'جرو جولدن من المزرعة لأبوين مفحوصين صحيًا. يشمل ضمان صحي 14 يومًا.',
  'dog', seed.seed_uuid('breed:golden'), 'male', 2, 1200000, seed.seed_uuid('city:maadi'),
  seed.seed_point(31.2721, 29.9588), true, true, '985112004567890', true, true, 14,
  array['Vaccinated', 'Health guarantee', 'Kennel raised'], 87,
  now() - interval '3 hours', now() - interval '3 hours'
);

insert into public.listing_images (id, listing_id, url, sort_order)
select
  seed.seed_uuid('limg:' || i.slug || ':' || i.ord),
  seed.seed_uuid('listing:' || i.slug),
  i.url, i.ord
from (
  values
    ('golden', '/photos/buddy.jpg', 0), ('golden', '/photos/lab.jpg', 1),
    ('golden', '/photos/feature-pup.jpg', 2),
    ('adopt-golden', '/photos/buddy.jpg', 0), ('adopt-golden', '/photos/max.jpg', 1),
    ('husky', '/photos/husky1.jpg', 0), ('husky', '/photos/husky2.jpg', 1),
    ('kennel-gold-1', '/photos/buddy.jpg', 0), ('kennel-gold-1', '/photos/feature-pup.jpg', 1),
    ('kennel-gold-1', '/photos/lab.jpg', 2)
) as i (slug, url, ord);

insert into public.listing_documents (
  id, listing_id, title_en, title_ar, doc_type, file_url, preview_url, issued_on, is_verified
)
values
  (seed.seed_uuid('ldoc:golden:vax'), seed.seed_uuid('listing:golden'),
   'Vaccination card', 'كارت التطعيمات', 'pdf', 'listings/golden/vaccination-card.pdf',
   '/photos/clinic1.jpg', '2026-10-12', true),
  (seed.seed_uuid('ldoc:golden:vet'), seed.seed_uuid('listing:golden'),
   'Vet check (12 Oct)', 'فحص بيطري (12 أكتوبر)', 'image', 'listings/golden/vet-check.jpg',
   '/photos/clinic2.jpg', '2026-10-12', true);

-- -----------------------------------------------------------------------------
-- 11. SOS partner, places, lost & found
-- -----------------------------------------------------------------------------

insert into public.sos_partners (
  id, slug, owner_id, provider_id, name_en, name_ar, photo_url, area_label, city_id,
  location, phone, whatsapp, is_verified, accepts_dogs, accepts_cats, free_intake, capacity
)
values (
  seed.seed_uuid('sos_partner:sp-maadi-rescue'), 'sp-maadi-rescue',
  seed.seed_uuid('user:provider'), seed.seed_uuid('provider:shelter-hope'),
  'Maadi Stray Rescue', 'إنقاذ الحيوانات الضالة بالمعادي', '/photos/mix.jpg', 'Maadi',
  seed.seed_uuid('city:maadi'), seed.seed_point(31.2702, 29.9618),
  '+201001112201', '201001112201', true, true, true, true, 20
);

insert into public.places (
  id, slug, category, name_en, name_ar, category_label_en, category_label_ar, area_label,
  city_id, address_line, phone, cover_url, about_en, setting, dog_sizes, cats_allowed,
  water_bowls, pet_menu, off_leash, tags, amenities, policy, hours, location,
  is_verified, rating_avg, rating_count
)
select
  seed.seed_uuid('place:' || p.slug),
  p.slug,
  p.category::public.place_category,
  p.name_en, p.name_ar, p.label_en, p.label_ar, p.area_en,
  seed.seed_uuid('city:' || p.city),
  p.address, p.phone, p.cover, p.about,
  p.setting::public.place_setting,
  p.sizes, p.cats, p.bowls, p.menu, p.off_leash, p.tags, p.amenities,
  jsonb_build_object(
    'indoor', p.setting <> 'outdoor',
    'outdoor', p.setting <> 'indoor',
    'leash_required', not p.off_leash,
    'cats', p.cats,
    'sizes', to_jsonb(p.sizes),
    'notes_en', p.about
  ),
  seed.seed_week_hours(p.open_t, p.close_t),
  seed.seed_point(p.lng, p.lat),
  true, p.rating, p.reviews
from (
  values
    ('cafe-pawfee', 'cafes', 'Pawfee Maadi', 'باوفي المعادي', 'Café', 'كافيه', 'Maadi', 'maadi',
     '12 Road 9, Maadi, Cairo', '+201005550190', '/photos/food.jpg',
     'Specialty coffee with a dedicated pet patio and a small dog menu.',
     'indoor', array['small', 'medium', 'large'], false, true, true, false,
     array['Indoor allowed', 'Water bowls', 'Pet menu'], array['Water bowls', 'Pet treats', 'Shade'],
     '08:00', '23:59', 31.2715, 29.9612, 4.80, 126),
    ('cafe-tailbean', 'cafes', 'Tail & Bean', 'تيل آند بين', 'Café', 'كافيه', 'Zamalek', 'zamalek',
     '26 Hassan Sabry St., Zamalek', '+201112223340', '/photos/food-b.jpg',
     'Quiet garden café popular with small dogs and laptop pet parents.',
     'outdoor', array['small', 'medium'], true, true, false, false,
     array['Outdoor seating', 'Cats welcome', 'Water bowls'], array['Water bowls', 'Garden seats'],
     '09:00', '23:00', 31.2194, 30.0621, 4.60, 88),
    ('rest-barkyard', 'restaurants', 'The Barkyard', 'ذا باركيارد', 'Restaurant', 'مطعم', 'New Cairo', 'new-cairo',
     '90th Street South, New Cairo', '+201007772211', '/photos/food-c.jpg',
     'Dog-friendly grill with a shaded yard and a dedicated pet menu.',
     'both', array['small', 'medium', 'large'], false, true, true, false,
     array['Pet menu', 'Shaded yard'], array['Water bowls', 'Pet menu', 'Shade'],
     '12:00', '23:59', 31.4752, 30.0275, 4.70, 210),
    ('park-degla', 'parks', 'Degla Natural Protectorate', 'محمية دجلة الطبيعية', 'Park', 'حديقة', 'Maadi', 'degla',
     'Zahraa Maadi, Cairo', '+201002003001', '/photos/feature-pup.jpg',
     'Open green space for leashed walks and weekend meetups.',
     'outdoor', array['small', 'medium', 'large'], true, true, false, true,
     array['Off-leash zone', 'Big open space'], array['Water points', 'Shade', 'Parking'],
     '06:00', '20:00', 31.2781, 29.9488, 4.50, 74)
) as p (
  slug, category, name_en, name_ar, label_en, label_ar, area_en, city, address, phone,
  cover, about, setting, sizes, cats, bowls, menu, off_leash, tags, amenities,
  open_t, close_t, lng, lat, rating, reviews
);

-- Lost & found: Rocky (Hassan), Luna (Jana — own pet), Milo (Sara)
insert into public.lost_found_posts (
  id, poster_id, pet_id, mode, status, name, species, breed_id, color, gender,
  size_label, age_range, collar, has_microchip, photo_url, area_label, description_en,
  description_ar, reward_amount, contact_via_petze, phone, share_count, location,
  created_at
)
select
  seed.seed_uuid('lf:' || v.slug),
  seed.seed_uuid('user:' || v.poster),
  seed.seed_uuid('pet:' || v.pet),
  'lost', 'active', v.name, v.species::public.pet_species,
  seed.seed_uuid('breed:' || v.breed),
  v.color, v.gender::public.pet_gender, v.size_label, v.age_range, v.collar,
  v.microchip, v.photo, v.area, v.descr_en, v.descr_ar, v.reward, true, v.phone, v.shares,
  seed.seed_point(v.lng, v.lat),
  now() - make_interval(hours => v.hours_ago)
from (
  values
    ('lost-rocky', 'hassan', null::text, 'Rocky', 'dog', 'golden', 'Golden', 'male', 'Medium', 'Adult',
     'Red collar with bell', true, '/photos/max.jpg', 'Degla, Maadi',
     'Friendly Golden Retriever who responds to Rocky. Last seen near Degla park wearing a red collar with a bell.',
     'جولدن ريتريفر ودود يستجيب لاسم روكي. شوهد آخر مرة قرب حديقة دجلة ويرتدي طوقًا أحمر عليه جرس.',
     100000, '+201112223344', 14, 31.2701, 29.9584, 2),
    ('lost-luna', 'jana', 'luna', 'Luna', 'dog', 'husky', 'Black & white', 'female', 'Medium', 'Adult',
     'Blue collar', true, '/photos/husky1.jpg', 'Zahraa Maadi',
     'Escaped during a walk. Very energetic, may approach strangers. Microchipped and vaccinated.',
     'هربت أثناء نزهة. نشيطة جدًا وقد تقترب من الغرباء. مُرقَّمة ومطعَّمة.',
     200000, '+201141120002', 22, 31.2788, 29.9632, 5),
    ('lost-milo', 'sara', null::text, 'Milo', 'cat', 'domestic-shorthair', 'Orange tabby', 'male', 'Small', 'Adult',
     'No collar', false, '/photos/cat.jpg', 'New Maadi',
     'Indoor cat who slipped out the balcony. Shy but will come for treats. No collar.',
     'قطة منزلية خرجت من الشرفة. خجولة لكنها تأتي للوجبات الخفيفة. بلا طوق.',
     null::int, '+201117770182', 9, 31.2754, 29.9611, 26)
) as v (
  slug, poster, pet, name, species, breed, color, gender, size_label, age_range, collar,
  microchip, photo, area, descr_en, descr_ar, reward, phone, shares, lng, lat, hours_ago
);

insert into public.lost_found_sightings (
  id, post_id, reporter_id, area_label, note, location, seen_at
)
values
  (seed.seed_uuid('lfs:rocky:1'), seed.seed_uuid('lf:lost-rocky'), seed.seed_uuid('user:layla'),
   'Degla Park gate', 'Looks like him — heading toward Road 9.',
   seed.seed_point(31.2710, 29.9590), now() - interval '1 hour'),
  (seed.seed_uuid('lfs:rocky:2'), seed.seed_uuid('lf:lost-rocky'), seed.seed_uuid('user:nour'),
   'Road 9, Maadi', 'Saw a golden with a red collar near the bakery.',
   seed.seed_point(31.2735, 29.9605), now() - interval '30 minutes');

-- -----------------------------------------------------------------------------
-- 12. Chat (Jana ↔ Nour on the golden listing) + favorites
-- -----------------------------------------------------------------------------

insert into public.conversations (id, listing_id, category)
values (seed.seed_uuid('conv:golden'), seed.seed_uuid('listing:golden'), 'sale');

insert into public.conversation_participants (id, conversation_id, profile_id)
values
  (seed.seed_uuid('cp:golden:jana'), seed.seed_uuid('conv:golden'), seed.seed_uuid('user:jana')),
  (seed.seed_uuid('cp:golden:nour'), seed.seed_uuid('conv:golden'), seed.seed_uuid('user:nour'));

-- messages_after_insert trigger maintains last_message_* and unread counters
insert into public.messages (id, conversation_id, sender_id, message_type, body, created_at)
values
  (seed.seed_uuid('msg:golden:1'), seed.seed_uuid('conv:golden'), seed.seed_uuid('user:jana'),
   'text', 'Hi Nour, is the golden puppy still available?', now() - interval '90 minutes'),
  (seed.seed_uuid('msg:golden:2'), seed.seed_uuid('conv:golden'), seed.seed_uuid('user:nour'),
   'text', 'Yes, still available! He is vaccinated and the papers are ready.', now() - interval '75 minutes'),
  (seed.seed_uuid('msg:golden:3'), seed.seed_uuid('conv:golden'), seed.seed_uuid('user:jana'),
   'text', 'Great — can I visit this weekend?', now() - interval '60 minutes');

insert into public.favorites (id, profile_id, target_type, target_id)
values
  (seed.seed_uuid('fav:jana:listing:golden'), seed.seed_uuid('user:jana'), 'listing',
   seed.seed_uuid('listing:golden')),
  (seed.seed_uuid('fav:jana:store:paws-kitchen'), seed.seed_uuid('user:jana'), 'store',
   seed.seed_uuid('store:paws-kitchen')),
  (seed.seed_uuid('fav:jana:provider:vet-paws'), seed.seed_uuid('user:jana'), 'service_provider',
   seed.seed_uuid('provider:vet-paws')),
  (seed.seed_uuid('fav:jana:place:cafe-pawfee'), seed.seed_uuid('user:jana'), 'place',
   seed.seed_uuid('place:cafe-pawfee'));

-- -----------------------------------------------------------------------------
-- 13. CMS: banners + sent broadcasts
-- -----------------------------------------------------------------------------

insert into public.cms_banners (
  id, placement, image_url, title_en, title_ar, subtitle_en, subtitle_ar, cta_en, cta_ar,
  link_path, sort_order, is_enabled, starts_at, ends_at
)
values
  (seed.seed_uuid('banner:bn-home-1'), 'home', '/photos/feature-pup.jpg',
   'SOS help nearby', 'مساعدة طوارئ قريبة',
   'Open vets and partners around you', 'عيادات وشركاء بالقرب منك',
   'Open SOS', 'افتح الطوارئ', '/sos', 0, true,
   now() - interval '7 days', now() + interval '60 days'),
  (seed.seed_uuid('banner:bn-home-2'), 'home', '/photos/food.jpg',
   'Fresh meals from Paws Kitchen', 'وجبات طازجة من Paws Kitchen',
   'Cooked daily for dogs and cats', 'تُطهى يوميًا للكلاب والقطط',
   'Order now', 'اطلب الآن', '/orders/store/paws-kitchen', 1, true,
   now() - interval '7 days', now() + interval '60 days');

insert into public.broadcasts (
  id, title_en, title_ar, message_en, message_ar, audience, audience_label, audience_size,
  link_path, status, sent_at, created_by, created_at
)
values
  (seed.seed_uuid('broadcast:bc-1'), 'Free delivery weekend', 'توصيل مجاني نهاية الأسبوع',
   'Use PETZE30 on orders above 150 EGP this weekend.',
   'استخدم PETZE30 على الطلبات فوق 150 ج.م هذا الأسبوع.',
   'all_users', 'All users', 12840, '/orders', 'sent',
   now() - interval '3 days', seed.seed_uuid('user:admin'), now() - interval '3 days'),
  (seed.seed_uuid('broadcast:bc-3'), 'Lost pet alert — Maadi', 'تنبيه مفقود — المعادي',
   'Keep an eye out for Rocky, golden retriever near Degla.',
   'انتبهوا لروكي، جولدن ريتريفر قرب دجلة.',
   'area_maadi', 'Area · Maadi', 2104, '/lost-found/lost-rocky', 'sent',
   now() - interval '1 day', seed.seed_uuid('user:admin'), now() - interval '1 day');

-- Drop ephemeral seed helpers so they never linger in the local schema.
drop schema if exists seed cascade;

commit;

