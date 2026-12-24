type Answer = { data: unknown; error: { message: string } | null };

/** What a read brought. A failed one throws: "nothing here" would be a lie. */
export function must<A extends Answer>(answer: A): Extract<A, { error: null }>["data"] {
  if (answer.error) throw new Error(answer.error.message);
  return answer.data as Extract<A, { error: null }>["data"];
}
