import 'krds-uiux/resources/cdn/krds.min.css'
import 'ol/ol.css'
import '../scss/main.scss'
import 'krds-uiux/resources/cdn/krds.min.js'

import { TYPE_ORDER, islandById } from './data.js'
import {
  PAGE_SIZE,
  filters,
  filteredIslands,
  renderList,
  selectIsland,
  setListView,
  setTypes,
} from './list.js'
import {
  buildTree,
  findNodeById,
  getCheckedIslandIds,
  renderTree,
  setTreeMode,
  toggleExpanded,
  toggleTreeCheck,
  treeState,
} from './tree.js'
import { basemapPreviewUrl, bindZoomLadder, clearSketch, countInView, fitIslands, focusIsland, frameKorea, initMap, refreshMapSize, resetMapView, setBasemap, startSketch, stopSketch, syncMarkers, zoomBy } from './map.js'
import {
  backToList,
  bindTouchGestures,
  closeDetail,
  closePopovers,
  currentDetailId,
  fillStaticPanels,
  isDetailOpen,
  isModalOpen,
  openDetail,
  renderStatus,
  setDetailTab,
  syncTypeControls,
  setSheetLevel,
  toast,
  toggleDrawer,
  toggleList,
  togglePopover,
  toggleStatus,
} from './ui.js'

const desktopQuery = window.matchMedia('(min-width: 961px)')
const coastFrame = document.querySelector('.coast-frame')
const coastSearch = document.querySelector('#type2-keyword')
const searchHints = {
  all: '도서명, 지역, 관리번호 검색', name: '도서명 검색', code: '관리번호 검색', region: '지역 검색',
}

function applyFilters({ fit = false } = {}) {
  const islands = filteredIslands()
  if (filters.selectedId && !islands.some((island) => island.id === filters.selectedId)) {
    filters.selectedId = null
    closeDetail()
  }
  document.querySelector('#search-keyword').placeholder = searchHints[filters.scope]
  const listState = renderList()
  if (listState?.mode === 'tree' || filters.view === 'tree') {
    renderTree()
  }
  syncMarkers(islands)
  syncTypeControls()
  renderStatus()
  document.querySelectorAll('.map-filter-select').forEach((select) => {
    const box = select.closest('.map-filter')
    box?.classList.toggle('is-on', select.value !== 'all')
  })
  if (fit) fitIslands(islands)
}

function chooseIsland(id, { fly = true, popup = true, detail = false } = {}) {
  const island = islandById(id)
  if (!island) return
  if (detail) {
    if (coastFrame) showTypePane('card')
    else toggleStatus(false)
  } else if (isDetailOpen()) {
    closeDetail({ keepList: false })
  }
  const visible = filteredIslands()
  if (!visible.some((item) => item.id === id)) {
    setTypes(TYPE_ORDER, { resetPage: false })
    filters.keyword = ''
    document.querySelector('#search-keyword').value = ''
    document.querySelector('#search-scope').value = 'all'
    filters.scope = 'all'
  }
  selectIsland(id)
  const index = filteredIslands().findIndex((item) => item.id === id)
  filters.page = Math.floor(index / PAGE_SIZE) + 1
  applyFilters()
  // applyFilters → syncMarkers가 팝업을 닫으므로, 상세가 아닐 때만 다시 연다
  focusIsland(island, { popup: popup && !detail, fly })
  if (detail) {
    openDetail(id)
    window.setTimeout(refreshMapSize, 280)
  } else if (!desktopQuery.matches) {
    // 모바일에서 목록만 고르면 지도·팝업이 보이게 목록을 닫는다
    toggleList(false)
    closeDetail({ keepList: false })
  }
  const card = document.querySelector('.island-card.is-selected')
  if (desktopQuery.matches && card?.offsetWidth) card.scrollIntoView({ block: 'nearest' })
}

function setLegend(open) {
  const legend = document.querySelector('#map-legend')
  legend.classList.toggle('is-open', open)
  legend.classList.toggle('is-off', !open)
  const button = document.querySelector('#tool-legend')
  button.classList.toggle('is-active', open)
  button.setAttribute('aria-expanded', String(open))
}

function markTypeNav(view) {
  document.querySelectorAll('[data-type-view]').forEach((item) => {
    const on = item.dataset.typeView === (view === 'tree' ? 'card' : view)
    item.classList.toggle('is-active', on)
    item.setAttribute('aria-pressed', String(on))
  })
}

function setCoastCollapsed(collapsed) {
  coastFrame.classList.toggle('is-collapsed', collapsed)
  const button = document.querySelector('#coast-collapse')
  button.setAttribute('aria-expanded', String(!collapsed))
  button.setAttribute('aria-label', collapsed ? '패널 열기' : '패널 접기')
  button.querySelector('span').textContent = collapsed ? '›' : '‹'
  refreshMapSize()
}

function showTypePane(view, fit = false) {
  if (coastFrame.classList.contains('is-collapsed')) setCoastCollapsed(false)
  closeDetail()
  markTypeNav(view)
  const listLike = view === 'card' || view === 'tree'
  document.querySelectorAll('.type2-pane').forEach((pane) => {
    const on = listLike ? pane.dataset.pane === 'list' : pane.dataset.pane === view
    pane.hidden = !on
    pane.classList.toggle('is-on', on)
  })
  toggleStatus(view === 'status')
  document.querySelector('#sheet-handle .sheet-label').textContent =
    `${document.querySelector('.type-nav-btn.is-active').innerText.trim()} 보기`
  if (listLike) {
    setListView(view)
    applyFilters({ fit })
    document.querySelector('.sidebar-main').scrollTop = 0
  }
  if (!desktopQuery.matches) setSheetLevel(listLike ? 'half' : 'full')
}

const AUTH_KEY = 'muindo-auth'

function readAuth() {
  try {
    return JSON.parse(sessionStorage.getItem(AUTH_KEY) || 'null')
  } catch {
    return null
  }
}

function paintAuth() {
  const user = readAuth()
  const on = Boolean(user?.loggedIn)
  document.querySelectorAll('[data-auth-name]').forEach((node) => {
    node.hidden = !on
    node.textContent = on ? `${user.name}님` : ''
  })
  document.querySelectorAll('[data-auth-guest]').forEach((node) => {
    node.hidden = on
  })
  document.querySelectorAll('[data-auth-user]').forEach((node) => {
    node.hidden = !on
  })
}

function bindAuth() {
  paintAuth()
  const loginError = document.querySelector('#login-error')
  document.querySelector('#login-form').addEventListener('input', () => { loginError.hidden = true })
  document.querySelector('#modal_login .close-modal').addEventListener('click', () => {
    loginError.hidden = true
    document.querySelector('#login-form').reset()
  })
  document.addEventListener(
    'click',
    (event) => {
      const button = event.target.closest('[data-auth]')
      if (!button) return
      const kind = button.dataset.auth
      closePortalMenu()
      if (kind === 'logout') {
        event.preventDefault()
        event.stopPropagation()
        const user = readAuth()
        if (!user?.loggedIn) {
          toast('로그인된 계정이 없습니다.')
          return
        }
        user.loggedIn = false
        sessionStorage.setItem(AUTH_KEY, JSON.stringify(user))
        paintAuth()
        toast('로그아웃했습니다.')
      }
      if ((kind === 'login' || kind === 'join') && readAuth()?.loggedIn) {
        event.preventDefault()
        event.stopPropagation()
        toast('이미 로그인되어 있습니다. 로그아웃 후 다시 이용하세요.')
      }
    },
    true,
  )

  document.querySelector('#login-to-join')?.addEventListener('click', () => {
    document.querySelector('#modal_login .close-modal')?.click()
    window.setTimeout(() => {
      document.querySelector('[data-auth="join"]')?.click()
    }, 180)
  })

  document.querySelector('#login-form')?.addEventListener('submit', (event) => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const saved = readAuth()
    const id = String(data.get('userId') || '').trim()
    const password = String(data.get('password') || '')
    if (!saved || saved.id !== id || saved.password !== password) {
      loginError.textContent = '아이디 또는 비밀번호를 확인해 주세요.'
      loginError.hidden = false
      return
    }
    saved.loggedIn = true
    sessionStorage.setItem(AUTH_KEY, JSON.stringify(saved))
    paintAuth()
    toast(`${saved.name}님 로그인했습니다.`)
    document.querySelector('#modal_login .close-modal')?.click()
    event.currentTarget.reset()
  })

  document.querySelector('#join-form')?.addEventListener('submit', (event) => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const name = String(data.get('name') || '').trim()
    const id = String(data.get('userId') || '').trim()
    const password = String(data.get('password') || '')
    sessionStorage.setItem(AUTH_KEY, JSON.stringify({ name, id, password, loggedIn: true }))
    paintAuth()
    toast(`${name}님 가입하고 로그인했습니다.`)
    document.querySelector('#modal_join .close-modal')?.click()
    event.currentTarget.reset()
  })
}

function bindTypeNav() {
  const nav = document.querySelector('.type-nav')
  if (!nav) return
  document.querySelector('.type2-stage').prepend(document.querySelector('#sheet-handle'))
  nav.addEventListener('click', (event) => {
    const button = event.target.closest('[data-type-view]')
    if (!button) return
    showTypePane(button.dataset.typeView)
  })
  document.querySelector('#coast-collapse')?.addEventListener('click', () => {
    setCoastCollapsed(!coastFrame.classList.contains('is-collapsed'))
  })

  document.addEventListener('click', (event) => {
    const tab = event.target.closest('[data-doc-tab]')
    if (!tab) return
    const doc = tab.closest('.coast-doc')
    if (!doc) return
    const name = tab.dataset.docTab
    doc.querySelectorAll('[data-doc-tab]').forEach((item) => {
      const on = item === tab
      item.classList.toggle('is-on', on)
      item.setAttribute('aria-selected', String(on))
    })
    doc.querySelectorAll('[data-doc-panel]').forEach((panel) => {
      panel.hidden = panel.dataset.docPanel !== name
    })
  })
}

const sketchHints = {
  point: '지도를 누를 때마다 점이 하나씩 추가됩니다.',
  line: '마지막 지점을 두 번 누르면 선이 완성됩니다.',
  polygon: '세 곳 이상을 찍고 시작점을 눌러 면을 완성하세요.',
  distance: '마지막 지점을 두 번 누르면 거리가 표시됩니다.',
  area: '세 곳 이상을 찍고 시작점을 누르면 면적이 표시됩니다.',
}

function syncSketchTools(activePanel = null) {
  document.querySelectorAll('[data-sketch]').forEach((panel) => {
    const active = panel === activePanel
    if (!active) panel.querySelectorAll('input').forEach((input) => { input.checked = false })
    const help = panel.querySelector('.sketch-help')
    help.dataset.initial ??= help.textContent
    help.textContent = active ? sketchHints[panel.querySelector('input:checked').value] : help.dataset.initial
    panel.querySelector('[data-action="stop-sketch"]').disabled = !active
    document.querySelector(`#tool-${panel.dataset.sketch}`).classList.toggle('is-active', active)
  })
}

function resetAll() {
  filters.keyword = ''
  filters.scope = 'all'
  filters.sea = 'all'
  filters.area = 'all'
  filters.page = 1
  filters.selectedId = null
  treeState.checked.clear()
  treeState.radioId = null
  treeState.expanded = new Set(['root'])
  document.querySelector('#search-keyword').value = ''
  if (coastSearch) coastSearch.value = ''
  document.querySelector('#search-scope').value = 'all'
  const seaFilter = document.querySelector('#sea-filter')
  const areaFilter = document.querySelector('#area-filter')
  if (seaFilter) seaFilter.value = 'all'
  if (areaFilter) areaFilter.value = 'all'
  setTypes(TYPE_ORDER)
  closePopovers()
  closeDetail()
  toggleDrawer(false)
  if (!coastFrame) toggleStatus(false)
  document.querySelector('.sidebar-main').scrollTop = 0
  applyFilters({ fit: true })
}

function toggleMasthead(button) {
  const head = button.closest('.toggle-head')
  const body = document.querySelector('#masthead-body')
  const open = !head.classList.contains('active')
  head.classList.toggle('active', open)
  body.hidden = !open
  body.classList.toggle('active', open)
  button.setAttribute('aria-expanded', String(open))
  const status = button.querySelector('.sr-only')
  if (status) status.textContent = open ? '닫힘' : '열림'
  body.style.height = open ? `${body.querySelector('.inner').scrollHeight}px` : ''
}

function closePortalMenu() {
  document.querySelectorAll('.krds-main-menu .gnb-main-trigger.active').forEach((trigger) => {
    trigger.classList.remove('active')
    trigger.setAttribute('aria-expanded', 'false')
  })
  document.querySelectorAll('.krds-main-menu .gnb-toggle-wrap.is-open').forEach((wrap) => {
    wrap.classList.remove('is-open')
  })
  document.querySelector('.gnb-backdrop')?.classList.remove('active')
  document.body.classList.remove('is-gnb-web', 'hasScrollY')
  const mobile = document.querySelector('#mobile-nav')
  if (mobile?.classList.contains('is-open')) document.querySelector('#close-nav')?.click()
}

function bind() {
  bindAuth()
  document.querySelector('#search-form').addEventListener('submit', (event) => {
    event.preventDefault()
    filters.keyword = document.querySelector('#search-keyword').value
    filters.scope = document.querySelector('#search-scope').value
    filters.page = 1
    applyFilters({ fit: true })
  })

  document.querySelector('#search-keyword').addEventListener('input', (event) => {
    filters.keyword = event.target.value
    filters.page = 1
    applyFilters()
  })

  document.querySelector('#search-scope').addEventListener('change', (event) => {
    filters.scope = event.target.value
    filters.page = 1
    applyFilters({ fit: true })
  })

  document.querySelector('#type-filter').addEventListener('change', (event) => {
    const value = event.target.value
    setTypes(value === 'all' ? TYPE_ORDER : [value])
    applyFilters({ fit: true })
  })

  document.querySelector('#sea-filter')?.addEventListener('change', (event) => {
    filters.sea = event.target.value
    filters.page = 1
    applyFilters({ fit: true })
  })

  document.querySelector('#area-filter')?.addEventListener('change', (event) => {
    filters.area = event.target.value
    filters.page = 1
    applyFilters({ fit: true })
  })

  document.querySelector('#layer-checks').addEventListener('change', () => {
    const checked = [...document.querySelectorAll('#layer-checks input:checked')].map((input) => input.value)
    if (!checked.length) {
      toast('레이어는 하나 이상 켜 두어야 합니다.')
      syncTypeControls()
      return
    }
    setTypes(checked)
    applyFilters({ fit: true })
  })

  document.querySelectorAll('.view-switch-btn').forEach((tab) => {
    tab.addEventListener('click', (event) => {
      event.preventDefault()
      setListView(tab.dataset.view)
      markTypeNav(tab.dataset.view)
      applyFilters()
    })
  })
  bindTypeNav()

  document.querySelectorAll('input[name="tree-select-mode"]').forEach((input) => {
    input.addEventListener('change', () => {
      if (!input.checked) return
      setTreeMode(input.value)
      renderTree()
    })
  })

  document.querySelector('#island-tree')?.addEventListener('click', (event) => {
    const toggle = event.target.closest('[data-tree-toggle]')
    if (toggle) {
      event.preventDefault()
      toggleExpanded(toggle.dataset.treeToggle)
      renderTree()
      return
    }

    const detailBtn = event.target.closest('[data-action="detail"]')
    if (detailBtn) {
      event.preventDefault()
      event.stopPropagation()
      const id = detailBtn.dataset.id
      if (id) chooseIsland(id, { detail: true, popup: true, fly: true })
      return
    }

    const row = event.target.closest('.tree-row')
    if (!row || event.target.closest('.tree-check, .tree-control, label')) return
    const nodeEl = row.closest('[data-tree-node]')
    const islandId = nodeEl?.dataset.islandId
    if (islandId) chooseIsland(islandId, { detail: false, popup: true, fly: true })
  })

  document.querySelector('#island-tree')?.addEventListener('change', (event) => {
    const input = event.target.closest('input.tree-control, .tree-check input')
    if (!input) return
    const treeId = input.dataset.treeId
    if (!treeId) return
    const node = findNodeById(buildTree(), treeId)
    if (!node) return
    toggleTreeCheck(node, input.checked)
    renderTree()

    const islandIds = getCheckedIslandIds()
    if (treeState.mode === 'radio' && islandIds[0]) {
      chooseIsland(islandIds[0], { detail: false, popup: true, fly: true })
      return
    }
    if (treeState.mode === 'checkbox' && node.islandId && input.checked) {
      chooseIsland(node.islandId, { detail: false, popup: true, fly: true })
    }
  })

  document.querySelector('#island-list').addEventListener('click', (event) => {
    const detailBtn = event.target.closest('[data-action="detail"]')
    if (detailBtn) {
      event.preventDefault()
      event.stopPropagation()
      const id = detailBtn.dataset.id || detailBtn.closest('.island-card')?.dataset.id
      if (!id) return
      chooseIsland(id, { detail: true, popup: true, fly: true })
      return
    }
    const card = event.target.closest('.island-card')
    if (!card) return
    chooseIsland(card.dataset.id, { detail: false, popup: true, fly: true })
  })

  document.querySelector('#island-pagination').addEventListener('click', (event) => {
    const link = event.target.closest('[data-page]')
    if (!link) return
    event.preventDefault()
    filters.page = Number(link.dataset.page)
    renderList()
    document.querySelector('.sidebar-main').scrollTop = 0
  })

  document.querySelector('#detail-panel').addEventListener('click', (event) => {
    const tab = event.target.closest('[data-detail-tab]')
    if (tab) {
      setDetailTab(tab.dataset.detailTab)
      return
    }
  })

  document.querySelector('#type2-search')?.addEventListener('submit', (event) => {
    event.preventDefault()
    const value = document.querySelector('#type2-keyword').value
    const keyword = document.querySelector('#search-keyword')
    if (keyword) keyword.value = value
    filters.keyword = value
    filters.scope = 'all'
    filters.page = 1
    showTypePane('card', true)
  })
  coastSearch?.addEventListener('input', () => {
    if (!coastSearch.value && filters.keyword) document.querySelector('#type2-search').requestSubmit()
  })

  document.querySelector('#menu-search')?.addEventListener('submit', (event) => {
    event.preventDefault()
    const value = document.querySelector('#menu-search-input').value
    document.querySelector('#search-keyword').value = value
    document.querySelector('#search-scope').value = 'name'
    filters.keyword = value
    filters.scope = 'name'
    filters.page = 1
    applyFilters({ fit: true })
    closePortalMenu()
    if (!desktopQuery.matches) setSheetLevel('half')
  })

  document.addEventListener('click', (event) => {
    const portalLink = event.target.closest('.krds-main-menu a[href="#"], #mobile-nav a[href="#"]')
    if (portalLink) event.preventDefault()

    const menuItem = event.target.closest('[data-menu]')
    if (menuItem) {
      const menu = menuItem.dataset.menu
      window.setTimeout(closePortalMenu, 0)
      if (menu === 'map') {
        closePopovers()
        closeDetail()
        toggleStatus(false)
        fitIslands(filteredIslands())
      }
      if (menu === 'list' || menu === 'tree') {
        const view = menu === 'tree' ? 'tree' : 'card'
        if (document.body.dataset.layout === 'type2') showTypePane(view)
        else {
          setListView(view)
          applyFilters()
          if (!desktopQuery.matches) setSheetLevel('half')
        }
      }
      if (menu === 'sea') {
        filters.sea = menuItem.dataset.value
        filters.page = 1
        const seaFilter = document.querySelector('#sea-filter')
        if (seaFilter) seaFilter.value = filters.sea
        if (coastFrame) showTypePane('card', true)
        else applyFilters({ fit: true })
      }
      if (menu === 'type') {
        setTypes([menuItem.dataset.value])
        if (coastFrame) showTypePane('card', true)
        else applyFilters({ fit: true })
      }
      if (menu === 'status') {
        if (document.body.dataset.layout === 'type2') {
          showTypePane('status')
        } else {
          closeDetail()
          toggleStatus(true)
          window.setTimeout(refreshMapSize, 280)
        }
      }
    }
  })

  document.addEventListener('click', (event) => {
    const actionNode = event.target.closest('[data-action]')
    const action = actionNode?.dataset.action
    if (action === 'home') {
      event.preventDefault()
      if (coastFrame) showTypePane('card')
      closePopovers()
      closeDetail()
      toggleDrawer(false)
      toggleStatus(false)
      if (!desktopQuery.matches) toggleList(false)
      fitIslands(filteredIslands())
    }
    if (event.target.closest('.open-modal')) {
      toggleDrawer(false)
      window.setTimeout(closePortalMenu, 0)
    }
    if (action === 'reset-filter') resetAll()
    if (action === 'drawer') toggleDrawer()
    if (action === 'close-drawer') toggleDrawer(false)
    if (action === 'status') {
      closeDetail()
      toggleStatus()
      window.setTimeout(refreshMapSize, 280)
    }
    if (action === 'close-status') {
      toggleStatus(false)
      window.setTimeout(refreshMapSize, 280)
    }
    if (action === 'open-list') {
      closeDetail()
      toggleList(true)
    }
    if (action === 'close-list') toggleList(false)
    if (action === 'back-detail') {
      backToList()
      window.setTimeout(refreshMapSize, 280)
    }
    if (action === 'close-detail') {
      closeDetail({ keepList: true })
      window.setTimeout(refreshMapSize, 280)
    }
    if (action === 'focus-detail') {
      const id = actionNode.dataset.id || currentDetailId()
      closeDetail({ keepList: true })
      window.setTimeout(() => {
        chooseIsland(id, { popup: true, fly: true, detail: false })
        refreshMapSize()
      }, 200)
    }
    if (action === 'layers-all') {
      setTypes(TYPE_ORDER)
      applyFilters({ fit: true })
    }
    if (action === 'clear-sketch' || action === 'stop-sketch') {
      const panel = actionNode.closest('[data-sketch]')
      if (panel.querySelector('input:checked')) {
        stopSketch()
        syncSketchTools()
      }
      if (action === 'clear-sketch') clearSketch(panel.dataset.sketch)
      else closePicker(panel)
    }
    if (action === 'detail' && !event.target.closest('#island-list')) {
      const id = event.target.closest('[data-id]')?.dataset.id
      if (id) chooseIsland(id, { detail: true })
    }
    if (action === 'masthead') toggleMasthead(event.target.closest('.toggle-btn'))
    if (!event.target.closest('.map-pop, .map-tools')) closePopovers()
  })

  document.querySelector('#zoom-in').addEventListener('click', () => zoomBy(1))
  document.querySelector('#zoom-out').addEventListener('click', () => zoomBy(-1))
  bindZoomLadder()
  function closePicker(panel) {
    closePopovers()
    document.querySelector(`[aria-controls="${panel.id}"]`).focus({ preventScroll: true })
  }
  document.querySelectorAll('.tool-picker').forEach((panel) => {
    const button = document.querySelector(`[aria-controls="${panel.id}"]`)
    button.addEventListener('click', (event) => {
      togglePopover(panel.id, button)
      if (!panel.hidden && event.detail === 0) {
        const selected = panel.querySelector('input[type="radio"]:checked') ?? panel.querySelector('input')
        selected.focus({ preventScroll: true })
      }
    })
    panel.querySelector('.picker-head button').addEventListener('click', () => closePicker(panel))
  })
  document.querySelector('#tool-home').addEventListener('click', () => {
    closePopovers()
    frameKorea({ duration: 400 })
  })
  document.querySelector('#tool-reset').addEventListener('click', () => {
    closePopovers()
    syncSketchTools()
    resetMapView()
  })
  document.querySelector('#tool-legend').addEventListener('click', (event) => {
    setLegend(event.currentTarget.getAttribute('aria-expanded') !== 'true')
  })
  document.querySelectorAll('[data-sketch] input').forEach((input) => {
    input.addEventListener('change', () => {
      if (!input.checked) return
      const panel = input.closest('[data-sketch]')
      startSketch(input.value, panel.dataset.sketch)
      syncSketchTools(panel)
    })
  })

  document.querySelectorAll('input[name="basemap"]').forEach((input) => {
    const image = input.closest('label').querySelector('img')
    image.addEventListener('error', () => { image.hidden = true })
    image.src = basemapPreviewUrl(input.value)
    input.addEventListener('change', () => {
      if (input.checked) setBasemap(input.value)
    })
  })

  document.addEventListener('keydown', (event) => {
    if (event.key === '/' && !isModalOpen() && !event.target.closest('input,textarea,select')) {
      event.preventDefault()
      if (coastFrame?.classList.contains('is-collapsed')) setCoastCollapsed(false)
      if (!desktopQuery.matches && !coastFrame) setSheetLevel('half')
      const search = coastSearch || document.querySelector('#search-keyword')
      search.focus({ preventScroll: true })
    }
    if (event.key !== 'Escape' || isModalOpen()) return
    const picker = document.querySelector('.tool-picker:not([hidden])')
    if (picker) {
      closePicker(picker)
      return
    }
    if (isDetailOpen()) {
      backToList()
      return
    }
    closePopovers()
    toggleDrawer(false)
  })

  desktopQuery.addEventListener('change', () => {
    setLegend(desktopQuery.matches && !coastFrame)
    const rail = document.querySelector('#side-rail')
    if (coastFrame) setCoastCollapsed(false)
    if (desktopQuery.matches) {
      if (rail) {
        delete rail.dataset.sheet
        rail.style.height = ''
        rail.classList.remove('is-open', 'is-sheet-dragging')
      }
      document.querySelector('#sidebar')?.classList.remove('is-open')
    } else {
      setSheetLevel('peek')
    }
    refreshMapSize()
  })

  window.addEventListener('resize', () => refreshMapSize())
  window.addEventListener('mu:layout', () => window.setTimeout(refreshMapSize, 280))
  bindTouchGestures()
}

fillStaticPanels()
initMap({
  onSelect: (id, options) => chooseIsland(id, { popup: true, fly: true, detail: false, ...options }),
  onDetail: (id) => chooseIsland(id, { fly: true, popup: true, detail: true }),
  onMove: () => {
    document.querySelector('#stat-bounds').textContent = String(countInView())
  },
})
bind()
if (document.body.dataset.layout === 'type2') {
  setBasemap('satellite')
  const satellite = document.querySelector('#base-satellite')
  if (satellite) satellite.checked = true
}
setLegend(desktopQuery.matches && !coastFrame)
setListView('card')
if (!desktopQuery.matches) setSheetLevel('peek')
applyFilters({ fit: true })
