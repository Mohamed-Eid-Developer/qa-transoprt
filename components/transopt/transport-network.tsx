'use client'

import { motion } from 'framer-motion'
import { ArrowDownRight, ArrowUpRight, MapPin } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { TransportationProblem } from '@/lib/transportation'

type Props = {
  sources: TransportationProblem['sources']
  destinations: TransportationProblem['destinations']
  costs: number[][]
  allocation: number[][]
  focusedCell?: { row: number; col: number }
  compact?: boolean
}

export function TransportNetwork({ sources, destinations, costs, allocation, focusedCell, compact = false }: Props) {
  const [selected, setSelected] = useState<{ row: number; col: number } | null>(null)
  const active = selected ?? focusedCell ?? { row: 0, col: 1 }
  const width = 1000
  const height = 470
  const sourceYs = useMemo(() => sources.map((_, index) => (index + 1) * (height / (sources.length + 1))), [sources.length])
  const destinationYs = useMemo(() => destinations.map((_, index) => (index + 1) * (height / (destinations.length + 1))), [destinations.length])
  const activeInfo = sources[active.row] && destinations[active.col]
    ? { source: sources[active.row], destination: destinations[active.col], cost: costs[active.row]?.[active.col] ?? 0, quantity: allocation[active.row]?.[active.col] ?? 0 }
    : null

  return (
    <div className={`network-wrap ${compact ? 'network-compact' : ''}`}>
      <div className="network-legend">
        <span><i className="legend-dot is-live" /> Allocated route</span>
        <span><i className="legend-dot is-evaluating" /> Evaluated</span>
        <span><i className="legend-dot is-idle" /> Available</span>
        <span className="network-live"><i /> Live network</span>
      </div>
      <div className="network-canvas" role="group" aria-label="Interactive transportation network connecting warehouses to destinations">
        <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="xMidYMid meet" aria-hidden="false">
          <defs>
            <pattern id="network-grid" width="34" height="34" patternUnits="userSpaceOnUse">
              <circle cx="1" cy="1" r="1" fill="currentColor" opacity=".22" />
            </pattern>
            <filter id="route-glow" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="5" result="blur" />
              <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
            </filter>
          </defs>
          <rect width={width} height={height} fill="url(#network-grid)" opacity=".6" />
          <text x="40" y="30" className="network-column-label">SUPPLY ORIGINS</text>
          <text x="850" y="30" className="network-column-label">DEMAND NODES</text>
          {sources.flatMap((source, row) => destinations.map((destination, col) => {
            const startY = sourceYs[row]
            const endY = destinationYs[col]
            const controlY = (startY + endY) / 2 + (col - row) * 24
            const path = `M 195 ${startY} Q 500 ${controlY} 805 ${endY}`
            const amount = allocation[row]?.[col] ?? 0
            const isFocused = active.row === row && active.col === col
            const isAllocated = amount > 0
            const midX = 500
            const midY = 0.25 * startY + 0.5 * controlY + 0.25 * endY
            return (
              <g key={`${source.id}-${destination.id}`} className="route-group" onClick={() => setSelected({ row, col })} role="button" tabIndex={0} aria-label={`${source.name} to ${destination.name}, cost ${costs[row]?.[col] ?? 0}, allocated ${amount} units`} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') setSelected({ row, col }) }}>
                <path d={path} className={`network-route ${isAllocated ? 'route-active' : 'route-idle'} ${isFocused ? 'route-focused' : ''}`} filter={isFocused ? 'url(#route-glow)' : undefined} />
                {isAllocated && <motion.circle r="4" className="cargo-particle" initial={{ opacity: 0 }} animate={{ opacity: [0, 1, 1, 0] }} transition={{ duration: 2.5, repeat: Infinity, delay: (row + col) * 0.27 }}><animateMotion dur={`${3.2 + (row + col) * 0.36}s`} repeatCount="indefinite" path={path} /></motion.circle>}
                {isFocused && <path d={path} className="network-route route-focus-line" />}
                <g className="route-tag" transform={`translate(${midX},${midY})`}>
                  <rect x="-30" y="-12" width="60" height="24" rx="8" className={isAllocated ? 'route-tag-active' : 'route-tag-idle'} />
                  <text textAnchor="middle" y="4" className="route-tag-text">{isAllocated ? `${amount}u` : `$${costs[row]?.[col] ?? 0}`}</text>
                </g>
              </g>
            )
          }))}
          {sources.map((source, index) => (
            <g key={source.id} className="network-node origin-node" transform={`translate(102,${sourceYs[index]})`}>
              <circle r="34" className="node-halo" />
              <rect x="-24" y="-24" width="48" height="48" rx="16" className="node-box" />
              <path d="M-12 5h24M-9 5V-5l9-6 9 6V5M-5 5v-6h10v6" className="warehouse-icon" />
              <text x="-54" y="54" className="node-name">{source.name.replace('Warehouse ', '')}</text>
              <text x="-54" y="72" className="node-value">{source.quantity} units</text>
              <text x="-54" y="-39" className="node-place">{source.location}</text>
            </g>
          ))}
          {destinations.map((destination, index) => (
            <g key={destination.id} className="network-node destination-node" transform={`translate(898,${destinationYs[index]})`}>
              <circle r="34" className="node-halo" />
              <circle r="22" className="node-circle" />
              <MapPin x="-10" y="-11" width="20" height="20" className="pin-icon" />
              <text x="-2" y="54" className="node-name">{destination.name.replace('Destination ', '')}</text>
              <text x="-2" y="72" className="node-value">{destination.quantity} units</text>
              <text x="-2" y="-39" className="node-place">{destination.location}</text>
            </g>
          ))}
        </svg>
        <div className="network-axis axis-left"><span>ORIGIN</span><span>CAPACITY</span></div>
        <div className="network-axis axis-right"><span>REGION</span><span>DEMAND</span></div>
      </div>
      {activeInfo && (
        <motion.div layout className="route-inspector" key={`${active.row}-${active.col}`}>
          <div className="route-inspector-icon"><MapPin size={16} /></div>
          <div className="route-inspector-main">
            <span className="eyebrow">SELECTED ROUTE</span>
            <strong>{activeInfo.source.name} <ArrowDownRight size={14} /> {activeInfo.destination.name}</strong>
          </div>
          <div className="route-inspector-stat"><span>UNIT COST</span><strong>${activeInfo.cost}</strong></div>
          <div className="route-inspector-stat"><span>ALLOCATION</span><strong>{activeInfo.quantity} <small>units</small></strong></div>
          <div className={`route-status ${activeInfo.quantity ? 'status-active' : 'status-idle'}`}><i />{activeInfo.quantity ? 'In solution' : 'Available'}</div>
          {activeInfo.quantity > 0 ? <ArrowUpRight className="route-trend" size={17} /> : null}
        </motion.div>
      )}
      <div className="network-footnote"><span>Click any route to inspect it</span><span>Route costs shown in $ / unit</span></div>
    </div>
  )
}
