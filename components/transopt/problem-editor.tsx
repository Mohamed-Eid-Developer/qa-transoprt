'use client'

import { useMemo, useState } from 'react'
import { ArrowLeft, ArrowRight, Check, CircleHelp, FileUp, Plus, RotateCcw, Trash2 } from 'lucide-react'
import type { TransportationProblem } from '@/lib/transportation'

type Props = { problem: TransportationProblem; setProblem: (problem: TransportationProblem) => void; onDone: () => void; onImport: () => void }
const steps = ['Supply sources', 'Demand points', 'Cost matrix', 'Review']

export function ProblemEditor({ problem, setProblem, onDone, onImport }: Props) {
  const [step, setStep] = useState(0)
  const totalSupply = problem.sources.reduce((sum, source) => sum + source.quantity, 0)
  const totalDemand = problem.destinations.reduce((sum, destination) => sum + destination.quantity, 0)

  const updateSource = (index: number, key: 'name' | 'location' | 'quantity', value: string) => {
    const sources = problem.sources.map((source, i) => i === index ? { ...source, [key]: key === 'quantity' ? Math.max(0, Number(value) || 0) : value } : source)
    setProblem({ ...problem, sources })
  }
  const updateDestination = (index: number, key: 'name' | 'location' | 'quantity', value: string) => {
    const destinations = problem.destinations.map((destination, i) => i === index ? { ...destination, [key]: key === 'quantity' ? Math.max(0, Number(value) || 0) : value } : destination)
    setProblem({ ...problem, destinations })
  }
  const updateCost = (row: number, col: number, value: string) => {
    const costs = problem.costs.map((line) => [...line])
    costs[row][col] = Math.max(0, Number(value) || 0)
    setProblem({ ...problem, costs })
  }
  const addSource = () => {
    const index = problem.sources.length + 1
    setProblem({ ...problem, sources: [...problem.sources, { id: `s${Date.now()}`, name: `Warehouse ${String.fromCharCode(64 + index)}`, location: 'New location', quantity: 0 }], costs: [...problem.costs, problem.destinations.map(() => 0)] })
  }
  const addDestination = () => {
    const index = problem.destinations.length + 1
    setProblem({ ...problem, destinations: [...problem.destinations, { id: `d${Date.now()}`, name: `Destination ${index}`, location: 'New region', quantity: 0 }], costs: problem.costs.map((row) => [...row, 0]) })
  }
  const removeSource = (index: number) => {
    if (problem.sources.length <= 1) return
    setProblem({ ...problem, sources: problem.sources.filter((_, i) => i !== index), costs: problem.costs.filter((_, i) => i !== index) })
  }
  const removeDestination = (index: number) => {
    if (problem.destinations.length <= 1) return
    setProblem({ ...problem, destinations: problem.destinations.filter((_, i) => i !== index), costs: problem.costs.map((row) => row.filter((_, i) => i !== index)) })
  }

  return (
    <section className="editor-shell">
      <div className="editor-heading">
        <div><span className="eyebrow">PROBLEM BUILDER</span><h2>Shape your network</h2><p>Define the supply, demand, and route costs. Your model updates as you edit.</p></div>
        <div className="editor-heading-actions"><button className="outline-button" onClick={onImport}><FileUp size={14} /> Import Excel / PDF</button><button className="quiet-button" onClick={() => window.dispatchEvent(new CustomEvent('transopt:reset'))}><RotateCcw size={15} /> Load sample</button></div>
      </div>
      <div className="wizard-track" aria-label="Problem setup steps">
        {steps.map((label, index) => <button key={label} className={`wizard-step ${step === index ? 'current' : ''} ${index < step ? 'complete' : ''}`} onClick={() => setStep(index)}><span>{index < step ? <Check size={13} /> : `0${index + 1}`}</span><b>{label}</b></button>)}
      </div>
      <div className="editor-panel">
        {step === 0 && <>
          <div className="section-title-row"><div><h3>Supply sources</h3><p>Warehouses and their available inventory.</p></div><div className="total-pill">Total supply <strong>{totalSupply.toLocaleString()} <small>units</small></strong></div></div>
          <div className="entry-list">
            {problem.sources.map((source, index) => <div className="entry-row" key={source.id}><div className="entry-index">{String.fromCharCode(65 + index)}</div><label><span>Source name</span><input aria-label={`Source ${index + 1} name`} value={source.name} onChange={(event) => updateSource(index, 'name', event.target.value)} /></label><label><span>Location</span><input aria-label={`Source ${index + 1} location`} value={source.location} onChange={(event) => updateSource(index, 'location', event.target.value)} /></label><label className="quantity-field"><span>Supply (units)</span><input aria-label={`Source ${index + 1} supply`} type="number" min="0" value={source.quantity} onChange={(event) => updateSource(index, 'quantity', event.target.value)} /></label><button className="icon-quiet" onClick={() => removeSource(index)} aria-label={`Remove ${source.name}`}><Trash2 size={16} /></button></div>)}
          </div>
          <button className="add-row-button" onClick={addSource}><Plus size={15} /> Add supply source</button>
        </>}
        {step === 1 && <>
          <div className="section-title-row"><div><h3>Demand points</h3><p>Destinations with the quantity they need to receive.</p></div><div className="total-pill">Total demand <strong>{totalDemand.toLocaleString()} <small>units</small></strong></div></div>
          <div className="entry-list">
            {problem.destinations.map((destination, index) => <div className="entry-row" key={destination.id}><div className="entry-index destination-index">{String.fromCharCode(88 + index)}</div><label><span>Destination name</span><input aria-label={`Destination ${index + 1} name`} value={destination.name} onChange={(event) => updateDestination(index, 'name', event.target.value)} /></label><label><span>Location</span><input aria-label={`Destination ${index + 1} location`} value={destination.location} onChange={(event) => updateDestination(index, 'location', event.target.value)} /></label><label className="quantity-field"><span>Demand (units)</span><input aria-label={`Destination ${index + 1} demand`} type="number" min="0" value={destination.quantity} onChange={(event) => updateDestination(index, 'quantity', event.target.value)} /></label><button className="icon-quiet" onClick={() => removeDestination(index)} aria-label={`Remove ${destination.name}`}><Trash2 size={16} /></button></div>)}
          </div>
          <button className="add-row-button" onClick={addDestination}><Plus size={15} /> Add destination</button>
        </>}
        {step === 2 && <>
          <div className="section-title-row"><div><h3>Transportation costs</h3><p>Enter the per-unit cost of moving goods along each route.</p></div><div className="total-pill">COST UNIT <strong><small>$ / unit</small></strong></div></div>
          <div className="cost-table-wrap"><table className="cost-table"><thead><tr><th>Source</th>{problem.destinations.map((destination) => <th key={destination.id}>{destination.name}</th>)}</tr></thead><tbody>{problem.sources.map((source, row) => <tr key={source.id}><th scope="row"><span className="source-dot" />{source.name}</th>{problem.destinations.map((destination, col) => <td key={destination.id}><label className="cost-input"><span className="sr-only">Cost from {source.name} to {destination.name}</span><span>$</span><input type="number" min="0" value={problem.costs[row]?.[col] ?? 0} onChange={(event) => updateCost(row, col, event.target.value)} /></label></td>)}</tr>)}</tbody></table></div>
          <p className="helper-line"><CircleHelp size={14} /> A zero cost is allowed and may represent a dummy balancing route.</p>
        </>}
        {step === 3 && <>
          <div className="section-title-row"><div><h3>Review model</h3><p>Check the totals before choosing a solving method.</p></div><span className="status-chip"><i /> Ready to solve</span></div>
          <div className="review-totals"><div><span>TOTAL SUPPLY</span><strong>{totalSupply.toLocaleString()} <small>units</small></strong></div><div className="balance-symbol">⇄</div><div><span>TOTAL DEMAND</span><strong>{totalDemand.toLocaleString()} <small>units</small></strong></div></div>
          {totalSupply !== totalDemand ? <div className="balance-notice"><div className="balance-notice-mark">⇄</div><div><strong>Automatic balancing will be applied</strong><p>{totalSupply < totalDemand ? `A Dummy Source will provide ${(totalDemand - totalSupply).toLocaleString()} units at zero cost.` : `A Dummy Destination will absorb ${(totalSupply - totalDemand).toLocaleString()} surplus units at zero cost.`}</p></div></div> : <div className="balanced-notice"><Check size={16} /><div><strong>Your model is balanced</strong><p>Supply and demand match, so no dummy route is required.</p></div></div>}
          <div className="review-meta"><span>{problem.sources.length} supply sources</span><span>{problem.destinations.length} demand points</span><span>{problem.sources.length * problem.destinations.length} routes</span></div>
        </>}
      </div>
      <div className="wizard-actions"><button className="quiet-button" onClick={() => setStep(Math.max(0, step - 1))} disabled={step === 0}><ArrowLeft size={15} /> Previous</button><span>STEP {step + 1} <i>/</i> 04</span>{step < 3 ? <button className="primary-button" onClick={() => setStep(Math.min(3, step + 1))}>Continue <ArrowRight size={15} /></button> : <button className="primary-button" onClick={onDone}>Open solver <ArrowRight size={15} /></button>}</div>
    </section>
  )
}

export function CostMatrix({ problem, setProblem, allocation = [] }: { problem: TransportationProblem; setProblem: Props['setProblem']; allocation?: number[][] }) {
  const [mode, setMode] = useState<'standard' | 'heatmap'>('standard')
  const [selected, setSelected] = useState<{ row: number; col: number } | null>(null)
  const update = (row: number, col: number, value: string) => {
    const costs = problem.costs.map((line) => [...line])
    costs[row][col] = Math.max(0, Number(value) || 0)
    setProblem({ ...problem, costs })
  }
  const costRange = useMemo(() => {
    const values = problem.costs.flat().filter((value) => Number.isFinite(value))
    return { min: values.length ? Math.min(...values) : 0, max: values.length ? Math.max(...values) : 0 }
  }, [problem.costs])
  const selectedInfo = selected ? {
    source: problem.sources[selected.row],
    destination: problem.destinations[selected.col],
    cost: problem.costs[selected.row]?.[selected.col] ?? 0,
    quantity: allocation[selected.row]?.[selected.col] ?? 0,
  } : null
  const heatClass = (cost: number) => {
    const spread = costRange.max - costRange.min
    const position = spread ? (cost - costRange.min) / spread : 0
    return position < .34 ? 'heatmap-low' : position < .68 ? 'heatmap-medium' : 'heatmap-high'
  }
  return <div className="matrix-sheet">
    <div className="matrix-toolbar"><div><span className="eyebrow">EDITABLE MODEL · CALCULATED ALLOCATION</span><h3>Route cost matrix</h3></div><div className="matrix-view-toggle" role="group" aria-label="Matrix display mode"><button className={mode === 'standard' ? 'is-active' : ''} aria-pressed={mode === 'standard'} onClick={() => setMode('standard')}>Standard</button><button className={mode === 'heatmap' ? 'is-active' : ''} aria-pressed={mode === 'heatmap'} onClick={() => setMode('heatmap')}>Cost heatmap</button></div><span className="matrix-unit">All costs per unit · USD</span></div>
    {mode === 'standard' ? <div className="cost-table-wrap"><table className="cost-table"><thead><tr><th>Supply source</th>{problem.destinations.map((destination) => <th key={destination.id}>{destination.name}<small>{destination.location}</small></th>)}</tr></thead><tbody>{problem.sources.map((source, row) => <tr key={source.id}><th scope="row"><span className="source-dot" />{source.name}<small>{source.quantity.toLocaleString()} units available</small></th>{problem.destinations.map((destination, col) => <td key={destination.id}><label className="cost-input"><span className="sr-only">Cost from {source.name} to {destination.name}</span><span>$</span><input type="number" min="0" value={problem.costs[row]?.[col] ?? 0} onChange={(event) => update(row, col, event.target.value)} /></label></td>)}</tr>)}</tbody><tfoot><tr><th>Demand required</th>{problem.destinations.map((destination) => <td key={destination.id}>{destination.quantity.toLocaleString()} <small>units</small></td>)}</tr></tfoot></table></div> : <div className="cost-table-wrap"><table className="cost-table heatmap-table"><thead><tr><th>Supply source</th>{problem.destinations.map((destination) => <th key={destination.id}>{destination.name}<small>{destination.location}</small></th>)}</tr></thead><tbody>{problem.sources.map((source, row) => <tr key={source.id}><th scope="row">{source.name}<small>{source.quantity.toLocaleString()} units available</small></th>{problem.destinations.map((destination, col) => {
      const cost = problem.costs[row]?.[col] ?? 0
      const amount = allocation[row]?.[col] ?? 0
      const blocked = Boolean(problem.blockedRoutes?.[row]?.[col])
      return <td key={destination.id}><button className={`heatmap-cell ${heatClass(cost)} ${amount ? 'has-allocation' : ''} ${blocked ? 'is-route-blocked' : ''} ${selected?.row === row && selected.col === col ? 'is-selected' : ''}`} title={`${source.name} → ${destination.name} · $${cost}/unit · ${amount} units allocated${blocked ? ' · route disabled' : ''}`} aria-label={`${source.name} to ${destination.name}: unit cost ${cost}, allocation ${amount} units${blocked ? ', route disabled' : ''}`} aria-pressed={selected?.row === row && selected.col === col} onClick={() => setSelected({ row, col })}><strong>${cost}</strong><small>{blocked ? 'Disabled' : amount ? `${amount.toLocaleString()} units` : 'Unused'}</small></button></td>
    })}</tr>)}</tbody><tfoot><tr><th>Demand required</th>{problem.destinations.map((destination) => <td key={destination.id}>{destination.quantity.toLocaleString()} <small>units</small></td>)}</tr></tfoot></table></div>}
    {mode === 'heatmap' && <><div className="heatmap-legend"><span><i className="heatmap-low" /> Lower cost</span><span><i className="heatmap-medium" /> Mid-range</span><span><i className="heatmap-high" /> Higher cost</span><span><i className="heatmap-allocated" /> Allocated cell</span><span><i className="heatmap-unused" /> Unused route</span></div>{selectedInfo && <div className="heatmap-inspector"><div><span className="eyebrow">SELECTED ROUTE</span><strong>{selectedInfo.source?.name} → {selectedInfo.destination?.name}</strong></div><div><span>UNIT COST</span><strong>${selectedInfo.cost}</strong></div><div><span>CALCULATED ALLOCATION</span><strong>{selectedInfo.quantity.toLocaleString()} units</strong></div><button className="outline-button" onClick={() => setMode('standard')}>Edit cost</button></div>}</>}
    <div className="matrix-summary"><div><span>SUPPLY</span><strong>{problem.sources.reduce((sum, source) => sum + source.quantity, 0).toLocaleString()}</strong></div><div><span>DEMAND</span><strong>{problem.destinations.reduce((sum, destination) => sum + destination.quantity, 0).toLocaleString()}</strong></div><p>Changes are applied directly to the active transportation model.</p></div>
  </div>
}
