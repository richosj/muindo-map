import { TYPES, TYPE_ORDER, islandById, typeOf } from './data.js'
import { filters, filteredIslands } from './list.js'
import { countInView } from './map.js'

let lastFocus = null
let detailId = null

export function toast(message) {
  const node = document.querySelector('#toast')
  node.textContent = message
  node.classList.add('is-on')
  window.clearTimeout(toast.timer)
  toast.timer = window.setTimeout(() => node.classList.remove('is-on'), 3200)
}

export function fillStaticPanels() {
  const layers = document.querySelector('#layer-checks')
  const legend = document.querySelector('#legend-list')
  const mapLegend = document.querySelector('#map-legend-list')
  const legendItems = TYPE_ORDER.map((id) => {
    const type = TYPES[id]
    return `<li><span class="legend-dot" style="background:${type.color}" aria-hidden="true"></span>${type.label}</li>`
  }).join('')

  layers.innerHTML = TYPE_ORDER.map((id) => {
    const type = TYPES[id]
    return `<label class="picker-option">
      <input type="checkbox" id="layer-${id}" value="${id}" checked />
      <span class="picker-card">
        <span class="legend-dot" style="background:${type.color}" aria-hidden="true"></span>${type.label}
      </span>
    </label>`
  }).join('')
  if (legend) legend.innerHTML = legendItems
  if (mapLegend) mapLegend.innerHTML = legendItems
}

export function syncTypeControls() {
  const select = document.querySelector('#type-filter')
  const active = TYPE_ORDER.filter((id) => filters.types.has(id))
  document.querySelector('#layer-count').textContent = `${active.length}개 선택`
  document.querySelector('[data-action="layers-all"]').disabled = active.length === TYPE_ORDER.length
  if (active.length === TYPE_ORDER.length) select.value = 'all'
  else if (active.length === 1) select.value = active[0]
  else select.value = 'mixed'
  TYPE_ORDER.forEach((id) => {
    const input = document.querySelector(`#layer-${id}`)
    if (input) input.checked = filters.types.has(id)
  })
}

export function renderStatus() {
  const total = document.querySelector('#stat-total')
  const types = document.querySelector('#stat-types')
  const seas = document.querySelector('#stat-seas')
  const bounds = document.querySelector('#stat-bounds')
  const selected = document.querySelector('#stat-selected')
  const results = filteredIslands()
  total.textContent = String(results.length)

  const denominator = results.length || 1
  types.innerHTML = TYPE_ORDER.map((id) => {
    const type = TYPES[id]
    const count = results.filter((island) => island.type === id).length
    const width = Math.round((count / denominator) * 100)
    return `<li>
      <span class="stat-label"><i style="background:${type.color}"></i>${type.label}</span>
      <span class="stat-bar"><span style="width:${width}%;background:${type.color}"></span></span>
      <b>${count}</b>
    </li>`
  }).join('')

  const seaNames = ['서해', '남해', '동해', '제주']
  seas.innerHTML = seaNames
    .map((sea) => {
      const count = results.filter((island) => island.sea === sea).length
      const width = Math.round((count / denominator) * 100)
      return `<li>
        <span class="stat-label">${sea}</span>
        <span class="stat-bar"><span style="width:${width}%"></span></span>
        <b>${count}</b>
      </li>`
    })
    .join('')

  bounds.textContent = String(countInView())
  const island = islandById(filters.selectedId)
  if (!island) {
    selected.innerHTML = '<p>목록이나 지도에서 도서를 선택하면 요약이 표시됩니다.</p>'
    return
  }
  const type = typeOf(island.type)
  selected.innerHTML = `<p class="stat-name">${island.name}</p>
    <p><span class="krds-badge ${type.badge}">${type.label}</span></p>
    <p>${island.address}</p>
    <p>면적 ${island.area.toFixed(1)}ha · ${island.code}</p>
    <button type="button" class="krds-btn small primary" data-action="detail" data-id="${island.id}">상세정보</button>`
}

function escapeText(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

export function setDetailTab(which = 'info') {
  const infoTab = document.querySelector('#tab_detail_info')
  const ruleTab = document.querySelector('#tab_detail_rule')
  const infoPanel = document.querySelector('#panel_detail_info')
  const rulePanel = document.querySelector('#panel_detail_rule')
  const infoOn = which === 'info'
  infoTab?.classList.toggle('active', infoOn)
  ruleTab?.classList.toggle('active', !infoOn)
  infoPanel?.classList.toggle('active', infoOn)
  rulePanel?.classList.toggle('active', !infoOn)
  if (infoPanel) infoPanel.hidden = !infoOn
  if (rulePanel) rulePanel.hidden = infoOn
  const infoLabel = infoTab?.querySelector('.sr-only')
  const ruleLabel = ruleTab?.querySelector('.sr-only')
  if (infoLabel) infoLabel.textContent = infoOn ? ' 선택됨' : ''
  if (ruleLabel) ruleLabel.textContent = infoOn ? '' : ' 선택됨'
}

export function isDetailOpen() {
  return document.querySelector('#detail-panel')?.classList.contains('is-open')
}

function isDesktop() {
  return window.matchMedia('(min-width: 961px)').matches
}

export function closeDetail({ keepList = true } = {}) {
  const panel = document.querySelector('#detail-panel')
  if (!panel || (!panel.classList.contains('is-open') && panel.hidden)) return
  panel.classList.remove('is-open', 'is-dragging')
  panel.setAttribute('aria-hidden', 'true')
  document.querySelector('.app-body')?.classList.remove('is-detail')
  document.body.classList.remove('is-detail-open')
  const sheet = panel.querySelector('.detail-sheet')
  if (sheet) sheet.style.transform = ''
  window.setTimeout(() => {
    if (!panel.classList.contains('is-open')) panel.hidden = true
  }, 280)
  detailId = null

  if (!isDesktop() && !keepList) toggleList(false)
  if (!isDesktop() && keepList) toggleList(true)

  if (lastFocus instanceof HTMLElement) {
    lastFocus.focus({ preventScroll: true })
    lastFocus = null
  }

  window.dispatchEvent(new CustomEvent('mu:layout'))
}

export function backToList() {
  closeDetail({ keepList: true })
}

export function openDetail(id) {
  const island = islandById(id)
  const panel = document.querySelector('#detail-panel')
  if (!island || !panel) return

  detailId = island.id
  const type = typeOf(island.type)
  document.querySelector('#detail-title').textContent = island.name
  document.querySelector('#detail-region').textContent = `${island.sea} · ${island.address}`
  document.querySelector('#detail-badges').innerHTML =
    `<span class="krds-badge ${type.badge}">${type.label}</span><span class="krds-badge bg-light-gray">${escapeText(island.code)}</span>`
  const rows = [
    ['관리번호', island.code],
    ['관리유형', type.label],
    ['소재지', island.address],
    ['해역', island.sea],
    ['면적', `${island.area.toFixed(1)} ha`],
    ['좌표', `${island.lat.toFixed(4)}, ${island.lng.toFixed(4)}`],
    ['지정 연도', island.designated],
  ]
  document.querySelector('#detail-table').innerHTML = rows
    .map(
      ([label, value]) =>
        `<div class="detail-row"><dt>${escapeText(label)}</dt><dd>${escapeText(value)}</dd></div>`,
    )
    .join('')
  document.querySelector('#detail-summary').textContent = island.summary
  document.querySelector('#detail-rule').textContent = type.rule
  document.querySelector('#detail-note').textContent = island.note
  document.querySelector('#detail-focus').dataset.id = island.id
  panel.querySelector('.detail-scroll').scrollTop = 0
  setDetailTab('info')

  lastFocus = document.querySelector('.island-card.is-selected .island-detail') || document.activeElement
  panel.hidden = false
  panel.classList.remove('is-dragging')
  panel.setAttribute('aria-hidden', 'false')
  document.querySelector('.app-body')?.classList.add('is-detail')
  document.body.classList.add('is-detail-open')
  toggleDrawer(false)

  // 1차 목록은 유지하고, 옆에 2차 패널을 붙인다.
  if (!isDesktop()) toggleList(true)

  requestAnimationFrame(() => {
    panel.classList.add('is-open')
    panel.querySelector('.detail-sheet')?.focus({ preventScroll: true })
    window.dispatchEvent(new CustomEvent('mu:layout'))
  })
}

export function currentDetailId() {
  return detailId
}

export function isModalOpen() {
  return Boolean(document.querySelector('.krds-modal.shown, .krds-modal.in'))
}

export function toggleDrawer(force) {
  const nav = document.querySelector('#mobile-nav')
  if (!nav) return
  const opened = nav.classList.contains('is-open') || getComputedStyle(nav).display !== 'none'
  if (force === false || (force == null && opened)) {
    if (opened) document.querySelector('#close-nav')?.click()
  }
}

export function toggleStatus(force) {
  const panel = document.querySelector('#status-panel')
  if (!panel) return
  const open = force ?? !panel.classList.contains('is-open')
  panel.classList.toggle('is-open', open)
  panel.hidden = !open
  document.querySelectorAll('[data-action="status"]').forEach((button) => {
    button.setAttribute('aria-expanded', String(open))
  })
  if (open) renderStatus()
}

const SHEET_LEVELS = ['peek', 'half', 'full']
const MIN_HALF_SHEET_HEIGHT = 570

export function currentSheetLevel() {
  const rail = document.querySelector('#side-rail')
  const level = rail?.dataset.sheet
  return SHEET_LEVELS.includes(level) ? level : 'peek'
}

export function setSheetLevel(level = 'peek') {
  const rail = document.querySelector('#side-rail')
  const sidebar = document.querySelector('#sidebar')
  if (!rail || !sidebar) return
  let next = SHEET_LEVELS.includes(level) ? level : 'peek'
  if (next === 'half' && rail.clientHeight < MIN_HALF_SHEET_HEIGHT) next = 'full'
  rail.dataset.sheet = next
  rail.style.removeProperty('transform')
  rail.style.removeProperty('height')
  const expanded = next !== 'peek'
  rail.classList.toggle('is-open', expanded)
  sidebar.classList.toggle('is-open', expanded)
  window.scrollTo(0, 0)
  document.documentElement.scrollTop = 0
  document.body.scrollTop = 0
  const handle = document.querySelector('#sheet-handle')
  handle?.setAttribute('aria-label', { peek: '패널 펼치기', half: '패널 크게 보기', full: '패널 접기' }[next])
  handle?.setAttribute('aria-expanded', String(expanded))
  window.dispatchEvent(new Event('mu:layout'))
}

export function toggleList(force) {
  const sidebar = document.querySelector('#sidebar')
  const rail = document.querySelector('#side-rail')
  if (!rail || !sidebar) return

  if (isDesktop()) {
    const open = force ?? !(rail.classList.contains('is-open') || sidebar.classList.contains('is-open'))
    sidebar.classList.toggle('is-open', open)
    rail.classList.toggle('is-open', open)
    return
  }

  // 모바일: 닫힘 = peek, 열림 = half (핸들로 full까지)
  if (force === true) setSheetLevel(currentSheetLevel() === 'peek' ? 'half' : currentSheetLevel())
  else if (force === false) setSheetLevel('peek')
  else setSheetLevel(currentSheetLevel() === 'peek' ? 'half' : 'peek')
}

export function closePopovers(exceptId) {
  document.querySelectorAll('.map-pop').forEach((pop) => {
    if (pop.id === exceptId) return
    pop.hidden = true
  })
  document.querySelectorAll('.tool-btn').forEach((button) => {
    const controls = button.getAttribute('aria-controls')
    if (!controls || controls === exceptId || !document.querySelector(`#${controls}.map-pop`)) return
    button.setAttribute('aria-expanded', 'false')
  })
}

export function togglePopover(id, button) {
  const pop = document.querySelector(`#${id}`)
  const willOpen = pop.hidden
  closePopovers(willOpen ? id : undefined)
  pop.hidden = !willOpen
  button.setAttribute('aria-expanded', String(willOpen))
}

export function visibleIslandCount() {
  return filteredIslands().length
}

export function bindTouchGestures() {
  const panel = document.querySelector('#detail-panel')
  const sheet = panel?.querySelector('.detail-sheet')
  const drawer = document.querySelector('#all-menu')
  const drawerPanel = drawer?.querySelector('.all-menu-panel')
  const sidebar = document.querySelector('#sidebar')
  if (!panel || !sheet) return

  const mobile = () => !window.matchMedia('(min-width: 961px)').matches

  function attachSwipe(target, { onClose, axis = 'y', host = null } = {}) {
    let startX = 0
    let startY = 0
    let current = 0
    let active = false
    let locked = null

    const onStart = (event) => {
      if (!event.touches?.[0]) return
      const scrollable = event.target.closest('.detail-scroll, .sidebar-main, .status-body')
      if (scrollable && scrollable.scrollTop > 0 && axis === 'y') return
      if (axis === 'x' && target.scrollTop > 0) return
      active = true
      locked = null
      startX = event.touches[0].clientX
      startY = event.touches[0].clientY
      current = 0
      host?.classList.add('is-dragging')
    }

    const onMove = (event) => {
      if (!active || !event.touches?.[0]) return
      const dx = event.touches[0].clientX - startX
      const dy = event.touches[0].clientY - startY
      if (!locked) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return
        locked = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'
      }
      if (locked !== axis) return
      event.preventDefault()
      current = axis === 'y' ? Math.max(0, dy) : Math.max(0, dx)
      if (axis === 'y') target.style.transform = `translateY(${current}px)`
      else target.style.transform = `translateX(${current}px)`
    }

    const onEnd = () => {
      if (!active) return
      active = false
      host?.classList.remove('is-dragging')
      const threshold = axis === 'y' ? 110 : 90
      if (current > threshold) {
        target.style.transform = ''
        onClose?.()
        return
      }
      target.style.transform = ''
    }

    target.addEventListener('touchstart', onStart, { passive: true })
    target.addEventListener('touchmove', onMove, { passive: false })
    target.addEventListener('touchend', onEnd)
    target.addEventListener('touchcancel', onEnd)
  }

  // 모바일 2차 패널: 오른쪽으로 밀면 목록(1차)으로 복귀
  attachSwipe(sheet, {
    axis: 'x',
    host: panel,
    onClose: () => {
      if (mobile() && isDetailOpen()) backToList()
    },
  })

  if (drawerPanel) {
    attachSwipe(drawerPanel, {
      axis: 'x',
      host: drawer,
      onClose: () => {
        if (!drawer.hidden) toggleDrawer(false)
      },
    })
  }

  const rail = document.querySelector('#side-rail')
  const handle = document.querySelector('#sheet-handle')
  if (rail && handle) {
    window.addEventListener('resize', () => {
      if (mobile() && currentSheetLevel() === 'half' && rail.clientHeight < MIN_HALF_SHEET_HEIGHT) {
        setSheetLevel('full')
      }
    })
    let startY = 0
    let startOffset = 0
    let dragging = false
    let lastY = 0
    let lastT = 0
    let velocity = 0

    const sheetOffsets = () => {
      const full = rail.offsetHeight || window.innerHeight
      return {
        peek: Math.max(0, full - 72),
        half: Math.max(0, full * 0.42),
        full: 0,
      }
    }

    const currentOffset = () => {
      const matrix = getComputedStyle(rail).transform
      if (matrix && matrix !== 'none') return new DOMMatrixReadOnly(matrix).m42
      return sheetOffsets()[currentSheetLevel()] || 0
    }

    const nearestLevel = (offset, vel) => {
      const points = sheetOffsets()
      if (rail.clientHeight < MIN_HALF_SHEET_HEIGHT) {
        if (Math.abs(vel) > 0.55) return vel > 0 ? 'peek' : 'full'
        return offset > points.peek / 2 ? 'peek' : 'full'
      }
      // vel > 0 = finger down = collapse, vel < 0 = expand
      if (vel < -0.55) {
        if (offset > points.half + 12) return 'half'
        return 'full'
      }
      if (vel > 0.55) {
        if (offset < points.half - 12) return 'half'
        return 'peek'
      }
      return Object.entries(points).reduce((best, [level, value]) =>
        Math.abs(value - offset) < Math.abs(points[best] - offset) ? level : best,
      'peek')
    }

    const canStartFrom = (target) =>
      target.closest('#sheet-handle, .sidebar-head, .result-count, .sidebar-toolbar')

    const onStart = (event) => {
      if (!mobile() || isDetailOpen() || !event.touches?.[0]) return
      if (!canStartFrom(event.target) || event.target.closest('input, select, .krds-btn')) return
      dragging = true
      startY = event.touches[0].clientY
      startOffset = currentOffset()
      lastY = startY
      lastT = performance.now()
      velocity = 0
      rail.classList.add('is-sheet-dragging')
      rail.style.transform = `translate3d(0, ${startOffset}px, 0)`
      window.scrollTo(0, 0)
    }

    const onMove = (event) => {
      if (!dragging || !event.touches?.[0]) return
      event.preventDefault()
      window.scrollTo(0, 0)
      const y = event.touches[0].clientY
      const now = performance.now()
      const dt = Math.max(1, now - lastT)
      velocity = (y - lastY) / dt
      lastY = y
      lastT = now
      const { peek, full } = sheetOffsets()
      const next = Math.min(peek, Math.max(full, startOffset + (y - startY)))
      rail.style.transform = `translate3d(0, ${next}px, 0)`
    }

    const onEnd = () => {
      if (!dragging) return
      dragging = false
      rail.classList.remove('is-sheet-dragging')
      const offset = currentOffset()
      rail.style.removeProperty('transform')
      setSheetLevel(nearestLevel(offset, velocity))
    }

    handle.addEventListener('click', () => {
      if (!mobile() || isDetailOpen() || dragging) return
      const level = currentSheetLevel()
      setSheetLevel(level === 'peek' ? 'half' : level === 'half' ? 'full' : 'peek')
    })

    rail.addEventListener('touchstart', onStart, { passive: true })
    rail.addEventListener('touchmove', onMove, { passive: false })
    rail.addEventListener('touchend', onEnd)
    rail.addEventListener('touchcancel', onEnd)
  }
}
