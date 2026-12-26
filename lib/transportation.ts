export type Source = { id: string; name: string; location: string; quantity: number }
export type Destination = { id: string; name: string; location: string; quantity: number }
export type TransportationProblem = { sources: Source[]; destinations: Destination[]; costs: number[][] }
export type Cell = { row: number; col: number; value: number }
export type SolverStep = {
  title: string
  detail: string
  allocation: number[][]
  row?: number
  col?: number
  delta?: number
  u?: number[]
  v?: number[]
  deltas?: Cell[]
}
export type SolverResult = { allocation: number[][]; cost: number; steps: SolverStep[]; optimal: boolean }
export type Method = 'NWCM' | 'LCM' | 'MODI'

export const sampleProblem: TransportationProblem = {
  sources: [
    { id: 's1', name: 'Warehouse A', location: 'Rotterdam', quantity: 120 },
    { id: 's2', name: 'Warehouse B', location: 'Antwerp', quantity: 80 },
    { id: 's3', name: 'Warehouse C', location: 'Hamburg', quantity: 100 },
  ],
  destinations: [
    { id: 'd1', name: 'Destination X', location: 'Berlin', quantity: 90 },
    { id: 'd2', name: 'Destination Y', location: 'Munich', quantity: 110 },
    { id: 'd3', name: 'Destination Z', location: 'Prague', quantity: 100 },
  ],
  costs: [[8, 6, 10], [9, 12, 13], [14, 9, 16]],
}

export function balanceProblem(problem: TransportationProblem): TransportationProblem {
  const sources = problem.sources.map((source) => ({ ...source }))
  const destinations = problem.destinations.map((destination) => ({ ...destination }))
  const costs = sources.map((_, row) => destinations.map((__, col) => Number(problem.costs[row]?.[col] ?? 0)))
  const supply = sources.reduce((sum, source) => sum + Math.max(0, Number(source.quantity) || 0), 0)
  const demand = destinations.reduce((sum, destination) => sum + Math.max(0, Number(destination.quantity) || 0), 0)
  if (supply < demand) {
    sources.push({ id: 'dummy-source', name: 'Dummy Source', location: 'Balancing node', quantity: demand - supply })
    costs.push(destinations.map(() => 0))
  } else if (supply > demand) {
    destinations.push({ id: 'dummy-destination', name: 'Dummy Destination', location: 'Balancing node', quantity: supply - demand })
    costs.forEach((row) => row.push(0))
  }
  return { sources, destinations, costs }
}

const blankAllocation = (rows: number, cols: number) => Array.from({ length: rows }, () => Array(cols).fill(0)) as number[][]
const clone = (matrix: number[][]) => matrix.map((row) => [...row])
const totalCost = (allocation: number[][], costs: number[][]) => allocation.reduce((sum, row, i) => sum + row.reduce((rowSum, amount, j) => rowSum + amount * costs[i][j], 0), 0)

function initialSolution(problem: TransportationProblem, method: 'NWCM' | 'LCM'): SolverResult {
  const { sources, destinations, costs } = balanceProblem(problem)
  const supply = sources.map((source) => source.quantity)
  const demand = destinations.map((destination) => destination.quantity)
  const allocation = blankAllocation(sources.length, destinations.length)
  const steps: SolverStep[] = []
  const addStep = (row: number, col: number, amount: number, title: string, detail: string) => {
    allocation[row][col] += amount
    supply[row] -= amount
    demand[col] -= amount
    steps.push({ title, detail, allocation: clone(allocation), row, col })
  }

  if (method === 'NWCM') {
    let row = 0
    let col = 0
    while (row < supply.length && col < demand.length) {
      const amount = Math.min(supply[row], demand[col])
      addStep(row, col, amount, `Allocate ${amount} units`, `North-west corner: place the largest feasible shipment in ${sources[row].name} → ${destinations[col].name}.`)
      const supplyCleared = supply[row] === 0
      const demandCleared = demand[col] === 0
      if (supplyCleared) row += 1
      if (demandCleared) col += 1
    }
  } else {
    let openRows = supply.map((_, index) => index)
    let openCols = demand.map((_, index) => index)
    while (openRows.length && openCols.length) {
      let best = { row: openRows[0], col: openCols[0], cost: Number.POSITIVE_INFINITY }
      for (const row of openRows) for (const col of openCols) {
        if (costs[row][col] < best.cost) best = { row, col, cost: costs[row][col] }
      }
      const amount = Math.min(supply[best.row], demand[best.col])
      addStep(best.row, best.col, amount, `Allocate ${amount} units`, `Least available cost: ${best.cost} per unit on ${sources[best.row].name} → ${destinations[best.col].name}.`)
      const supplyCleared = supply[best.row] === 0
      const demandCleared = demand[best.col] === 0
      if (supplyCleared) openRows = openRows.filter((row) => row !== best.row)
      if (demandCleared) openCols = openCols.filter((col) => col !== best.col)
    }
  }
  return { allocation, cost: totalCost(allocation, costs), steps, optimal: false }
}

function modi(problem: TransportationProblem, initial: number[][]): SolverResult {
  const { sources, destinations, costs } = balanceProblem(problem)
  const rowCount = sources.length
  const colCount = destinations.length
  const allocation = clone(initial)
  const basis = new Set<string>()
  const key = (row: number, col: number) => `${row},${col}`
  const parse = (value: string) => value.split(',').map(Number) as [number, number]
  const parent = Array.from({ length: rowCount + colCount }, (_, index) => index)
  const find = (value: number): number => parent[value] === value ? value : (parent[value] = find(parent[value]))
  const join = (a: number, b: number) => {
    const rootA = find(a)
    const rootB = find(b)
    if (rootA === rootB) return false
    parent[rootA] = rootB
    return true
  }
  const edgeJoins = (row: number, col: number) => join(row, rowCount + col)

  for (let row = 0; row < rowCount; row++) for (let col = 0; col < colCount; col++) {
    if (allocation[row][col] > 0 && edgeJoins(row, col)) basis.add(key(row, col))
  }
  for (let row = 0; row < rowCount; row++) for (let col = 0; col < colCount; col++) {
    if (basis.size < rowCount + colCount - 1 && edgeJoins(row, col)) basis.add(key(row, col))
  }

  const steps: SolverStep[] = [{ title: 'Feasible starting plan', detail: 'MODI begins with a feasible least-cost allocation, then tests every unused route for a cheaper improvement.', allocation: clone(allocation) }]
  let optimal = false
  for (let iteration = 0; iteration < 100; iteration++) {
    const u: (number | undefined)[] = Array(rowCount).fill(undefined)
    const v: (number | undefined)[] = Array(colCount).fill(undefined)
    u[0] = 0
    let changed = true
    while (changed) {
      changed = false
      for (const entry of basis) {
        const [row, col] = parse(entry)
        if (u[row] !== undefined && v[col] === undefined) { v[col] = costs[row][col] - u[row]!; changed = true }
        else if (v[col] !== undefined && u[row] === undefined) { u[row] = costs[row][col] - v[col]!; changed = true }
      }
    }
    const safeU = u.map((value) => value ?? 0)
    const safeV = v.map((value) => value ?? 0)
    const deltas: Cell[] = []
    for (let row = 0; row < rowCount; row++) for (let col = 0; col < colCount; col++) {
      if (!basis.has(key(row, col))) deltas.push({ row, col, value: costs[row][col] - safeU[row] - safeV[col] })
    }
    const entering = deltas.filter((cell) => cell.value < -1e-8).sort((a, b) => a.value - b.value)[0]
    if (!entering) {
      steps.push({ title: 'Optimality confirmed', detail: 'Every unused route has a non-negative opportunity cost (Δ). No reallocation can lower the total cost.', allocation: clone(allocation), u: safeU, v: safeV, deltas })
      optimal = true
      break
    }

    const adjacency = new Map<number, { node: number; cell: [number, number] }[]>()
    const addEdge = (a: number, b: number, cell: [number, number]) => {
      adjacency.set(a, [...(adjacency.get(a) ?? []), { node: b, cell }])
      adjacency.set(b, [...(adjacency.get(b) ?? []), { node: a, cell }])
    }
    for (const entry of basis) {
      const [row, col] = parse(entry)
      addEdge(row, rowCount + col, [row, col])
    }
    const start = rowCount + entering.col
    const target = entering.row
    const findPath = (node: number, seen: Set<number>): [number, number][] | null => {
      if (node === target) return []
      seen.add(node)
      for (const edge of adjacency.get(node) ?? []) {
        if (seen.has(edge.node)) continue
        const rest = findPath(edge.node, seen)
        if (rest) return [edge.cell, ...rest]
      }
      return null
    }
    const path = findPath(start, new Set())
    if (!path?.length) break
    const cycle: [number, number][] = [[entering.row, entering.col], ...path]
    const minusCells = cycle.filter((_, index) => index % 2 === 1)
    const theta = Math.min(...minusCells.map(([row, col]) => allocation[row][col]))
    for (let index = 0; index < cycle.length; index++) {
      const [row, col] = cycle[index]
      allocation[row][col] += index % 2 === 0 ? theta : -theta
    }
    basis.add(key(entering.row, entering.col))
    const leaving = minusCells.find(([row, col]) => allocation[row][col] < 1e-8) ?? minusCells[0]
    basis.delete(key(leaving[0], leaving[1]))
    steps.push({
      title: `Iteration ${iteration + 1} · re-route ${theta} units`,
      detail: `Enter ${sources[entering.row].name} → ${destinations[entering.col].name} (Δ ${entering.value}). Shift ${theta} units around the closed loop to reduce total cost.`,
      allocation: clone(allocation), row: entering.row, col: entering.col, delta: entering.value, u: safeU, v: safeV, deltas,
    })
  }
  return { allocation, cost: totalCost(allocation, costs), steps, optimal }
}

export function solveTransportation(problem: TransportationProblem, method: Method): SolverResult {
  const balanced = balanceProblem(problem)
  if (!balanced.sources.length || !balanced.destinations.length) return { allocation: [], cost: 0, steps: [], optimal: false }
  if (method !== 'MODI') return initialSolution(problem, method)
  const starting = initialSolution(problem, 'LCM')
  return modi(problem, starting.allocation)
}

export function calculate(problem: TransportationProblem) {
  const balanced = balanceProblem(problem)
  const nw = solveTransportation(problem, 'NWCM')
  const least = solveTransportation(problem, 'LCM')
  const optimized = solveTransportation(problem, 'MODI')
  return { balanced, nw, least, optimized, totalSupply: balanced.sources.reduce((sum, source) => sum + source.quantity, 0), totalDemand: balanced.destinations.reduce((sum, destination) => sum + destination.quantity, 0) }
}
