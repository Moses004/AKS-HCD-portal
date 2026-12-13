-- Additive backend consistency migration for HCD target periods and normalized units.
-- Preserves security_invoker = true, strict RLS isolation, and existing column contracts
-- on public.hcd_lga_target_performance while guaranteeing non-null period bounds and
-- consistent target_unit / catalogue_unit across active indicators (including HCDS-01..HCDS-04).

begin;

-- 1. Synchronize active HCD Settings targets (HCDS-01..HCDS-04) with updated catalogue unit ('initiatives')
update public.hcd_indicator_targets as t
set
  measurement_unit = 'initiatives',
  target_metric_type = 'count',
  updated_at = now()
where t.indicator_code in ('HCDS-01', 'HCDS-02', 'HCDS-03', 'HCDS-04')
  and (
    nullif(btrim(t.measurement_unit), '') is null
    or lower(btrim(t.measurement_unit)) <> 'initiatives'
    or t.target_metric_type <> 'count'
  );

-- 2. Recreate public.hcd_lga_target_performance with non-null period defaults and normalized units
drop view if exists public.hcd_lga_target_performance;

create view public.hcd_lga_target_performance
with (security_invoker = true)
as
with normalized_targets as (
  select
    t.*,
    coalesce(t.period_start, make_date(t.reporting_year, 1, 1)) as effective_period_start,
    coalesce(t.period_end, make_date(t.reporting_year, 12, 31)) as effective_period_end,
    nullif(btrim(i.measurement_unit), '') as normalized_catalogue_unit,
    coalesce(nullif(btrim(t.measurement_unit), ''), nullif(btrim(i.measurement_unit), '')) as normalized_target_unit,
    i.reporting_category,
    i.pillar,
    i.indicator_name,
    i.aggregation_method
  from public.hcd_indicator_targets t
  join public.hcd_reporting_indicators i
    on i.indicator_code = t.indicator_code
),
actuals as (
  select
    nt.id as target_id,
    count(distinct a.id) as activity_count,
    count(am.id) as measurement_count,
    case
      when nt.target_metric_type in ('percentage', 'rate')
           and sum(am.numerator) filter (where am.numerator is not null and am.denominator is not null) is not null
           and sum(am.denominator) filter (where am.numerator is not null and am.denominator is not null) > 0
        then
          (sum(am.numerator) filter (where am.numerator is not null and am.denominator is not null)
          / nullif(sum(am.denominator) filter (where am.numerator is not null and am.denominator is not null), 0)) * 100
      when nt.target_metric_type in ('percentage', 'rate')
        then avg(am.value_numeric)
      when nt.aggregation_method = 'average'
        then avg(am.value_numeric)
      when nt.aggregation_method = 'latest'
        then (array_agg(am.value_numeric order by am.reporting_period_end desc nulls last, am.created_at desc)
              filter (where am.value_numeric is not null))[1]
      when nt.aggregation_method = 'manual'
        then null
      else sum(am.value_numeric)
    end as actual_value,
    bool_or(am.numerator is not null and am.denominator is not null) as has_numerator_denominator
  from normalized_targets nt
  left join public.activities a
    on a.lga_id = nt.lga_id
   and a.pillar = nt.pillar
   and (
     a.status = 'PUBLISHED'
     or private.aks_hcd_current_role() = 'state_admin'
     or (private.aks_hcd_current_role() = 'lga_admin' and a.lga_id = private.aks_hcd_current_lga())
   )
  left join public.activity_measurements am
    on am.activity_id = a.id
   and am.indicator_code = nt.indicator_code
   and am.reporting_period_start >= nt.effective_period_start
   and am.reporting_period_end <= nt.effective_period_end
  group by nt.id, nt.aggregation_method, nt.target_metric_type
)
select
  nt.id as target_id,
  nt.lga_id,
  nt.lga_name,
  nt.indicator_code,
  nt.reporting_category,
  nt.pillar,
  nt.indicator_name,
  nt.normalized_catalogue_unit as catalogue_unit,
  nt.aggregation_method,
  nt.reporting_year,
  nt.effective_period_start as period_start,
  nt.effective_period_end as period_end,
  nt.baseline_year,
  nt.baseline_value,
  nt.target_value,
  nt.target_direction,
  nt.target_metric_type,
  nt.normalized_target_unit as target_unit,
  nt.target_status,
  nt.target_notes,
  nt.source_reference,
  nt.approved_by,
  nt.approved_at,
  coalesce(a.activity_count, 0) as activity_count,
  coalesce(a.measurement_count, 0) as measurement_count,
  a.actual_value,
  a.has_numerator_denominator,
  case
    when a.actual_value is null then null
    when nt.target_direction = 'higher_is_better' and nt.target_value > 0
      then (a.actual_value / nt.target_value) * 100
    when nt.target_direction = 'higher_is_better' and nt.target_value = 0 then null
    when nt.target_direction = 'lower_is_better' and a.actual_value > 0
      then (nt.target_value / a.actual_value) * 100
    when nt.target_direction = 'lower_is_better' and a.actual_value = 0
      then 100
    else null
  end as achievement_rate,
  case
    when a.actual_value is null then 'no_data'
    when nt.target_direction = 'maintain' then 'compare_to_target'
    when nt.target_direction = 'higher_is_better' and nt.target_value = 0 then 'target_zero_review'
    else 'calculated'
  end as achievement_status
from normalized_targets nt
left join actuals a on a.target_id = nt.id;

comment on view public.hcd_lga_target_performance is
'Security-invoker view computing LGA target-versus-actual performance with guaranteed non-null period_start/period_end bounds and normalized target_unit/catalogue_unit values.';

revoke all privileges on table public.hcd_lga_target_performance from public, anon, authenticated;
grant select on table public.hcd_lga_target_performance to authenticated;

commit;
