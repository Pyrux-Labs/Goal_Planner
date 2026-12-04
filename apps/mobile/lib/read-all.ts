const PAGE = 1000; // PostgREST caps responses at 1000 rows

interface PageResult<T> {
  data: T[] | null;
  error: { message: string } | null;
}

/** Reads every page of a ranged query. */
export async function readAll<T>(page: (from: number, to: number) => PromiseLike<PageResult<T>>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    out.push(...(data ?? []));
    if (!data || data.length < PAGE) return out;
  }
}
