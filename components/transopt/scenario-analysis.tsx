'use client'

import { useEffect, useMemo, useState } from 'react'
import { ArrowDownRight, ArrowUpRight, Plus, RotateCcw } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { calculate, type TransportationProblem } from '@/lib/transportation'

type Scenario = { id: string; name: string; problem: TransportationProblem }
const STORAGE_KEY = 'transopt-scenarios-v1'
const copyProblem = (problem: TransportationProblem): TransportationProblem => ({
  sources: problem.sources.map((source) => ({ ...source })),
  destinations: problem.destinations.map((destination) => ({ ...destination })),
  costs: problem.costs.map((row) => [...row]),
  blockedRoutes: problem.sources.map((_, row) => problem.destinations.map((__, col) => Boolean(problem.blockedRoutes?.[row]?.[col]))),
})
const newScenario = (problem: TransportationProblem, index: number): Scenario => ({ id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, name: `Scenario ${index}`, problem: copyProblem(problem) })

function isScenarioList(value: unknown): value is Scenario[] {
  return Array.isArray(value) && value.every((item) => item && typeof item.id === 'string' && typeof item.name === 'string' && item.problem && Array.isArray(item.problem.sources) && Array.isArray(item.problem.destinations) && Array.isArray(item.problem.costs))
}

export function ScenarioAnalysisPage({ problem }: { problem: TransportationProblem }) {
  const [scenarios, setScenarios] = useState<Scenario[]>([])
  const [activeId, setActiveId] = useState('')
  const [ready, setReady] = useState(false)
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY)
      const parsed: unknown = saved ? JSON.parse(saved) : null
      if (isScenarioList(parsed) && parsed.length) {
        setScenarios(parsed)
        setActiveId(parsed[0].id)
      } else {
        const initial = newScenario(problem, 1)
        setScenarios([initial])
        setActiveId(initial.id)
      }
    } catch {
      const initial = newScenario(problem, 1)
      setScenarios([initial])
      setActiveId(initial.id)
    }
    setReady(true)
  }, [])
  useEffect(() => { if (ready) localStorage.setItem(STORAGE_KEY, JSON.stringify(scenarios)) }, [ready, scenarios])

  const active = scenarios.find((scenario) => scenario.id === activeId) ?? scenarios[0]
  const results = useMemo(() => scenarios.map((scenario) => ({ scenario, result: calculate(scenario.problem).optimized })), [scenarios])
  const baseline = results[0]?.result
  const activeResult = active ? calculate(active.problem).optimized : null
  const updateActive = (update: (current: TransportationProblem) => TransportationProblem) => {
    setScenarios((current) => current.map((scenario) => scenario.id === activeId ? { ...scenario, problem: update(scenario.problem) } : scenario))
  }
  const addScenario = () => {
    const scenario = newScenario(problem, scenarios.length + 1)
    setScenarios((current) => [...current, scenario])
    setActiveId(scenario.id)
  }
  const resetActive = () => updateActive(() => copyProblem(problem))

  if (!active) return <section className="feature-empty"><h2>Scenario analysis</h2><p>Load a transportation model to create a scenario.</p></section>

  const baseCost = baseline?.feasible ? baseline.cost : 0
  const difference = activeResult?.feasible && baseline?.feasible ? activeResult.cost - baseCost : null
  const percentage = difference !== null && baseCost ? difference / baseCost * 100 : null
  const chartData = results.map(({ scenario, result }) => ({ name: scenario.name, cost: result.feasible ? result.cost : null, status: result.feasible ? 'Calculated' : 'Infeasible' }))

  return <div className="feature-page scenario-page">
    <section className="feature-intro"><div><span className="eyebrow">WHAT-IF LAB · LIVE RECALCULATION</span><h2>Change the network, not the evidence.</h2><p>Each scenario starts from the same active model. Cost, supply, demand, and route changes are fed back into the transportation solver.</p></div><button className="primary-button" onClick={addScenario}><Plus size={14} /> Create scenario</button></section>
    <div className="scenario-tabs" role="tablist" aria-label="Scenarios">{scenarios.map((scenario) => <button key={scenario.id} role="tab" aria-selected={active.id === scenario.id} className={active.id === scenario.id ? 'is-active' : ''} onClick={() => setActiveId(scenario.id)}>{scenario.name}</button>)}</div>
    <div className="scenario-layout">
      <section className="feature-panel scenario-editor"><div className="feature-panel-heading"><div><span className="eyebrow">ACTIVE SCENARIO</span><input className="scenario-name-input" aria-label="Scenario name" value={active.name} onChange={(event) => setScenarios((current) => current.map((scenario) => scenario.id === active.id ? { ...scenario, name: event.target.value || 'Untitled scenario' } : scenario))} /></div><button className="quiet-button" onClick={resetActive}><RotateCcw size={13} /> Reset to active model</button></div>
        <div className="scenario-table-wrap"><table className="scenario-table"><thead><tr><th>Warehouse / destination</th>{active.problem.destinations.map((destination) => <th key={destination.id}>{destination.name}<small>{destination.quantity.toLocaleString()} demand</small></th>)}</tr></thead><tbody>{active.problem.sources.map((source, row) => <tr key={source.id}><th scope="row"><strong>{source.name}</strong><small><label>Supply <input aria-label={`${source.name} supply`} type="number" min="0" step="any" value={source.quantity} onChange={(event) => updateActive((current) => ({ ...current, sources: current.sources.map((item, index) => index === row ? { ...item, quantity: Math.max(0, Number(event.target.value) || 0) } : item) }))} /></label></small></th>{active.problem.destinations.map((destination, col) => {
          const blocked = Boolean(active.problem.blockedRoutes?.[row]?.[col])
          return <td key={destination.id} className={blocked ? 'route-disabled' : ''}><label className="scenario-cost"><span>$</span><input aria-label={`${source.name} to ${destination.name} unit cost`} type="number" min="0" step="any" value={active.problem.costs[row]?.[col] ?? 0} onChange={(event) => updateActive((current) => ({ ...current, costs: current.costs.map((costRow, index) => index === row ? costRow.map((cost, costIndex) => costIndex === col ? Math.max(0, Number(event.target.value) || 0) : cost) : costRow) }))} /></label><button className={`route-toggle ${blocked ? 'is-disabled' : ''}`} aria-pressed={!blocked} title={blocked ? 'Enable route' : 'Disable route'} onClick={() => updateActive((current) => ({ ...current, blockedRoutes: current.sources.map((_, sourceIndex) => current.destinations.map((__, destinationIndex) => sourceIndex === row && destinationIndex === col ? !current.blockedRoutes?.[sourceIndex]?.[destinationIndex] : Boolean(current.blockedRoutes?.[sourceIndex]?.[destinationIndex]))) }))}>{blocked ? 'Disabled' : 'Enabled'}</button></td>
        })}</tr>)}</tbody><tfoot><tr><th>Demand required</th>{active.problem.destinations.map((destination, col) => <td key={destination.id}><input aria-label={`${destination.name} demand`} type="number" min="0" step="any" value={destination.quantity} onChange={(event) => updateActive((current) => ({ ...current, destinations: current.destinations.map((item, index) => index === col ? { ...item, quantity: Math.max(0, Number(event.target.value) || 0) } : item) }))} /></td>)}</tr></tfoot></table></div>
        <p className="scenario-hint">Route toggles change solver eligibility. An infeasible network is reported instead of displaying a partial plan as a solution.</p>
      </section>
      <aside className="scenario-results"><div className="feature-panel-heading"><div><span className="eyebrow">RECALCULATED RESULT</span><h3>{activeResult?.feasible ? activeResult.optimal ? 'Optimal plan found' : 'Feasible plan' : 'No feasible plan'}</h3></div><span className={`status-chip ${activeResult?.feasible && activeResult.optimal ? 'status-optimal' : ''}`}><i />{activeResult?.feasible ? activeResult.optimal ? 'MODI optimal' : 'Feasible' : 'Infeasible'}</span></div>
        {!activeResult?.feasible ? <div className="scenario-infeasible" role="status"><strong>Enabled routes cannot satisfy all quantities.</strong><p>Try opening additional routes or rebalancing the source and destination totals. No cost comparison is shown for this scenario.</p></div> : <><div className="scenario-cost-readout"><span>TOTAL TRANSPORT COST</span><strong>${activeResult.cost.toLocaleString()}</strong><small>{activeResult.allocation.flat().reduce((sum, quantity) => sum + quantity, 0).toLocaleString()} units allocated</small></div><div className="scenario-delta">{difference === null ? <span>Comparison requires a feasible baseline scenario.</span> : <><span>VS. {scenarios[0]?.name.toUpperCase()}</span><strong className={difference <= 0 ? 'delta-good' : 'delta-bad'}>{difference <= 0 ? <ArrowDownRight size={14} /> : <ArrowUpRight size={14} />} ${Math.abs(difference).toLocaleString()}{percentage !== null ? ` (${Math.abs(percentage).toFixed(1)}%)` : ''} {difference <= 0 ? 'lower' : 'higher'}</strong></>}</div></>}
      </aside>
    </div>
    <section className="feature-panel scenario-comparison"><div className="feature-panel-heading"><div><span className="eyebrow">SCENARIO COMPARISON</span><h3>Cost across calculated plans</h3></div><span className="chart-unit">USD · recalculated by MODI</span></div><div className="feature-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={chartData} margin={{ top: 10, right: 10, left: 0, bottom: 5 }}><CartesianGrid vertical={false} stroke="rgba(243,246,250,.08)" /><XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#94a8bc', fontSize: 10 }} /><YAxis axisLine={false} tickLine={false} tick={{ fill: '#94a8bc', fontSize: 9 }} /><Tooltip contentStyle={{ background: '#172B45', border: '1px solid rgba(243,246,250,.12)', borderRadius: 8, color: '#F3F6FA' }} formatter={(value, _name, item) => [item.payload.status === 'Calculated' ? `$${Number(value).toLocaleString()}` : 'Infeasible', 'MODI result']} /><Bar dataKey="cost" radius={[5, 5, 0, 0]}>{chartData.map((item, index) => <Cell key={item.name} fill={item.status === 'Calculated' ? index === 0 ? '#42BDEB' : '#20C9B0' : '#F5B942'} />)}</Bar></BarChart></ResponsiveContainer></div><div className="scenario-result-list">{results.map(({ scenario, result }) => <div key={scenario.id}><span>{scenario.name}</span><strong>{result.feasible ? `$${result.cost.toLocaleString()}` : 'Infeasible'}</strong><small>{result.feasible ? result.optimal ? 'Optimality confirmed' : 'Feasible' : 'No complete allocation'}</small></div>)}</div></section>
  </div>
}

export function SensitivityAnalysisPage({ problem }: { problem: TransportationProblem }) {
  const [row, setRow] = useState(0)
  const [col, setCol] = useState(0)
  const [override, setOverride] = useState('')
  const original = useMemo(() => calculate(problem).optimized, [problem])
  const originalCost = problem.costs[row]?.[col] ?? 0
  const modifiedCost = override.trim() ? Number(override) : originalCost
  const valid = Number.isFinite(modifiedCost) && modifiedCost >= 0
  const modifiedProblem = useMemo(() => ({ ...problem, costs: problem.costs.map((line, rowIndex) => line.map((cost, colIndex) => rowIndex === row && colIndex === col ? modifiedCost : cost)) }), [problem, row, col, modifiedCost])
  const modified = useMemo(() => valid ? calculate(modifiedProblem).optimized : null, [modifiedProblem, valid])
  const costDelta = original.feasible && modified?.feasible ? modified.cost - original.cost : null
  const chartData = [{ name: 'Original', cost: original.feasible ? original.cost : null }, { name: 'Modified', cost: modified?.feasible ? modified.cost : null }]
  const selectedSource = problem.sources[row]
  const selectedDestination = problem.destinations[col]

  return <div className="feature-page sensitivity-page">
    <section className="feature-intro"><div><span className="eyebrow">SENSITIVITY ANALYSIS · ROUTE COST</span><h2>Test a cost change against a fresh solve.</h2><p>The modified side is recalculated from a copy of the current model. The original model remains unchanged.</p></div></section>
    <section className="feature-panel sensitivity-controls"><label><span>Warehouse</span><select value={row} onChange={(event) => { setRow(Number(event.target.value)); setOverride('') }}>{problem.sources.map((source, index) => <option key={source.id} value={index}>{source.name}</option>)}</select></label><label><span>Destination</span><select value={col} onChange={(event) => { setCol(Number(event.target.value)); setOverride('') }}>{problem.destinations.map((destination, index) => <option key={destination.id} value={index}>{destination.name}</option>)}</select></label><label><span>Modified cost per unit</span><input type="number" min="0" step="any" value={override || originalCost} onChange={(event) => setOverride(event.target.value)} /></label><button className="quiet-button" onClick={() => setOverride('')}><RotateCcw size={13} /> Reset</button><p>Editing {selectedSource?.name} → {selectedDestination?.name}; current cost is ${originalCost} per unit.</p></section>
    {!valid && <p className="feature-error" role="alert">Enter a non-negative numeric route cost to recalculate this case.</p>}
    <div className="sensitivity-results">{[{ title: 'Original model', result: original, allocation: original.allocation }, { title: 'Modified model', result: modified, allocation: modified?.allocation ?? [] }].map(({ title, result, allocation }) => <section className="feature-panel sensitivity-result" key={title}><span className="eyebrow">{title.toUpperCase()}</span><strong className="sensitivity-cost">{result?.feasible ? `$${result.cost.toLocaleString()}` : 'No feasible result'}</strong><span className={`status-chip ${result?.optimal ? 'status-optimal' : ''}`}><i />{result?.feasible ? result.optimal ? 'Optimality confirmed' : 'Feasible plan' : 'Infeasible'}</span><div className="mini-allocation"><span>ALLOCATION ON SELECTED ROUTE</span><b>{allocation[row]?.[col] ?? 0} units</b><small>Across {allocation.flat().reduce((sum, amount) => sum + amount, 0).toLocaleString()} total units</small></div></section>)}</div>
    <section className="feature-panel"><div className="feature-panel-heading"><div><span className="eyebrow">ACTUAL SOLVER OUTPUT</span><h3>Cost comparison</h3></div>{costDelta !== null && <strong className={costDelta <= 0 ? 'delta-good' : 'delta-bad'}>{costDelta > 0 ? '+' : ''}${costDelta.toLocaleString()} vs original</strong>}</div><div className="feature-chart short-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={chartData} margin={{ top: 12, right: 16, left: 6, bottom: 4 }}><CartesianGrid vertical={false} stroke="rgba(243,246,250,.08)" /><XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#94a8bc', fontSize: 10 }} /><YAxis axisLine={false} tickLine={false} tick={{ fill: '#94a8bc', fontSize: 9 }} /><Tooltip contentStyle={{ background: '#172B45', border: '1px solid rgba(243,246,250,.12)', borderRadius: 8, color: '#F3F6FA' }} formatter={(value) => [`$${Number(value).toLocaleString()}`, 'Total cost']} /><Bar dataKey="cost" radius={[5, 5, 0, 0]}>{chartData.map((item, index) => <Cell key={item.name} fill={index ? '#20C9B0' : '#42BDEB'} />)}</Bar></BarChart></ResponsiveContainer></div><p className="sensitivity-note"><strong>Interpretation:</strong> Actual values above come from recalculating the transportation model. A route-cost change can alter allocations and the optimal basis; this view does not infer a theoretical allowable range.</p></section>
  </div>
}
