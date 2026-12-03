'use client'

/* ============================================================================
 * Wide tables: shows that there is more to the right (or left).
 *
 * Every horizontal scroll box in the admin (.overflow-x-auto) whose content is
 * wider than the screen gets a faded edge on the side with more columns and a
 * small "Scroll right to see more columns" line above it, which also scrolls
 * when clicked. Nothing shows when the whole table fits. Works on every page
 * without each table having to ask for it.
 * ========================================================================== */

import { useEffect } from 'react'

const HINT = 'data-scroll-hint'

function update(box: HTMLElement, hints: Map<HTMLElement, HTMLElement>) {
  const more = box.scrollWidth - box.clientWidth > 4
  const left = more && box.scrollLeft > 4
  const right = more && box.scrollLeft + box.clientWidth < box.scrollWidth - 4
  box.toggleAttribute('data-more-left', left)
  box.toggleAttribute('data-more-right', right)

  let hint = hints.get(box)
  if (!more) {
    hint?.remove()
    hints.delete(box)
    return
  }
  if (!hint || !hint.isConnected) {
    const button = document.createElement('button')
    button.type = 'button'
    hint = button
    hint.setAttribute(HINT, '')
    hint.className = 'mb-1.5 ml-auto flex items-center gap-1 text-xs text-muted hover:text-accent print:hidden'
    hint.addEventListener('click', () => {
      const back = !box.hasAttribute('data-more-right')
      box.scrollBy({ left: (back ? -1 : 1) * box.clientWidth * 0.8, behavior: 'smooth' })
    })
    box.before(hint)
    hints.set(box, hint)
  }
  hint.textContent = right ? 'Scroll right to see more columns →' : '← Scroll left to see the first columns'
}

export function ScrollHints() {
  useEffect(() => {
    const hints = new Map<HTMLElement, HTMLElement>()
    const seen = new WeakSet<HTMLElement>()
    const resize = new ResizeObserver((entries) => entries.forEach((e) => update(e.target as HTMLElement, hints)))
    let frame = 0

    const scan = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        /* A table that is gone takes its hint line with it. */
        for (const [box, hint] of hints) {
          if (!box.isConnected) {
            hint.remove()
            hints.delete(box)
          }
        }
        /* Tables only: tab bars scroll too, but have no columns. */
        document.querySelectorAll<HTMLElement>('main .overflow-x-auto:has(> table)').forEach((box) => {
          if (!seen.has(box)) {
            seen.add(box)
            box.addEventListener('scroll', () => update(box, hints), { passive: true })
            resize.observe(box)
            const table = box.firstElementChild
            if (table) resize.observe(table)
          }
          update(box, hints)
        })
      })
    }

    scan()
    /* New pages, new tables, a page of rows changed: look again. Our own hint
       lines are ignored, or adding one would trigger the next look. */
    const watch = new MutationObserver((list) => {
      if (list.every((m) => [...m.addedNodes, ...m.removedNodes].every((n) => n instanceof HTMLElement && n.hasAttribute(HINT)))) return
      scan()
    })
    watch.observe(document.body, { childList: true, subtree: true })
    return () => {
      hints.forEach((hint) => hint.remove())
      watch.disconnect()
      resize.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [])
  return null
}
