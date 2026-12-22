// The scale most Nigerian universities use. Change it here if yours differs.
export const MAX_CA = 40;
export const MAX_EXAM = 60;
const GRADES = [[70, "A"], [60, "B"], [50, "C"], [45, "D"], [40, "E"], [0, "F"]];

/** The total and grade, or nulls until both scores are in. */
export function result({ caScore, examScore }) {
  if (caScore === null || examScore === null) return { total: null, grade: null };
  const total = Math.round((caScore + examScore) * 10) / 10;
  return { total, grade: GRADES.find(([lowest]) => total >= lowest)[1] };
}
