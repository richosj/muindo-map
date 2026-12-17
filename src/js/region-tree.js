import { typeOf } from './data.js'
import { escapeHtml, filters } from './list.js'
import { buildTree, treeState } from './tree.js'
import { closeDetail } from './ui.js'
import { refreshMapSize } from './map.js'

function seaGroup(sea) {
  const regions = [...sea.children.values()].sort((a, b) => a.label.localeCompare(b.label, 'ko'))
  return `<details class="region-group" open>
    <summary>${escapeHtml(sea.label)} <span class="tree-count">${sea.islandIds.length}</span>
      <i class="mu-icon ico-angle" aria-hidden="true"></i>
    </summary>
    ${regions.map(region => `<div class="region-row">
      <label class="tree-check">
        <input type="${treeState.mode}" name="finder-region" value="${escapeHtml(region.id)}"
          aria-label="${escapeHtml(sea.label)} ${escapeHtml(region.label)} 선택" aria-controls="region-panel" class="tree-control region-input" />
        <span class="tree-box${treeState.mode === 'radio' ? ' is-radio' : ''}" aria-hidden="true"></span>
      </label>
      <button type="button" class="region-link" aria-controls="region-panel" aria-expanded="false">
        ${escapeHtml(region.label)}
        <span class="tree-count">${region.islandIds.length}</span>
        <i class="mu-icon ico-angle" aria-hidden="true"></i>
      </button>
    </div>`).join('')}
  </details>`
}

function islandRow(island, multiple) {
  const type = typeOf(island.type)
  const location = multiple ? [island.sea, island.sido, island.sigungu].join(' · ') : island.sigungu
  return `<li>
    <button type="button" data-action="detail" data-id="${escapeHtml(island.id)}">
      <span>
        <strong>${escapeHtml(island.name)}</strong>
        <span class="region-area">${island.area.toFixed(1)} ha</span>
        <span class="region-location">${escapeHtml(location)} · ${escapeHtml(type.label)}</span>
      </span>
      <i class="mu-icon ico-info" aria-hidden="true"></i>
      <span class="sr-only">상세보기</span>
    </button>
  </li>`
}

export function bindRegionTree(rail) {
  const tree = rail.querySelector('#island-tree')
  const panel = rail.querySelector('#region-panel')
  const list = panel.querySelector('.region-islands')
  const closeButton = panel.querySelector('.region-close')
  const mobile = window.matchMedia('(max-width: 960px)')
  let islands = []
  let mode
  let opener
  let regions = new Map()

  function syncLayout() {
    rail.querySelector('.finder-toggle').hidden = !panel.hidden
    rail.querySelector('.finder').inert = mobile.matches && !panel.hidden
    refreshMapSize()
  }

  function close(restoreFocus = false) {
    // 좁은 화면에서는 목록을 닫고 다음 지역을 추가로 체크할 수 있다.
    if (!(restoreFocus && mobile.matches && mode === 'checkbox')) {
      tree.querySelectorAll('input:checked').forEach(input => { input.checked = false })
    }
    if (panel.hidden) return false
    panel.hidden = true
    tree.querySelectorAll('.region-link').forEach(link => link.setAttribute('aria-expanded', 'false'))
    syncLayout()
    if (restoreFocus) opener?.focus({ preventScroll: true })
    return true
  }

  function showSelection() {
    const selected = [...tree.querySelectorAll('input:checked')].map(input => regions.get(input.value))
    if (!selected.length) return close()
    const ids = new Set(selected.flatMap(region => region.islandIds))
    const items = islands.filter(island => ids.has(island.id))
    const multiple = selected.length > 1
    tree.querySelectorAll('.region-row').forEach(row => {
      row.querySelector('button').setAttribute('aria-expanded', String(row.querySelector('input').checked))
    })
    panel.querySelector('h2').textContent = multiple
      ? `선택 지역 ${selected.length}곳`
      : `${items[0].sea} · ${selected[0].label}`
    panel.querySelector('.region-count').innerHTML = `도서 목록 <strong>${items.length}</strong>건`
    list.innerHTML = items.map(item => islandRow(item, multiple)).join('')
    list.scrollTop = 0
    panel.hidden = false
    syncLayout()
    if (mobile.matches) closeButton.focus({ preventScroll: true })
  }

  // 지역명을 누르면 한 지역을 조회하고, 체크박스로 여러 지역을 함께 조회한다.
  tree.addEventListener('click', event => {
    const link = event.target.closest('.region-link')
    if (!link) return
    closeDetail()
    opener = link
    const target = link.closest('.region-row').querySelector('input')
    tree.querySelectorAll('input').forEach(input => { input.checked = input === target })
    showSelection()
  })
  tree.addEventListener('change', event => {
    if (!event.target.matches('.region-input')) return
    closeDetail()
    opener = event.target
    showSelection()
  })
  closeButton.addEventListener('click', () => close(true))
  mobile.addEventListener('change', syncLayout)

  function sync(items) {
    if (mode !== treeState.mode || islands.length !== items.length || items.some((item, i) => item !== islands[i])) {
      const keep = mode === treeState.mode ? new Set([...tree.querySelectorAll('input:checked')].map(input => input.value)) : new Set()
      islands = items
      mode = treeState.mode
      const seas = [...buildTree(items).children.values()].sort((a, b) => a.label.localeCompare(b.label, 'ko'))
      regions = new Map(seas.flatMap(sea => [...sea.children]))
      tree.hidden = !items.length
      tree.innerHTML = seas.map(seaGroup).join('')
      tree.querySelectorAll('input').forEach(input => { input.checked = keep.has(input.value) })
      opener = tree.querySelector('input:checked')
      if (!panel.hidden) showSelection()
    }
    list.querySelectorAll('[data-id]').forEach(button => {
      button.classList.toggle('is-selected', button.dataset.id === filters.selectedId)
    })
  }

  return { sync, close }
}
