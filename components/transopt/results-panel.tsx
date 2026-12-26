'use client'

import { motion } from 'framer-motion'
import { ArrowDown, ArrowUpRight, BadgeCheck, Download, TrendingDown } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { TransportationProblem, SolverResult } from '@/lib/transportation'

type Props = { problem: TransportationProblem; nw: SolverResult; least: SolverResult; optimized: SolverResult; allocation?: number[][] }

export function ResultsPanel({ problem, nw, least, optimized, allocation = optimized.allocation }: Props) {
  const bestCost = optimized.cost
  const costDifference = nw.feasible && optimized.feasible ? nw.cost - bestCost : null
  const reductionPercent = costDifference !== null && nw.cost ? costDifference / nw.cost * 100 : null
  const isSavings = costDifference !== null && costDifference >= 0
  const units = optimized.feasible ? allocation.reduce((sum, row) => sum + row.reduce((line, quantity) => line + quantity, 0), 0) : 0
  const chartData = [{ name: 'North-west', cost: nw.feasible ? nw.cost : null }, { name: 'Least cost', cost: least.feasible ? least.cost : null }, { name: optimized.optimal ? 'MODI optimum' : 'MODI feasible', cost: optimized.feasible ? bestCost : null }]
  const rows = problem.sources.map((source, row) => ({ source, values: problem.destinations.map((destination, col) => ({ destination, amount: allocation[row]?.[col] ?? 0, cost: problem.costs[row]?.[col] ?? 0 })) }))

  return <div className="results-layout">
    <div className="results-topline"><div><span className="eyebrow">COMPUTED COMPARISON</span><h2>Every unit, accounted for.</h2><p>Algorithm results are calculated from the current transportation model.</p></div><span className={`status-chip ${optimized.optimal ? 'status-optimal' : ''}`}><i />{optimized.optimal ? 'MODI optimality confirmed' : optimized.feasible ? 'Feasible; optimality unconfirmed' : 'No feasible allocation'}</span></div>
    <div className="results-metrics">
      <motion.div className="result-metric featured" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}><span>MODI TRANSPORT COST</span><strong>{optimized.feasible ? `$${bestCost.toLocaleString()}` : '—'}</strong><small>{optimized.optimal ? 'Minimum confirmed by MODI' : optimized.feasible ? 'Feasible cost; optimality unconfirmed' : 'No complete allocation'}</small><div className="result-metric-icon"><TrendingDown size={18} /></div></motion.div>
      <motion.div className="result-metric" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: .08 }}><span>COST DIFFERENCE VS. NWCM</span><strong>{costDifference === null ? '—' : isSavings ? `$${costDifference.toLocaleString()}` : `-$${Math.abs(costDifference).toLocaleString()}`}</strong><small>{costDifference === null ? 'Requires feasible NWCM and MODI plans' : <>{isSavings ? <ArrowDown size={12} /> : <ArrowUpRight size={12} />} {Math.abs(reductionPercent ?? 0).toFixed(1)}% {isSavings ? 'lower' : 'higher'} than NWCM</>}</small></motion.div>
      <motion.div className="result-metric" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: .16 }}><span>UNITS ALLOCATED</span><strong>{optimized.feasible ? units.toLocaleString() : '—'}</strong><small>{optimized.feasible ? `Across ${problem.sources.length * problem.destinations.length} possible routes` : 'No complete shipment plan'}</small></motion.div>
      <motion.div className="result-metric" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: .24 }}><span>OPTIMALITY STATUS</span><strong className="text-status">{optimized.optimal ? 'Optimal' : optimized.feasible ? 'Feasible' : 'Infeasible'}</strong><small>{optimized.optimal ? <><BadgeCheck size={13} /> Opportunity costs verified</> : optimized.feasible ? 'Optimality not confirmed' : 'No complete route plan'}</small></motion.div>
    </div>
    <div className="results-grid">
      <section className="chart-panel">
        <div className="panel-heading"><div><span className="eyebrow">METHOD COMPARISON</span><h3>Transportation cost</h3></div><div className="chart-unit">USD <ArrowUpRight size={13} /></div></div>
        <div className="chart-key">{chartData.map((item, index) => <span key={item.name}><i className={`chart-key-dot key-${index}`} />{item.name}<b>{item.cost === null ? 'Infeasible' : `$${item.cost.toLocaleString()}`}</b></span>)}</div>
        <div className="chart-area"><ResponsiveContainer width="100%" height="100%"><BarChart data={chartData} margin={{ top: 12, right: 14, left: 2, bottom: 2 }}><CartesianGrid vertical={false} stroke="rgba(243,246,250,.08)" /><XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#94a8bc', fontSize: 11 }} dy={10} /><YAxis axisLine={false} tickLine={false} tick={{ fill: '#94a8bc', fontSize: 10 }} tickFormatter={(value) => `$${value / 1000}k`} width={46} /><Tooltip cursor={{ fill: 'rgba(243,246,250,.035)' }} contentStyle={{ background: '#172B45', border: '1px solid rgba(243,246,250,.12)', borderRadius: 10, color: '#F3F6FA' }} formatter={(value) => [value === null || value === undefined ? 'Infeasible' : `$${Number(value).toLocaleString()}`, 'Total cost']} /><Bar dataKey="cost" radius={[7, 7, 2, 2]} animationDuration={900}>{chartData.map((item, index) => <Cell key={item.name} fill={index === 2 ? '#20C9B0' : index === 1 ? '#F5B942' : '#52667c'} />)}</Bar></BarChart></ResponsiveContainer></div>
        {costDifference === null ? <div className="savings-banner"><div className="savings-icon"><BadgeCheck size={16} /></div><p><strong>No cost comparison</strong> A complete NWCM and MODI plan are required.</p></div> : <div className="savings-banner"><div className="savings-icon">{isSavings ? <TrendingDown size={16} /> : <ArrowUpRight size={16} />}</div><p><strong>{Math.abs(reductionPercent ?? 0).toFixed(1)}% {isSavings ? 'less' : 'more'} spend</strong> with the MODI plan compared with the NWCM starting solution.</p><span>{isSavings ? `$${costDifference.toLocaleString()} saved` : `-$${Math.abs(costDifference).toLocaleString()} difference`}</span></div>}
      </section>
      <section className="allocation-panel"><div className="panel-heading"><div><span className="eyebrow">FINAL ALLOCATION</span><h3>Shipment plan</h3></div><button className="quiet-button small" onClick={() => window.print()}><Download size={14} /> Export</button></div><div className="allocation-table-wrap">{optimized.feasible ? <table className="allocation-table"><thead><tr><th>Origin</th>{problem.destinations.map((destination) => <th key={destination.id}>{destination.name.replace('Destination ', '')}<small>{destination.location}</small></th>)}</tr></thead><tbody>{rows.map(({ source, values }) => <tr key={source.id}><th scope="row">{source.name}<small>{source.location}</small></th>{values.map(({ destination, amount, cost }) => <td key={destination.id} className={amount > 0 ? 'allocated-cell' : ''}><strong>{amount > 0 ? amount : '—'}</strong>{amount > 0 && <small>${(amount * cost).toLocaleString()}</small>}</td>)}</tr>)}</tbody></table> : <p className="allocation-empty">No shipment plan is shown because not all demand can be met.</p>}</div><div className="allocation-total"><span>TOTAL TRANSPORT COST</span><strong>{optimized.feasible ? `$${bestCost.toLocaleString()}` : '—'}</strong></div></section>
    </div>
    <div className="result-foot"><span><i /> Mathematically computed from current inputs</span><span>{optimized.steps.length} MODI evaluation steps</span><span>All amounts in USD</span></div>
  </div>
}
