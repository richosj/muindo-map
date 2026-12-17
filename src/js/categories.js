import { TYPE_ORDER, SEA_ORDER } from './data.js'
import { filters, setSea, setTypes } from './list.js'
import { closePopovers } from './ui.js'

function selection(values, options) {
  if (values.size === options.length) return 'all'
  return values.size === 1 ? [...values][0] : 'mixed'
}

export function bindCategories(applyFilters) {
  const bar = document.querySelector('.map-categories')
  const row = bar.querySelector('.category-row')
  const more = bar.querySelector('.category-more')
  const panel = bar.querySelector('#category-panel')
  const groups = panel.querySelector('.category-groups')
  const selects = [...document.querySelectorAll('.map-filter-select')]
  const chips = []

  for (const select of selects) {
    const group = document.createElement('div')
    group.setAttribute('role', 'group')
    group.setAttribute('aria-label', select.title)
    const title = document.createElement('h4')
    title.textContent = select.title
    group.append(title)
    for (const option of select.options) {
      if (option.hidden || option.value === 'all') continue
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'category-chip'
      button.textContent = option.text
      button.dataset.filterId = select.id
      button.value = option.value
      group.append(button)
      const quick = button.cloneNode(true)
      row.insertBefore(quick, more)
      chips.push({ button, quick, select })
    }
    groups.append(group)
  }

  // 마지막 더보기 버튼이 잘리지 않게, 실제 글자 폭으로 앞쪽 네 칸을 계산한다.
  function fitRow() {
    const gap = parseFloat(getComputedStyle(row).columnGap)
    let space = row.clientWidth - more.offsetWidth
    const candidates = chips.filter(({ selected, select }) => selected || select.id === 'type-filter')
    candidates.sort((a, b) => Number(b.selected) - Number(a.selected))
    const visible = new Set()
    const first = candidates.slice(0, 4)
    for (const { quick } of first) quick.hidden = false
    for (const { quick } of first) {
      space -= quick.offsetWidth + gap
      if (space < 0) break
      visible.add(quick)
    }
    for (const { quick } of chips) quick.hidden = !visible.has(quick)
  }

  function sync() {
    const values = {
      'type-filter': selection(filters.types, TYPE_ORDER),
      'sea-filter': selection(filters.seas, SEA_ORDER),
      'area-filter': filters.area,
    }
    for (const select of selects) select.value = values[select.id]
    for (const chip of chips) {
      const { button, quick, select } = chip
      const selected = select.value === 'mixed'
        ? (select.id === 'type-filter' ? filters.types : filters.seas).has(button.value)
        : select.value === button.value
      chip.selected = selected
      button.setAttribute('aria-pressed', String(selected))
      quick.setAttribute('aria-pressed', String(selected))
    }
    fitRow()
    more.classList.toggle('has-selection', chips.some(({ quick, selected }) => quick.hidden && selected))
  }

  function close(focus = true) {
    if (panel.hidden) return false
    panel.hidden = true
    more.setAttribute('aria-expanded', 'false')
    if (focus) more.focus({ preventScroll: true })
    return true
  }

  more.addEventListener('click', () => {
    if (close()) return
    closePopovers()
    panel.hidden = false
    more.setAttribute('aria-expanded', 'true')
  })
  panel.querySelector('.category-close').addEventListener('click', () => close())
  panel.querySelector('.category-reset').addEventListener('click', () => {
    setTypes(TYPE_ORDER)
    setSea('all')
    filters.area = 'all'
    applyFilters({ fit: true })
  })
  bar.addEventListener('click', (event) => {
    const button = event.target.closest('.category-chip')
    if (!button) return
    const select = document.getElementById(button.dataset.filterId)
    select.value = button.getAttribute('aria-pressed') === 'true' ? 'all' : button.value
    select.dispatchEvent(new Event('change', { bubbles: true }))
    close()
  })
  document.addEventListener('click', (event) => {
    if (!bar.contains(event.target)) close(false)
  })
  new ResizeObserver(sync).observe(row)
  document.fonts.ready.then(sync)
  return { sync, close }
}
