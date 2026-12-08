create type public.app_role as enum ('admin','moderator','user');
create type public.match_status as enum ('upcoming','live','suspended','finished','cancelled');
create type public.bet_status as enum ('pending','won','lost','void');
create type public.leg_result as enum ('pending','won','lost','void');
create type public.tx_type as enum ('deposit','withdrawal','bet_stake','bet_win','bet_refund','adjustment','bonus');
create type public.tx_status as enum ('pending','successful','failed','reversed');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text, phone text, email text,
  status text not null default 'active' check (status in ('active','suspended')),
  status_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  role public.app_role not null,
  created_at timestamptz not null default now(),
  unique (user_id, role)
);
grant select on public.profiles to authenticated;
grant update (full_name, phone) on public.profiles to authenticated;
grant all on public.profiles to service_role;
grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;
create or replace function public.is_staff(_user_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role in ('admin','moderator'))
$$;

create policy "own profile read" on public.profiles for select to authenticated using (id = auth.uid() or public.is_staff(auth.uid()));
create policy "own profile update" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
create policy "own roles read" on public.user_roles for select to authenticated using (user_id = auth.uid() or public.has_role(auth.uid(),'admin'));

create table public.audit_logs (
  id bigserial primary key, actor_id uuid, action text not null, entity text not null, entity_id text, details jsonb,
  created_at timestamptz not null default now()
);
grant select on public.audit_logs to authenticated;
grant all on public.audit_logs to service_role;
alter table public.audit_logs enable row level security;
create policy "admins read audit" on public.audit_logs for select to authenticated using (public.has_role(auth.uid(),'admin'));

create or replace function public.audit_immutable() returns trigger language plpgsql as $$
begin raise exception 'Audit logs are immutable'; end $$;
create trigger audit_no_update before update or delete on public.audit_logs for each row execute function public.audit_immutable();

create or replace function public.log_audit(_action text, _entity text, _entity_id text, _details jsonb)
returns void language sql security definer set search_path = public as $$
  insert into public.audit_logs(actor_id, action, entity, entity_id, details) values (auth.uid(), _action, _entity, _entity_id, _details);
$$;
revoke execute on function public.log_audit(text,text,text,jsonb) from public, anon, authenticated;

create or replace function public.audit_row_change() returns trigger language plpgsql security definer set search_path = public as $$
declare rid text;
begin
  if tg_op = 'DELETE' then rid := (to_jsonb(old)->>'id'); else rid := (to_jsonb(new)->>'id'); end if;
  insert into public.audit_logs(actor_id, action, entity, entity_id, details)
  values (auth.uid(), lower(tg_op), tg_table_name, rid,
    case when tg_op='DELETE' then jsonb_build_object('old', to_jsonb(old))
         when tg_op='UPDATE' then jsonb_build_object('old', to_jsonb(old), 'new', to_jsonb(new))
         else jsonb_build_object('new', to_jsonb(new)) end);
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;

create table public.site_settings (
  id int primary key default 1 check (id = 1),
  brand_name text not null default 'SPORTWIN',
  logo_url text,
  announcement text default '',
  min_stake numeric(14,2) not null default 100,
  max_stake numeric(14,2) not null default 1000000,
  max_payout numeric(14,2) not null default 50000000,
  currency text not null default 'TZS',
  support_phone text default '070877840',
  support_email text default 'support@sportwin.co.tz',
  support_whatsapp text default '070877840',
  maintenance_mode boolean not null default false,
  demo_mode boolean not null default false,
  payment_settings jsonb not null default '{"providers":["M-Pesa","Tigo Pesa","Airtel Money","HaloPesa"],"min_deposit":1000,"min_withdrawal":2000}'::jsonb,
  tax_rate numeric(5,2) not null default 15,
  tax_include_bonus boolean not null default true,
  bonus_min_odds numeric(6,2) not null default 1.20,
  bonus_rules jsonb not null default '[{"legs":3,"pct":3},{"legs":4,"pct":5},{"legs":5,"pct":8},{"legs":6,"pct":10},{"legs":8,"pct":15},{"legs":10,"pct":25},{"legs":15,"pct":50},{"legs":20,"pct":100}]'::jsonb,
  homepage jsonb not null default '{"featured_leagues":["UEFA Champions League","UEFA Europa League","UEFA Conference League","Premier League","La Liga","Serie A","Bundesliga","Ligue 1"],"strip_text":"","strip_url":""}'::jsonb,
  updated_at timestamptz not null default now()
);
insert into public.site_settings(id) values (1);
grant select on public.site_settings to anon, authenticated;
grant update on public.site_settings to authenticated;
grant all on public.site_settings to service_role;
alter table public.site_settings enable row level security;
create policy "settings public read" on public.site_settings for select to anon, authenticated using (true);
create policy "settings admin update" on public.site_settings for update to authenticated using (public.has_role(auth.uid(),'admin')) with check (public.has_role(auth.uid(),'admin'));
create trigger audit_site_settings after update on public.site_settings for each row execute function public.audit_row_change();

create table public.sports (
  id uuid primary key default gen_random_uuid(),
  name text not null, slug text not null unique, icon text, sort int not null default 0, active boolean not null default true
);
create table public.leagues (
  id uuid primary key default gen_random_uuid(),
  sport_id uuid not null references public.sports(id) on delete cascade,
  name text not null, country text, sort int not null default 0, active boolean not null default true,
  external_id integer unique
);
create table public.teams (
  id uuid primary key default gen_random_uuid(),
  sport_id uuid not null references public.sports(id) on delete cascade,
  name text not null, short_name text,
  external_id integer unique
);
create table public.matches (
  id uuid primary key default gen_random_uuid(),
  league_id uuid not null references public.leagues(id) on delete cascade,
  home_team_id uuid not null references public.teams(id),
  away_team_id uuid not null references public.teams(id),
  kickoff_at timestamptz not null,
  status public.match_status not null default 'upcoming',
  published boolean not null default true,
  featured boolean not null default false,
  home_score int, away_score int, minute int,
  external_id integer unique,
  provider_status text,
  last_synced_at timestamptz,
  review_flag text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (home_team_id <> away_team_id)
);
create index on public.matches(kickoff_at);
create index on public.matches(status);
create table public.markets (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  name text not null,
  status text not null default 'open' check (status in ('open','suspended','settled')),
  sort int not null default 0,
  odds_updated_at timestamptz
);
create index on public.markets(match_id);
create table public.odds (
  id uuid primary key default gen_random_uuid(),
  market_id uuid not null references public.markets(id) on delete cascade,
  label text not null,
  price numeric(8,2) not null check (price >= 1.01),
  result public.leg_result not null default 'pending',
  sort int not null default 0,
  updated_at timestamptz not null default now()
);
create index on public.odds(market_id);

grant select on public.sports, public.leagues, public.teams, public.matches, public.markets, public.odds to anon, authenticated;
grant insert, update, delete on public.sports, public.leagues, public.teams, public.matches, public.markets, public.odds to authenticated;
grant all on public.sports, public.leagues, public.teams, public.matches, public.markets, public.odds to service_role;
alter table public.sports enable row level security;
alter table public.leagues enable row level security;
alter table public.teams enable row level security;
alter table public.matches enable row level security;
alter table public.markets enable row level security;
alter table public.odds enable row level security;

create policy "sports read" on public.sports for select to anon, authenticated using (active or public.is_staff(auth.uid()));
create policy "leagues read" on public.leagues for select to anon, authenticated using (active or public.is_staff(auth.uid()));
create policy "teams read" on public.teams for select to anon, authenticated using (true);
create policy "matches read" on public.matches for select to anon, authenticated using (published or public.is_staff(auth.uid()));
create policy "markets read" on public.markets for select to anon, authenticated using (exists (select 1 from public.matches m where m.id = match_id and (m.published or public.is_staff(auth.uid()))));
create policy "odds read" on public.odds for select to anon, authenticated using (exists (select 1 from public.markets k join public.matches m on m.id = k.match_id where k.id = market_id and (m.published or public.is_staff(auth.uid()))));
create policy "sports staff write" on public.sports for all to authenticated using (public.is_staff(auth.uid())) with check (public.is_staff(auth.uid()));
create policy "leagues staff write" on public.leagues for all to authenticated using (public.is_staff(auth.uid())) with check (public.is_staff(auth.uid()));
create policy "teams staff write" on public.teams for all to authenticated using (public.is_staff(auth.uid())) with check (public.is_staff(auth.uid()));
create policy "matches staff write" on public.matches for all to authenticated using (public.is_staff(auth.uid())) with check (public.is_staff(auth.uid()));
create policy "markets staff write" on public.markets for all to authenticated using (public.is_staff(auth.uid())) with check (public.is_staff(auth.uid()));
create policy "odds staff write" on public.odds for all to authenticated using (public.is_staff(auth.uid())) with check (public.is_staff(auth.uid()));

create trigger audit_sports after insert or update or delete on public.sports for each row execute function public.audit_row_change();
create trigger audit_leagues after insert or update or delete on public.leagues for each row execute function public.audit_row_change();
create trigger audit_teams after insert or update or delete on public.teams for each row execute function public.audit_row_change();
create trigger audit_matches after insert or update or delete on public.matches for each row execute function public.audit_row_change();
create trigger audit_markets after insert or update or delete on public.markets for each row execute function public.audit_row_change();
create trigger audit_odds after insert or update or delete on public.odds for each row execute function public.audit_row_change();

create table public.wallets (
  user_id uuid primary key,
  balance numeric(14,2) not null default 0,
  bonus_balance numeric not null default 0,
  locked_bonus numeric not null default 0,
  currency text not null default 'TZS',
  is_demo boolean not null default false,
  updated_at timestamptz not null default now(),
  constraint wallets_nonneg check (balance >= 0 and bonus_balance >= 0 and locked_bonus >= 0)
);
create table public.bets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  bet_type text not null check (bet_type in ('single','accumulator')),
  stake numeric(14,2) not null check (stake > 0),
  total_odds numeric(12,2) not null,
  potential_win numeric(14,2) not null,
  payout numeric(14,2) not null default 0,
  status public.bet_status not null default 'pending',
  is_demo boolean not null default false,
  placed_at timestamptz not null default now(),
  settled_at timestamptz,
  bet_code text unique,
  legs_count int not null default 1,
  gross_win numeric(14,2) not null default 0,
  win_bonus numeric(14,2) not null default 0,
  bonus_pct numeric(6,2) not null default 0,
  tax numeric(14,2) not null default 0,
  tax_rate numeric(5,2) not null default 0,
  final_payout numeric(14,2) not null default 0,
  payout_config jsonb,
  request_id uuid unique
);
create index on public.bets(user_id, placed_at desc);
create table public.bet_legs (
  id uuid primary key default gen_random_uuid(),
  bet_id uuid not null references public.bets(id) on delete cascade,
  match_id uuid not null references public.matches(id),
  market_id uuid not null references public.markets(id),
  odd_id uuid not null references public.odds(id),
  price numeric(8,2) not null,
  selection_label text not null,
  market_name text not null,
  match_label text not null,
  result public.leg_result not null default 'pending'
);
create index on public.bet_legs(market_id);
create index on public.bet_legs(bet_id);
create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  type public.tx_type not null,
  amount numeric(14,2) not null,
  status public.tx_status not null default 'pending',
  reference text not null unique,
  provider text, phone text,
  balance_after numeric(14,2),
  note text, processed_by uuid,
  gateway_order_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.transactions(user_id, created_at desc);
create unique index transactions_sonic_order_unique on public.transactions(gateway_order_id) where gateway_order_id is not null;
create table public.withdrawals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  transaction_id uuid not null references public.transactions(id),
  amount numeric(14,2) not null,
  phone text not null,
  provider text not null,
  status text not null default 'pending' check (status in ('pending','investigating','approved','processing','successful','failed','rejected')),
  reviewed_by uuid, reviewed_at timestamptz, note text,
  provider_ref text,
  payout_reference text unique,
  last_error text,
  gateway_provider text,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create unique index withdrawals_sonic_ref_unique on public.withdrawals(provider_ref) where gateway_provider = 'SONICPESA' and provider_ref is not null;
create table public.payment_records (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid references public.transactions(id),
  provider text not null,
  provider_ref text not null unique,
  payload jsonb,
  verified boolean not null default false,
  created_at timestamptz not null default now()
);
create table public.rg_limits (
  user_id uuid primary key,
  daily_stake_limit numeric(14,2),
  daily_deposit_limit numeric(14,2),
  self_excluded_until timestamptz,
  updated_by uuid,
  updated_at timestamptz not null default now()
);
create table public.settlements (
  id uuid primary key default gen_random_uuid(),
  market_id uuid not null references public.markets(id) on delete cascade,
  winning_odd_ids uuid[] not null default '{}',
  is_void boolean not null default false,
  is_correction boolean not null default false,
  bets_affected int not null default 0,
  note text, settled_by uuid,
  created_at timestamptz not null default now()
);
create table public.promotions (
  id uuid primary key default gen_random_uuid(),
  title text not null, description text, badge text,
  active boolean not null default true,
  sort int not null default 0,
  link_url text, icon text,
  created_at timestamptz not null default now()
);

grant select on public.wallets, public.bets, public.bet_legs, public.transactions, public.withdrawals, public.rg_limits to authenticated;
grant select on public.payment_records, public.settlements to authenticated;
grant insert, update, delete on public.rg_limits to authenticated;
grant select on public.promotions to anon, authenticated;
grant insert, update, delete on public.promotions to authenticated;
grant all on public.wallets, public.bets, public.bet_legs, public.transactions, public.withdrawals, public.payment_records, public.rg_limits, public.settlements, public.promotions to service_role;

alter table public.wallets enable row level security;
alter table public.bets enable row level security;
alter table public.bet_legs enable row level security;
alter table public.transactions enable row level security;
alter table public.withdrawals enable row level security;
alter table public.payment_records enable row level security;
alter table public.rg_limits enable row level security;
alter table public.settlements enable row level security;
alter table public.promotions enable row level security;

create policy "wallet own read" on public.wallets for select to authenticated using (user_id = auth.uid() or public.is_staff(auth.uid()));
create policy "bets own read" on public.bets for select to authenticated using (user_id = auth.uid() or public.is_staff(auth.uid()));
create policy "legs own read" on public.bet_legs for select to authenticated using (exists (select 1 from public.bets b where b.id = bet_id and (b.user_id = auth.uid() or public.is_staff(auth.uid()))));
create policy "tx own read" on public.transactions for select to authenticated using (user_id = auth.uid() or public.is_staff(auth.uid()));
create policy "wd own read" on public.withdrawals for select to authenticated using (user_id = auth.uid() or public.is_staff(auth.uid()));
create policy "payments admin read" on public.payment_records for select to authenticated using (public.has_role(auth.uid(),'admin'));
create policy "rg own read" on public.rg_limits for select to authenticated using (user_id = auth.uid() or public.is_staff(auth.uid()));
create policy "rg admin write" on public.rg_limits for all to authenticated using (public.has_role(auth.uid(),'admin')) with check (public.has_role(auth.uid(),'admin'));
create policy "settlements staff read" on public.settlements for select to authenticated using (public.is_staff(auth.uid()));
create policy "promos read" on public.promotions for select to anon, authenticated using (active or public.is_staff(auth.uid()));
create policy "promos admin write" on public.promotions for all to authenticated using (public.has_role(auth.uid(),'admin')) with check (public.has_role(auth.uid(),'admin'));
create trigger audit_promotions after insert or update or delete on public.promotions for each row execute function public.audit_row_change();
create trigger audit_rg after insert or update or delete on public.rg_limits for each row execute function public.audit_row_change();
create trigger audit_roles after insert or update or delete on public.user_roles for each row execute function public.audit_row_change();

create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles(id, full_name, phone, email)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name'), new.raw_user_meta_data->>'phone', new.email);
  insert into public.user_roles(user_id, role) values (new.id, 'user');
  if new.email in ('255725536001@sportwin.app', '255695530740@sportwin.app') then
    insert into public.user_roles(user_id, role) values (new.id, 'admin') on conflict do nothing;
  end if;
  insert into public.wallets(user_id, balance, is_demo) values (new.id, 0, false);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create table public.booking_codes (
  code text primary key,
  odd_ids uuid[] not null,
  created_by uuid,
  saved boolean not null default false,
  created_at timestamptz not null default now()
);
grant select, delete on public.booking_codes to authenticated;
grant all on public.booking_codes to service_role;
alter table public.booking_codes enable row level security;
create policy "own booking codes read" on public.booking_codes for select to authenticated using (created_by = auth.uid());
create policy "own booking codes delete" on public.booking_codes for delete to authenticated using (created_by = auth.uid());

create table public.casino_games (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  category text not null default 'Popular',
  image_url text, game_url text,
  active boolean not null default true,
  sort int not null default 0,
  created_at timestamptz not null default now()
);
grant select on public.casino_games to anon, authenticated;
grant insert, update, delete on public.casino_games to authenticated;
grant all on public.casino_games to service_role;
alter table public.casino_games enable row level security;
create policy "games read" on public.casino_games for select to anon, authenticated using (active or public.is_staff(auth.uid()));
create policy "games admin write" on public.casino_games for all to authenticated using (public.has_role(auth.uid(),'admin')) with check (public.has_role(auth.uid(),'admin'));

insert into public.sports(name, slug, icon, sort) values
 ('Football','football','⚽',1),('Basketball','basketball','🏀',2),('Tennis','tennis','🎾',3),('eFootball','efootball','🎮',4);
insert into public.promotions(title, description, badge, sort) values
 ('Accumulator Power','Combine up to 20 selections on one slip and multiply your odds.','ACCA',1),
 ('Aviator','Panda ndege, toa pesa kabla haijaruka mbali!','HOT',2);
insert into public.casino_games(title, category, image_url, game_url, sort) values
 ('Aviator','Hot','/images/casino/aviator.jpg','/aviator',1);

create table public.aviator_rounds (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  stake numeric(14,2) not null check (stake > 0),
  crash_point numeric(10,2) not null,
  started_at timestamptz not null default clock_timestamp(),
  cashout_multiplier numeric(10,2),
  payout numeric(14,2) not null default 0,
  status text not null default 'flying' check (status in ('flying','cashed','crashed')),
  ended_at timestamptz
);
create index on public.aviator_rounds(user_id, started_at desc);
grant all on public.aviator_rounds to service_role;
alter table public.aviator_rounds enable row level security;

create table public.wallet_adjustments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  admin_id uuid not null,
  kind text not null check (kind in ('cash','bonus','locked_bonus')),
  amount numeric not null check (amount <> 0),
  reason text not null,
  note text,
  reference text not null unique,
  prev_balance numeric not null,
  new_balance numeric not null,
  created_at timestamptz not null default now()
);
grant select on public.wallet_adjustments to authenticated;
grant all on public.wallet_adjustments to service_role;
alter table public.wallet_adjustments enable row level security;
create policy "admins read adjustments" on public.wallet_adjustments for select to authenticated using (public.has_role(auth.uid(),'admin'));
create trigger wallet_adj_immutable before update or delete on public.wallet_adjustments for each row execute function public.audit_immutable();

create table public.provider_sync_log (
  id bigint generated always as identity primary key,
  provider text not null,
  job text not null,
  ok boolean not null,
  requests integer not null default 0,
  details jsonb,
  created_at timestamptz not null default now()
);
grant select on public.provider_sync_log to authenticated;
grant all on public.provider_sync_log to service_role;
alter table public.provider_sync_log enable row level security;
create policy "staff read sync log" on public.provider_sync_log for select to authenticated using (public.is_staff(auth.uid()));

create table public.bonus_campaigns (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('welcome','deposit','promo_code','free_bet')),
  title text not null,
  description text,
  terms text not null default '',
  promo_code text unique,
  fixed_amount numeric(14,2) not null default 0 check (fixed_amount >= 0),
  deposit_pct numeric(6,2) not null default 0 check (deposit_pct >= 0 and deposit_pct <= 500),
  min_deposit numeric(14,2) not null default 0 check (min_deposit >= 0),
  max_bonus numeric(14,2) not null default 0 check (max_bonus >= 0),
  wagering_multiplier numeric(6,2) not null default 1 check (wagering_multiplier >= 0),
  expiry_days int not null default 7 check (expiry_days > 0),
  claim_limit int,
  eligible_group text not null default 'all' check (eligible_group in ('all','new_users','depositors')),
  starts_at timestamptz,
  ends_at timestamptz,
  active boolean not null default false,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select on public.bonus_campaigns to anon, authenticated;
grant insert, update on public.bonus_campaigns to authenticated;
grant all on public.bonus_campaigns to service_role;
alter table public.bonus_campaigns enable row level security;
create policy "campaigns public read" on public.bonus_campaigns for select to anon, authenticated using ((active and kind <> 'promo_code') or public.has_role(auth.uid(),'admin'));
create policy "campaigns admin write" on public.bonus_campaigns for insert to authenticated with check (public.has_role(auth.uid(),'admin'));
create policy "campaigns admin update" on public.bonus_campaigns for update to authenticated using (public.has_role(auth.uid(),'admin')) with check (public.has_role(auth.uid(),'admin'));
create trigger audit_bonus_campaigns after insert or update on public.bonus_campaigns for each row execute function public.audit_row_change();

create table public.bonus_claims (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.bonus_campaigns(id),
  user_id uuid not null,
  qualifying_tx_id uuid unique references public.transactions(id),
  qualifying_amount numeric(14,2) not null default 0,
  amount numeric(14,2) not null check (amount > 0),
  wagering_required numeric(14,2) not null default 0,
  status text not null default 'active' check (status in ('active','completed','expired','cancelled')),
  expires_at timestamptz not null,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (campaign_id, user_id)
);
create index on public.bonus_claims(user_id, created_at desc);
grant select on public.bonus_claims to authenticated;
grant all on public.bonus_claims to service_role;
alter table public.bonus_claims enable row level security;
create policy "claims own read" on public.bonus_claims for select to authenticated using (user_id = auth.uid() or public.has_role(auth.uid(),'admin'));

create table public.winning_receipt_shares (
  token uuid primary key default gen_random_uuid(),
  bet_id uuid not null unique references public.bets(id) on delete cascade,
  created_at timestamptz not null default now()
);
grant all on public.winning_receipt_shares to service_role;
alter table public.winning_receipt_shares enable row level security;