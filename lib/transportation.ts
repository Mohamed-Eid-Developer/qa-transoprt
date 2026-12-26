export type Source = { id: string; name: string; location: string; quantity: number }
export type Destination = { id: string; name: string; location: string; quantity: number }
export type TransportationProblem = { sources: Source[]; destinations: Destination[]; costs: number[][]; blockedRoutes?: boolean[][] }
export type Cell = { row: number; col: number; value: number }
export type SolverStep = {
  title: string
  detail: string
  allocation: number[][]
  row?: number
  col?: number
  quantity?: number
  remainingSupply?: number[]
  remainingDemand?: number[]
  delta?: number
  u?: number[]
  v?: number[]
  deltas?: Cell[]
  cycle?: Cell[]
  basis?: Cell[]
}
export type SolverResult = { allocation: number[][]; cost: number; steps: SolverStep[]; optimal: boolean; feasible: boolean }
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

const EPSILON = 1e-8
const blankAllocation = (rows: number, cols: number) => Array.from({ length: rows }, () => Array(cols).fill(0)) as number[][]
const clone = (matrix: number[][]) => matrix.map((row) => [...row])
const totalCost = (allocation: number[][], costs: number[][]) => allocation.reduce((sum, row, i) => sum + row.reduce((rowSum, amount, j) => rowSum + amount * (costs[i]?.[j] ?? 0), 0), 0)

export function balanceProblem(problem: TransportationProblem): TransportationProblem {
  const sources = problem.sources.map((source) => ({ ...source }))
  const destinations = problem.destinations.map((destination) => ({ ...destination }))
  const costs = sources.map((_, row) => destinations.map((__, col) => Number(problem.costs[row]?.[col] ?? 0)))
  const blockedRoutes = sources.map((_, row) => destinations.map((__, col) => Boolean(problem.blockedRoutes?.[row]?.[col])))
  const supply = sources.reduce((sum, source) => sum + Math.max(0, Number(source.quantity) || 0), 0)
  const demand = destinations.reduce((sum, destination) => sum + Math.max(0, Number(destination.quantity) || 0), 0)
  if (supply < demand) {
    sources.push({ id: 'dummy-source', name: 'Dummy Source', location: 'Balancing node', quantity: demand - supply })
    costs.push(destinations.map(() => 0))
    blockedRoutes.push(destinations.map(() => false))
  } else if (supply > demand) {
    destinations.push({ id: 'dummy-destination', name: 'Dummy Destination', location: 'Balancing node', quantity: supply - demand })
    costs.forEach((row) => row.push(0))
    blockedRoutes.forEach((row) => row.push(false))
  }
  return { sources, destinations, costs, blockedRoutes }
}

type FlowEdge = { to: number; reverse: number; capacity: number }

function findFeasibleAllocation(supply: number[], demand: number[], blocked: boolean[][]): number[][] | null {
  const rowCount = supply.length
  const colCount = demand.length
  const source = 0
  const firstRow = 1
  const firstCol = firstRow + rowCount
  const sink = firstCol + colCount
  const graph: FlowEdge[][] = Array.from({ length: sink + 1 }, () => [])
  const addEdge = (from: number, to: number, capacity: number) => {
    const forward: FlowEdge = { to, reverse: graph[to].length, capacity }
    const reverse: FlowEdge = { to: from, reverse: graph[from].length, capacity: 0 }
    graph[from].push(forward)
    graph[to].push(reverse)
    return forward
  }
  const total = supply.reduce((sum, value) => sum + value, 0)
  for (let row = 0; row < rowCount; row++) addEdge(source, firstRow + row, Math.max(0, supply[row]))
  const routeEdges: { row: number; col: number; edge: FlowEdge }[] = []
  for (let row = 0; row < rowCount; row++) for (let col = 0; col < colCount; col++) {
    if (!blocked[row]?.[col]) routeEdges.push({ row, col, edge: addEdge(firstRow + row, firstCol + col, total) })
  }
  for (let col = 0; col < colCount; col++) addEdge(firstCol + col, sink, Math.max(0, demand[col]))
  let flow = 0
  while (flow + EPSILON < total) {
    const parentNode = Array(graph.length).fill(-1)
    const parentEdge = Array(graph.length).fill(-1)
    const queue = [source]
    parentNode[source] = source
    for (let cursor = 0; cursor < queue.length && parentNode[sink] === -1; cursor++) {
      const node = queue[cursor]
      for (let index = 0; index < graph[node].length; index++) {
        const edge = graph[node][index]
        if (edge.capacity <= EPSILON || parentNode[edge.to] !== -1) continue
        parentNode[edge.to] = node
        parentEdge[edge.to] = index
        queue.push(edge.to)
        if (edge.to === sink) break
      }
    }
    if (parentNode[sink] === -1) break
    let amount = total - flow
    for (let node = sink; node !== source; node = parentNode[node]) amount = Math.min(amount, graph[parentNode[node]][parentEdge[node]].capacity)
    for (let node = sink; node !== source; node = parentNode[node]) {
      const edge = graph[parentNode[node]][parentEdge[node]]
      edge.capacity -= amount
      graph[node][edge.reverse].capacity += amount
    }
    flow += amount
  }
  if (flow + EPSILON < total) return null
  const allocation = blankAllocation(rowCount, colCount)
  for (const { row, col, edge } of routeEdges) allocation[row][col] = graph[edge.to][edge.reverse].capacity
  return allocation
}

function routeAwareInitial(problem: TransportationProblem, method: 'NWCM' | 'LCM'): SolverResult {
  const { sources, destinations, costs, blockedRoutes = [] } = balanceProblem(problem)
  const supply = sources.map((source) => source.quantity)
  const demand = destinations.map((destination) => destination.quantity)
  const allocation = blankAllocation(sources.length, destinations.length)
  const feasiblePlan = findFeasibleAllocation(supply, demand, blockedRoutes)
  if (!feasiblePlan) return { allocation, cost: 0, steps: [{ title: 'No feasible route plan', detail: 'The enabled routes cannot carry all supply to satisfy all demand. Enable one or more routes or adjust the quantities.', allocation: clone(allocation), remainingSupply: [...supply], remainingDemand: [...demand] }], optimal: false, feasible: false }

  const candidates = sources.flatMap((_, row) => destinations.map((__, col) => ({ row, col, cost: costs[row][col] })))
  if (method === 'LCM') candidates.sort((a, b) => a.cost - b.cost || a.row - b.row || a.col - b.col)
  let cursor = 0
  const steps: SolverStep[] = []
  while (supply.some((value) => value > EPSILON) && demand.some((value) => value > EPSILON)) {
    let picked: { row: number; col: number; quantity: number } | null = null
    for (; cursor < candidates.length; cursor++) {
      const { row, col } = candidates[cursor]
      if (blockedRoutes[row]?.[col] || supply[row] <= EPSILON || demand[col] <= EPSILON) continue
      const capacity = Math.min(supply[row], demand[col])
      let low = 0
      let high = capacity
      for (let iteration = 0; iteration < 42; iteration++) {
        const amount = (low + high) / 2
        const nextSupply = [...supply]
        const nextDemand = [...demand]
        nextSupply[row] -= amount
        nextDemand[col] -= amount
        if (findFeasibleAllocation(nextSupply, nextDemand, blockedRoutes)) low = amount
        else high = amount
      }
      if (low > EPSILON) { picked = { row, col, quantity: low }; cursor += 1; break }
    }
    if (!picked) break
    const { row, col } = picked
    const quantity = Math.abs(picked.quantity - Math.round(picked.quantity)) < EPSILON ? Math.round(picked.quantity) : picked.quantity
    allocation[row][col] += quantity
    supply[row] = Math.abs(supply[row] - quantity) < EPSILON ? 0 : supply[row] - quantity
    demand[col] = Math.abs(demand[col] - quantity) < EPSILON ? 0 : demand[col] - quantity
    steps.push({ title: `Allocate ${Number(quantity.toFixed(4)).toLocaleString()} units`, detail: method === 'NWCM' ? `Use the first available north-west route that preserves a feasible completion: ${sources[row].name} → ${destinations[col].name}.` : `Choose the lowest-cost available route that preserves a feasible completion: ${sources[row].name} → ${destinations[col].name} at $${costs[row][col]} per unit.`, allocation: clone(allocation), row, col, quantity, remainingSupply: [...supply], remainingDemand: [...demand] })
    cursor = 0
  }
  const feasible = supply.every((value) => value <= EPSILON) && demand.every((value) => value <= EPSILON)
  return { allocation, cost: feasible ? totalCost(allocation, costs) : 0, steps, optimal: false, feasible }
}

function initialSolution(problem: TransportationProblem, method: 'NWCM' | 'LCM'): SolverResult {
  const { sources, destinations, costs, blockedRoutes = [] } = balanceProblem(problem)
  if (blockedRoutes.some((row) => row.some(Boolean))) return routeAwareInitial(problem, method)
  const supply = sources.map((source) => source.quantity)
  const demand = destinations.map((destination) => destination.quantity)
  const allocation = blankAllocation(sources.length, destinations.length)
  const steps: SolverStep[] = []
  const addStep = (row: number, col: number, amount: number, title: string, detail: string) => {
    allocation[row][col] += amount
    supply[row] -= amount
    demand[col] -= amount
    if (Math.abs(supply[row]) < EPSILON) supply[row] = 0
    if (Math.abs(demand[col]) < EPSILON) demand[col] = 0
    steps.push({ title, detail, allocation: clone(allocation), row, col, quantity: amount, remainingSupply: [...supply], remainingDemand: [...demand] })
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
      for (const row of openRows) for (const col of openCols) if (costs[row][col] < best.cost) best = { row, col, cost: costs[row][col] }
      const amount = Math.min(supply[best.row], demand[best.col])
      addStep(best.row, best.col, amount, `Allocate ${amount} units`, `Least available cost: ${best.cost} per unit on ${sources[best.row].name} → ${destinations[best.col].name}.`)
      const supplyCleared = supply[best.row] === 0
      const demandCleared = demand[best.col] === 0
      if (supplyCleared) openRows = openRows.filter((row) => row !== best.row)
      if (demandCleared) openCols = openCols.filter((col) => col !== best.col)
    }
  }
  return { allocation, cost: totalCost(allocation, costs), steps, optimal: false, feasible: true }
}

function remainingQuantities(sources: Source[], destinations: Destination[], allocation: number[][]) {
  return {
    remainingSupply: sources.map((source, row) => Math.max(0, source.quantity - (allocation[row] ?? []).reduce((sum, amount) => sum + amount, 0))),
    remainingDemand: destinations.map((destination, col) => Math.max(0, destination.quantity - allocation.reduce((sum, row) => sum + (row[col] ?? 0), 0))),
  }
}

function modi(problem: TransportationProblem, initial: number[][]): SolverResult {
  const { sources, destinations, costs, blockedRoutes = [] } = balanceProblem(problem)
  const rowCount = sources.length
  const colCount = destinations.length
  const allocation = clone(initial)
  const basis = new Set<string>()
  const key = (row: number, col: number) => `${row},${col}`
  const parse = (value: string) => value.split(',').map(Number) as [number, number]
  const parent = Array.from({ length: rowCount + colCount }, (_, index) => index)
  const find = (value: number): number => parent[value] === value ? value : (parent[value] = find(parent[value]))
  const join = (a: number, b: number) => { const rootA = find(a); const rootB = find(b); if (rootA === rootB) return false; parent[rootA] = rootB; return true }
  const edgeJoins = (row: number, col: number) => join(row, rowCount + col)

  for (let row = 0; row < rowCount; row++) for (let col = 0; col < colCount; col++) if (allocation[row][col] > 0 && edgeJoins(row, col)) basis.add(key(row, col))
  for (let row = 0; row < rowCount; row++) for (let col = 0; col < colCount; col++) if (!blockedRoutes[row]?.[col] && basis.size < rowCount + colCount - 1 && edgeJoins(row, col)) basis.add(key(row, col))

  const { remainingSupply, remainingDemand } = remainingQuantities(sources, destinations, allocation)
  const steps: SolverStep[] = [{ title: 'Feasible starting plan', detail: 'MODI begins with a feasible least-cost allocation, then tests every enabled unused route for a cheaper improvement.', allocation: clone(allocation), remainingSupply, remainingDemand, basis: [...basis].map((entry) => { const [row, col] = parse(entry); return { row, col, value: allocation[row][col] } }) }]
  let optimal = false
  for (let iteration = 0; iteration < 100; iteration++) {
    const u: (number | undefined)[] = Array(rowCount).fill(undefined)
    const v: (number | undefined)[] = Array(colCount).fill(undefined)
    for (let seed = 0; seed < rowCount; seed++) {
      if (u[seed] !== undefined) continue
      u[seed] = 0
      let changed = true
      while (changed) {
        changed = false
        for (const entry of basis) {
          const [row, col] = parse(entry)
          if (u[row] !== undefined && v[col] === undefined) { v[col] = costs[row][col] - u[row]!; changed = true }
          else if (v[col] !== undefined && u[row] === undefined) { u[row] = costs[row][col] - v[col]!; changed = true }
        }
      }
    }
    const safeU = u.map((value) => value ?? 0)
    const safeV = v.map((value) => value ?? 0)
    const deltas: Cell[] = []
    for (let row = 0; row < rowCount; row++) for (let col = 0; col < colCount; col++) {
      if (!basis.has(key(row, col)) && !blockedRoutes[row]?.[col]) deltas.push({ row, col, value: costs[row][col] - safeU[row] - safeV[col] })
    }
    const entering = deltas.filter((cell) => cell.value < -EPSILON).sort((a, b) => a.value - b.value)[0]
    if (!entering) {
      steps.push({ title: 'Optimality confirmed', detail: 'Every enabled unused route has a non-negative opportunity cost (Δ). No allowed reallocation can lower the total cost.', allocation: clone(allocation), u: safeU, v: safeV, deltas, ...remainingQuantities(sources, destinations, allocation), basis: [...basis].map((entry) => { const [row, col] = parse(entry); return { row, col, value: allocation[row][col] } }) })
      optimal = true
      break
    }

    const adjacency = new Map<number, { node: number; cell: [number, number] }[]>()
    const addEdge = (a: number, b: number, cell: [number, number]) => { adjacency.set(a, [...(adjacency.get(a) ?? []), { node: b, cell }]); adjacency.set(b, [...(adjacency.get(b) ?? []), { node: a, cell }]) }
    for (const entry of basis) { const [row, col] = parse(entry); addEdge(row, rowCount + col, [row, col]) }
    const start = rowCount + entering.col
    const target = entering.row
    const findPath = (node: number, seen: Set<number>): [number, number][] | null => {
      if (node === target) return []
      seen.add(node)
      for (const edge of adjacency.get(node) ?? []) { if (seen.has(edge.node)) continue; const rest = findPath(edge.node, seen); if (rest) return [edge.cell, ...rest] }
      return null
    }
    const path = findPath(start, new Set())
    if (!path?.length) break
    const cycle = [[entering.row, entering.col] as [number, number], ...path]
    const minusCells = cycle.filter((_, index) => index % 2 === 1)
    const theta = Math.min(...minusCells.map(([row, col]) => allocation[row][col]))
    for (let index = 0; index < cycle.length; index++) { const [row, col] = cycle[index]; allocation[row][col] += index % 2 === 0 ? theta : -theta }
    basis.add(key(entering.row, entering.col))
    const leaving = minusCells.find(([row, col]) => allocation[row][col] < EPSILON) ?? minusCells[0]
    basis.delete(key(leaving[0], leaving[1]))
    steps.push({ title: `Iteration ${iteration + 1} · re-route ${theta} units`, detail: `Enter ${sources[entering.row].name} → ${destinations[entering.col].name} (Δ ${entering.value}). Shift ${theta} units around the closed loop to reduce total cost.`, allocation: clone(allocation), row: entering.row, col: entering.col, quantity: theta, delta: entering.value, u: safeU, v: safeV, deltas, cycle: cycle.map(([row, col], index) => ({ row, col, value: index % 2 === 0 ? 1 : -1 })), ...remainingQuantities(sources, destinations, allocation), basis: [...basis].map((entry) => { const [row, col] = parse(entry); return { row, col, value: allocation[row][col] } }) })
  }
  return { allocation, cost: totalCost(allocation, costs), steps, optimal, feasible: true }
}

export function solveTransportation(problem: TransportationProblem, method: Method): SolverResult {
  const balanced = balanceProblem(problem)
  if (!balanced.sources.length || !balanced.destinations.length) return { allocation: [], cost: 0, steps: [], optimal: false, feasible: false }
  if (method !== 'MODI') return initialSolution(problem, method)
  const starting = initialSolution(problem, 'LCM')
  if (!starting.feasible) return starting
  return modi(problem, starting.allocation)
}

export function calculate(problem: TransportationProblem) {
  const balanced = balanceProblem(problem)
  const nw = solveTransportation(problem, 'NWCM')
  const least = solveTransportation(problem, 'LCM')
  const optimized = solveTransportation(problem, 'MODI')
  return { balanced, nw, least, optimized, totalSupply: balanced.sources.reduce((sum, source) => sum + source.quantity, 0), totalDemand: balanced.destinations.reduce((sum, destination) => sum + destination.quantity, 0) }
}
