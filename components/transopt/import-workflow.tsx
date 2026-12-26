'use client'

import { useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { AlertCircle, ArrowLeft, ArrowRight, Check, CheckCircle2, Download, FileSpreadsheet, FileText, RotateCcw, Upload, X } from 'lucide-react'
import { createExcelTemplate, extractTransportationFile, validateTransportationImport, type ImportValidation, type ImportedProblem } from '@/lib/transport-import'
import type { TransportationProblem } from '@/lib/transportation'

type Stage = 'upload' | 'preview' | 'validated' | 'confirmed'
type Props = { onCancel: () => void; onGenerate: (problem: TransportationProblem) => void }
const stages: { id: Stage; label: string }[] = [
  { id: 'upload', label: 'Upload' },
  { id: 'preview', label: 'Preview' },
  { id: 'validated', label: 'Validate' },
  { id: 'confirmed', label: 'Generate matrix' },
]

function displayNumber(value: number) {
  return Number.isFinite(value) ? String(value) : ''
}

export function ImportWorkflow({ onCancel, onGenerate }: Props) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [stage, setStage] = useState<Stage>('upload')
  const [file, setFile] = useState<File | null>(null)
  const [extracted, setExtracted] = useState<ImportedProblem | null>(null)
  const [validation, setValidation] = useState<ImportValidation | null>(null)
  const [error, setError] = useState('')
  const [extracting, setExtracting] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [problem, setProblem] = useState<TransportationProblem | null>(null)

  const chooseFile = (nextFile?: File) => {
    if (!nextFile) return
    const extension = nextFile.name.split('.').pop()?.toLowerCase()
    if (!['xlsx', 'xls', 'pdf'].includes(extension ?? '')) {
      setFile(null)
      setError('Choose an Excel workbook (.xlsx or .xls) or a PDF (.pdf).')
      return
    }
    if (nextFile.size > 15 * 1024 * 1024) {
      setError('This file exceeds the 15 MB import limit. Choose a smaller file and try again.')
      return
    }
    setFile(nextFile)
    setExtracted(null)
    setProblem(null)
    setValidation(null)
    setError('')
    setStage('upload')
  }

  const extractFile = async () => {
    if (!file) return
    setExtracting(true)
    setError('')
    try {
      const result = await extractTransportationFile(file)
      setExtracted(result)
      setProblem(result.problem)
      setStage('preview')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The selected file could not be read.')
    } finally {
      setExtracting(false)
    }
  }

  const updateSource = (index: number, field: 'name' | 'quantity', value: string) => {
    setProblem((current) => current ? { ...current, sources: current.sources.map((source, sourceIndex) => sourceIndex === index ? { ...source, [field]: field === 'quantity' ? (value.trim() ? Number(value) : Number.NaN) : value } : source) } : current)
    setValidation(null)
  }
  const updateDestination = (index: number, field: 'name' | 'quantity', value: string) => {
    setProblem((current) => current ? { ...current, destinations: current.destinations.map((destination, destinationIndex) => destinationIndex === index ? { ...destination, [field]: field === 'quantity' ? (value.trim() ? Number(value) : Number.NaN) : value } : destination) } : current)
    setValidation(null)
  }
  const updateCost = (row: number, col: number, value: string) => {
    setProblem((current) => current ? { ...current, costs: current.costs.map((costRow, rowIndex) => rowIndex === row ? costRow.map((cost, colIndex) => colIndex === col ? (value.trim() ? Number(value) : Number.NaN) : cost) : costRow) } : current)
    setValidation(null)
  }

  const validate = () => {
    if (!problem) return
    const result = validateTransportationImport(problem)
    setValidation(result)
    setStage('validated')
  }

  const downloadTemplate = () => {
    const blob = new Blob([createExcelTemplate()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'transopt-transportation-template.xlsx'
    link.click()
    URL.revokeObjectURL(url)
  }

  const currentIndex = stages.findIndex((item) => item.id === stage)

  return <section className="import-shell" aria-labelledby="import-title">
    <div className="import-heading">
      <div><span className="eyebrow">DATA INTAKE · TRANSPORTATION MODEL</span><h2 id="import-title">Build a model from your file</h2><p>Extract a route-cost table, review every value, then send it into the live solver.</p></div>
      <button className="quiet-button" onClick={onCancel}><X size={15} /> Close importer</button>
    </div>

    <ol className="import-track" aria-label="Import steps">{stages.map((item, index) => <li key={item.id} className={`${index === currentIndex ? 'current' : ''} ${index < currentIndex ? 'complete' : ''}`}><span>{index < currentIndex ? <Check size={13} /> : `0${index + 1}`}</span><b>{item.label}</b></li>)}</ol>

    <AnimatePresence mode="wait">
      <motion.div key={stage} className="import-panel" initial={{ opacity: 0, y: 7 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -5 }} transition={{ duration: .18 }}>
        {stage === 'upload' && <>
          <div className="import-upload-layout">
            <button className={`import-dropzone ${dragging ? 'is-dragging' : ''}`} type="button" onClick={() => inputRef.current?.click()} onDragOver={(event) => { event.preventDefault(); setDragging(true) }} onDragLeave={() => setDragging(false)} onDrop={(event) => { event.preventDefault(); setDragging(false); chooseFile(event.dataTransfer.files[0]) }} aria-label="Choose an Excel or PDF file">
              <span className="import-upload-icon"><Upload size={21} /></span><strong>Drop your model file here</strong><span>or browse from your device</span><small>Excel .xlsx / .xls · text-based PDF · up to 15 MB</small>
            </button>
            <input ref={inputRef} className="sr-only" type="file" accept=".xlsx,.xls,.pdf,application/pdf,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={(event) => chooseFile(event.target.files?.[0])} aria-label="Transportation model file" />
            <div className="import-guidance"><span className="eyebrow">RECOGNIZED TABLE</span><h3>One clear matrix</h3><p>Use a header row with <b>Source</b>, one column per destination, then <b>Supply</b>. Finish with a <b>Demand</b> row.</p><button className="outline-button" onClick={downloadTemplate}><Download size={14} /> Download Excel template</button></div>
          </div>
          {file && <div className="import-file-row"><span className="import-file-icon">{file.name.toLowerCase().endsWith('.pdf') ? <FileText size={17} /> : <FileSpreadsheet size={17} />}</span><span><b>{file.name}</b><small>{(file.size / 1024).toFixed(1)} KB · ready for extraction</small></span><button className="icon-quiet" aria-label="Remove selected file" onClick={() => { setFile(null); setError('') }}><X size={15} /></button><button className="primary-button" disabled={extracting} onClick={extractFile}>{extracting ? <><span className="import-spinner" /> Extracting data</> : <>Extract data <ArrowRight size={14} /></>}</button></div>}
          <div className="import-format-note"><span><FileSpreadsheet size={15} /><b>Excel</b> reads workbook cells and values.</span><span><FileText size={15} /><b>PDF</b> reads selectable text; scanned image-only PDFs need OCR first.</span></div>
        </>}

        {stage === 'preview' && problem && extracted && <>
          <div className="import-state-heading"><div><span className="eyebrow">EXTRACTED FROM {file?.name.toUpperCase()}</span><h3>Review the extracted model</h3><p>{extracted.detail}. Values are read from the file; make corrections here before validation.</p></div><span className="import-count">{problem.sources.length} × {problem.destinations.length} routes</span></div>
          <div className="import-preview-wrap"><table className="import-preview-table"><thead><tr><th>Supply source</th>{problem.destinations.map((destination, col) => <th key={destination.id}><label><span>Destination {col + 1}</span><input value={destination.name} onChange={(event) => updateDestination(col, 'name', event.target.value)} aria-label={`Destination ${col + 1} name`} /></label></th>)}<th>Supply</th></tr></thead><tbody>{problem.sources.map((source, row) => <tr key={source.id}><th><input value={source.name} onChange={(event) => updateSource(row, 'name', event.target.value)} aria-label={`Source ${row + 1} name`} /></th>{problem.destinations.map((destination, col) => <td key={destination.id}><input type="number" step="any" value={displayNumber(problem.costs[row]?.[col] ?? Number.NaN)} onChange={(event) => updateCost(row, col, event.target.value)} aria-label={`Cost from ${source.name || `source ${row + 1}`} to ${destination.name || `destination ${col + 1}`}`} /></td>)}<td><input type="number" step="any" value={displayNumber(source.quantity)} onChange={(event) => updateSource(row, 'quantity', event.target.value)} aria-label={`Supply for ${source.name || `source ${row + 1}`}`} /></td></tr>)}</tbody><tfoot><tr><th>Demand</th>{problem.destinations.map((destination, col) => <td key={destination.id}><input type="number" step="any" value={displayNumber(destination.quantity)} onChange={(event) => updateDestination(col, 'quantity', event.target.value)} aria-label={`Demand for ${destination.name || `destination ${col + 1}`}`} /></td>)}<td><span className="import-foot-note">units</span></td></tr></tfoot></table></div>
          <div className="import-preview-actions"><button className="quiet-button" onClick={() => setStage('upload')}><ArrowLeft size={14} /> Choose another file</button><button className="primary-button" onClick={validate}>Validate extracted data <CheckCircle2 size={14} /></button></div>
        </>}

        {stage === 'validated' && validation && <>
          <div className="import-state-heading"><div><span className="eyebrow">VALIDATION REPORT</span><h3>{validation.errors.length ? 'Review the flagged fields' : 'Model checks passed'}</h3><p>Validation checks field names, numeric values, matrix shape, and supply-demand totals.</p></div><span className={`import-validation-mark ${validation.errors.length ? 'has-errors' : ''}`}>{validation.errors.length ? <AlertCircle size={19} /> : <CheckCircle2 size={19} />}</span></div>
          <div className="import-total-strip"><div><span>TOTAL SUPPLY</span><strong>{validation.totalSupply.toLocaleString()}</strong></div><span className="import-balance-mark">⇄</span><div><span>TOTAL DEMAND</span><strong>{validation.totalDemand.toLocaleString()}</strong></div><div><span>ROUTE COSTS</span><strong>{problem?.sources.length ?? 0} × {problem?.destinations.length ?? 0}</strong></div></div>
          {validation.errors.length > 0 && <div className="import-issue-list error-list"><b><AlertCircle size={14} /> {validation.errors.length} item{validation.errors.length === 1 ? '' : 's'} need attention</b>{validation.errors.map((issue) => <p key={issue}>{issue}</p>)}</div>}
          {validation.warnings.length > 0 && <div className="import-issue-list warning-list"><b><AlertCircle size={14} /> Balancing note</b>{validation.warnings.map((warning) => <p key={warning}>{warning}</p>)}</div>}
          {!validation.errors.length && !validation.warnings.length && <div className="import-issue-list success-list"><b><CheckCircle2 size={14} /> Balanced model</b><p>Every source, destination, and route cost has a usable value, and supply equals demand.</p></div>}
          <div className="import-preview-actions"><button className="quiet-button" onClick={() => setStage('preview')}><ArrowLeft size={14} /> Edit preview</button><button className="primary-button" disabled={validation.errors.length > 0} onClick={() => setStage('confirmed')}>Confirm imported data <Check size={14} /></button></div>
        </>}

        {stage === 'confirmed' && problem && <>
          <div className="import-confirmed"><span className="import-confirm-icon"><CheckCircle2 size={23} /></span><span className="eyebrow">CONFIRMED MODEL</span><h3>Ready to generate the transportation matrix</h3><p>{problem.sources.length} supply sources connect to {problem.destinations.length} demand points across {problem.sources.length * problem.destinations.length} extracted route costs. The confirmed model will replace the active model and use TRANSOPT&apos;s existing solver.</p></div>
          <div className="import-preview-actions"><button className="quiet-button" onClick={() => setStage('validated')}><ArrowLeft size={14} /> Back to validation</button><button className="primary-button" onClick={() => onGenerate(problem)}>Generate matrix <ArrowRight size={14} /></button></div>
        </>}
      </motion.div>
    </AnimatePresence>

    {error && <div className="import-error" role="alert"><AlertCircle size={16} /><div><b>Import didn&apos;t complete</b><p>{error}</p></div><button className="icon-quiet" onClick={() => setError('')} aria-label="Dismiss import error"><X size={14} /></button></div>}
    {stage === 'upload' && <div className="import-privacy"><CheckCircle2 size={14} /><span>Files are parsed in your browser and are not uploaded to a server.</span><button className="text-link" onClick={onCancel}>Use the manual model builder <ArrowRight size={12} /></button></div>}
    {stage === 'validated' && validation?.errors.length ? <button className="text-link import-retry-link" onClick={() => setStage('preview')}><RotateCcw size={13} /> Correct these values in the preview</button> : null}
  </section>
}
