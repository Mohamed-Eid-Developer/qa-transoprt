'use client'

import { AnimatePresence, motion } from 'framer-motion'
import type { Dispatch, SetStateAction } from 'react'
import { balanceProblem } from '@/lib/transportation'
import { ArrowLeft, ArrowRight, Check, Pause, Play, RotateCcw, Sparkles } from 'lucide-react'
import { useEffect } from 'react'
import { TransportNetwork } from './transport-network'
import type { Method, SolverResult, TransportationProblem } from '@/lib/transportation'

const methods: { id: Method; title: string; subtitle: string; icon: string }[] = [
  { id: 'NWCM', title: 'North-west corner', subtitle: 'Fast initial feasible plan', icon: 'NW' },
  { id: 'LCM', title: 'Least cost', subtitle: 'Choose lowest cost first', icon: 'LC' },
  { id: 'MODI', title: 'MODI optimality', subtitle: 'Improve to an optimum', icon: 'M' },
]

type Props = { problem: TransportationProblem; method: Method; setMethod: (method: Method) => void; result: SolverResult; step: number; setStep: Dispatch<SetStateAction<number>>; playing: boolean; setPlaying: Dispatch<SetStateAction<boolean>> }

export function SolverPanel({ problem, method, setMethod, result, step, setStep, playing, setPlaying }: Props) {
  const current = result.steps[Math.min(step, Math.max(0, result.steps.length - 1))]
  const balanced = balanceProblem(problem)
  const balancedSources = balanced.sources
  const balancedDestinations = balanced.destinations
  useEffect(() => {
    if (!playing) return
    const timer = window.setInterval(() => setStep((currentStep) => {
      if (currentStep >= result.steps.length - 1) { setPlaying(false); return currentStep }
      return currentStep + 1
    }), 1450)
    return () => window.clearInterval(timer)
  }, [playing, result.steps.length, setPlaying, setStep])
  const chooseMethod = (next: Method) => { setMethod(next); setStep(0); setPlaying(false) }

  return <div className="solver-layout">
    <div className="solver-main">
      <div className="method-picker">
        {methods.map((item) => <button key={item.id} className={`method-option ${method === item.id ? 'selected' : ''}`} onClick={() => chooseMethod(item.id)}><span className="method-mark">{item.icon}</span><span><strong>{item.title}</strong><small>{item.subtitle}</small></span>{method === item.id && <Check size={16} className="method-check" />}</button>)}
      </div>
      <div className="solver-stage">
        <div className="solver-stage-head"><div><span className="eyebrow">{method} · STEP {String(step + 1).padStart(2, '0')}</span><h3>{current?.title ?? 'Ready to solve'}</h3></div><span className={`status-chip ${method === 'MODI' && result.optimal && step === result.steps.length - 1 ? 'status-optimal' : ''}`}><i />{method === 'MODI' && result.optimal && step === result.steps.length - 1 ? 'Optimal' : 'In progress'}</span></div>
        <AnimatePresence mode="wait"><motion.p key={`${method}-${step}`} className="solver-explanation" initial={{ opacity: 0, y: 7 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }}>{current?.detail}</motion.p></AnimatePresence>
        {method === 'MODI' && current?.u && <div className="potential-strip"><div><span>ROW POTENTIALS · U</span><strong>{current.u.join('　·　')}</strong></div><div><span>COLUMN POTENTIALS · V</span><strong>{current.v?.join('　·　')}</strong></div>{current.delta !== undefined && <div className="entering-cell"><span>ENTERING ROUTE · Δ</span><strong>{current.delta}</strong></div>}</div>}
        <div className="solver-network"><TransportNetwork sources={balancedSources} destinations={balancedDestinations} costs={balanced.costs} allocation={current?.allocation ?? result.allocation} focusedCell={current?.row !== undefined && current?.col !== undefined ? { row: current.row, col: current.col } : undefined} compact /></div>
        {method === 'MODI' && current?.deltas && current.deltas.length > 0 && <div className="delta-list"><div className="delta-heading"><strong>Opportunity costs</strong><span title="Opportunity cost: route cost minus its row and column potentials. Negative values can improve the plan.">Δ = cᵢⱼ − uᵢ − vⱼ</span></div><div className="delta-items">{current.deltas.map((cell) => <span key={`${cell.row}-${cell.col}`} className={cell.value < 0 ? 'delta-negative' : ''}>S{cell.row + 1} → D{cell.col + 1}<b>{cell.value > 0 ? '+' : ''}{cell.value}</b></span>)}</div></div>}
        <div className="solver-controls"><button className="control-icon" aria-label="Reset solver" onClick={() => { setStep(0); setPlaying(false) }}><RotateCcw size={16} /></button><button className="control-icon" aria-label="Previous step" disabled={step === 0} onClick={() => setStep(Math.max(0, step - 1))}><ArrowLeft size={16} /></button><button className="play-button" onClick={() => setPlaying(!playing)}>{playing ? <Pause size={15} /> : <Play size={15} fill="currentColor" />}{playing ? 'Pause' : 'Play steps'}</button><button className="control-icon" aria-label="Next step" disabled={step >= result.steps.length - 1} onClick={() => setStep(Math.min(result.steps.length - 1, step + 1))}><ArrowRight size={16} /></button><div className="step-track"><div className="step-progress"><i style={{ width: `${result.steps.length > 1 ? step / (result.steps.length - 1) * 100 : 100}%` }} /></div><span>{step + 1} / {result.steps.length}</span></div><button className="control-icon" aria-label="Next step" onClick={() => setStep(Math.min(result.steps.length - 1, step + 1))}><ArrowRight size={16} /></button></div>
      </div>
    </div>
    <aside className="solver-aside">
      <div className="aside-label"><span className="eyebrow">SOLUTION SUMMARY</span><Sparkles size={15} /></div>
      <div className="solver-cost"><span>Current total cost</span><strong>${(current?.allocation ?? result.allocation).reduce((sum, row, rowIndex) => sum + row.reduce((rowSum, amount, colIndex) => rowSum + amount * (problem.costs[rowIndex]?.[colIndex] ?? 0), 0), 0).toLocaleString()}</strong><small>USD · calculated from allocations</small></div>
      <div className="solver-progress-title"><span>ALGORITHM PROGRESS</span><strong>{result.steps.length ? Math.round(((step + 1) / result.steps.length) * 100) : 0}%</strong></div><div className="solver-progress"><i style={{ width: `${result.steps.length ? ((step + 1) / result.steps.length) * 100 : 0}%` }} /></div>
      <div className="step-list">{result.steps.slice(0, 6).map((item, index) => <button key={`${item.title}-${index}`} className={`step-list-item ${step === index ? 'active' : ''} ${step > index ? 'done' : ''}`} onClick={() => { setPlaying(false); setStep(index) }}><span>{step > index ? <Check size={12} /> : String(index + 1).padStart(2, '0')}</span><div><b>{item.title}</b><small>{method === 'NWCM' ? 'North-west method' : method === 'LCM' ? 'Least cost method' : 'MODI iteration'}</small></div></button>)}</div>
      <div className="solver-note"><span className="note-spark">i</span><p>Each step is computed from your supply, demand, and route costs. Nothing is simulated or randomized.</p></div>
    </aside>
  </div>
}
