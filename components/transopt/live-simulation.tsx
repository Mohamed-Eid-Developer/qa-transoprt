'use client'

import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, ArrowRight, Pause, Play, RotateCcw } from 'lucide-react'
import { balanceProblem, solveTransportation, type Method, type TransportationProblem } from '@/lib/transportation'
import { TransportNetwork } from './transport-network'

const methods: { id: Method; label: string }[] = [{ id: 'NWCM', label: 'North-west corner' }, { id: 'LCM', label: 'Least cost' }, { id: 'MODI', label: 'MODI optimization' }]

export function LiveSimulationPage({ problem }: { problem: TransportationProblem }) {
  const [method, setMethod] = useState<Method>('MODI')
  const [step, setStep] = useState(0)
  const [playing, setPlaying] = useState(false)
  const result = useMemo(() => solveTransportation(problem, method), [problem, method])
  const balanced = useMemo(() => balanceProblem(problem), [problem])
  const current = result.steps[Math.min(step, Math.max(0, result.steps.length - 1))]
  const allocation = current?.allocation ?? result.allocation
  const remainingSupply = current?.remainingSupply ?? balanced.sources.map((source) => Math.max(0, source.quantity - (allocation[balanced.sources.indexOf(source)] ?? []).reduce((sum, amount) => sum + amount, 0)))
  const remainingDemand = current?.remainingDemand ?? balanced.destinations.map((destination, col) => Math.max(0, destination.quantity - allocation.reduce((sum, row) => sum + (row[col] ?? 0), 0)))
  const allocated = allocation.flat().reduce((sum, quantity) => sum + quantity, 0)
  const stepCost = allocation.reduce((sum, row, rowIndex) => sum + row.reduce((line, amount, colIndex) => line + amount * (balanced.costs[rowIndex]?.[colIndex] ?? 0), 0), 0)

  useEffect(() => {
    if (!playing || result.steps.length < 1) return
    const timer = window.setInterval(() => setStep((currentStep) => {
      if (currentStep >= result.steps.length - 1) { setPlaying(false); return currentStep }
      return currentStep + 1
    }), 1350)
    return () => window.clearInterval(timer)
  }, [playing, result.steps.length])

  const chooseMethod = (next: Method) => { setMethod(next); setStep(0); setPlaying(false) }
  const reset = () => { setStep(0); setPlaying(false) }

  return <div className="feature-page simulation-page">
    <section className="feature-intro"><div><span className="eyebrow">LIVE TRANSPORTATION SIMULATION</span><h2>Follow every shipment decision.</h2><p>Routes, quantities, and remaining balances below are read directly from the selected algorithm&apos;s current allocation step.</p></div><span className={`status-chip ${result.feasible && result.optimal ? 'status-optimal' : ''}`}><i />{result.feasible ? result.optimal ? 'Optimality verified' : 'Feasible trace' : 'Infeasible model'}</span></section>
    <div className="simulation-toolbar"><div className="simulation-methods" role="group" aria-label="Select allocation algorithm">{methods.map((item) => <button key={item.id} className={method === item.id ? 'is-active' : ''} aria-pressed={method === item.id} onClick={() => chooseMethod(item.id)}>{item.label}</button>)}</div><div className="simulation-step-count">STEP <strong>{result.steps.length ? String(step + 1).padStart(2, '0') : '00'}</strong> / {String(result.steps.length).padStart(2, '0')}</div></div>
    {!result.feasible ? <section className="feature-panel scenario-infeasible" role="status"><strong>This model has no complete feasible shipment plan.</strong><p>Review route availability and supply-demand balance. The simulation does not animate partial allocations as a solution.</p></section> : <>
      <section className="feature-panel simulation-visual"><div className="feature-panel-heading"><div><span className="eyebrow">{method} · {current?.title ?? 'Allocation plan'}</span><h3>{current?.detail ?? 'No allocation steps are available for this model.'}</h3></div><span className="simulation-step-cost">${stepCost.toLocaleString()} <small>current cost</small></span></div><TransportNetwork sources={balanced.sources} destinations={balanced.destinations} costs={balanced.costs} allocation={allocation} focusedCell={current?.row !== undefined && current?.col !== undefined ? { row: current.row, col: current.col } : undefined} remainingSupply={remainingSupply} remainingDemand={remainingDemand} animateCargo={playing} />
        <div className="simulation-controls"><button className="control-icon" aria-label="Reset simulation" onClick={reset}><RotateCcw size={16} /></button><button className="control-icon" aria-label="Previous simulation step" disabled={step === 0} onClick={() => { setPlaying(false); setStep(Math.max(0, step - 1)) }}><ArrowLeft size={16} /></button><button className="play-button" onClick={() => { if (step >= result.steps.length - 1) setStep(0); setPlaying((value) => !value) }}>{playing ? <Pause size={15} /> : <Play size={15} fill="currentColor" />}{playing ? 'Pause' : 'Play simulation'}</button><button className="control-icon" aria-label="Next simulation step" disabled={step >= result.steps.length - 1} onClick={() => { setPlaying(false); setStep(Math.min(result.steps.length - 1, step + 1)) }}><ArrowRight size={16} /></button><div className="simulation-progress"><div><span>ALLOCATED</span><strong>{allocated.toLocaleString()} units</strong></div><div className="step-progress"><i style={{ width: `${result.steps.length > 1 ? step / (result.steps.length - 1) * 100 : 100}%` }} /></div><span>{step + 1} / {result.steps.length}</span><button className="quiet-button" onClick={reset}>Reset</button></div></div>
      </section>
      <section className="simulation-step-detail"><span className="eyebrow">ALGORITHM TRACE</span><strong>{current?.title}</strong><p>{current?.detail}</p>{current?.row !== undefined && current.col !== undefined && <div className="simulation-detail-stats"><div><span>CURRENT CELL</span><b>{balanced.sources[current.row]?.name} → {balanced.destinations[current.col]?.name}</b></div><div><span>UNIT COST</span><b>${balanced.costs[current.row]?.[current.col] ?? 0}</b></div><div><span>STEP QUANTITY</span><b>{current.quantity ?? allocation[current.row]?.[current.col] ?? 0} units</b></div><div><span>REMAINING IN ROW</span><b>{remainingSupply[current.row] ?? 0} units</b></div><div><span>REMAINING IN COLUMN</span><b>{remainingDemand[current.col] ?? 0} units</b></div></div>}</section>
    </>}
  </div>
}
