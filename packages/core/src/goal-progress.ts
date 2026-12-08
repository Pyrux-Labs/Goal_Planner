export interface GoalProgress {
  /** 0..1: done over due so far. */
  ratio: number;
  kind: "completion" | "empty";
  done: number;
  expected: number;
}
