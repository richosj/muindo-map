import { ISLANDS, SEA_ORDER, TYPES, TYPE_ORDER } from './data.js'
import { filters, setSea, setTypes } from './list.js'
import { getMapCenter, refreshMapSize, showSearchRadius } from './map.js'
import { closeDetail, closePopovers, toast } from './ui.js'
import { bindRegionTree } from './region-tree.js'

function regionOptions(select, islands, key, label) {
  const names = [...new Set(islands.map((island) => island[key]))].sort((a, b) => a.localeCompare(b, 'ko'))
  select.replaceChildren(new Option(label, ''), ...names.map((name) => new Option(name, name)))
}

export function bindFinder(applyFilters) {
  const rail = document.querySelector('.type3-rail')
  const form = rail.querySelector('#search-form')
  const toggle = rail.querySelector('.finder-toggle')
  const results = rail.querySelector('#finder-results')
  results.querySelector('.finder-options').prepend(results.querySelector('#tree-mode-bar'))
  const regions = bindRegionTree(rail)
  const scroll = results.querySelector('.sidebar-main')
  const actions = form.querySelector('.finder-actions')
  const choices = form.querySelectorAll('[data-filter]')
  const { sido, sigungu, sea, km } = form.elements
  let active = null

  function fillDistricts() {
    const islands = ISLANDS.filter((item) => !sido.value || item.sido === sido.value)
    regionOptions(sigungu, islands, 'sigungu', '시군구 전체')
  }

  regionOptions(sido, ISLANDS, 'sido', '시도 전체')
  sido.addEventListener('change', fillDistricts)
  sea.innerHTML = document.querySelector('#sea-filter').innerHTML
  sea.options[0].text = '해역 전체'
  const areas = document.querySelector('#area-filter').options
  form.querySelector('#finder-area').innerHTML = [...areas].map(({ value, text }) =>
    `<label><input type="radio" name="area" value="${value}" /><span>${text}</span></label>`,
  ).join('')
  const types = form.querySelector('#finder-types')
  types.innerHTML = '<label><input type="checkbox" name="allTypes" /><span>전체 선택</span></label>' +
    TYPE_ORDER.map((id) =>
      `<label><input type="checkbox" name="type" value="${id}" /><span>${TYPES[id].label}</span></label>`,
    ).join('')
  const typeInputs = [...types.querySelectorAll('[name="type"]')]
  const allTypes = form.elements.allTypes
  types.addEventListener('change', (event) => {
    if (event.target === allTypes) typeInputs.forEach((input) => { input.checked = allTypes.checked })
    allTypes.checked = typeInputs.every((input) => input.checked)
  })

  // 열려 있는 조건만 검색 시 적용한다. 다른 조건으로 전환하면 저장된 값을 다시 보여준다.
  function showFilter(name) {
    active = name
    choices.forEach((button) => {
      const open = button.dataset.filter === name
      button.setAttribute('aria-expanded', String(open))
      document.getElementById(button.getAttribute('aria-controls')).hidden = !open
    })
    actions.hidden = !name
    rail.classList.toggle('is-ranging', name === 'radius')
    sido.value = filters.sido
    fillDistricts()
    sigungu.value = filters.sigungu
    sea.value = document.querySelector('#sea-filter').value
    form.elements.area.value = filters.area
    km.value = String(filters.radius?.km ?? 200)
    typeInputs.forEach((input) => { input.checked = filters.types.has(input.value) })
    allTypes.checked = filters.types.size === TYPE_ORDER.length
  }

  function setExpanded(open) {
    if (open === !results.hidden) return
    if (!open) {
      closeDetail()
      regions.close()
    }
    results.hidden = !open
    rail.classList.toggle('is-expanded', open)
    toggle.setAttribute('aria-expanded', String(open))
    toggle.querySelector('span').textContent = open ? '목록 접기' : '목록 보기'
    refreshMapSize()
  }

  function expand() {
    showFilter(null)
    setExpanded(true)
  }

  function collapse() {
    showFilter(null)
    setExpanded(false)
  }

  toggle.addEventListener('click', () => results.hidden ? expand() : collapse())
  choices.forEach((button) => {
    button.addEventListener('click', () => {
      const name = button.dataset.filter
      closeDetail()
      closePopovers()
      if (name === active) return showFilter(null)
      setExpanded(name !== 'radius')
      showFilter(name)
    })
  })

  results.querySelectorAll('[data-order]').forEach((button) => {
    button.addEventListener('click', () => {
      filters.order = button.dataset.order
      scroll.scrollTop = 0
      applyFilters()
    })
  })

  function submit() {
    if (active === 'region') {
      filters.sido = sido.value
      filters.sigungu = sigungu.value
      setSea(sea.value)
    } else if (active === 'area') {
      filters.area = form.elements.area.value
    } else if (active === 'types') {
      const checked = typeInputs.filter((input) => input.checked).map((input) => input.value)
      if (!checked.length) {
        toast('관리유형을 하나 이상 선택해 주세요.')
        return false
      }
      setTypes(checked)
    } else if (active === 'radius') {
      const center = getMapCenter()
      filters.radius = { center, km: Number(km.value) }
      showSearchRadius(center, filters.radius.km)
    }
    closeDetail()
    expand()
    scroll.scrollTop = 0
    rail.querySelector('.finder').scrollTop = 0
    return true
  }

  actions.querySelector('[data-clear-filter]').addEventListener('click', () => {
    if (active === 'region') {
      filters.sido = ''
      filters.sigungu = ''
      setSea('all')
    }
    if (active === 'area') filters.area = 'all'
    if (active === 'types') setTypes(TYPE_ORDER)
    if (active === 'radius') {
      filters.radius = null
      showSearchRadius(null)
    }
    showFilter(active)
    scroll.scrollTop = 0
    applyFilters({ fit: !filters.radius })
  })

  function sync(items) {
    if (filters.view === 'tree') regions.sync(items)
    else regions.close()
    const enabled = {
      region: Boolean(filters.sido || filters.sigungu || filters.seas.size !== SEA_ORDER.length),
      area: filters.area !== 'all',
      types: filters.types.size !== TYPE_ORDER.length,
      radius: Boolean(filters.radius),
    }
    choices.forEach((button) => button.classList.toggle('is-applied', enabled[button.dataset.filter]))
    results.querySelectorAll('[data-order]').forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.order === filters.order))
    })
    results.querySelector('.finder-order').hidden = filters.view === 'tree'
    if (active && document.querySelector('#pop-layer:not([hidden]), #category-panel:not([hidden]), .category-chip:focus')) showFilter(active)
  }

  function reset() {
    regions.close()
    filters.sido = ''
    filters.sigungu = ''
    filters.radius = null
    filters.order = 'default'
    showSearchRadius(null)
    showFilter(null)
  }

  function escape() {
    if (regions.close(true)) return
    if (active) {
      form.querySelector('[aria-expanded="true"]').focus()
      showFilter(null)
    } else if (!results.hidden) {
      collapse()
      toggle.focus()
    }
  }

  return { expand, collapse, submit, sync, reset, escape }
}
