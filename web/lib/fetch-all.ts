/** Rows per request: the API never returns more than 1000 rows at once. */
const PAGE = 1000;
/** Requests sent at the same time (the price list needs 3); an extra one past the end just comes back empty. */
const AT_ONCE = 3;

type Page<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>;

/**
 * Reads every row of a query, a page at a time (the price list has about 2000 items).
 * `page` builds the query for rows from..to (inclusive); order it by a unique column so pages don't overlap.
 */
export async function fetchAll<T>(page: (from: number, to: number) => Page<T>): Promise<{ data: T[]; error: { message: string } | null }> {
  const rows: T[] = [];
  for (let start = 0; ; start += AT_ONCE * PAGE) {
    const pages = await Promise.all(
      Array.from({ length: AT_ONCE }, (_, n) => page(start + n * PAGE, start + (n + 1) * PAGE - 1)),
    );
    for (const { data, error } of pages) {
      if (error) return { data: rows, error };
      rows.push(...(data ?? []));
      if (!data || data.length < PAGE) return { data: rows, error: null };
    }
  }
}
