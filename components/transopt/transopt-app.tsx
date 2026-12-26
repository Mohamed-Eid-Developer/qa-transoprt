'use client'

import { useEffect, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { Activity, ArrowDownRight, ArrowRight, Bell, Boxes, ChartNoAxesCombined, Check, ChevronDown, CircleHelp, Command, FileUp, Languages, LayoutDashboard, MapPin, Menu, Network, Plus, Route, Settings2, ShieldCheck, Sparkles, X } from 'lucide-react'
import { balanceProblem, calculate, sampleProblem, solveTransportation, type Method, type TransportationProblem } from '@/lib/transportation'
import { CostMatrix, ProblemEditor } from './problem-editor'
import { ResultsPanel } from './results-panel'
import { SolverPanel } from './solver-panel'
import { TransportNetwork } from './transport-network'
import { ImportWorkflow } from './import-workflow'

type View = 'overview' | 'problem' | 'import' | 'matrix' | 'solver' | 'results' | 'about'
const navigation: { id: View; label: string; icon: typeof LayoutDashboard; group: string }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard, group: 'WORKSPACE' },
  { id: 'problem', label: 'New problem', icon: Plus, group: 'MODEL' },
  { id: 'import', label: 'Import a file', icon: FileUp, group: 'MODEL' },
  { id: 'matrix', label: 'Transportation matrix', icon: Boxes, group: 'MODEL' },
  { id: 'solver', label: 'Solve problem', icon: Route, group: 'OPTIMIZE' },
  { id: 'results', label: 'Optimization results', icon: ChartNoAxesCombined, group: 'OPTIMIZE' },
  { id: 'about', label: 'About TRANSOPT', icon: CircleHelp, group: 'SUPPORT' },
]
const headings: Record<View, { title: string; eyebrow: string }> = {
  overview: { title: 'Network overview', eyebrow: 'CONTROL CENTER' },
  problem: { title: 'New transportation problem', eyebrow: 'MODEL WORKSPACE' },
  import: { title: 'Import transportation data', eyebrow: 'DATA INTAKE' },
  matrix: { title: 'Transportation matrix', eyebrow: 'MODEL WORKSPACE' },
  solver: { title: 'Solve your problem', eyebrow: 'OPTIMIZATION ENGINE' },
  results: { title: 'Optimization results', eyebrow: 'ANALYTICS' },
  about: { title: 'Built for better decisions', eyebrow: 'ABOUT TRANSOPT' },
}

function Metric({ label, value, suffix, note, icon: Icon, accent, delay = 0 }: { label: string; value: string; suffix?: string; note: string; icon: typeof Boxes; accent?: boolean; delay?: number }) {
  return <motion.div className={`metric-tile ${accent ? 'metric-highlight' : ''}`} initial={{ opacity: 0, y: 9 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .4, delay }}><div className="metric-top"><span>{label}</span><span className="metric-icon"><Icon size={15} /></span></div><div className="metric-value">{value}<small>{suffix}</small></div><div className="metric-note">{note}</div></motion.div>
}

export function TransoptApp() {
  const [problem, setProblem] = useState<TransportationProblem>(sampleProblem)
  const [view, setView] = useState<View>('overview')
  const [method, setMethod] = useState<Method>('MODI')
  const [solverStep, setSolverStep] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [mobileMenu, setMobileMenu] = useState(false)
  const [languageOpen, setLanguageOpen] = useState(false)
  const calculations = useMemo(() => calculate(problem), [problem])
  const solverResult = useMemo(() => solveTransportation(problem, method), [problem, method])
  const balanced = balanceProblem(problem)
  const heading = headings[view]
  const allocation = view === 'solver' ? (solverResult.steps[solverStep]?.allocation ?? solverResult.allocation) : calculations.optimized.allocation

  useEffect(() => {
    const reset = () => { setProblem(sampleProblem); setView('overview'); setSolverStep(0); setPlaying(false) }
    window.addEventListener('transopt:reset', reset)
    return () => window.removeEventListener('transopt:reset', reset)
  }, [])
  const goTo = (next: View) => { setView(next); setMobileMenu(false); if (next === 'solver') { setSolverStep(0); setPlaying(false) } }
  const total = calculations.optimized.cost
  const savedPercent = calculations.nw.cost ? Math.max(0, ((calculations.nw.cost - total) / calculations.nw.cost) * 100) : 0

  return <div className="app-frame">
    <aside className={`sidebar ${mobileMenu ? 'sidebar-open' : ''}`}>
      <div className="brand-lockup"><div className="brand-emblem"><Network size={20} strokeWidth={2.2} /></div><div className="brand-name">TRANS<span>OPT</span><small>ROUTE INTELLIGENCE</small></div><button className="mobile-close" onClick={() => setMobileMenu(false)} aria-label="Close menu"><X size={18} /></button></div>
      <button className="workspace-switcher"><span className="workspace-glyph"><Command size={15} /></span><span><b>Operations lab</b><small>Personal workspace</small></span><ChevronDown size={14} /></button>
      <nav className="side-nav" aria-label="Main navigation">{['WORKSPACE', 'MODEL', 'OPTIMIZE', 'SUPPORT'].map((group) => <div className="nav-group" key={group}><span className="nav-group-label">{group}</span>{navigation.filter((item) => item.group === group).map((item) => { const Icon = item.icon; return <button key={item.id} className={`nav-link ${view === item.id ? 'nav-active' : ''}`} onClick={() => goTo(item.id)}><Icon size={17} strokeWidth={1.8} /><span>{item.label}</span>{item.id === 'results' && <i className="nav-live-dot" />}</button>})}</div>)}</nav>
      <div className="sidebar-spacer" />
      <div className="sidebar-status"><div className="status-orbit"><Activity size={17} /></div><div><b>Optimization engine</b><span><i /> Operational</span></div><ChevronDown size={13} /></div>
      <div className="sidebar-footer"><button className="profile-button"><span className="profile-avatar">JD</span><span><b>Jordan Davis</b><small>Analyst workspace</small></span><Settings2 size={15} /></button><div className="sidebar-version">TRANSOPT <span>v1.0.0</span></div></div>
    </aside>
    {mobileMenu && <button className="mobile-backdrop" onClick={() => setMobileMenu(false)} aria-label="Close navigation" />}

    <main className="app-main">
      <header className="topbar"><div className="topbar-left"><button className="mobile-menu-button" onClick={() => setMobileMenu(true)} aria-label="Open navigation"><Menu size={19} /></button><div className="breadcrumb"><span>TRANSOPT</span><b>/</b>{heading.title}</div></div><div className="topbar-actions"><div className="model-status"><i /> SAMPLE MODEL <span>·</span> ACTIVE</div><div className="language-wrap"><button className="top-icon-button" aria-label="Select language" onClick={() => setLanguageOpen(!languageOpen)}><Languages size={17} /><span>EN</span><ChevronDown size={12} /></button>{languageOpen && <div className="language-menu"><button onClick={() => setLanguageOpen(false)}>English <Check size={13} /></button><button onClick={() => setLanguageOpen(false)}>Français</button><button onClick={() => setLanguageOpen(false)}>Deutsch</button></div>}</div><button className="top-icon-button notification-button" aria-label="Notifications"><Bell size={17} /><i /></button><span className="top-divider" /><button className="top-profile" aria-label="User profile"><span className="profile-avatar small-avatar">JD</span><ChevronDown size={13} /></button></div></header>
      <div className="page-scroll">
        <div className="page-content">
          <div className="page-title-row"><div><span className="eyebrow">{heading.eyebrow}</span><h1>{heading.title}</h1></div>{view !== 'problem' && <div className="page-title-actions"><span className="last-updated"><span className="sync-mark"><i /></span> Model synced just now</span>{view === 'overview' && <button className="primary-button" onClick={() => goTo('problem')}><Plus size={15} /> New problem</button>}</div>}</div>

          {view === 'overview' && <div className="dashboard-view">
            <section className="welcome-band"><div className="welcome-copy"><span className="welcome-kicker"><Sparkles size={13} /> TRANSPORTATION OPTIMIZATION, MADE CLEAR</span><h2>Smarter Routes.<br /><span>Lower Costs.</span> Optimal Decisions.</h2><p>Model your distribution network, follow every allocation, and find the cost-minimizing plan.</p><div className="welcome-actions"><button className="primary-button" onClick={() => goTo('solver')}>Start optimizing <ArrowRight size={15} /></button><button className="welcome-link" onClick={() => goTo('about')}>Explore how it works <ArrowRight size={14} /></button></div></div><div className="welcome-graphic"><div className="graphic-orbit orbit-one"/><div className="graphic-orbit orbit-two"/><div className="graphic-center"><Network size={26} /></div><div className="graphic-node node-a"><Boxes size={15} /><span>A</span></div><div className="graphic-node node-b"><Boxes size={15} /><span>B</span></div><div className="graphic-node node-c"><MapPinIcon /><span>X</span></div><div className="graphic-node node-d"><MapPinIcon /><span>Y</span></div><i className="graphic-pulse pulse-a"/><i className="graphic-pulse pulse-b"/><div className="graphic-readout"><span>NETWORK STATUS</span><b><i /> Optimized</b></div></div><div className="welcome-corner-label"><span>YOUR MODEL</span><b>EUROPE · 3 × 3</b></div></section>
            <div className="metrics-grid"><Metric label="TOTAL SUPPLY" value={calculations.totalSupply.toLocaleString()} suffix=" units" note={`${balanced.sources.length} active origin nodes`} icon={Boxes} delay={0.03} /><Metric label="TOTAL DEMAND" value={calculations.totalDemand.toLocaleString()} suffix=" units" note={`${balanced.destinations.length} destination nodes`} icon={MapPin} delay={0.09} /><Metric label="OPTIMIZED COST" value={`$${total.toLocaleString()}`} note={`${savedPercent.toFixed(1)}% lower than NWCM`} icon={ChartNoAxesCombined} accent delay={0.15} /><Metric label="OPTIMIZATION STATUS" value={calculations.optimized.optimal ? 'Optimal' : 'Feasible'} note="MODI opportunity cost check" icon={ShieldCheck} delay={0.21} /></div>
            <section className="network-panel"><div className="panel-heading network-panel-heading"><div><span className="eyebrow">LIVE MODEL VISUALIZATION</span><h3>Transportation network</h3><p>Explore all possible routes and inspect allocation decisions.</p></div><button className="outline-button" onClick={() => goTo('matrix')}>View cost matrix <ArrowRight size={14} /></button></div><TransportNetwork sources={balanced.sources} destinations={balanced.destinations} costs={balanced.costs} allocation={calculations.optimized.allocation} /></section>
            <div className="below-grid"><section className="method-summary"><div className="panel-heading"><div><span className="eyebrow">SOLUTION SNAPSHOT</span><h3>Method comparison</h3></div><button className="text-link" onClick={() => goTo('results')}>Full report <ArrowRight size={13} /></button></div><div className="method-rows">{[{ title: 'North-west corner', cost: calculations.nw.cost, icon: 'NW', sub: 'Initial feasible plan' }, { title: 'Least cost', cost: calculations.least.cost, icon: 'LC', sub: 'Cost-first allocation' }, { title: 'MODI optimal', cost: calculations.optimized.cost, icon: 'M', sub: calculations.optimized.optimal ? 'Optimality confirmed' : 'Improved feasible plan' }].map((item, index) => <div className={`method-row ${index === 2 ? 'method-row-best' : ''}`} key={item.title}><span className="method-row-icon">{item.icon}</span><span className="method-row-copy"><b>{item.title}</b><small>{item.sub}</small></span><strong>${item.cost.toLocaleString()}</strong>{index === 2 && <span className="mini-best">BEST</span>}</div>)}</div><button className="method-detail-link" onClick={() => goTo('solver')}>Open step-by-step solver <ArrowRight size={14} /></button></section><section className="model-card"><div className="panel-heading"><div><span className="eyebrow">ACTIVE PROBLEM</span><h3>Network at a glance</h3></div><button className="circle-action" aria-label="Edit model" onClick={() => goTo('problem')}><ArrowRight size={15} /></button></div><div className="model-stat-line"><div><span>SUPPLY POINTS</span><strong>{balanced.sources.length}</strong></div><div><span>DEMAND POINTS</span><strong>{balanced.destinations.length}</strong></div><div><span>ROUTE OPTIONS</span><strong>{balanced.sources.length * balanced.destinations.length}</strong></div></div><div className="model-separator"/><div className="balance-line"><span className="balance-check"><Check size={13} /></span><div><b>{calculations.totalSupply === calculations.totalDemand ? 'Supply and demand balanced' : 'Automatic balance applied'}</b><small>{calculations.totalSupply.toLocaleString()} available · {calculations.totalDemand.toLocaleString()} required</small></div><ArrowDownRight size={15} /></div></section></div>
          </div>}

          {view === 'problem' && <ProblemEditor problem={problem} setProblem={setProblem} onDone={() => goTo('solver')} onImport={() => goTo('import')} />}
          {view === 'import' && <ImportWorkflow onCancel={() => goTo('problem')} onGenerate={(nextProblem) => { setProblem(nextProblem); goTo('matrix') }} />}
          {view === 'matrix' && <div className="matrix-page"><div className="matrix-intro"><div className="matrix-intro-icon"><Boxes size={19} /></div><div><strong>One model. Every possible route.</strong><p>Update a per-unit cost in the matrix below. Supply and demand quantities are managed in the problem builder.</p></div><button className="outline-button" onClick={() => goTo('problem')}>Edit supply & demand <ArrowRight size={14} /></button></div><CostMatrix problem={problem} setProblem={setProblem} /><div className="matrix-actions"><span><i /> Changes recalculate optimization results automatically</span><button className="primary-button" onClick={() => goTo('solver')}>Solve this model <ArrowRight size={15} /></button></div></div>}
          {view === 'solver' && <><div className="solver-intro"><div className="solver-intro-mark"><Activity size={18} /></div><div><strong>See the math move your goods.</strong><p>Choose a method, then step through each allocation and optimality check.</p></div><div className="solver-model-tag"><span>ACTIVE MODEL</span><b>{balanced.sources.length} × {balanced.destinations.length}</b></div></div><SolverPanel problem={balanced} method={method} setMethod={setMethod} result={solverResult} step={solverStep} setStep={setSolverStep} playing={playing} setPlaying={setPlaying} /><div className="solver-results-cta"><span>Review the calculated method comparison and final allocation.</span><button className="primary-button" onClick={() => goTo('results')}>View optimization results <ArrowRight size={14} /></button></div></>}
          {view === 'results' && <ResultsPanel problem={balanced} nw={calculations.nw} least={calculations.least} optimized={calculations.optimized} />}
          {view === 'about' && <AboutView onSolve={() => goTo('solver')} />}

          <footer className="page-footer"><span><b>TRANSOPT</b> · Operations research, made visual.</span><span>Transportation Problem Solver <i>·</i> Built for better decisions</span></footer>
        </div>
      </div>
    </main>
  </div>
}

function MapPinIcon() { return <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" stroke="currentColor" strokeWidth="1.7"/><circle cx="12" cy="10" r="2.5" stroke="currentColor" strokeWidth="1.7"/></svg> }

function AboutView({ onSolve }: { onSolve: () => void }) {
  return <section className="about-view"><div className="about-hero"><div className="about-icon"><Network size={22} /></div><span className="eyebrow">OPERATIONS RESEARCH · TRANSPORTATION MODEL</span><h2>Good decisions are<br />built from <span>clear math.</span></h2><p>TRANSOPT turns the classic transportation problem into a visual, interactive workflow. Every shipment allocation is traceable from first feasible plan to optimality check.</p><button className="primary-button" onClick={onSolve}>Explore the solver <ArrowRight size={15} /></button><div className="about-watermark">T</div></div><div className="about-methods"><div className="panel-heading"><div><span className="eyebrow">THREE METHODS · ONE CLEAR WORKFLOW</span><h3>From feasible to optimal</h3></div></div><div className="about-method-row"><span>01</span><div><b>North-west corner</b><p>A fast initial feasible solution, starting at the top-left cell and moving east or south as supply and demand are met.</p></div><span className="about-method-tag">INITIAL PLAN</span></div><div className="about-method-row"><span>02</span><div><b>Least cost method</b><p>An alternative initial solution that assigns goods to the currently cheapest available route first.</p></div><span className="about-method-tag">COST FIRST</span></div><div className="about-method-row"><span>03</span><div><b>MODI · Modified distribution</b><p>Computes row and column potentials, evaluates unused routes using opportunity costs, then improves allocations until no negative Δ remains.</p></div><span className="about-method-tag">OPTIMALITY</span></div></div><div className="about-formula"><span className="eyebrow">THE OBJECTIVE</span><div>Minimize <b>Σ cᵢⱼ xᵢⱼ</b></div><p>Subject to every source shipping its available supply and every destination receiving its required demand.</p></div></section>
}
