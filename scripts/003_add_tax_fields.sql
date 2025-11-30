-- Add tax-related fields to income_entries
alter table public.income_entries 
add column if not exists gross_amount numeric(12, 2),
add column if not exists retention_amount numeric(12, 2),
add column if not exists retention_rate numeric(5, 2) default 14.5,
add column if not exists is_exported boolean default false;

-- Add IVA fields to expenses
alter table public.expenses
add column if not exists iva_amount numeric(12, 2),
add column if not exists includes_iva boolean default true,
add column if not exists is_deductible boolean default true;

-- Update existing records with retention calculation
update public.income_entries
set 
  gross_amount = amount,
  retention_amount = amount * 0.145,
  retention_rate = 14.5
where entry_type = 'boleta' and retention_amount is null;

-- Update existing expenses with IVA calculation
update public.expenses
set 
  iva_amount = amount * 0.19 / 1.19
where includes_iva = true and iva_amount is null;
