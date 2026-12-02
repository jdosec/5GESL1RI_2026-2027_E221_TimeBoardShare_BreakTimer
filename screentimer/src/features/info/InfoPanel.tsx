import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { FaqAlert, Panels } from '../../config/schema'
import { useTicker } from '../../hooks/useCycle'
import { usePages } from '../../hooks/usePages'
import type { SourceState } from '../../sources/useSource'
import { FaqList } from '../faq/FaqList'
import { FaqStatus } from '../faq/FaqStatus'
import type { FaqEntry } from '../faq/parseFaq'
import { useFaqAlert } from '../faq/useFaqAlert'
import { InstructionList } from '../instructions/InstructionList'
import type { InstructionRow } from '../instructions/toInstructionRows'
import styles from './InfoPanel.module.css'
import { PageIndicator } from './PageIndicator'

interface InfoPanelProps {
  instructions: InstructionRow[]
  faq: FaqEntry[]
  faqStatus: SourceState
  cycleSeconds: number
  faqAlert: FaqAlert
  panels: Panels
}

type Section = 'instructions' | 'faq'

/**
 * Instructions and FAQ, each split into as many pages as needed to fit: side
 * by side with `panels` 2, one after the other in a single panel with 1, or
 * only one of them with `instructions` / `faq`.
 */
export function InfoPanel({ instructions, faq, faqStatus, cycleSeconds, faqAlert, panels }: InfoPanelProps) {
  // No chime nor badge for a FAQ that is not on screen.
  const faqChanges = useFaqAlert(faq, faqStatus.settled, panels === 'instructions' ? 'off' : faqAlert)
  const [section, setSection] = useState<Section>('instructions')
  const [seenChanges, setSeenChanges] = useState(faqChanges)
  // Stable, so a re-render does not fire PagedPanel's end-of-cycle effect twice.
  const nextSection = useCallback(() => setSection((s) => (s === 'instructions' ? 'faq' : 'instructions')), [])

  // A FAQ change brings the FAQ on screen right away in single-panel mode.
  if (faqChanges !== seenChanges) {
    setSeenChanges(faqChanges)
    if (faqChanges > 0) setSection('faq')
  }

  const instructionsPanel = (onCycleEnd?: () => void) => (
    <PagedPanel
      key="instructions"
      title="Consignes"
      items={instructions}
      renderList={(rows) => <InstructionList rows={rows} />}
      empty="Aucune consigne."
      cycleSeconds={cycleSeconds}
      onCycleEnd={onCycleEnd}
    />
  )
  const faqPanel = (onCycleEnd?: () => void) => (
    <PagedPanel
      key="faq"
      title="Questions fréquentes"
      items={faq}
      renderList={(entries) => <FaqList entries={entries} />}
      empty="Aucune question pour le moment."
      cycleSeconds={cycleSeconds}
      status={<FaqStatus status={faqStatus} />}
      alertKey={faqChanges}
      onCycleEnd={onCycleEnd}
    />
  )

  if (panels === '2') {
    return (
      <div className={styles.split}>
        {instructionsPanel()}
        {faqPanel()}
      </div>
    )
  }

  // Single full-width panel: alternating with `1`, otherwise always the same section.
  const shown = panels === '1' ? section : panels
  const onCycleEnd = panels === '1' ? nextSection : undefined
  return (
    <div className={styles.single}>{shown === 'instructions' ? instructionsPanel(onCycleEnd) : faqPanel(onCycleEnd)}</div>
  )
}

interface PagedPanelProps<T> {
  title: string
  items: readonly T[]
  /** A list whose children are the given items, one each: they are measured to split the pages. */
  renderList: (items: readonly T[]) => ReactNode
  empty: string
  cycleSeconds: number
  status?: ReactNode
  /** Shows a short « Mise à jour » badge each time it changes; 0 shows nothing. */
  alertKey?: number
  /**
   * Called once every page has been shown for `cycleSeconds`, even when there
   * is a single page. Without it, the pages loop forever.
   */
  onCycleEnd?: () => void
}

/** Rotates through the pages every `cycleSeconds`, unless paused on this screen. */
function PagedPanel<T>({
  title,
  items,
  renderList,
  empty,
  cycleSeconds,
  status,
  alertKey = 0,
  onCycleEnd,
}: PagedPanelProps<T>) {
  const { viewportRef, measureRef, pages: fitted } = usePages(items)
  const [paused, setPaused] = useState(false)

  // An empty list still gets one page, which shows the `empty` message.
  const pages = useMemo<(readonly T[])[]>(() => (fitted.length > 0 ? fitted : [[]]), [fitted])
  const tick = useTicker(cycleSeconds, !paused && (pages.length > 1 || onCycleEnd !== undefined))
  const index = tick % pages.length
  const cycleDone = tick > 0 && index === 0

  useEffect(() => {
    if (cycleDone) onCycleEnd?.()
  }, [cycleDone, onCycleEnd])
  const page = pages[index] ?? []
  const rotating = pages.length > 1
  const pauseLabel = `${paused ? 'Reprendre' : 'Mettre en pause'} la rotation : ${title}`

  return (
    <section className={styles.panel}>
      <header className={styles.header}>
        <h2 className={styles.title}>
          {title}
          {rotating && (
            <span className={styles.counter}>
              {index + 1}/{pages.length}
            </span>
          )}
          {/* Keyed by the change count, so each change restarts the animation. */}
          {alertKey > 0 && (
            <span key={alertKey} className={styles.alertBadge} role="status">
              Mise à jour
            </span>
          )}
        </h2>
        <div className={styles.headerActions}>
          {status}
          {rotating && (
            <button
              type="button"
              className={styles.pauseButton}
              onClick={() => setPaused((p) => !p)}
              aria-label={pauseLabel}
              title={pauseLabel}
            >
              {paused ? '▶' : '⏸'}
            </button>
          )}
        </div>
      </header>

      <div ref={viewportRef} className={styles.viewport}>
        <div key={index} className={styles.page}>
          {page.length > 0 ? renderList(page) : <p className={styles.empty}>{empty}</p>}
        </div>
        {items.length > 0 && (
          <div ref={measureRef} className={styles.measure} aria-hidden>
            {renderList(items)}
          </div>
        )}
      </div>

      {rotating && <PageIndicator count={pages.length} index={index} cycleSeconds={cycleSeconds} paused={paused} />}
    </section>
  )
}
