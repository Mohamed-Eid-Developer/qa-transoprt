import * as XLSX from 'xlsx'
import type { TransportationProblem } from './transportation'

const MAX_FILE_BYTES = 15 * 1024 * 1024
const MAX_PDF_PAGES = 40
const MAX_DIMENSION = 20

type Grid = unknown[][]
export type ImportedProblem = {
  problem: TransportationProblem
  sourceName: string
  detail: string
}
export type ImportValidation = {
  errors: string[]
  warnings: string[]
  totalSupply: number
  totalDemand: number
}

function label(value: unknown) {
  return String(value ?? '').trim()
}

function numericValue(value: unknown): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : Number.NaN
  const normalized = label(value).replace(/[,$\s]/g, '')
  if (!normalized || !/^-?(?:\d+\.?\d*|\.\d+)$/.test(normalized)) return Number.NaN
  const parsed = Number(normalized)
  return Number.isFinite(parsed) ? parsed : Number.NaN
}

function isMarker(value: unknown, pattern: RegExp) {
  return pattern.test(label(value).toLowerCase())
}

function parseGrid(grid: Grid): TransportationProblem {
  const normalized = grid.map((row) => row.map(label))
  const headerIndex = normalized.findIndex((row) => {
    const sourceCol = row.findIndex((cell) => /^(source|warehouse|origin|supplier)$/i.test(cell))
    const supplyCol = row.findIndex((cell) => /^(supply|available|capacity)$/i.test(cell))
    return sourceCol >= 0 && supplyCol > sourceCol + 1
  })
  if (headerIndex < 0) {
    throw new Error('No transportation matrix header found. Use a row with Source, destination columns, and Supply.')
  }

  const header = normalized[headerIndex]
  const sourceCol = header.findIndex((cell) => /^(source|warehouse|origin|supplier)$/i.test(cell))
  const supplyCol = header.findIndex((cell) => /^(supply|available|capacity)$/i.test(cell))
  const demandIndex = normalized.findIndex((row, index) => index > headerIndex && isMarker(row[sourceCol], /^(demand|requirement|needs)$/i))
  if (demandIndex < 0) {
    throw new Error('A Demand row is missing. Add a final row labeled Demand with one value under each destination.')
  }

  const destinationNames = header.slice(sourceCol + 1, supplyCol)
  if (!destinationNames.length || destinationNames.some((name) => !name)) {
    throw new Error('Every destination column needs a name between Source and Supply.')
  }
  const sourceRows = normalized.slice(headerIndex + 1, demandIndex).filter((row) => row.some((cell) => cell !== ''))
  if (!sourceRows.length) throw new Error('No source rows were found between the header and Demand row.')
  if (sourceRows.length > MAX_DIMENSION || destinationNames.length > MAX_DIMENSION) {
    throw new Error(`The importer supports up to ${MAX_DIMENSION} sources and ${MAX_DIMENSION} destinations per model.`)
  }

  const sources = sourceRows.map((row, index) => ({
    id: `import-source-${index + 1}`,
    name: label(row[sourceCol]),
    location: '',
    quantity: numericValue(row[supplyCol]),
  }))
  const destinations = destinationNames.map((name, col) => ({
    id: `import-destination-${col + 1}`,
    name,
    location: '',
    quantity: numericValue(normalized[demandIndex][sourceCol + col + 1]),
  }))
  const costs = sourceRows.map((row) => destinationNames.map((_, col) => numericValue(row[sourceCol + col + 1])))

  return { sources, destinations, costs }
}

export async function extractTransportationFile(file: File): Promise<ImportedProblem> {
  if (file.size > MAX_FILE_BYTES) throw new Error('This file exceeds the 15 MB import limit. Choose a smaller file and try again.')
  if (file.size === 0) throw new Error('The selected file is empty.')
  const extension = file.name.split('.').pop()?.toLowerCase()

  if (extension === 'xlsx' || extension === 'xls') {
    try {
      const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: false, dense: true })
      for (const sheetName of workbook.SheetNames) {
        const worksheet = workbook.Sheets[sheetName]
        const grid = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: '', blankrows: false }) as Grid
        try {
          const problem = parseGrid(grid)
          return { problem, sourceName: file.name, detail: `Worksheet: ${sheetName}` }
        } catch (error) {
          if (sheetName === workbook.SheetNames[workbook.SheetNames.length - 1]) throw error
        }
      }
      throw new Error('The workbook does not contain a readable worksheet.')
    } catch (error) {
      if (error instanceof Error && error.message.startsWith('No transportation matrix')) throw error
      if (error instanceof Error && (error.message.startsWith('A Demand') || error.message.startsWith('Every destination') || error.message.startsWith('No source') || error.message.startsWith('The importer'))) throw error
      throw new Error('Excel could not be read. Check that the file is a valid .xlsx or .xls workbook and try again.')
    }
  }

  if (extension === 'pdf') {
    try {
      const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
      pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/legacy/build/pdf.worker.mjs', import.meta.url).toString()
      const loadingTask = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) })
      const document = await loadingTask.promise
      if (document.numPages > MAX_PDF_PAGES) {
        await loadingTask.destroy()
        throw new Error(`This PDF has ${document.numPages} pages. The importer supports up to ${MAX_PDF_PAGES} pages at a time.`)
      }

      const rows: { y: number; cells: { x: number; right: number; text: string }[] }[] = []
      let extractedTextLength = 0
      for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber++) {
        const page = await document.getPage(pageNumber)
        const content = await page.getTextContent()
        for (const item of content.items) {
          if (!('str' in item) || !item.str.trim()) continue
          extractedTextLength += item.str.length
          const x = item.transform[4]
          const y = item.transform[5]
          let row = rows.find((candidate) => Math.abs(candidate.y - y) < 3)
          if (!row) {
            row = { y, cells: [] }
            rows.push(row)
          }
          row.cells.push({ x, right: x + item.width, text: item.str.trim() })
        }
        page.cleanup()
      }
      await loadingTask.destroy()
      if (!extractedTextLength) {
        throw new Error('No selectable text was found. This PDF may be a scan; OCR is not available, so use a text-based PDF or an Excel file.')
      }

      const grid = rows
        .sort((a, b) => b.y - a.y)
        .map((row) => {
          const cells: string[] = []
          let current = ''
          let right = Number.NEGATIVE_INFINITY
          for (const item of row.cells.sort((a, b) => a.x - b.x)) {
            if (current && item.x - right > 18) {
              cells.push(current.trim())
              current = ''
            }
            current = current ? `${current} ${item.text}` : item.text
            right = Math.max(right, item.right)
          }
          if (current) cells.push(current.trim())
          return cells
        })
      const problem = parseGrid(grid)
      return { problem, sourceName: file.name, detail: `PDF text extracted from ${document.numPages} ${document.numPages === 1 ? 'page' : 'pages'}` }
    } catch (error) {
      if (error instanceof Error && (error.message.includes('No selectable text') || error.message.includes('supports up to') || error.message.includes('transportation matrix') || error.message.includes('Demand row') || error.message.includes('destination column') || error.message.includes('source rows'))) throw error
      throw new Error('The PDF could not be read as a transportation table. Use a text-based PDF with aligned Source, destination, Supply, and Demand columns.')
    }
  }

  throw new Error('Choose an Excel workbook (.xlsx or .xls) or a PDF (.pdf).')
}

export function validateTransportationImport(problem: TransportationProblem): ImportValidation {
  const errors: string[] = []
  const warnings: string[] = []
  if (problem.sources.length < 1 || problem.sources.length > MAX_DIMENSION) errors.push(`Add between 1 and ${MAX_DIMENSION} supply sources.`)
  if (problem.destinations.length < 1 || problem.destinations.length > MAX_DIMENSION) errors.push(`Add between 1 and ${MAX_DIMENSION} demand points.`)
  problem.sources.forEach((source, index) => {
    if (!source.name.trim()) errors.push(`Source ${index + 1} needs a name.`)
    if (!Number.isFinite(source.quantity) || source.quantity < 0) errors.push(`Source ${index + 1} needs a valid non-negative supply quantity.`)
  })
  problem.destinations.forEach((destination, index) => {
    if (!destination.name.trim()) errors.push(`Destination ${index + 1} needs a name.`)
    if (!Number.isFinite(destination.quantity) || destination.quantity < 0) errors.push(`Destination ${index + 1} needs a valid non-negative demand quantity.`)
  })
  problem.sources.forEach((source, row) => problem.destinations.forEach((destination, col) => {
    if (!Number.isFinite(problem.costs[row]?.[col]) || (problem.costs[row]?.[col] ?? -1) < 0) {
      errors.push(`Cost from ${source.name || `Source ${row + 1}`} to ${destination.name || `Destination ${col + 1}`} must be a valid non-negative number.`)
    }
  }))

  const totalSupply = problem.sources.reduce((sum, source) => sum + (Number.isFinite(source.quantity) ? source.quantity : 0), 0)
  const totalDemand = problem.destinations.reduce((sum, destination) => sum + (Number.isFinite(destination.quantity) ? destination.quantity : 0), 0)
  if (totalSupply !== totalDemand) warnings.push(`Supply (${totalSupply.toLocaleString()}) and demand (${totalDemand.toLocaleString()}) differ. TRANSOPT will balance the model with a zero-cost dummy node.`)
  return { errors, warnings, totalSupply, totalDemand }
}

export function createExcelTemplate(): Uint8Array {
  const workbook = XLSX.utils.book_new()
  const worksheet = XLSX.utils.aoa_to_sheet([
    ['Source', 'Destination 1', 'Destination 2', 'Supply'],
    ['Source 1', '', '', ''],
    ['Source 2', '', '', ''],
    ['Demand', '', '', ''],
  ])
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Transportation model')
  return new Uint8Array(XLSX.write(workbook, { bookType: 'xlsx', type: 'array' }))
}
