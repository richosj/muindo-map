import { ISLANDS, SEA_ORDER, TYPES, typeOf } from './data.js'
import { getDistance } from 'ol/sphere.js'

export const PAGE_SIZE = 8

export const filters = {
  keyword: '',
  scope: 'all',
  types: new Set(Object.keys(TYPES)),
  seas: new Set(SEA_ORDER),
  area: 'all',
  sido: '',
  sigungu: '',
  radius: null,
  order: 'default',
  page: 1,
  selectedId: null,
  view: 'card',
}

export function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

function matchArea(area, range) {
  if (range === 'all') return true
  if (range === '0-10') return area < 10
  if (range === '10-30') return area >= 10 && area < 30
  if (range === '30-100') return area >= 30 && area < 100
  if (range === '100+') return area >= 100
  return true
}

export function filteredIslands() {
  const keyword = filters.keyword.trim().toLowerCase()
  const items = ISLANDS.filter((island) => {
    if (!filters.types.has(island.type)) return false
    if (filters.sido && island.sido !== filters.sido) return false
    if (filters.sigungu && island.sigungu !== filters.sigungu) return false
    if (filters.radius) {
      const { center, km } = filters.radius
      if (getDistance(center, [island.lng, island.lat]) > km * 1000) return false
    }
    if (!filters.seas.has(island.sea)) return false
    if (!matchArea(island.area, filters.area)) return false
    if (!keyword) return true
    const region = `${island.address} ${island.sido} ${island.sigungu} ${island.sea}`.toLowerCase()
    if (filters.scope === 'name') return island.name.toLowerCase().includes(keyword)
    if (filters.scope === 'code') return island.code.toLowerCase().includes(keyword)
    if (filters.scope === 'region') return region.includes(keyword)
    return (
      island.name.toLowerCase().includes(keyword) ||
      island.code.toLowerCase().includes(keyword) ||
      region.includes(keyword)
    )
  })
  if (filters.order === 'name') items.sort((a, b) => a.name.localeCompare(b.name, 'ko'))
  if (filters.order === 'area') items.sort((a, b) => b.area - a.area)
  return items
}

export function pageCount(total = filteredIslands().length) {
  return Math.max(1, Math.ceil(total / PAGE_SIZE))
}

export function currentPageItems() {
  const items = filteredIslands()
  const pages = pageCount(items.length)
  if (filters.page > pages) filters.page = pages
  if (filters.page < 1) filters.page = 1
  const start = (filters.page - 1) * PAGE_SIZE
  return { items, pageItems: items.slice(start, start + PAGE_SIZE), pages }
}

function pageModel(current, total) {
  if (total <= 6) return Array.from({ length: total }, (_, index) => index + 1)
  const pages = new Set([1, total, current, current - 1, current + 1])
  if (current <= 3) [1, 2, 3].forEach((page) => pages.add(page))
  if (current >= total - 2) [total - 2, total - 1, total].forEach((page) => pages.add(page))
  const sorted = [...pages].filter((page) => page >= 1 && page <= total).sort((a, b) => a - b)
  const model = []
  sorted.forEach((page, index) => {
    if (index && page - sorted[index - 1] > 1) model.push('…')
    model.push(page)
  })
  return model
}

function highlight(text, keyword) {
  const safe = escapeHtml(text)
  const needle = keyword.trim()
  if (!needle) return safe
  const pattern = new RegExp(needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'ig')
  return safe.replace(pattern, (match) => `<mark>${match}</mark>`)
}

export function setListView(view) {
  filters.view = view === 'tree' ? 'tree' : 'card'
  document.querySelectorAll('.view-switch-btn, [data-type-view]').forEach((button) => {
    const { view, typeView } = button.dataset
    const active = (typeView || view) === filters.view
    button.classList.toggle('is-active', active)
    button.setAttribute(typeView ? 'aria-pressed' : 'aria-selected', String(active))
  })
  const cardPanel = document.querySelector('#panel-view-card')
  const treePanel = document.querySelector('#panel-view-tree')
  const modeBar = document.querySelector('#tree-mode-bar')
  const pager = document.querySelector('.sidebar-pager')
  if (cardPanel) {
    cardPanel.hidden = filters.view !== 'card'
    cardPanel.classList.toggle('is-active', filters.view === 'card')
  }
  if (treePanel) {
    treePanel.hidden = filters.view !== 'tree'
    treePanel.classList.toggle('is-active', filters.view === 'tree')
  }
  if (modeBar) modeBar.hidden = filters.view !== 'tree'
  if (pager) pager.hidden = filters.view === 'tree'
}

export function renderList() {
  const list = document.querySelector('#island-list')
  const empty = document.querySelector('#island-empty')
  const pager = document.querySelector('#island-pagination')
  const count = document.querySelector('#result-count')
  const toggleCount = document.querySelector('#list-toggle-count')
  const { items, pageItems, pages } = currentPageItems()

  count.innerHTML = `검색 결과 <strong>${items.length}</strong>건`
  const sheetCount = document.querySelector('.sheet-label')
  if (sheetCount) {
    const label = filters.view === 'tree' ? '지역별 트리' : '목록'
    sheetCount.textContent = `KRDS ${items.length}건 · ${label} 보기`
  }
  if (pager) pager.closest('.sidebar-pager').hidden = filters.view === 'tree' || pages <= 1
  if (toggleCount) toggleCount.textContent = String(items.length)

  if (filters.view === 'tree') {
    empty.hidden = items.length > 0
    list.hidden = true
    if (pager) pager.hidden = true
    return { mode: 'tree', items }
  }

  if (pager) pager.hidden = false

  list.innerHTML = (pager ? pageItems : items)
    .map((island) => {
      const type = typeOf(island.type)
      const selected = island.id === filters.selectedId
      const keywordForAddress = filters.scope === 'name' ? '' : filters.keyword
      return `<li>
        <article class="island-card${selected ? ' is-selected' : ''}" data-id="${island.id}" style="--mark:${type.color}">
          <div class="island-body">
            <div class="island-top">
              <h3 class="island-title">
                <button type="button" class="island-name" aria-pressed="${selected}">${highlight(island.name, filters.keyword)}</button>
                <span class="meta-type">${type.label}</span>
              </h3>
              <button type="button" class="island-detail" data-action="detail" data-id="${island.id}" aria-label="${escapeHtml(island.name)} 상세정보">
                상세보기 <span aria-hidden="true">›</span>
              </button>
            </div>
            <p class="island-address">${highlight(island.address, keywordForAddress)}</p>
            <p class="island-meta">
              <span>${escapeHtml(island.sea)}</span>
              <span>${island.area.toFixed(1)} ha</span>
              <span>${highlight(island.code, filters.keyword)}</span>
            </p>
          </div>
        </article>
      </li>`
    })
    .join('')

  empty.hidden = items.length > 0
  list.hidden = items.length === 0
  if (!pager) return { mode: 'card', items }

  const model = pageModel(filters.page, pages)
  const prev =
    filters.page <= 1
      ? '<span class="page-navi prev disabled">이전</span>'
      : `<a class="page-navi prev" href="#list" data-page="${filters.page - 1}">이전</a>`
  const next =
    filters.page >= pages
      ? '<span class="page-navi next disabled">다음</span>'
      : `<a class="page-navi next" href="#list" data-page="${filters.page + 1}">다음</a>`
  const links = model
    .map((item) => {
      if (item === '…') return '<span class="page-link link-dot"></span>'
      const active = item === filters.page
      const current = active ? '<span class="sr-only">현재페이지 </span>' : ''
      return `<a class="page-link${active ? ' active' : ''}" href="#list" data-page="${item}"${active ? ' aria-current="page"' : ''}>${current}${item}</a>`
    })
    .join('')

  pager.innerHTML = `${prev}<div class="page-links">${links}</div>${next}`
  return { mode: 'card', items }
}

export function setTypes(nextTypes, { resetPage = true } = {}) {
  filters.types = new Set(nextTypes)
  if (resetPage) filters.page = 1
}

export function setSea(value) {
  // 여러 해역이 켜져 있으면 단일 선택 메뉴에서 그대로 유지한다.
  if (value === 'mixed') return
  filters.seas = new Set(value === 'all' ? SEA_ORDER : [value])
  filters.page = 1
}

export function selectIsland(id) {
  filters.selectedId = id
}
