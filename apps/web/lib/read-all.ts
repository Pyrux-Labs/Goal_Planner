const PAGE = 1000; // PostgREST max_rows

interface Page<T> {
  data: T[] | null;
  error: { message: string } | null;
}

/** Reads every page of a query that can grow past PostgREST's 1000-row cap. Throws on error. */
export async function readAll<T>(query: (from: number, to: number) => PromiseLike<Page<T>>): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await query(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE) return rows;
  }
}
