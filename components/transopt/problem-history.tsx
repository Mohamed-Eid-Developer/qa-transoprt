'use client'

import { useEffect, useMemo, useState } from 'react'
import { Copy, FolderOpen, Plus, Save, Trash2 } from 'lucide-react'
import { calculate, type TransportationProblem } from '@/lib/transportation'

type SavedProblem = { id: string; name: string; savedAt: string; problem: TransportationProblem }
const STORAGE_KEY = 'transopt-problem-history-v1'
function isProblem(value: unknown): value is TransportationProblem {
  if (!value || typeof value !== 'object') return false
  const model = value as TransportationProblem
  return Array.isArray(model.sources) && model.sources.length > 0 && model.sources.every((item) => typeof item.name === 'string' && Number.isFinite(item.quantity)) && Array.isArray(model.destinations) && model.destinations.length > 0 && model.destinations.every((item) => typeof item.name === 'string' && Number.isFinite(item.quantity)) && Array.isArray(model.costs) && model.costs.length === model.sources.length && model.costs.every((row) => Array.isArray(row) && row.length === model.destinations.length && row.every(Number.isFinite))
}
function validHistory(value: unknown): value is SavedProblem[] { return Array.isArray(value) && value.every((item) => item && typeof item.id === 'string' && typeof item.name === 'string' && typeof item.savedAt === 'string' && isProblem(item.problem)) }
const cloneModel = (problem: TransportationProblem): TransportationProblem => ({ sources: problem.sources.map((source) => ({ ...source })), destinations: problem.destinations.map((destination) => ({ ...destination })), costs: problem.costs.map((row) => [...row]), blockedRoutes: problem.sources.map((_, row) => problem.destinations.map((__, col) => Boolean(problem.blockedRoutes?.[row]?.[col]))) })

export function ProblemHistoryPage({ problem, onLoad }: { problem: TransportationProblem; onLoad: (problem: TransportationProblem) => void }) {
  const [items, setItems] = useState<SavedProblem[]>([])
  const [ready, setReady] = useState(false)
  const [notice, setNotice] = useState('')
  const [leftId, setLeftId] = useState('')
  const [rightId, setRightId] = useState('')
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      const parsed: unknown = raw ? JSON.parse(raw) : []
      if (validHistory(parsed)) setItems(parsed)
    } catch { setNotice('Saved browser history could not be read; you can still save a new problem.') }
    setReady(true)
  }, [])
  useEffect(() => { if (ready) { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(items)) } catch { setNotice('Browser storage is full. Export important models before removing older entries.') } } }, [items, ready])
  const selectedLeft = items.find((item) => item.id === leftId)
  const selectedRight = items.find((item) => item.id === rightId)
  const comparison = useMemo(() => selectedLeft && selectedRight ? { left: calculate(selectedLeft.problem).optimized, right: calculate(selectedRight.problem).optimized } : null, [selectedLeft, selectedRight])
  const saveCurrent = () => {
    const entry: SavedProblem = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, name: `Transportation model · ${new Date().toLocaleDateString()}`, savedAt: new Date().toISOString(), problem: cloneModel(problem) }
    setItems((current) => [entry, ...current])
    setLeftId(entry.id)
    setNotice('Saved to this browser on this device.')
  }
  const duplicate = (item: SavedProblem) => setItems((current) => [{ ...item, id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, name: `${item.name} copy`, savedAt: new Date().toISOString(), problem: cloneModel(item.problem) }, ...current])
  const remove = (item: SavedProblem) => {
    if (!window.confirm(`Delete “${item.name}” from this browser? This cannot be undone.`)) return
    setItems((current) => current.filter((saved) => saved.id !== item.id))
    if (leftId === item.id) setLeftId('')
    if (rightId === item.id) setRightId('')
  }

  return <div className="feature-page history-page">
    <section className="feature-intro"><div><span className="eyebrow">PROBLEM HISTORY</span><h2>Keep the models worth revisiting.</h2><p>Save a snapshot of the current inputs, reopen or duplicate it, and compare saved solutions. Records stay in this browser only.</p></div><button className="primary-button" onClick={saveCurrent}><Save size={14} /> Save current model</button></section>
    <div className="history-storage-note"><span className="history-local-indicator" /> Local browser storage · not synced between devices or accounts</div>
    {notice && <p className="history-notice" role="status">{notice}</p>}
    {!items.length ? <section className="feature-panel history-empty"><div className="history-empty-mark"><FolderOpen size={20} /></div><h3>No saved problems yet</h3><p>Save the active model to keep its supply, demand, costs, route availability, and calculated results together.</p><button className="outline-button" onClick={saveCurrent}><Plus size={14} /> Save this model</button></section> : <section className="feature-panel"><div className="feature-panel-heading"><div><span className="eyebrow">SAVED SNAPSHOTS</span><h3>{items.length} saved model{items.length === 1 ? '' : 's'}</h3></div></div><div className="history-list">{items.map((item) => {
      const result = calculate(item.problem).optimized
      return <article className="history-item" key={item.id}><div className="history-item-main"><input aria-label={`Rename ${item.name}`} value={item.name} onChange={(event) => setItems((current) => current.map((saved) => saved.id === item.id ? { ...saved, name: event.target.value } : saved))} /><span>{new Date(item.savedAt).toLocaleString()} · {item.problem.sources.length} × {item.problem.destinations.length}</span></div><div className="history-item-cost"><span>{result.feasible ? 'MODI calculated cost' : 'Route plan status'}</span><strong>{result.feasible ? `$${result.cost.toLocaleString()}` : 'Infeasible'}</strong></div><div className="history-item-actions"><button className="outline-button" onClick={() => onLoad(cloneModel(item.problem))}><FolderOpen size={13} /> Reopen</button><button className="quiet-button" onClick={() => duplicate(item)} aria-label={`Duplicate ${item.name}`} title="Duplicate"><Copy size={14} /></button><button className="quiet-button delete-history" onClick={() => remove(item)} aria-label={`Delete ${item.name}`} title="Delete"><Trash2 size={14} /></button></div></article>
    })}</div></section>}
    {items.length > 1 && <section className="feature-panel history-compare"><div className="feature-panel-heading"><div><span className="eyebrow">SAVED SOLUTION COMPARISON</span><h3>Compare two snapshots</h3></div><span className="chart-unit">Each cost is recalculated from saved inputs</span></div><div className="history-compare-selects"><label>First model<select value={leftId} onChange={(event) => setLeftId(event.target.value)}><option value="">Choose a saved model</option>{items.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><label>Second model<select value={rightId} onChange={(event) => setRightId(event.target.value)}><option value="">Choose a saved model</option>{items.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label></div>{comparison && <div className="history-compare-results"><div><span>{selectedLeft?.name}</span><strong>{comparison.left.feasible ? `$${comparison.left.cost.toLocaleString()}` : 'Infeasible'}</strong><small>{comparison.left.feasible ? comparison.left.optimal ? 'MODI optimality confirmed' : 'Feasible' : 'No complete route plan'}</small></div><div className="history-compare-arrow">↔</div><div><span>{selectedRight?.name}</span><strong>{comparison.right.feasible ? `$${comparison.right.cost.toLocaleString()}` : 'Infeasible'}</strong><small>{comparison.right.feasible ? comparison.right.optimal ? 'MODI optimality confirmed' : 'Feasible' : 'No complete route plan'}</small></div></div>}</section>}
  </div>
}
