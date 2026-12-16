-- =============================================================================
-- Amaze Chat: database schema, row-level security, realtime and matchmaking
--
-- Run the whole file in the Supabase SQL Editor. It is idempotent: running it
-- again updates functions, policies, triggers and grants without losing data.
--
-- REQUIRED PROJECT SETTING: Authentication > Sign In / Providers >
-- "Allow anonymous sign-ins" must be ON. Every user is a Supabase anonymous
-- user, so auth.uid() is the identity used by every policy below.
--
-- Security model
--   * RLS decides WHICH ROWS a user can reach.
--   * Column grants decide WHICH COLUMNS a user can write.
--   * Guard triggers decide WHICH STATE CHANGES are legal (for example, only the
--     sender can edit a ciphertext, and only the addressee can accept a request).
--   * Section 12 holds the rules against bots and abuse: the human check, the name limit,
--     the ban on links and the bans. Their data is in app_private, out of every client's reach.
-- =============================================================================

begin;

-- Stop early, with a clear message, if the old x-device-token schema is present.
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'users' and column_name = 'device_token'
  ) then
    raise exception 'An older device_token version of public.users exists. Drop the old Amaze Chat tables before running this migration.';
  end if;
end
$$;

-- -----------------------------------------------------------------------------
-- 0. Internal helpers (kept out of "public" so they are not exposed as API RPCs)
-- -----------------------------------------------------------------------------
create schema if not exists app_private;
revoke all on schema app_private from public;
grant usage on schema app_private to authenticated, service_role;

-- True only for a P-256 *public* key. Rejects any JWK carrying the private "d".
create or replace function app_private.is_p256_public_jwk(p_jwk jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    p_jwk @> '{"kty":"EC","crv":"P-256"}'::jsonb
      and jsonb_typeof(p_jwk -> 'x') = 'string'
      and jsonb_typeof(p_jwk -> 'y') = 'string'
      and char_length(p_jwk ->> 'x') = 43
      and char_length(p_jwk ->> 'y') = 43
      and not (p_jwk ? 'd'),
    false
  );
$$;

-- Lowercases, trims, de-duplicates and caps interests (20 tags, 32 chars each).
-- Finds web addresses and email addresses in public text (names, usernames, interests), also
-- when written with odd Unicode letters, "dot" or "[.]". Messages are end-to-end encrypted, so
-- the same rule is applied to them on both devices, in src/lib/links.ts. Keep the two in step.
create or replace function app_private.contains_link(p_text text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select t.clean ~ (
      'https?\s*:|hxxps?\s*:|\mwww\s*\.'
      || '|[a-z0-9-]\.(com|net|org|info|biz|xyz|io|ly|tv|cc|ws|tk|cf|gq|pw|ru|cn)\M'
      || '|[a-z0-9-]\.(co|com|net|org)\.[a-z]{2}\M'
      -- These endings are also everyday words ("that was great.fun times"), so on their own
      -- they count only after a name with a digit or a hyphen.
      || '|[a-z0-9-]*[0-9-][a-z0-9-]*\.(online|site|website|shop|store|link|click|live|app|dev|ml|ga|top|vip|icu|club|space|fun|pro|gg|gl|page|zip|mov)\M'
      || '|[a-z0-9-]\.[a-z]{2,10}/[a-z0-9]'
      || '|[a-z0-9._-]@[a-z0-9-]+\.[a-z]{2}'
      || '|\m(\d{1,3}\.){3}\d{1,3}\M'
    )
  from (
    select regexp_replace(
      regexp_replace(
        lower(normalize(coalesce(p_text, ''), NFKC)),
        '[\u00ad\u200b-\u200f\u2060\ufeff]', '', 'g'
      ),
      '\s*(\[\s*(\.|dot)\s*\]|\(\s*(\.|dot)\s*\)|\{\s*(\.|dot)\s*\}|\sdot\s|\u3002|\uff61)\s*', '.', 'g'
    ) as clean
  ) t;
$$;

-- Names that pretend to be the people who run the service.
create or replace function app_private.is_reserved_name(p_text text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select regexp_replace(lower(normalize(coalesce(p_text, ''), NFKC)), '[^a-z]', '', 'g')
    ~ 'amazechat|amazesupport|administrator|^admin|admin$|moderator|official|customersupport|^support|helpdesk';
$$;

create or replace function app_private.normalize_interests(p_interests text[])
returns text[]
language sql
immutable
set search_path = ''
as $$
  select coalesce(array_agg(t.tag order by t.first_pos), '{}'::text[])
  from (
    select s.tag, min(s.pos) as first_pos
    from (
      select
        btrim(left(btrim(lower(regexp_replace(u.raw, '\s+', ' ', 'g'))), 32)) as tag,
        u.pos
      from unnest(coalesce(p_interests, '{}'::text[])) with ordinality as u(raw, pos)
    ) s
    where s.tag <> '' and not app_private.contains_link(s.tag)
    group by s.tag
    order by min(s.pos)
    limit 20
  ) t;
$$;

-- -----------------------------------------------------------------------------
-- 1. Tables
-- -----------------------------------------------------------------------------

-- 1.1 Anonymous users. The id IS the Supabase auth user id.
create table if not exists public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  identity_pubkey_jwk jsonb not null check (app_private.is_p256_public_jwk(identity_pubkey_jwk)),
  alias text not null check (char_length(btrim(alias)) between 1 and 32),
  avatar_seed text not null check (char_length(avatar_seed) between 1 and 64),
  gender text not null check (gender in ('male', 'female', 'nonbinary', 'unspecified')),
  seeking_gender text not null check (seeking_gender in ('any', 'male', 'female', 'nonbinary')),
  region text not null default 'GLOBAL' check (char_length(region) between 1 and 32),
  interests text[] not null default '{}',
  karma_score int not null default 100,
  terms_accepted_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

-- Everyone also has a unique username. It is made by the server and changed only through
-- change_name(). It identifies people to those who already share a chat with them; nobody
-- can search for it.
alter table public.users add column if not exists username text;
-- Who may see the interests. It works both ways: people see the interests of those who may
-- see theirs. Only friends unless someone chooses differently. See get_profile() in 12.6.
alter table public.users add column if not exists interests_visible_to text not null default 'friends';
alter table public.users drop constraint if exists users_interests_visible_to_known;
alter table public.users add constraint users_interests_visible_to_known
  check (interests_visible_to in ('everyone', 'friends', 'nobody'));
-- Accepting the terms has to be stated. It is never assumed.
alter table public.users alter column terms_accepted_at drop default;

-- What the server knows about a user's good or bad standing. No client can read or write it.
create table if not exists app_private.standing (
  user_id uuid primary key references public.users(id) on delete cascade,
  human_verified_at timestamptz,
  check_nonce text,
  check_answer int[],
  check_started_at timestamptz,
  check_failures timestamptz[] not null default '{}',
  link_attempts timestamptz[] not null default '{}',
  name_changes timestamptz[] not null default '{}',
  ban_count int not null default 0,
  banned_at timestamptz,
  banned_until timestamptz,
  ban_reason text
);
alter table app_private.standing enable row level security;
revoke all on app_private.standing from public, anon, authenticated;

-- "Do not match us again": private, one-sided and not a block.
create table if not exists app_private.avoided_people (
  user_id uuid not null references public.users(id) on delete cascade,
  other_id uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, other_id)
);
create index if not exists idx_avoided_other on app_private.avoided_people (other_id);
alter table app_private.avoided_people enable row level security;
revoke all on app_private.avoided_people from public, anon, authenticated;

-- Premium: choosing which gender to meet. Everyone else meets anyone. It is earned, see section 13.
create table if not exists app_private.premium (
  user_id uuid primary key references public.users(id) on delete cascade,
  invite_code text not null unique default substr(replace(gen_random_uuid()::text, '-', ''), 1, 10),
  premium_until timestamptz
);
alter table app_private.premium enable row level security;
revoke all on app_private.premium from public, anon, authenticated;

-- Who came through whose link. One person can be invited once.
create table if not exists app_private.invites (
  invited_id uuid primary key references public.users(id) on delete cascade,
  inviter_id uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  counted_at timestamptz,
  rewarded_at timestamptz,
  check (invited_id <> inviter_id)
);
-- Earlier versions counted one man and one woman. Now any two people count.
alter table app_private.invites drop column if exists counted_gender;
create index if not exists idx_invites_inviter on app_private.invites (inviter_id);
alter table app_private.invites enable row level security;
revoke all on app_private.invites from public, anon, authenticated;

create or replace function app_private.is_premium(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from app_private.premium p where p.user_id = p_user and p.premium_until > now()
  );
$$;
revoke all on function app_private.is_premium(uuid) from public, anon, authenticated;

create or replace function app_private.is_banned(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from app_private.standing s
    where s.user_id = p_user and s.banned_until > now()
  );
$$;

-- For the policies: answers only for the caller, so nobody can test other people.
create or replace function app_private.caller_is_banned()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select app_private.is_banned((select auth.uid()));
$$;
revoke all on function app_private.is_banned(uuid) from public, anon, authenticated;
revoke all on function app_private.caller_is_banned() from public, anon;
grant execute on function app_private.caller_is_banned() to authenticated;

-- quiet_river_482: from the name, plus digits until it is free.
create or replace function app_private.free_username(p_alias text)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_base text := trim(both '_' from left(regexp_replace(lower(normalize(p_alias, NFKC)), '[^a-z0-9]+', '_', 'g'), 13));
  v_name text;
begin
  if v_base !~ '^[a-z]' or app_private.is_reserved_name(v_base) then
    v_base := 'friend';
  end if;
  for v_try in 1..50 loop
    v_name := v_base || '_' || (100 + floor(random() * case when v_try < 10 then 900 else 999900 end)::int);
    -- Held until this sign-up is saved, so two people joining at once cannot draw the same one.
    continue when not pg_try_advisory_xact_lock(hashtextextended(v_name, 7));
    if not exists (select 1 from public.users u where u.username = v_name) then
      return v_name;
    end if;
  end loop;
  -- Practically never reached. Joining must not fail because of a name.
  return 'friend_' || left(replace(gen_random_uuid()::text, '-', ''), 12);
end;
$$;
revoke all on function app_private.free_username(text) from public, anon, authenticated;

-- 1.2 Live matchmaking queue. Rows are created only by find_or_enqueue_match().
create table if not exists public.match_queue (
  user_id uuid primary key references public.users(id) on delete cascade,
  gender text not null check (gender in ('male', 'female', 'nonbinary', 'unspecified')),
  seeking_gender text not null check (seeking_gender in ('any', 'male', 'female', 'nonbinary')),
  region text not null default 'GLOBAL' check (char_length(region) between 1 and 32),
  interests text[] not null default '{}',
  ecdh_pubkey_jwk jsonb not null check (app_private.is_p256_public_jwk(ecdh_pubkey_jwk)),
  ecdh_signature text not null check (char_length(ecdh_signature) = 88),
  karma_score int not null default 100,
  joined_at timestamptz not null default now()
);

-- 1.3 1-on-1 chats. status = 'active' has no expiry of any kind: only an explicit
--     skip or block by a participant ends a chat.
create table if not exists public.chats (
  id uuid primary key default gen_random_uuid(),
  user_a uuid not null references public.users(id) on delete cascade,
  user_b uuid not null references public.users(id) on delete cascade,
  user_a_ecdh_pub jsonb not null check (app_private.is_p256_public_jwk(user_a_ecdh_pub)),
  user_b_ecdh_pub jsonb not null check (app_private.is_p256_public_jwk(user_b_ecdh_pub)),
  user_a_sig text not null check (char_length(user_a_sig) = 88),
  user_b_sig text not null check (char_length(user_b_sig) = 88),
  chat_type text not null default 'random' check (chat_type in ('random', 'friend_dm')),
  status text not null default 'active' check (status in ('active', 'ended')),
  shared_interests text[] not null default '{}',
  ended_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  last_message_at timestamptz not null default now(),
  ended_at timestamptz,
  check (user_a <> user_b)
);

-- 1.4 End-to-end encrypted messages. The server only ever sees iv + ciphertext.
--     reactions maps an emoji to the users who chose it: {"🔥": ["<user uuid>", ...]}.
--     Only toggle_message_reaction() writes it.
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  chat_id uuid not null references public.chats(id) on delete cascade,
  sender_id uuid not null references public.users(id) on delete cascade,
  seq_num bigint not null check (seq_num > 0),
  iv text not null,
  ciphertext text not null,
  reactions jsonb not null default '{}'::jsonb check (jsonb_typeof(reactions) = 'object'),
  is_edited boolean not null default false,
  is_deleted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- base64 sizes: a 12-byte IV is 16 chars; a 16-byte GCM tag alone is 24 chars.
  check (
    (is_deleted and iv = '' and ciphertext = '')
    or (not is_deleted and char_length(iv) = 16 and char_length(ciphertext) between 24 and 32768)
  )
);

-- 1.5 Friend requests, accepted friends and blocks. Clients only read this table; every
--     change goes through the RPCs in section 10.
--       pending   requester asked, addressee has not answered
--       accepted  friends; dm_chat_id is their permanent chat
--       declined  addressee said no, so the requester cannot ask again
--       canceled  request withdrawn or friend removed; either side may ask again
--       blocked   requester blocked addressee; final
create table if not exists public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.users(id) on delete cascade,
  addressee_id uuid not null references public.users(id) on delete cascade,
  origin_chat_id uuid references public.chats(id) on delete set null,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'blocked')),
  dm_chat_id uuid references public.chats(id) on delete set null,
  streak_count int not null default 1 check (streak_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (requester_id, addressee_id),
  check (requester_id <> addressee_id)
);

-- The UTC day of the last message that counted towards streak_count.
alter table public.friendships add column if not exists last_streak_day date;
alter table public.friendships drop constraint if exists friendships_status_check;
alter table public.friendships add constraint friendships_status_check
  check (status in ('pending', 'accepted', 'declined', 'canceled', 'blocked'));

-- 1.6 Safety and abuse reports.
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.users(id) on delete cascade,
  reported_id uuid not null references public.users(id) on delete cascade,
  chat_id uuid references public.chats(id) on delete set null,
  reason text not null check (char_length(btrim(reason)) between 1 and 1000),
  created_at timestamptz not null default now(),
  check (reporter_id <> reported_id)
);

-- 1.7 One "good talker" vote per person per chat. Written only by give_chat_karma().
create table if not exists public.chat_karma_votes (
  chat_id uuid not null references public.chats(id) on delete cascade,
  voter_id uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (chat_id, voter_id)
);

-- -----------------------------------------------------------------------------
-- 2. Indexes
-- -----------------------------------------------------------------------------
create index if not exists idx_messages_chat_seq on public.messages (chat_id, seq_num, created_at);
-- A sender can use each sequence number once per chat (server-side replay defence).
create unique index if not exists uq_messages_sender_seq on public.messages (chat_id, sender_id, seq_num);
create index if not exists idx_messages_sender on public.messages (sender_id);
-- Clients catch up on edits, deletions and reactions by asking for rows changed since X.
create index if not exists idx_messages_chat_updated on public.messages (chat_id, updated_at);

create index if not exists idx_chats_active_a on public.chats (user_a, chat_type) where status = 'active';
create index if not exists idx_chats_active_b on public.chats (user_b, chat_type) where status = 'active';
create index if not exists idx_chats_recent_a on public.chats (user_a, last_message_at desc);
create index if not exists idx_chats_recent_b on public.chats (user_b, last_message_at desc);

create index if not exists idx_friendships_lookup on public.friendships (requester_id, addressee_id, status);
create index if not exists idx_friendships_addressee on public.friendships (addressee_id, status);
-- One row per pair regardless of direction, so a block cannot be sidestepped by
-- sending a fresh request the other way round.
create unique index if not exists uq_friendships_pair
  on public.friendships (least(requester_id, addressee_id), greatest(requester_id, addressee_id));

create index if not exists idx_friendships_dm_chat on public.friendships (dm_chat_id) where status = 'accepted';
create index if not exists idx_chat_karma_votes_voter on public.chat_karma_votes (voter_id);

create index if not exists idx_match_queue_joined on public.match_queue (joined_at);
create index if not exists idx_match_queue_interests on public.match_queue using gin (interests);
create index if not exists idx_reports_reporter on public.reports (reporter_id);
create index if not exists idx_reports_reported on public.reports (reported_id, created_at desc);

-- -----------------------------------------------------------------------------
-- 3. Triggers
--    Guards skip their checks when auth.uid() is null, which only happens for the
--    SQL Editor and the service role. anon has no grants on these tables.
-- -----------------------------------------------------------------------------

-- 3.1 users: normalise interests; any write by the owner is a server-clock heartbeat.
create or replace function app_private.users_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.interests := app_private.normalize_interests(new.interests);
  if new.id = (select auth.uid()) then
    new.last_seen_at := now();
  end if;

  if tg_op = 'INSERT' then
    -- Only a new row needs a username. A repeated insert passes here too, before it is refused.
    select u.username into new.username from public.users u where u.id = new.id;
    if found then
      return new;
    end if;
    new.alias := btrim(new.alias);
    if app_private.contains_link(new.alias) or app_private.is_reserved_name(new.alias) then
      raise exception 'Please choose a different name' using errcode = '55000';
    end if;
    new.username := app_private.free_username(new.alias);
  elsif current_setting('app_private.renaming', true) is distinct from new.id::text then
    -- Names change only through change_name(), which counts the changes.
    new.alias := old.alias;
    new.username := coalesce(old.username, new.username);
  end if;
  return new;
end;
$$;

drop trigger if exists trg_users_before_write on public.users;
create trigger trg_users_before_write
  before insert or update on public.users
  for each row execute function app_private.users_before_write();

-- People from before usernames existed get one now.
update public.users u set username = app_private.free_username(u.alias) where u.username is null;
alter table public.users alter column username set not null;
alter table public.users drop constraint if exists users_username_format;
alter table public.users add constraint users_username_format check (username ~ '^[a-z][a-z0-9_]{2,19}$');
create unique index if not exists uq_users_username on public.users (username);

-- 3.2 match_queue: live preference edits get the same normalisation as the RPC.
create or replace function app_private.match_queue_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Whatever the app sends: without Premium, people meet anyone.
  if new.seeking_gender <> 'any' and not app_private.is_premium(new.user_id) then
    new.seeking_gender := 'any';
  end if;
  new.interests := app_private.normalize_interests(new.interests);
  return new;
end;
$$;

drop trigger if exists trg_match_queue_before_write on public.match_queue;
create trigger trg_match_queue_before_write
  before insert or update on public.match_queue
  for each row execute function app_private.match_queue_before_write();

-- 3.3 chats: legal lifecycle changes only.
create or replace function app_private.chats_guard_update()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    return new;
  end if;

  if old.status = 'active' and new.status = 'ended' then
    -- Clients can end a chat only as themselves. A ban ends it for the banned person.
    if current_user in ('authenticated', 'anon') or new.ended_by is null then
      new.ended_by := v_uid;
    end if;
    new.ended_at := now();
  elsif old.status = 'ended' and new.status = 'active' then
    if new.chat_type <> 'friend_dm' then
      raise exception 'An ended random chat cannot be reopened' using errcode = '42501';
    end if;
    new.ended_by := null;
    new.ended_at := null;
  else
    new.ended_by := old.ended_by;
    new.ended_at := old.ended_at;
  end if;

  if new.chat_type = 'random' and old.chat_type = 'friend_dm' then
    raise exception 'A friend DM cannot be turned back into a random chat' using errcode = '42501';
  end if;

  -- Becoming, or reopening, a friend DM requires an accepted friendship.
  if new.chat_type = 'friend_dm'
     and (old.chat_type = 'random' or (old.status = 'ended' and new.status = 'active'))
     and not exists (
       select 1 from public.friendships f
       where f.status = 'accepted'
         and ((f.requester_id = new.user_a and f.addressee_id = new.user_b)
           or (f.requester_id = new.user_b and f.addressee_id = new.user_a))
     )
  then
    raise exception 'A friend DM requires an accepted friendship' using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_chats_guard_update on public.chats;
create trigger trg_chats_guard_update
  before update on public.chats
  for each row execute function app_private.chats_guard_update();

-- 3.4 messages: only the sender edits or deletes. RLS and the column grants already say
--     so; this also covers writes made inside SECURITY DEFINER functions.
create or replace function app_private.messages_guard_update()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  -- Deletion is final; repeating it is a harmless no-op.
  if v_uid is not null and old.is_deleted then
    return old;
  end if;

  -- Server clock, and strictly increasing per message, so that clients can tell which of
  -- two versions is newer. now() is the transaction start and could run backwards here.
  new.updated_at := greatest(clock_timestamp(), old.updated_at + interval '1 microsecond');
  if v_uid is null then
    return new;
  end if;

  if v_uid <> old.sender_id
     and (new.iv, new.ciphertext, new.is_edited, new.is_deleted)
         is distinct from (old.iv, old.ciphertext, old.is_edited, old.is_deleted)
  then
    raise exception 'Only the sender can edit or delete a message' using errcode = '42501';
  end if;

  if new.is_deleted then
    new.iv := '';
    new.ciphertext := '';
    new.reactions := '{}'::jsonb;
  elsif new.ciphertext is distinct from old.ciphertext then
    if new.iv = old.iv then
      raise exception 'An edited message must use a fresh IV' using errcode = '22023';
    end if;
    new.is_edited := true;
  else
    new.iv := old.iv;
    new.is_edited := old.is_edited;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_messages_guard_update on public.messages;
create trigger trg_messages_guard_update
  before update on public.messages
  for each row execute function app_private.messages_guard_update();

-- 3.5 messages: bump chats.last_message_at (clients have no grant on that column).
create or replace function app_private.messages_touch_chat()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.chats set last_message_at = new.created_at where id = new.chat_id;
  return null;
end;
$$;

drop trigger if exists trg_messages_touch_chat on public.messages;
create trigger trg_messages_touch_chat
  after insert on public.messages
  for each row execute function app_private.messages_touch_chat();

-- 3.6 friendships: legal status transitions only. Clients have no write grant, so this is a
--     second lock behind the RPCs. 'blocked' is final.
create or replace function app_private.friendships_guard_update()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  new.updated_at := now();
  if v_uid is null then
    return new;
  end if;

  if old.status = 'blocked' then
    raise exception 'A block cannot be changed' using errcode = '42501';
  end if;

  if new.status is distinct from old.status and not (
    (new.status = 'blocked' and new.requester_id = v_uid)
    or (new.status = 'accepted' and old.status = 'pending' and old.addressee_id = v_uid)
    or (new.status = 'declined' and old.status = 'pending' and old.addressee_id = v_uid)
    or (new.status = 'canceled' and old.status = 'pending' and old.requester_id = v_uid)
    or (new.status = 'canceled' and old.status = 'accepted')
    or (new.status = 'pending' and old.status = 'canceled' and new.requester_id = v_uid)
    -- Someone who declined may change their mind and ask. The one who was declined may not.
    or (new.status = 'pending' and old.status = 'declined' and new.requester_id = v_uid
        and old.addressee_id = v_uid)
  ) then
    raise exception 'Illegal friendship change: % to %', old.status, new.status using errcode = '42501';
  end if;

  -- The two people stay the same. They can only swap roles, when a closed row is reused.
  if (new.requester_id, new.addressee_id) is distinct from (old.requester_id, old.addressee_id)
     and not (new.requester_id = old.addressee_id and new.addressee_id = old.requester_id
              and new.status in ('pending', 'blocked'))
  then
    raise exception 'The people in a friendship cannot be changed' using errcode = '42501';
  end if;

  if new.dm_chat_id is distinct from old.dm_chat_id
     and new.dm_chat_id is not null
     and not exists (
       select 1 from public.chats c
       where c.id = new.dm_chat_id
         and ((c.user_a = new.requester_id and c.user_b = new.addressee_id)
           or (c.user_a = new.addressee_id and c.user_b = new.requester_id))
     )
  then
    raise exception 'dm_chat_id must be a chat between these two users' using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_friendships_guard_update on public.friendships;
create trigger trg_friendships_guard_update
  before update on public.friendships
  for each row execute function app_private.friendships_guard_update();

-- 3.7 messages: daily streak between friends. The first message of a UTC day adds one when
--     the last counted day was yesterday, and starts again at 1 after a missed day.
create or replace function app_private.messages_touch_streak()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'utc')::date;
begin
  update public.friendships f
  set streak_count = case when f.last_streak_day = v_today - 1 then f.streak_count + 1 else 1 end,
      last_streak_day = v_today
  where f.dm_chat_id = new.chat_id
    and f.status = 'accepted'
    and f.last_streak_day is distinct from v_today;
  return null;
end;
$$;

drop trigger if exists trg_messages_touch_streak on public.messages;
create trigger trg_messages_touch_streak
  after insert on public.messages
  for each row execute function app_private.messages_touch_streak();

-- -----------------------------------------------------------------------------
-- 4. Grants (explicit, so nothing depends on project-level default privileges)
-- -----------------------------------------------------------------------------
revoke all on public.users, public.match_queue, public.chats,
              public.messages, public.friendships, public.reports, public.chat_karma_votes
  from public, anon, authenticated;

grant all on public.users, public.match_queue, public.chats,
             public.messages, public.friendships, public.reports, public.chat_karma_votes
  to service_role;

-- users: karma_score, username and created_at are never client-writable. Only the columns that
-- a chat partner may see are readable. Interests come from get_profile(), which asks for their
-- consent, and who someone is looking for, their region and their settings are never shown.
grant select (id, identity_pubkey_jwk, alias, username, avatar_seed, gender, karma_score, last_seen_at, created_at)
  on public.users to authenticated;
grant insert (id, identity_pubkey_jwk, alias, avatar_seed, gender, seeking_gender, region, interests, interests_visible_to, terms_accepted_at, last_seen_at)
  on public.users to authenticated;
grant update (identity_pubkey_jwk, alias, avatar_seed, gender, seeking_gender, region, interests, interests_visible_to, terms_accepted_at, last_seen_at)
  on public.users to authenticated;

-- match_queue: joining goes through the RPC; live edits cannot touch joined_at or karma.
grant select, delete on public.match_queue to authenticated;
grant update (gender, seeking_gender, region, interests) on public.match_queue to authenticated;

-- chats: participants, public keys and signatures are immutable for clients. The change from
-- random chat to friend DM happens only in accept_friend_request().
grant select on public.chats to authenticated;
grant update (status, ended_by, ended_at) on public.chats to authenticated;

grant select on public.messages to authenticated;
grant insert (id, chat_id, sender_id, seq_num, iv, ciphertext) on public.messages to authenticated;
-- No grant on reactions: they change only through toggle_message_reaction(). updated_at may
-- be sent, but the guard trigger always replaces it with the server's clock.
grant update (iv, ciphertext, is_edited, is_deleted, updated_at) on public.messages to authenticated;

-- friendships and karma votes: read only. Direct writes would allow forged streaks, or an
-- accepted request without its chat.
grant select on public.friendships to authenticated;
grant select on public.chat_karma_votes to authenticated;

grant select on public.reports to authenticated;
grant insert (reporter_id, reported_id, chat_id, reason) on public.reports to authenticated;

-- -----------------------------------------------------------------------------
-- 5. Row-level security
-- -----------------------------------------------------------------------------
alter table public.users enable row level security;
alter table public.match_queue enable row level security;
alter table public.chats enable row level security;
alter table public.messages enable row level security;
alter table public.friendships enable row level security;
alter table public.reports enable row level security;
alter table public.chat_karma_votes enable row level security;

-- users: yourself, plus people you share a chat or friendship row with.
drop policy if exists "users_select_self_or_peer" on public.users;
create policy "users_select_self_or_peer" on public.users
  for select to authenticated
  using (
    id = (select auth.uid())
    or exists (
      select 1 from public.chats c
      where (c.user_a = (select auth.uid()) and c.user_b = users.id)
         or (c.user_b = (select auth.uid()) and c.user_a = users.id)
    )
    or exists (
      select 1 from public.friendships f
      where (f.requester_id = (select auth.uid()) and f.addressee_id = users.id)
         or (f.addressee_id = (select auth.uid()) and f.requester_id = users.id)
    )
  );

drop policy if exists "users_insert_self" on public.users;
create policy "users_insert_self" on public.users
  for insert to authenticated
  with check (id = (select auth.uid()));

drop policy if exists "users_update_self" on public.users;
create policy "users_update_self" on public.users
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- match_queue: own row only. Nobody can browse who is waiting.
drop policy if exists "queue_select_self" on public.match_queue;
create policy "queue_select_self" on public.match_queue
  for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "queue_update_self" on public.match_queue;
create policy "queue_update_self" on public.match_queue
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "queue_delete_self" on public.match_queue;
create policy "queue_delete_self" on public.match_queue
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- chats: participants only. There is no insert policy: only the RPC creates chats.
drop policy if exists "chats_participant_select" on public.chats;
create policy "chats_participant_select" on public.chats
  for select to authenticated
  using (user_a = (select auth.uid()) or user_b = (select auth.uid()));

drop policy if exists "chats_participant_update" on public.chats;
create policy "chats_participant_update" on public.chats
  for update to authenticated
  using (user_a = (select auth.uid()) or user_b = (select auth.uid()))
  with check (user_a = (select auth.uid()) or user_b = (select auth.uid()));

-- messages: participants read; participants send as themselves into active chats.
drop policy if exists "messages_participant_select" on public.messages;
create policy "messages_participant_select" on public.messages
  for select to authenticated
  using (exists (
    select 1 from public.chats c
    where c.id = messages.chat_id
      and (c.user_a = (select auth.uid()) or c.user_b = (select auth.uid()))
  ));

drop policy if exists "messages_participant_insert" on public.messages;
create policy "messages_participant_insert" on public.messages
  for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and not (select app_private.caller_is_banned())
    and exists (
      select 1 from public.chats c
      where c.id = messages.chat_id
        and c.status = 'active'
        and (c.user_a = (select auth.uid()) or c.user_b = (select auth.uid()))
    )
  );

-- Edits and deletions: only your own messages, and only while the chat is active. Column
-- grants keep id, chat_id, sender_id, seq_num and created_at immutable.
drop policy if exists "messages_participant_update" on public.messages;
drop policy if exists "messages_sender_update" on public.messages;
create policy "messages_sender_update" on public.messages
  for update to authenticated
  using (
    sender_id = (select auth.uid())
    and exists (
      select 1 from public.chats c
      where c.id = messages.chat_id
        and c.status = 'active'
        and (c.user_a = (select auth.uid()) or c.user_b = (select auth.uid()))
    )
  )
  with check (
    sender_id = (select auth.uid())
    and not (select app_private.caller_is_banned())
    and exists (
      select 1 from public.chats c
      where c.id = messages.chat_id
        and c.status = 'active'
        and (c.user_a = (select auth.uid()) or c.user_b = (select auth.uid()))
    )
  );

-- friendships: participants only. Someone who has been blocked is not told: for them the
-- row simply disappears. The write policies of earlier versions are gone, because every
-- change now goes through the RPCs in section 10.
drop policy if exists "friendships_participant_select" on public.friendships;
create policy "friendships_participant_select" on public.friendships
  for select to authenticated
  using (
    requester_id = (select auth.uid())
    or (addressee_id = (select auth.uid()) and status <> 'blocked')
  );

drop policy if exists "friendships_requester_insert" on public.friendships;
drop policy if exists "friendships_participant_update" on public.friendships;
drop policy if exists "friendships_participant_delete" on public.friendships;

-- chat_karma_votes: only your own. Nobody learns who voted for them.
drop policy if exists "karma_votes_select_self" on public.chat_karma_votes;
create policy "karma_votes_select_self" on public.chat_karma_votes
  for select to authenticated
  using (voter_id = (select auth.uid()));

-- reports: file one about someone you chatted with; read back only your own.
drop policy if exists "reports_select_self" on public.reports;
create policy "reports_select_self" on public.reports
  for select to authenticated
  using (reporter_id = (select auth.uid()));

drop policy if exists "reports_insert_self" on public.reports;
create policy "reports_insert_self" on public.reports
  for insert to authenticated
  with check (
    reporter_id = (select auth.uid())
    and char_length(reason) <= 600
    and exists (
      select 1 from public.chats c
      where (reports.chat_id is null or c.id = reports.chat_id)
        and ((c.user_a = reports.reporter_id and c.user_b = reports.reported_id)
          or (c.user_a = reports.reported_id and c.user_b = reports.reporter_id))
    )
  );

-- -----------------------------------------------------------------------------
-- 6. Realtime publication
-- -----------------------------------------------------------------------------
-- Without this, an UPDATE that leaves a long ciphertext untouched (a reaction, for
-- example) is streamed without that column.
alter table public.messages replica identity full;
alter table public.friendships replica identity full;

do $$
declare
  v_table text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;

  foreach v_table in array array['chats', 'messages', 'friendships'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = v_table
    ) then
      execute format('alter publication supabase_realtime add table public.%I', v_table);
    end if;
  end loop;
end
$$;

-- -----------------------------------------------------------------------------
-- 7. Matchmaking RPC
--
-- The caller is always auth.uid(); no user id parameter is accepted, so nobody can
-- queue or match on someone else's behalf.
--
-- Returns one row:
--   queued   -> is_queued = true, every other value null or false
--   matched  -> chat id plus the partner's identity key, ECDH key and signature
--   resumed  -> same as matched, with is_resumed = true (the caller already had an
--               active random chat, which is never dropped, however old it is)
--
-- Concurrency:
--   * An advisory lock serialises calls by the same user (double click, two tabs).
--   * The caller's queue row is deleted BEFORE looking for an active chat. If another
--     session is matching the caller right now, the delete waits for it to commit and
--     the next statement then sees that new chat, so no one gets two random chats.
--   * Partners are picked with FOR UPDATE SKIP LOCKED, so two callers never claim the
--     same stranger and never wait on each other.
--   * Two users who call at the same instant can both end up queued. The client's
--     repeat call (the 8-second fallback) pairs them.
--
-- Liveness: a closed tab cannot remove its own queue row, so only users seen in the
-- last 3 minutes are matchable. Each call here counts as being seen, and so does any
-- update the user makes to their own public.users row.
-- -----------------------------------------------------------------------------
drop function if exists public.find_or_enqueue_match(text, text, text, text[], jsonb, text, boolean);

create function public.find_or_enqueue_match(
  p_gender text,
  p_seeking text,
  p_region text,
  p_interests text[],
  p_ecdh_pub jsonb,
  p_ecdh_sig text,
  p_allow_global_fallback boolean default false
)
returns table (
  matched_chat_id uuid,
  is_queued boolean,
  is_resumed boolean,
  partner_id uuid,
  partner_alias text,
  partner_avatar_seed text,
  partner_identity_pubkey_jwk jsonb,
  partner_ecdh_pubkey_jwk jsonb,
  partner_ecdh_signature text,
  matched_interests text[]
)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_region text := coalesce(nullif(btrim(p_region), ''), 'GLOBAL');
  v_interests text[] := app_private.normalize_interests(p_interests);
  v_karma int;
  v_joined_at timestamptz;
  v_chat_id uuid;
  v_resumed boolean := false;
  v_partner public.match_queue%rowtype;
  v_shared text[];
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  if p_gender is null or p_gender not in ('male', 'female', 'nonbinary', 'unspecified') then
    raise exception 'Invalid gender' using errcode = '22023';
  end if;
  if p_seeking is null or p_seeking not in ('any', 'male', 'female', 'nonbinary') then
    raise exception 'Invalid seeking gender' using errcode = '22023';
  end if;
  if not app_private.is_p256_public_jwk(p_ecdh_pub)
     or p_ecdh_sig is null or char_length(p_ecdh_sig) <> 88 then
    raise exception 'A signed P-256 ECDH public key is required' using errcode = '22023';
  end if;

  if app_private.is_banned(v_uid) then
    raise exception 'Your account is banned' using errcode = 'AC002';
  end if;

  if p_seeking <> 'any' and not app_private.is_premium(v_uid) then
    p_seeking := 'any';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_uid::text, 0));

  update public.users u set last_seen_at = now()
  where u.id = v_uid
  returning u.karma_score into v_karma;
  if not found then
    raise exception 'Create a profile before matching' using errcode = 'P0002';
  end if;

  -- Leave the queue, remembering the original position for a possible re-queue.
  delete from public.match_queue q
  where q.user_id = v_uid
  returning q.joined_at into v_joined_at;

  -- 1. Resume an existing active random chat.
  select c.id into v_chat_id
  from public.chats c
  where c.status = 'active'
    and c.chat_type = 'random'
    and (c.user_a = v_uid or c.user_b = v_uid)
  order by c.created_at desc
  limit 1;

  if v_chat_id is not null then
    v_resumed := true;
  elsif not exists (
    select 1 from app_private.standing s where s.user_id = v_uid and s.human_verified_at is not null
  ) then
    raise exception 'A quick human check comes before the first chat' using errcode = 'AC001';
  else
    -- 2. Claim the best compatible stranger.
    select q.* into v_partner
    from public.match_queue q
    join public.users u on u.id = q.user_id
    where q.user_id <> v_uid
      and u.last_seen_at > now() - interval '3 minutes'
      and (p_seeking = 'any' or q.gender = p_seeking)
      and (q.seeking_gender = 'any' or q.seeking_gender = p_gender)
      -- Widening a search relaxes interests only, never gender. Someone who has just joined
      -- first gets a few seconds of their own to find a person with the same interests.
      and (
        (coalesce(p_allow_global_fallback, false) and q.joined_at <= now() - interval '6 seconds')
        or cardinality(v_interests) = 0
        or cardinality(q.interests) = 0
        or q.interests && v_interests
      )
      and not exists (
        select 1 from public.friendships f
        where f.status = 'blocked'
          and ((f.requester_id = v_uid and f.addressee_id = q.user_id)
            or (f.requester_id = q.user_id and f.addressee_id = v_uid))
      )
      and not exists (
        select 1 from app_private.avoided_people a
        where (a.user_id = v_uid and a.other_id = q.user_id)
           or (a.user_id = q.user_id and a.other_id = v_uid)
      )
      and not app_private.is_banned(q.user_id)
    order by
      cardinality(array(select unnest(q.interests) intersect select unnest(v_interests))) desc,
      -- Someone who may choose can meet fewer people, so they go first where they fit.
      (q.seeking_gender <> 'any') desc,
      (q.region = v_region) desc,
      q.karma_score desc,
      q.joined_at asc
    limit 1
    for update of q skip locked;

    if v_partner.user_id is not null then
      delete from public.match_queue q where q.user_id = v_partner.user_id;

      v_shared := array(
        select unnest(v_partner.interests) intersect select unnest(v_interests) order by 1
      );
      -- "You both like" names what they have in common, unless one of them shows it to nobody.
      if exists (
        select 1 from public.users u
        where u.id in (v_uid, v_partner.user_id) and u.interests_visible_to = 'nobody'
      ) then
        v_shared := '{}';
      end if;

      insert into public.chats (
        user_a, user_b,
        user_a_ecdh_pub, user_b_ecdh_pub,
        user_a_sig, user_b_sig,
        chat_type, status, shared_interests
      )
      values (
        v_uid, v_partner.user_id,
        p_ecdh_pub, v_partner.ecdh_pubkey_jwk,
        p_ecdh_sig, v_partner.ecdh_signature,
        'random', 'active', v_shared
      )
      returning id into v_chat_id;
    end if;
  end if;

  -- 3. Matched or resumed: hand over the partner's signed key material at once.
  if v_chat_id is not null then
    return query
      select
        c.id, false, v_resumed,
        p.id, p.alias, p.avatar_seed, p.identity_pubkey_jwk,
        case when c.user_a = v_uid then c.user_b_ecdh_pub else c.user_a_ecdh_pub end,
        case when c.user_a = v_uid then c.user_b_sig else c.user_a_sig end,
        c.shared_interests
      from public.chats c
      join public.users p
        on p.id = case when c.user_a = v_uid then c.user_b else c.user_a end
      where c.id = v_chat_id;
    return;
  end if;

  -- 4. Nobody compatible: wait in the queue, keeping the original position.
  insert into public.match_queue (
    user_id, gender, seeking_gender, region, interests,
    ecdh_pubkey_jwk, ecdh_signature, karma_score, joined_at
  )
  values (
    v_uid, p_gender, p_seeking, v_region, v_interests,
    p_ecdh_pub, p_ecdh_sig, v_karma, coalesce(v_joined_at, now())
  );

  return query
    select null::uuid, true, false, null::uuid, null::text, null::text,
           null::jsonb, null::jsonb, null::text, '{}'::text[];
end;
$$;

revoke all on function public.find_or_enqueue_match(text, text, text, text[], jsonb, text, boolean) from public, anon;
grant execute on function public.find_or_enqueue_match(text, text, text, text[], jsonb, text, boolean) to authenticated;

-- -----------------------------------------------------------------------------
-- 8. Trending interests: aggregate counts only, never who holds a tag.
-- -----------------------------------------------------------------------------
create or replace function public.get_trending_interests()
returns table (interest text, active_count bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select t.tag, count(*)
  from public.match_queue q
  join public.users u on u.id = q.user_id
  cross join lateral unnest(q.interests) as t(tag)
  where u.last_seen_at > now() - interval '3 minutes'
  group by t.tag
  order by count(*) desc, t.tag
  limit 20;
$$;

revoke all on function public.get_trending_interests() from public, anon;
grant execute on function public.get_trending_interests() to authenticated;

-- -----------------------------------------------------------------------------
-- 9. Reactions
--
-- Adds the caller to an emoji on a message, or removes them if they are already there.
-- It touches nothing but the reactions column, so a chat partner can react to a message
-- without any way to change its content. The row lock makes simultaneous taps safe.
-- -----------------------------------------------------------------------------
create or replace function public.toggle_message_reaction(p_message_id uuid, p_emoji text)
returns table (reactions jsonb, updated_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid uuid := (select auth.uid());
  v_message public.messages%rowtype;
  v_users jsonb;
  v_next jsonb;
begin
  if v_uid is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  if p_emoji is null or p_emoji not in ('❤️', '😂', '😮', '😢', '🔥', '👍') then
    raise exception 'That reaction is not available' using errcode = '22023';
  end if;

  select m.* into v_message
  from public.messages m
  join public.chats c on c.id = m.chat_id
  where m.id = p_message_id
    and c.status = 'active'
    and (c.user_a = v_uid or c.user_b = v_uid)
  for update of m;
  -- The same answer for "not yours" and "does not exist", so ids cannot be probed.
  if not found then
    raise exception 'You can only react to messages in your active chats' using errcode = '42501';
  end if;
  if v_message.is_deleted then
    raise exception 'This message was deleted' using errcode = '55000';
  end if;

  v_users := coalesce(v_message.reactions -> p_emoji, '[]'::jsonb);
  if v_users ? v_uid::text then
    v_users := v_users - v_uid::text;
  else
    v_users := v_users || to_jsonb(v_uid::text);
  end if;
  v_next := v_message.reactions - p_emoji;
  if jsonb_array_length(v_users) > 0 then
    v_next := v_next || jsonb_build_object(p_emoji, v_users);
  end if;

  return query
    update public.messages m
    set reactions = v_next
    where m.id = p_message_id
    returning m.reactions, m.updated_at;
end;
$$;

revoke all on function public.toggle_message_reaction(uuid, text) from public, anon;
grant execute on function public.toggle_message_reaction(uuid, text) to authenticated;

-- -----------------------------------------------------------------------------
-- 10. Friends
--
-- The caller is always auth.uid(). Refusals use one vague message, so that nobody can find
-- out whether an id exists or whether they have been blocked.
-- -----------------------------------------------------------------------------

-- Serialises every change between two people, so that two requests, or a request and a
-- block, sent at the same moment cannot both win.
create or replace function app_private.lock_pair(p_one uuid, p_two uuid)
returns void
language sql
volatile
set search_path = ''
as $$
  select pg_advisory_xact_lock(
    hashtextextended(least(p_one, p_two)::text || ':' || greatest(p_one, p_two)::text, 1)
  );
$$;

-- 10.1 Accept. The chat they met in becomes their permanent DM, even if it had ended. Both
--      devices already hold its verified keys, so the history stays readable and no new
--      key exchange is needed.
create or replace function public.accept_friend_request(p_friendship_id uuid)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_friendship public.friendships%rowtype;
begin
  if v_uid is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;

  select f.* into v_friendship
  from public.friendships f
  where f.id = p_friendship_id and f.addressee_id = v_uid and f.status <> 'blocked'
  for update;
  if not found then
    raise exception 'This request is not available' using errcode = '42501';
  end if;
  if v_friendship.status <> 'pending' then
    raise exception 'This request is no longer open' using errcode = '55000';
  end if;

  update public.friendships f
  set status = 'accepted',
      dm_chat_id = f.origin_chat_id,
      streak_count = 1,
      last_streak_day = null,
      updated_at = now()
  where f.id = p_friendship_id;

  update public.chats c
  set chat_type = 'friend_dm', status = 'active', ended_at = null, ended_by = null
  where c.id = v_friendship.origin_chat_id
    and ((c.user_a = v_friendship.requester_id and c.user_b = v_uid)
      or (c.user_b = v_friendship.requester_id and c.user_a = v_uid));
  if not found then
    raise exception 'The chat for this request no longer exists' using errcode = '55000';
  end if;

  return v_friendship.origin_chat_id;
end;
$$;

-- 10.2 Ask, from a chat you took part in, whether it is still running or ended long ago.
--      If the other person has already asked, this accepts their request.
create or replace function public.send_friend_request(p_chat_id uuid)
returns setof public.friendships
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_peer uuid;
  v_friendship public.friendships%rowtype;
begin
  if v_uid is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  if app_private.is_banned(v_uid) then
    raise exception 'Your account is banned' using errcode = '42501';
  end if;

  select case when c.user_a = v_uid then c.user_b else c.user_a end into v_peer
  from public.chats c
  where c.id = p_chat_id and (c.user_a = v_uid or c.user_b = v_uid);
  if v_peer is null then
    raise exception 'You can only add someone you have chatted with' using errcode = '42501';
  end if;

  perform app_private.lock_pair(v_uid, v_peer);

  select f.* into v_friendship
  from public.friendships f
  where (f.requester_id = v_uid and f.addressee_id = v_peer)
     or (f.requester_id = v_peer and f.addressee_id = v_uid)
  for update;

  if not found then
    insert into public.friendships (requester_id, addressee_id, origin_chat_id, status)
    values (v_uid, v_peer, p_chat_id, 'pending');
  elsif v_friendship.status = 'blocked'
     or (v_friendship.status = 'declined' and v_friendship.requester_id = v_uid) then
    raise exception 'This person is not accepting friend requests' using errcode = '42501';
  elsif v_friendship.status = 'pending' and v_friendship.addressee_id = v_uid then
    perform public.accept_friend_request(v_friendship.id);
  elsif v_friendship.status = 'pending' then
    -- Asked again from a newer chat: that is the one to keep.
    update public.friendships f set origin_chat_id = p_chat_id
    where f.id = v_friendship.id and f.origin_chat_id is distinct from p_chat_id;
  elsif v_friendship.status in ('declined', 'canceled') then
    update public.friendships f
    set requester_id = v_uid, addressee_id = v_peer, origin_chat_id = p_chat_id,
        status = 'pending', dm_chat_id = null
    where f.id = v_friendship.id;
  end if;

  return query
    select f.* from public.friendships f
    where (f.requester_id = v_uid and f.addressee_id = v_peer)
       or (f.requester_id = v_peer and f.addressee_id = v_uid);
end;
$$;

-- 10.3 Decline a request you received.
create or replace function public.decline_friend_request(p_friendship_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  update public.friendships f set status = 'declined'
  where f.id = p_friendship_id and f.addressee_id = (select auth.uid()) and f.status = 'pending';
  if not found then
    raise exception 'This request is no longer open' using errcode = '55000';
  end if;
end;
$$;

-- 10.4 Withdraw a request you sent.
create or replace function public.cancel_friend_request(p_friendship_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  update public.friendships f set status = 'canceled'
  where f.id = p_friendship_id and f.requester_id = (select auth.uid()) and f.status = 'pending';
  if not found then
    raise exception 'This request is no longer open' using errcode = '55000';
  end if;
end;
$$;

-- 10.5 Stop being friends. The DM ends for both, because only friends have one.
create or replace function public.remove_friend(p_friendship_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_dm uuid;
begin
  update public.friendships f set status = 'canceled'
  where f.id = p_friendship_id
    and (f.requester_id = v_uid or f.addressee_id = v_uid)
    and f.status = 'accepted'
  returning f.dm_chat_id into v_dm;
  if not found then
    raise exception 'You are not friends with this person' using errcode = '55000';
  end if;
  update public.chats c set status = 'ended', ended_by = v_uid, ended_at = now()
  where c.id = v_dm and c.status = 'active';
end;
$$;

-- 10.6 Block someone you have chatted with. find_or_enqueue_match() never pairs you again,
--      and every open chat between you ends, including a friend DM: a block that left one
--      open would not be a block.
create or replace function public.block_user_and_end_chat(
  p_target_user_id uuid,
  p_chat_id uuid default null
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_status text;
begin
  if v_uid is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  if p_target_user_id is null or p_target_user_id = v_uid or not exists (
    select 1 from public.chats c
    where (p_chat_id is null or c.id = p_chat_id)
      and ((c.user_a = v_uid and c.user_b = p_target_user_id)
        or (c.user_b = v_uid and c.user_a = p_target_user_id))
  ) then
    raise exception 'You can only block someone you have chatted with' using errcode = '42501';
  end if;

  perform app_private.lock_pair(v_uid, p_target_user_id);

  select f.status into v_status
  from public.friendships f
  where (f.requester_id = v_uid and f.addressee_id = p_target_user_id)
     or (f.requester_id = p_target_user_id and f.addressee_id = v_uid)
  for update;

  if not found then
    insert into public.friendships (requester_id, addressee_id, origin_chat_id, status)
    values (v_uid, p_target_user_id, p_chat_id, 'blocked');
  elsif v_status <> 'blocked' then
    update public.friendships f
    set requester_id = v_uid, addressee_id = p_target_user_id, status = 'blocked'
    where (f.requester_id = v_uid and f.addressee_id = p_target_user_id)
       or (f.requester_id = p_target_user_id and f.addressee_id = v_uid);
  end if;

  update public.chats c set status = 'ended', ended_by = v_uid, ended_at = now()
  where c.status = 'active'
    and ((c.user_a = v_uid and c.user_b = p_target_user_id)
      or (c.user_b = v_uid and c.user_a = p_target_user_id));
end;
$$;

-- -----------------------------------------------------------------------------
-- 11. Karma
--
-- One vote per person per chat, for the partner only, and only after a real conversation:
-- at least 4 messages or 60 seconds. Returns false if this vote was already given.
-- -----------------------------------------------------------------------------
create or replace function public.give_chat_karma(p_chat_id uuid)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_chat public.chats%rowtype;
begin
  select c.* into v_chat
  from public.chats c
  where c.id = p_chat_id and (c.user_a = v_uid or c.user_b = v_uid);
  if not found then
    raise exception 'You can only thank someone you have chatted with' using errcode = '42501';
  end if;
  if coalesce(v_chat.ended_at, now()) - v_chat.created_at < interval '60 seconds'
     and (select count(*) from (
            select 1 from public.messages m where m.chat_id = p_chat_id limit 4
          ) enough) < 4
  then
    raise exception 'This chat was too short to vote on' using errcode = '55000';
  end if;

  insert into public.chat_karma_votes (chat_id, voter_id)
  values (p_chat_id, v_uid)
  on conflict do nothing;
  if not found then
    return false;
  end if;

  update public.users u set karma_score = u.karma_score + 5
  where u.id = case when v_chat.user_a = v_uid then v_chat.user_b else v_chat.user_a end;
  return true;
end;
$$;

revoke all on function
  public.accept_friend_request(uuid),
  public.send_friend_request(uuid),
  public.decline_friend_request(uuid),
  public.cancel_friend_request(uuid),
  public.remove_friend(uuid),
  public.block_user_and_end_chat(uuid, uuid),
  public.give_chat_karma(uuid)
from public, anon;
grant execute on function
  public.accept_friend_request(uuid),
  public.send_friend_request(uuid),
  public.decline_friend_request(uuid),
  public.cancel_friend_request(uuid),
  public.remove_friend(uuid),
  public.block_user_and_end_chat(uuid, uuid),
  public.give_chat_karma(uuid)
to authenticated;

-- -----------------------------------------------------------------------------
-- 12. Safety: human check, names, links, reports and bans
--
-- What can and cannot be enforced here: names, usernames, interests, matching, sending and
-- bans are checked by the database. The text of a message is end-to-end encrypted, so the
-- server cannot look for links in it. The app refuses to send one, and the receiving app
-- refuses to show one, whoever sent it.
--
-- Custom error codes: AC001 human check needed, AC002 banned.
-- To lift a ban by hand:
--   update app_private.standing set banned_until = null, ban_count = 0 where user_id = '...';
-- -----------------------------------------------------------------------------

create or replace function app_private.my_standing(p_user uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'human', coalesce(s.human_verified_at is not null, false),
    'banned', coalesce(s.banned_until > now(), false),
    'banned_until', case when s.banned_until > now() and s.banned_until < 'infinity' then s.banned_until end,
    'ban_reason', case when s.banned_until > now() then s.ban_reason end,
    'link_attempts', (select count(*) from unnest(s.link_attempts) t where t > now() - interval '24 hours'),
    'name_changes_left',
      greatest(0, 2 - (select count(*) from unnest(s.name_changes) t where t > now() - interval '7 days')),
    'next_name_change',
      (select min(t) + interval '7 days' from unnest(s.name_changes) t where t > now() - interval '7 days')
  )
  from (select p_user as id) me
  left join app_private.standing s on s.user_id = me.id;
$$;
revoke all on function app_private.my_standing(uuid) from public, anon, authenticated;

create or replace function public.get_my_standing()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  return app_private.my_standing((select auth.uid()));
end;
$$;

-- The first ban lasts 7 days, the second one does not end. Whoever is talking to this person
-- is released at once. They see an ended chat and are not told why.
create or replace function app_private.ban_user(p_user uuid, p_reason text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  insert into app_private.standing as s (user_id, ban_count, banned_at, banned_until, ban_reason)
  values (p_user, 1, now(), now() + interval '7 days', p_reason)
  on conflict (user_id) do update
    set ban_count = s.ban_count + 1,
        banned_at = now(),
        banned_until = case when s.ban_count = 0 then now() + interval '7 days' else 'infinity'::timestamptz end,
        ban_reason = p_reason
    where s.banned_until is null or s.banned_until <= now();

  delete from public.match_queue q where q.user_id = p_user;
  update public.chats c set status = 'ended', ended_by = p_user, ended_at = now()
  where c.status = 'active' and c.chat_type = 'random' and (c.user_a = p_user or c.user_b = p_user);
end;
$$;
revoke all on function app_private.ban_user(uuid, text) from public, anon, authenticated;

-- 12.1 Human check: a small picture puzzle plus a little arithmetic for the device, which
--      costs a person nothing and makes mass sign-ups expensive. It is needed once per account.
create or replace function public.start_human_check()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_moods text[] := array['sleepy', 'happy', 'surprised', 'sad', 'cool', 'loving'];
  v_target text := v_moods[1 + floor(random() * 6)::int];
  v_count int := 3 + floor(random() * 2)::int;
  v_answer int[];
  v_tiles text[];
  v_nonce text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  v_failures int;
begin
  if v_uid is null or not exists (select 1 from public.users u where u.id = v_uid) then
    raise exception 'Accept the terms first' using errcode = '42501';
  end if;
  select count(*) into v_failures
  from app_private.standing s, unnest(s.check_failures) t
  where s.user_id = v_uid and t > now() - interval '1 hour';
  if v_failures >= 8 then
    raise exception 'That was a lot of tries. Please wait an hour and try again' using errcode = '55000';
  end if;

  select array_agg(n order by n) into v_answer
  from (select n from generate_series(0, 8) n order by random() limit v_count) picked;
  select array_agg(
    case when n = any (v_answer) then v_target
         else (array_remove(v_moods, v_target))[1 + floor(random() * 5)::int] end
    order by n
  ) into v_tiles
  from generate_series(0, 8) n;

  insert into app_private.standing as s (user_id, check_nonce, check_answer, check_started_at)
  values (v_uid, v_nonce, v_answer, now())
  on conflict (user_id) do update
    set check_nonce = v_nonce, check_answer = v_answer, check_started_at = now();

  return jsonb_build_object('nonce', v_nonce, 'bits', 15, 'target', v_target, 'tiles', to_jsonb(v_tiles));
end;
$$;

-- Each puzzle can be answered once. Returns false for a wrong answer.
create or replace function public.finish_human_check(p_picks int[], p_solution text)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_row app_private.standing%rowtype;
  v_hash bytea;
  v_passed boolean;
begin
  select s.* into v_row from app_private.standing s where s.user_id = v_uid for update;
  if not found or v_row.check_nonce is null then
    raise exception 'Start the check again' using errcode = '55000';
  end if;

  v_hash := sha256(convert_to(v_row.check_nonce || ':' || left(coalesce(p_solution, ''), 20), 'UTF8'));
  v_passed :=
    (select array_agg(distinct n order by n) from unnest(p_picks) n) is not distinct from v_row.check_answer
    and get_byte(v_hash, 0) = 0 and get_byte(v_hash, 1) < 2
    and now() between v_row.check_started_at + interval '1 second' and v_row.check_started_at + interval '10 minutes';

  update app_private.standing s
  set check_nonce = null,
      check_answer = null,
      human_verified_at = case when v_passed then coalesce(s.human_verified_at, now()) else s.human_verified_at end,
      check_failures = case when v_passed then '{}'
        else array(select t from unnest(s.check_failures) t where t > now() - interval '1 hour') || now() end
  where s.user_id = v_uid;
  return v_passed;
end;
$$;

-- 12.2 Name and username, changed together or one at a time: twice in any 7 days.
create or replace function public.change_name(p_alias text, p_username text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_alias text := btrim(regexp_replace(coalesce(p_alias, ''), '\s+', ' ', 'g'));
  v_username text := lower(btrim(coalesce(p_username, '')));
  v_user public.users%rowtype;
  v_recent timestamptz[];
begin
  select u.* into v_user from public.users u where u.id = v_uid for update;
  if not found then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  if v_alias = v_user.alias and v_username = v_user.username then
    return jsonb_build_object('alias', v_user.alias, 'username', v_user.username);
  end if;
  if app_private.is_banned(v_uid) then
    raise exception 'Your account is banned' using errcode = '42501';
  end if;
  if char_length(v_alias) not between 1 and 32 then
    raise exception 'A name needs 1 to 32 characters' using errcode = '55000';
  end if;
  if v_username !~ '^[a-z][a-z0-9_]{2,19}$' then
    raise exception 'A username needs 3 to 20 letters, digits or underscores, and starts with a letter'
      using errcode = '55000';
  end if;
  if app_private.contains_link(v_alias) then
    raise exception 'Links are not allowed in names' using errcode = '55000';
  end if;
  if app_private.is_reserved_name(v_alias) or app_private.is_reserved_name(v_username) then
    raise exception 'That name is reserved. Please choose a different one' using errcode = '55000';
  end if;
  if exists (select 1 from public.users u where u.username = v_username and u.id <> v_uid) then
    raise exception 'That username is taken' using errcode = '55000';
  end if;

  insert into app_private.standing (user_id) values (v_uid) on conflict (user_id) do nothing;
  select array(select t from unnest(s.name_changes) t where t > now() - interval '7 days') into v_recent
  from app_private.standing s where s.user_id = v_uid for update;
  if cardinality(v_recent) >= 2 then
    raise exception 'You can change your name twice a week, and both changes are used' using errcode = '55000';
  end if;

  perform set_config('app_private.renaming', v_uid::text, true);
  begin
    update public.users u set alias = v_alias, username = v_username where u.id = v_uid;
  exception when unique_violation then
    raise exception 'That username is taken' using errcode = '55000';
  end;
  perform set_config('app_private.renaming', '', true);
  update app_private.standing s set name_changes = v_recent || now() where s.user_id = v_uid;
  return jsonb_build_object('alias', v_alias, 'username', v_username);
end;
$$;

-- 12.3 The app calls this when it refuses to send a link. The third try within 24 hours bans.
--      It never learns what the link was.
create or replace function public.record_link_attempt()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_recent timestamptz[];
begin
  if v_uid is null or not exists (select 1 from public.users u where u.id = v_uid) then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  insert into app_private.standing (user_id) values (v_uid) on conflict (user_id) do nothing;
  select array(select t from unnest(s.link_attempts) t where t > now() - interval '24 hours') || now() into v_recent
  from app_private.standing s where s.user_id = v_uid for update;
  update app_private.standing s set link_attempts = v_recent where s.user_id = v_uid;
  if cardinality(v_recent) >= 3 and not app_private.is_banned(v_uid) then
    perform app_private.ban_user(v_uid, 'Trying to send links again and again');
    update app_private.standing s set link_attempts = '{}' where s.user_id = v_uid;
  end if;
  return app_private.my_standing(v_uid);
end;
$$;

-- 12.4 "Do not match us again", from any chat the two had.
create or replace function public.avoid_person(p_chat_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_peer uuid;
begin
  select case when c.user_a = v_uid then c.user_b else c.user_a end into v_peer
  from public.chats c
  where c.id = p_chat_id and (c.user_a = v_uid or c.user_b = v_uid);
  if v_peer is null then
    raise exception 'You can only choose someone you have chatted with' using errcode = '42501';
  end if;
  insert into app_private.avoided_people (user_id, other_id) values (v_uid, v_peer) on conflict do nothing;
end;
$$;

-- 12.5 Reports have consequences. The two are never matched again. One report alone never
--      bans, because anyone could then ban anyone: it takes 2 different people for harmful
--      links or a suspected minor, and 3 for everything else, within 30 days.
create or replace function app_private.reports_after_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_since timestamptz;
  v_people int;
  v_severe int;
begin
  if new.reported_id is null then
    return null;
  end if;
  insert into app_private.avoided_people (user_id, other_id)
  values (new.reporter_id, new.reported_id) on conflict do nothing;

  select greatest(now() - interval '30 days', coalesce(max(s.banned_at), '-infinity')) into v_since
  from app_private.standing s where s.user_id = new.reported_id;
  select count(distinct r.reporter_id),
         count(distinct r.reporter_id) filter (
           where r.reason like 'Harmful link or phishing%' or r.reason like 'Seems to be under 18%'
         )
  into v_people, v_severe
  from public.reports r
  where r.reported_id = new.reported_id and r.created_at > v_since;

  if (v_people >= 3 or v_severe >= 2) and not app_private.is_banned(new.reported_id) then
    perform app_private.ban_user(new.reported_id, 'Reports from several people');
  end if;
  return null;
end;
$$;
revoke all on function app_private.reports_after_insert() from public, anon, authenticated;

drop trigger if exists trg_reports_after_insert on public.reports;
create trigger trg_reports_after_insert
  after insert on public.reports
  for each row execute function app_private.reports_after_insert();

-- 12.6 What a person may see about someone they have shared a chat with. Interests are included
--      only if both allow it: each has to be visible to the other.
create or replace function public.get_profile(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_mine text;
  v_person public.users%rowtype;
  v_friends boolean;
  v_hidden text;
begin
  select u.interests_visible_to into v_mine from public.users u where u.id = v_uid;
  if v_mine is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  select u.* into v_person from public.users u
  where u.id = p_user_id
    and (u.id = v_uid
      or exists (
        select 1 from public.chats c
        where (c.user_a = v_uid and c.user_b = u.id) or (c.user_b = v_uid and c.user_a = u.id)
      )
      or exists (
        select 1 from public.friendships f
        where (f.requester_id = v_uid and f.addressee_id = u.id)
           or (f.addressee_id = v_uid and f.requester_id = u.id)
      ));
  if v_person.id is null then
    raise exception 'You can only see people you have chatted with' using errcode = '42501';
  end if;

  if v_person.id <> v_uid then
    v_friends := exists (
      select 1 from public.friendships f
      where f.status = 'accepted'
        and ((f.requester_id = v_uid and f.addressee_id = v_person.id)
          or (f.addressee_id = v_uid and f.requester_id = v_person.id))
    );
    v_hidden := case
      when v_mine = 'nobody' or (v_mine = 'friends' and not v_friends) then 'by_me'
      when v_person.interests_visible_to = 'nobody'
        or (v_person.interests_visible_to = 'friends' and not v_friends) then 'by_them'
    end;
  end if;

  return jsonb_build_object(
    'alias', v_person.alias,
    'username', v_person.username,
    'avatar_seed', v_person.avatar_seed,
    'gender', v_person.gender,
    'karma_score', v_person.karma_score,
    'created_at', v_person.created_at,
    'interests', case when v_hidden is null then to_jsonb(v_person.interests) end,
    'interests_hidden', v_hidden
  );
end;
$$;

revoke all on function public.get_profile(uuid) from public, anon;
grant execute on function public.get_profile(uuid) to authenticated;
revoke all on function public.get_my_standing() from public, anon;
revoke all on function public.start_human_check() from public, anon;
revoke all on function public.finish_human_check(int[], text) from public, anon;
revoke all on function public.change_name(text, text) from public, anon;
revoke all on function public.record_link_attempt() from public, anon;
revoke all on function public.avoid_person(uuid) from public, anon;
grant execute on function public.get_my_standing() to authenticated;
grant execute on function public.start_human_check() to authenticated;
grant execute on function public.finish_human_check(int[], text) to authenticated;
grant execute on function public.change_name(text, text) to authenticated;
grant execute on function public.record_link_attempt() to authenticated;
grant execute on function public.avoid_person(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 13. Premium and invites
--
-- Everyone meets anyone. Choosing a gender is Premium, and Premium is earned: any two people
-- who come through your link give you 2 days, again and again.
--
-- Accounts are free to make, so an invite counts only when the invited person is new, has
-- passed the human check, and has had a real conversation (3 messages from each side) with
-- someone who is neither the inviter nor another guest of the same inviter.
--
-- To give someone Premium by hand, by username:
--   select app_private.grant_premium((select id from public.users where username = '...'), 30);
-- -----------------------------------------------------------------------------

-- The numbers to turn. trial_days is for everyone who passes the human check, 0 is off.
create or replace function app_private.premium_rules()
returns table (reward_days int, trial_days int, most_days_ahead int)
language sql
immutable
set search_path = ''
as $$ select 2, 0, 14 $$;
revoke all on function app_private.premium_rules() from public, anon, authenticated;

create or replace function app_private.grant_premium(p_user uuid, p_days int)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  insert into app_private.premium as p (user_id, premium_until)
  values (p_user, now() + make_interval(days => p_days))
  on conflict (user_id) do update
  set premium_until = greatest(p.premium_until, now()) + make_interval(days => p_days);
$$;
revoke all on function app_private.grant_premium(uuid, int) from public, anon, authenticated;

create or replace function public.get_my_premium()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_row app_private.premium%rowtype;
begin
  if not exists (select 1 from public.users u where u.id = v_uid) then
    raise exception 'Create a profile first' using errcode = '42501';
  end if;
  insert into app_private.premium (user_id) values (v_uid) on conflict (user_id) do nothing;
  select p.* into v_row from app_private.premium p where p.user_id = v_uid;
  return (
    select jsonb_build_object(
      'premium_until', case when v_row.premium_until > now() then v_row.premium_until end,
      'invite_code', v_row.invite_code,
      'reward_days', (select r.reward_days from app_private.premium_rules() r),
      -- Counted and not yet exchanged for days, and those who still have to chat.
      'joined', count(*) filter (where i.counted_at is not null and i.rewarded_at is null),
      'waiting', count(*) filter (where i.counted_at is null)
    )
    from app_private.invites i
    where i.inviter_id = v_uid
  );
end;
$$;

-- Called once by the app of someone who has opened an invite link. False when it cannot count.
create or replace function public.claim_invite(p_code text)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_inviter uuid;
begin
  if v_uid is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  select p.user_id into v_inviter from app_private.premium p where p.invite_code = lower(btrim(p_code));
  if v_inviter is null or v_inviter = v_uid or not exists (
    select 1 from public.users u where u.id = v_uid and u.created_at > now() - interval '24 hours'
  ) then
    return false;
  end if;
  -- Two people cannot invite each other.
  if exists (select 1 from app_private.invites i where i.invited_id = v_inviter and i.inviter_id = v_uid) then
    return false;
  end if;
  insert into app_private.invites (invited_id, inviter_id) values (v_uid, v_inviter)
  on conflict (invited_id) do nothing;
  return found;
end;
$$;

-- Two invites that have counted become days. The oldest go first, and a single one is kept.
create or replace function app_private.exchange_invites(p_inviter uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_pair uuid[];
begin
  insert into app_private.premium (user_id) values (p_inviter) on conflict (user_id) do nothing;
  -- One at a time for each inviter, so that nobody is exchanged twice.
  perform 1 from app_private.premium p where p.user_id = p_inviter for update;
  loop
    select array_agg(x.invited_id) into v_pair
    from (
      select i.invited_id from app_private.invites i
      where i.inviter_id = p_inviter and i.counted_at is not null and i.rewarded_at is null
      order by i.counted_at, i.invited_id
      limit 2
    ) x;
    exit when coalesce(cardinality(v_pair), 0) < 2;
    update app_private.invites i set rewarded_at = now() where i.invited_id = any (v_pair);
    update app_private.premium p
    set premium_until = greatest(
      p.premium_until, -- Never shortens what was given by hand.
      least(
        greatest(p.premium_until, now()) + make_interval(days => r.reward_days),
        now() + make_interval(days => r.most_days_ahead)
      )
    )
    from app_private.premium_rules() r
    where p.user_id = p_inviter;
  end loop;
end;
$$;
revoke all on function app_private.exchange_invites(uuid) from public, anon, authenticated;

create or replace function app_private.messages_count_invite()
returns trigger
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_invite record;
begin
  -- Almost always finds nothing, by primary key.
  for v_invite in
    select i.invited_id, i.inviter_id
    from public.chats c
    join app_private.invites i on i.invited_id in (c.user_a, c.user_b) and i.counted_at is null
    join app_private.standing s on s.user_id = i.invited_id and s.human_verified_at is not null
    where c.id = new.chat_id
      and i.inviter_id not in (c.user_a, c.user_b)
      and not exists (
        select 1 from app_private.invites other
        where other.invited_id = case when c.user_a = i.invited_id then c.user_b else c.user_a end
          and other.inviter_id = i.inviter_id
      )
      and (select count(*) from (select 1 from public.messages m where m.chat_id = c.id and m.sender_id = c.user_a limit 3) x) = 3
      and (select count(*) from (select 1 from public.messages m where m.chat_id = c.id and m.sender_id = c.user_b limit 3) x) = 3
    order by i.invited_id
  loop
    update app_private.invites i set counted_at = now()
    where i.invited_id = v_invite.invited_id and i.counted_at is null;
    if found then
      perform app_private.exchange_invites(v_invite.inviter_id);
    end if;
  end loop;
  return null;
end;
$$;
revoke all on function app_private.messages_count_invite() from public, anon, authenticated;

drop trigger if exists trg_messages_count_invite on public.messages;
create trigger trg_messages_count_invite
  after insert on public.messages
  for each row execute function app_private.messages_count_invite();

-- Friends who had counted under the earlier rule, such as two men, are exchanged now.
select app_private.exchange_invites(x.inviter_id)
from (select distinct i.inviter_id from app_private.invites i where i.counted_at is not null and i.rewarded_at is null) x;

-- The free trial, while it is switched on in premium_rules().
create or replace function app_private.standing_start_trial()
returns trigger
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_days int := (select r.trial_days from app_private.premium_rules() r);
begin
  if v_days > 0 then
    perform app_private.grant_premium(new.user_id, v_days);
  end if;
  return null;
end;
$$;
revoke all on function app_private.standing_start_trial() from public, anon, authenticated;

drop trigger if exists trg_standing_start_trial on app_private.standing;
create trigger trg_standing_start_trial
  after update on app_private.standing
  for each row
  when (old.human_verified_at is null and new.human_verified_at is not null)
  execute function app_private.standing_start_trial();

revoke all on function public.get_my_premium() from public, anon;
revoke all on function public.claim_invite(text) from public, anon;
grant execute on function public.get_my_premium() to authenticated;
grant execute on function public.claim_invite(text) to authenticated;

-- People who are waiting right now, from before this rule existed.
update public.match_queue set seeking_gender = 'any'
where seeking_gender <> 'any' and not app_private.is_premium(user_id);

-- -----------------------------------------------------------------------------
-- 14. Alerts on a closed app (Web Push)
--
-- A new message or friend request calls the Edge Function in supabase/functions/push, which
-- sends it to the browser company of the other person (Google, Apple, Mozilla, Microsoft).
-- It says who wrote and never what, because nobody here can read that.
--
-- Until the function has been set up, everything below stays silent.
-- -----------------------------------------------------------------------------

-- Lets the database call the function. Without it there are simply no alerts.
do $$
begin
  create extension if not exists pg_net;
exception when others then
  raise notice 'pg_net is not available, so alerts stay off: %', sqlerrm;
end;
$$;

-- One row, written by the function itself the first time somebody switches alerts on.
create table if not exists app_private.push_config (
  only_row boolean primary key default true check (only_row),
  url text not null,
  secret text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  public_key text not null,
  private_key jsonb not null
);

create table if not exists app_private.push_subscriptions (
  endpoint text primary key,
  user_id uuid not null references public.users (id) on delete cascade,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
create index if not exists idx_push_subscriptions_user on app_private.push_subscriptions (user_id);

create table if not exists app_private.push_sent (
  user_id uuid not null references public.users (id) on delete cascade,
  chat_id uuid not null references public.chats (id) on delete cascade,
  sent_at timestamptz not null default now(),
  primary key (user_id, chat_id)
);

alter table app_private.push_config enable row level security;
alter table app_private.push_subscriptions enable row level security;
alter table app_private.push_sent enable row level security;
revoke all on app_private.push_config, app_private.push_subscriptions, app_private.push_sent
  from public, anon, authenticated;

-- 14.1 For the app.
create or replace function public.get_push_key()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select c.public_key from app_private.push_config c;
$$;

create or replace function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  -- The function sends requests to this address, so only the real push services are accepted.
  if p_endpoint is null or length(p_endpoint) > 1000 or p_endpoint !~
    '^https://(fcm\.googleapis\.com|([a-z0-9-]+\.)?push\.services\.mozilla\.com|[a-z0-9-]+\.notify\.windows\.com|[a-z0-9-]+\.push\.apple\.com)/[^[:space:]]+$'
    or coalesce(p_p256dh, '') !~ '^[A-Za-z0-9_-]{87}$'
    or coalesce(p_auth, '') !~ '^[A-Za-z0-9_-]{22}$'
  then
    raise exception 'This browser cannot receive alerts' using errcode = '42501';
  end if;

  insert into app_private.push_subscriptions as s (endpoint, user_id, p256dh, auth)
  values (p_endpoint, v_uid, p_p256dh, p_auth)
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, created_at = now();

  delete from app_private.push_subscriptions s
  where s.user_id = v_uid and s.endpoint not in (
    select n.endpoint from app_private.push_subscriptions n
    where n.user_id = v_uid order by n.created_at desc, n.endpoint limit 5
  );
end;
$$;

create or replace function public.forget_push_subscription(p_endpoint text)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  delete from app_private.push_subscriptions s
  where s.endpoint = p_endpoint and s.user_id = (select auth.uid());
$$;

-- 14.2 For the Edge Function, which signs in with the server key.
create or replace function public.push_setup(p_url text, p_public_key text, p_private_key jsonb)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  -- The first keys are kept for good. New ones would silence everybody who has alerts on.
  insert into app_private.push_config as c (url, public_key, private_key)
  values (p_url, p_public_key, p_private_key)
  on conflict (only_row) do update set url = excluded.url;
  return (select c.public_key from app_private.push_config c);
end;
$$;

/* Null unless the secret is right, which only this database knows. */
create or replace function public.push_load(p_secret text, p_user_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'public_key', c.public_key,
    'private_key', c.private_key,
    'subscriptions', coalesce((
      select jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth))
      from app_private.push_subscriptions s where s.user_id = p_user_id
    ), '[]'::jsonb)
  )
  from app_private.push_config c
  where c.secret = p_secret;
$$;

create or replace function public.push_drop(p_endpoint text)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  delete from app_private.push_subscriptions s where s.endpoint = p_endpoint;
$$;

-- 14.3 Calls the function. A problem with alerts must never stop a message.
create or replace function app_private.push_to(p_user_id uuid, p_from uuid, p_kind text, p_chat_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_config app_private.push_config%rowtype;
begin
  if not exists (select 1 from app_private.push_subscriptions s where s.user_id = p_user_id) then
    return;
  end if;
  select * into v_config from app_private.push_config;
  if not found then
    return;
  end if;

  -- Several messages in a row make one alert.
  if p_kind = 'message' then
    insert into app_private.push_sent as l (user_id, chat_id) values (p_user_id, p_chat_id)
    on conflict (user_id, chat_id) do update set sent_at = now()
      where l.sent_at < now() - interval '3 seconds';
    if not found then
      return;
    end if;
  end if;

  perform net.http_post(
    url := v_config.url,
    body := jsonb_build_object(
      'user', p_user_id,
      'kind', p_kind,
      'chat', p_chat_id,
      'name', (select u.alias from public.users u where u.id = p_from)
    ),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v_config.secret)
  );
exception when others then
  raise warning 'No alert was sent: %', sqlerrm;
end;
$$;

create or replace function app_private.messages_push()
returns trigger
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_other uuid;
begin
  select case when c.user_a = new.sender_id then c.user_b else c.user_a end into v_other
  from public.chats c where c.id = new.chat_id;
  perform app_private.push_to(v_other, new.sender_id, 'message', new.chat_id);
  return null;
end;
$$;

drop trigger if exists trg_messages_push on public.messages;
create trigger trg_messages_push
  after insert on public.messages
  for each row execute function app_private.messages_push();

create or replace function app_private.friendships_push()
returns trigger
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.status is not distinct from old.status then
    return null;
  end if;
  if new.status = 'pending' then
    perform app_private.push_to(new.addressee_id, new.requester_id, 'request', new.origin_chat_id);
  elsif new.status = 'accepted' then
    perform app_private.push_to(new.requester_id, new.addressee_id, 'accepted', new.dm_chat_id);
  end if;
  return null;
end;
$$;

drop trigger if exists trg_friendships_push on public.friendships;
create trigger trg_friendships_push
  after insert or update on public.friendships
  for each row execute function app_private.friendships_push();

revoke all on function app_private.push_to(uuid, uuid, text, uuid) from public, anon, authenticated;
revoke all on function app_private.messages_push() from public, anon, authenticated;
revoke all on function app_private.friendships_push() from public, anon, authenticated;
revoke all on function public.get_push_key() from public, anon;
revoke all on function public.save_push_subscription(text, text, text) from public, anon;
revoke all on function public.forget_push_subscription(text) from public, anon;
revoke all on function public.push_setup(text, text, jsonb) from public, anon, authenticated;
revoke all on function public.push_load(text, uuid) from public, anon, authenticated;
revoke all on function public.push_drop(text) from public, anon, authenticated;
grant execute on function public.get_push_key() to authenticated;
grant execute on function public.save_push_subscription(text, text, text) to authenticated;
grant execute on function public.forget_push_subscription(text) to authenticated;
grant execute on function public.push_setup(text, text, jsonb) to service_role;
grant execute on function public.push_load(text, uuid) to service_role;
grant execute on function public.push_drop(text) to service_role;

-- -----------------------------------------------------------------------------
-- 15. The daily poll of the waiting room
--
-- The questions are part of the app. The database only counts: one vote per person and day,
-- which can be changed. Everybody sees the two totals, and nobody sees who voted for what.
-- -----------------------------------------------------------------------------
create table if not exists public.daily_poll_votes (
  poll_date date not null,
  user_id uuid not null references public.users (id) on delete cascade,
  choice smallint not null check (choice in (0, 1)),
  created_at timestamptz not null default now(),
  primary key (poll_date, user_id)
);
create index if not exists idx_daily_poll_votes_user on public.daily_poll_votes (user_id);

-- Votes are written only by vote_daily_poll(), so there is no policy and no grant for writing.
alter table public.daily_poll_votes enable row level security;
revoke all on public.daily_poll_votes from public, anon, authenticated;
grant all on public.daily_poll_votes to service_role;
grant select on public.daily_poll_votes to authenticated;

drop policy if exists "daily_poll_votes_select_self" on public.daily_poll_votes;
create policy "daily_poll_votes_select_self" on public.daily_poll_votes
  for select to authenticated
  using (user_id = (select auth.uid()));

create or replace function app_private.daily_poll_totals(p_poll_date date, p_user uuid)
returns table (option_a_count bigint, option_b_count bigint, my_choice smallint)
language sql
stable
security definer
set search_path = ''
as $$
  select
    count(*) filter (where v.choice = 0),
    count(*) filter (where v.choice = 1),
    max(v.choice) filter (where v.user_id = p_user)
  from public.daily_poll_votes v
  where v.poll_date = p_poll_date;
$$;

create or replace function public.get_daily_poll(p_poll_date date)
returns table (option_a_count bigint, option_b_count bigint, my_choice smallint)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  return query select * from app_private.daily_poll_totals(p_poll_date, v_uid);
end;
$$;

create or replace function public.vote_daily_poll(p_poll_date date, p_choice smallint)
returns table (option_a_count bigint, option_b_count bigint, my_choice smallint)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_today date := (now() at time zone 'utc')::date;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  if p_choice is null or p_choice not in (0, 1) then
    raise exception 'Invalid choice' using errcode = '22023';
  end if;
  -- The day changes while people look at the poll, and not every clock is right.
  if p_poll_date is null or p_poll_date not between v_today - 1 and v_today + 1 then
    raise exception 'This poll is closed' using errcode = '22023';
  end if;
  if app_private.is_banned(v_uid) then
    raise exception 'Your account is banned' using errcode = 'AC002';
  end if;
  if not exists (select 1 from public.users u where u.id = v_uid) then
    raise exception 'Create a profile before voting' using errcode = 'P0002';
  end if;

  insert into public.daily_poll_votes as v (poll_date, user_id, choice)
  values (p_poll_date, v_uid, p_choice)
  on conflict (poll_date, user_id) do update set choice = excluded.choice;

  return query select * from app_private.daily_poll_totals(p_poll_date, v_uid);
end;
$$;

revoke all on function app_private.daily_poll_totals(date, uuid) from public, anon, authenticated;
revoke all on function public.get_daily_poll(date) from public, anon;
revoke all on function public.vote_daily_poll(date, smallint) from public, anon;
grant execute on function public.get_daily_poll(date) to authenticated;
grant execute on function public.vote_daily_poll(date, smallint) to authenticated;

commit;
