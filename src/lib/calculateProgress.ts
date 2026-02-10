import { supabase } from './supabase';   // adjust path if your supabase file lives elsewhere

/**
 * Returns % completion   (= photos)  and % checked for a job.
 * - Dedupe by sor_code   (VOIDCLEAN duplicates no longer hurt)
 * - Accepts either after_pics OR (after_near_pics & after_far_pics)
 * - Keeps the special “90 % rule” for partial VOIDCLEAN completion
 */
export async function calculateProgress(
  jobId: string
): Promise<{ completion: number; checkedPercent: number }> {
  const { data: rows, error } = await supabase
    .from('specification')
    .select(
      'sor_code, after_pics, after_near_pics, after_far_pics, checked, code_omitted'
    )
    .eq('job_id', jobId)
    .limit(10_000);        // > PostgREST default cap

  if (error || !rows?.length) return { completion: 0, checkedPercent: 0 };

  // ── 1 ▸ ignore omitted rows
  const usable = rows.filter(r => r.code_omitted !== 'O');

  // ── 2 ▸ collapse duplicates  (one entry / SOR)
  const aggregated = new Map<
    string,
    { after: boolean; checked: boolean }
  >();

  for (const r of usable) {
    const key = r.sor_code.trim().toLowerCase();
    const prev = aggregated.get(key) ?? { after: false, checked: false };

    aggregated.set(key, {
      after:
        prev.after ||
        !!r.after_pics ||
        (!!r.after_near_pics && !!r.after_far_pics),
      checked: prev.checked || r.checked != null,
    });
  }

  const list          = Array.from(aggregated.values());
  const total         = list.length;
  const completed     = list.filter(r => r.after).length;
  const checkedCount  = list.filter(r => r.checked).length;

  // ── 3 ▸ keep your special “90 % rule”
  const keys          = Array.from(aggregated.keys());
  const voidRows      = list.filter((_, i) => keys[i].includes('voidclean'));
  const nonVoidRows   = total - voidRows.length;
  const voidDone      = voidRows.filter(r => r.after).length;
  const nonVoidDone   = completed - voidDone;

  let completion: number;
  if (
    voidRows.length &&
    nonVoidRows > 0 &&
    nonVoidDone === nonVoidRows &&
    voidDone < voidRows.length
  ) {
    completion = 90;
  } else {
    completion = Math.round((completed / total) * 100);
  }

  const checkedPercent = Math.round((checkedCount / total) * 100);
  // If a surveyor has verified every item, treat the job as fully complete
  if (checkedPercent === 100) completion = 100;
  return { completion, checkedPercent };
}
