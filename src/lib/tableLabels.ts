/**
 * Phones show tables as stacked cards (see `.table` in index.css). Each cell needs its column
 * name for that, so this copies the header text into `data-label` on every body cell, and keeps
 * doing so as pages render new rows.
 */
export function labelTables(root: HTMLElement): () => void {
  let queued = false
  const run = () => {
    queued = false
    root.querySelectorAll<HTMLTableElement>('table.table').forEach(table => {
      const heads: string[] = []
      table.querySelectorAll('thead th').forEach(th => {
        const span = (th as HTMLTableCellElement).colSpan || 1
        for (let i = 0; i < span; i++) heads.push((th.textContent ?? '').trim())
      })
      if (!heads.length) return
      table.querySelectorAll('tbody tr').forEach(tr => {
        let col = 0
        Array.from(tr.children).forEach(cell => {
          const td = cell as HTMLTableCellElement
          const label = td.colSpan > 1 ? '' : heads[col] ?? ''
          if (td.dataset.label !== label) td.dataset.label = label
          col += td.colSpan || 1
        })
      })
    })
  }
  const obs = new MutationObserver(() => {
    if (!queued) {
      queued = true
      requestAnimationFrame(run)
    }
  })
  obs.observe(root, { childList: true, subtree: true })
  run()
  return () => obs.disconnect()
}
