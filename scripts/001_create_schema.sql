-- Enable UUID extension
create extension if not exists "uuid-ossp";

-- Profiles table (extends auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  display_name text,
  rut text,
  account_type text check (account_type in ('personal', 'business')) default 'personal',
  created_at timestamp with time zone default now(),
  updated_at timestamp with time zone default now()
);

alter table public.profiles enable row level security;

create policy "profiles_select_own"
  on public.profiles for select
  using (auth.uid() = id);

create policy "profiles_insert_own"
  on public.profiles for insert
  with check (auth.uid() = id);

create policy "profiles_update_own"
  on public.profiles for update
  using (auth.uid() = id);

-- Income entries table
create table if not exists public.income_entries (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references auth.users(id) on delete cascade,
  amount numeric(12, 2) not null,
  description text,
  entry_type text check (entry_type in ('boleta', 'business_income')) default 'boleta',
  status text check (status in ('draft', 'issued')) default 'draft',
  issued_at timestamp with time zone,
  created_at timestamp with time zone default now(),
  updated_at timestamp with time zone default now()
);

alter table public.income_entries enable row level security;

create policy "income_entries_select_own"
  on public.income_entries for select
  using (auth.uid() = user_id);

create policy "income_entries_insert_own"
  on public.income_entries for insert
  with check (auth.uid() = user_id);

create policy "income_entries_update_own"
  on public.income_entries for update
  using (auth.uid() = user_id);

create policy "income_entries_delete_own"
  on public.income_entries for delete
  using (auth.uid() = user_id);

-- Expenses table (OCR receipts)
create table if not exists public.expenses (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references auth.users(id) on delete cascade,
  amount numeric(12, 2) not null,
  description text,
  category text,
  receipt_url text,
  expense_type text check (expense_type in ('business', 'personal')) default 'business',
  created_at timestamp with time zone default now(),
  updated_at timestamp with time zone default now()
);

alter table public.expenses enable row level security;

create policy "expenses_select_own"
  on public.expenses for select
  using (auth.uid() = user_id);

create policy "expenses_insert_own"
  on public.expenses for insert
  with check (auth.uid() = user_id);

create policy "expenses_update_own"
  on public.expenses for update
  using (auth.uid() = user_id);

create policy "expenses_delete_own"
  on public.expenses for delete
  using (auth.uid() = user_id);

-- Chat messages table (for AI recommendations)
create table if not exists public.chat_messages (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role text check (role in ('user', 'assistant')) not null,
  content text not null,
  created_at timestamp with time zone default now()
);

alter table public.chat_messages enable row level security;

create policy "chat_messages_select_own"
  on public.chat_messages for select
  using (auth.uid() = user_id);

create policy "chat_messages_insert_own"
  on public.chat_messages for insert
  with check (auth.uid() = user_id);
