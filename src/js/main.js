import 'krds-uiux/resources/cdn/krds.min.css'
import 'ol/ol.css'
import '../scss/main.scss'
import 'krds-uiux/resources/cdn/krds.min.js'

import { TYPE_ORDER, islandById } from './data.js'
import { bindFinder } from './type3.js'
import { bindCategories } from './categories.js'
import { bindLayers } from './layers.js'
import {
  PAGE_SIZE,
  filters,
  filteredIslands,
  renderList,
  selectIsland,
  setListView,
  setSea,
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
import { basemapPreviewUrl, bindZoomLadder, clearSketch, fitIslands, focusIsland, frameKorea, initMap, refreshMapSize, resetMapView, setBasemap, startSketch, stopSketch, syncMarkers, zoomBy } from './map.js'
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
  setSheetLevel,
  toast,
  toggleDrawer,
  toggleList,
  togglePopover,
  toggleStatus,
} from './ui.js'

const desktopQuery = window.matchMedia('(min-width: 961px)')
const coastFrame = document.querySelector('.coast-frame')
const searchForm = document.querySelector('#search-form, #type2-search')
const searchKeyword = document.querySelector('#search-keyword, #type2-keyword')
let finder
const searchHints = {
  all: '도서명, 지역, 관리번호 검색', name: '도서명 검색', code: '관리번호 검색', region: '지역 검색',
}

function applyFilters({ fit = false } = {}) {
  const islands = filteredIslands()
  if (filters.selectedId && !islands.some((island) => island.id === filters.selectedId)) {
    filters.selectedId = null
    closeDetail()
  }
  if (!finder) searchKeyword.placeholder = searchHints[filters.scope]
  const listState = renderList()
  if (!finder && filters.view === 'tree') renderTree()
  syncMarkers(islands)
  categories.sync()
  syncLayers()
  finder?.sync(listState.items)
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
    finder?.expand()
    if (coastFrame?.classList.contains('is-collapsed')) setCoastCollapsed(false)
    toggleStatus(false)
  } else if (isDetailOpen()) {
    closeDetail({ keepList: false })
  }
  const visible = filteredIslands()
  if (!visible.some((item) => item.id === id)) {
    setTypes(TYPE_ORDER, { resetPage: false })
    filters.keyword = ''
    searchKeyword.value = ''
    document.querySelector('#search-scope').value = 'all'
    filters.scope = 'all'
  }
  selectIsland(id)
  const index = filteredIslands().findIndex((item) => item.id === id)
  filters.page = Math.floor(index / PAGE_SIZE) + 1
  applyFilters()
  if (detail) {
    openDetail(id)
    if (finder) refreshMapSize()
    else window.setTimeout(refreshMapSize, 280)
  } else if (!desktopQuery.matches) {
    // 모바일에서 목록만 고르면 지도·팝업이 보이게 목록을 닫는다
    if (finder && window.matchMedia('(max-width: 700px)').matches) finder.collapse()
    toggleList(false)
    closeDetail({ keepList: false })
  }
  // 상세 패널이 차지하는 폭을 반영한 다음 도서 위치로 이동한다.
  focusIsland(island, { popup: popup && !detail, fly })
  const card = document.querySelector('.island-card.is-selected')
  if ((desktopQuery.matches || finder) && card?.offsetWidth && filters.view === 'card') {
    card.scrollIntoView({ block: 'nearest' })
  }
}

function bindLegendPosition() {
  const stage = document.querySelector('#map-stage')
  const tools = stage.querySelector('.map-tools')
  const button = document.querySelector('#tool-legend')
  const legend = document.querySelector('#pop-legend')

  function positionLegend() {
    if (legend.hidden) return
    const map = stage.getBoundingClientRect()
    const anchor = button.getBoundingClientRect()
    const top = anchor.top - map.top + (anchor.height - legend.offsetHeight) / 2
    const topSpace = finder ? tools.offsetTop : coastFrame ? 8 : 70
    const bottomSpace = desktopQuery.matches || finder ? 12 : 84
    legend.style.top = `${Math.max(topSpace, Math.min(top, map.height - bottomSpace - legend.offsetHeight))}px`
    legend.style.right = `${map.right - anchor.left + 10}px`
  }

  const observer = new ResizeObserver(positionLegend)
  observer.observe(stage)
  observer.observe(tools)
  observer.observe(legend)
  tools.addEventListener('scroll', positionLegend)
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
  setListView(view)
  applyFilters({ fit })
  document.querySelector('.sidebar-main').scrollTop = 0
  if (!desktopQuery.matches) toggleList(true)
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
    document.querySelector('#modal_login .close-modal').click()
  }, { capture: true })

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
  nav.addEventListener('click', (event) => {
    const button = event.target.closest('[data-type-view]')
    if (!button) return
    showTypePane(button.dataset.typeView)
  })
  document.querySelector('#coast-collapse')?.addEventListener('click', () => {
    setCoastCollapsed(!coastFrame.classList.contains('is-collapsed'))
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
  finder?.reset()
  filters.keyword = ''
  filters.scope = 'all'
  setSea('all')
  filters.area = 'all'
  filters.page = 1
  filters.selectedId = null
  treeState.checked.clear()
  treeState.radioId = null
  treeState.expanded = new Set(['root'])
  searchKeyword.value = ''
  document.querySelector('#search-scope').value = 'all'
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
  searchForm.addEventListener('submit', (event) => {
    event.preventDefault()
    if (finder && !finder.submit()) return
    filters.keyword = searchKeyword.value
    filters.scope = document.querySelector('#search-scope').value
    filters.page = 1
    if (coastFrame) showTypePane(filters.view, true)
    else applyFilters({ fit: !filters.radius })
  })

  searchKeyword.addEventListener('input', (event) => {
    if (coastFrame) {
      if (!searchKeyword.value && filters.keyword) searchForm.requestSubmit()
      return
    }
    filters.keyword = event.target.value
    filters.page = 1
    if (finder) document.querySelector('.sidebar-main').scrollTop = 0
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
    setSea(event.target.value)
    applyFilters({ fit: true })
  })

  document.querySelector('#area-filter')?.addEventListener('change', (event) => {
    filters.area = event.target.value
    filters.page = 1
    applyFilters({ fit: true })
  })

  document.querySelectorAll('.view-switch-btn').forEach((tab) => {
    tab.addEventListener('click', (event) => {
      event.preventDefault()
      if (finder && tab.dataset.view !== filters.view) closeDetail()
      setListView(tab.dataset.view)
      applyFilters()
    })
  })
  bindTypeNav()

  document.querySelectorAll('input[name="tree-select-mode"]').forEach((input) => {
    input.addEventListener('change', () => {
      if (!input.checked) return
      setTreeMode(input.value)
      if (finder) finder.sync(filteredIslands())
      else renderTree()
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
    chooseIsland(card.dataset.id, { detail: Boolean(finder), popup: true, fly: true })
  })

  document.querySelector('#island-pagination')?.addEventListener('click', (event) => {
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

  document.addEventListener('click', (event) => {
    const actionNode = event.target.closest('[data-action]')
    const action = actionNode?.dataset.action
    if (action === 'home') {
      event.preventDefault()
      finder?.collapse()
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
      finder?.collapse()
      window.setTimeout(() => {
        chooseIsland(id, { popup: true, fly: true, detail: false })
        refreshMapSize()
      }, 200)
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
  bindLegendPosition()
  function closePicker(panel) {
    closePopovers()
    document.querySelector(`[aria-controls="${panel.id}"]`).focus({ preventScroll: true })
  }
  document.querySelectorAll('.tool-picker').forEach((panel) => {
    const button = document.querySelector(`[aria-controls="${panel.id}"]`)
    button.addEventListener('click', (event) => {
      togglePopover(panel.id, button)
      if (!panel.hidden && event.detail === 0) {
        const selected = panel.querySelector('select, input[type="radio"]:checked')
          ?? panel.querySelector('input')
          ?? panel.querySelector('.picker-head button')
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
      searchKeyword.focus({ preventScroll: true })
    }
    if (event.key !== 'Escape' || isModalOpen()) return
    if (categories.close()) return
    const picker = document.querySelector('.tool-picker:not([hidden])')
    if (picker) {
      closePicker(picker)
      return
    }
    if (isDetailOpen()) {
      backToList()
      return
    }
    finder?.escape()
    closePopovers()
    toggleDrawer(false)
  })

  desktopQuery.addEventListener('change', () => {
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
const categories = bindCategories(applyFilters)
const syncLayers = bindLayers(applyFilters)
initMap({
  onSelect: (id, options) => chooseIsland(id, { popup: true, fly: true, detail: false, ...options }),
  onDetail: (id) => chooseIsland(id, { fly: true, popup: true, detail: true }),
  onMove: (count) => {
    const bounds = document.querySelector('#stat-bounds')
    if (bounds) bounds.textContent = String(count)
  },
})
if (document.body.dataset.layout === 'type3') finder = bindFinder(applyFilters)
bind()
if (document.body.dataset.layout === 'type2') {
  setBasemap('satellite')
  const satellite = document.querySelector('#base-satellite')
  if (satellite) satellite.checked = true
}
setListView('card')
if (!desktopQuery.matches) setSheetLevel('peek')
applyFilters({ fit: true })
