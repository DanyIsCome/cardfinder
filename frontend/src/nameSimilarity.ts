// Damerau-Levenshtein distance (optimal string alignment variant): the number of single-letter
// insertions, deletions, substitutions and swaps of two adjacent letters between a and b.
// Swaps count as one typo, so "sol rnig" is 1 away from "sol ring".
export function editDistance(a: string, b: string): number {
  // rows[i][j]: distance between the first i letters of a and the first j letters of b.
  const rows: number[][] = Array.from({ length: a.length + 1 }, (_, i) =>
    Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)),
  )
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      const best = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + cost)
      const isSwap = i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]
      rows[i][j] = isSwap ? Math.min(best, rows[i - 2][j - 2] + 1) : best
    }
  }
  return rows[a.length][b.length]
}

// Closest names to the query first (case ignored); equally close names keep their order.
export function rankBySimilarity(query: string, names: readonly string[]): string[] {
  const target = query.toLowerCase()
  const distanceOf = new Map(names.map((name) => [name, editDistance(target, name.toLowerCase())]))
  return [...names].sort((first, second) => distanceOf.get(first)! - distanceOf.get(second)!)
}
