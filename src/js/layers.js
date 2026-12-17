import { ISLANDS, SEA_ORDER, TYPES, TYPE_ORDER } from './data.js'
import { filters, setSea, setTypes } from './list.js'
import { toast } from './ui.js'

const groups = [
  { key: 'types', title: '도서 관리유형', ids: TYPE_ORDER },
  { key: 'seas', title: '해역별 도서', ids: SEA_ORDER },
]

function layerRow(id) {
  const type = TYPES[id]
  const name = type?.label ?? id
  const description = type?.rule ?? ISLANDS.filter((item) => item.sea === id).map((item) => item.name).join(', ')
  const symbol = type
    ? `<span class="layer-symbol" style="--mark:${type.color}" aria-hidden="true"></span>`
    : `<span class="layer-symbol" aria-hidden="true"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8">
        <path d="M1 6q2 3 4.5 0t4.5 0 4.5 0 4.5 0M1 12q2 3 4.5 0t4.5 0 4.5 0 4.5 0"/>
      </svg></span>`
  return `<li class="layer-row">
    <button type="button" class="layer-grip" aria-label="${name} 순서 이동" title="드래그하거나 위아래 방향키로 이동">
      <svg viewBox="0 0 16 18" fill="currentColor" aria-hidden="true">
        <circle cx="5" cy="4" r="1.3"/><circle cx="11" cy="4" r="1.3"/>
        <circle cx="5" cy="9" r="1.3"/><circle cx="11" cy="9" r="1.3"/>
        <circle cx="5" cy="14" r="1.3"/><circle cx="11" cy="14" r="1.3"/>
      </svg>
    </button>
    <label class="layer-switch">
      <input id="layer-${id}" type="checkbox" role="switch" value="${id}" aria-label="${name} 표시" />
      <span aria-hidden="true"></span>
    </label>
    ${symbol}
    <label class="layer-name" for="layer-${id}">${name}</label>
    <button type="button" class="layer-info" aria-label="${name} 정보" aria-expanded="false" aria-controls="layer-desc-${id}">
      <i class="mu-icon ico-info" aria-hidden="true"></i>
    </button>
    <button type="button" class="layer-remove" aria-label="${name} 레이어 제거" title="목록에서 제거">
      <i class="mu-icon ico-close" aria-hidden="true"></i>
    </button>
    <p class="layer-desc" id="layer-desc-${id}" hidden>${description}</p>
  </li>`
}

export function bindLayers(applyFilters) {
  const container = document.querySelector('#layer-checks')
  const sort = document.querySelector('#layer-sort')
  const selectAll = document.querySelector('[data-action="layers-all"]')
  const sections = groups.map(({ key, title, ids }, index) => {
    const section = document.createElement('section')
    section.className = 'layer-group'
    section.innerHTML = `<button type="button" class="layer-group-toggle" aria-expanded="${index === 0}" aria-controls="layers-${key}">
      <span>${title}</span><span class="layer-count"></span><i class="mu-icon ico-angle" aria-hidden="true"></i>
    </button>
    <ul class="layer-rows" id="layers-${key}" aria-label="${title}">${ids.map(layerRow).join('')}</ul>`
    container.append(section)
    const toggle = section.querySelector('.layer-group-toggle')
    const list = section.querySelector('ul')
    const rows = [...list.children]
    list.hidden = index !== 0
    toggle.addEventListener('click', () => {
      list.hidden = !list.hidden
      toggle.setAttribute('aria-expanded', String(!list.hidden))
    })

    function update(input, remove = false) {
      const selected = filters[key]
      if (selected.size === 1 && selected.has(input.value)) {
        input.checked = true
        toast(`${title}에서 하나 이상 선택해 주세요.`)
        return
      }
      if (!remove && input.checked) selected.add(input.value)
      else selected.delete(input.value)
      if (remove) {
        input.closest('li').hidden = true
        toggle.focus({ preventScroll: true })
      }
      filters.page = 1
      applyFilters({ fit: true })
    }

    list.addEventListener('change', (event) => update(event.target))
    list.addEventListener('click', (event) => {
      const info = event.target.closest('.layer-info')
      if (info) {
        const desc = document.getElementById(info.getAttribute('aria-controls'))
        desc.hidden = !desc.hidden
        info.setAttribute('aria-expanded', String(!desc.hidden))
      }
      const remove = event.target.closest('.layer-remove')
      if (remove) update(remove.closest('li').querySelector('input'), true)
    })
    return { key, list, rows, manual: [...rows], count: toggle.querySelector('.layer-count') }
  })

  function sortRows() {
    for (const { list, manual } of sections) {
      const ordered = [...manual]
      if (sort.value === 'name') {
        ordered.sort((a, b) => a.querySelector('.layer-name').textContent.localeCompare(b.querySelector('.layer-name').textContent, 'ko'))
      }
      if (sort.value === 'visible') {
        ordered.sort((a, b) => Number(b.querySelector('input').checked) - Number(a.querySelector('input').checked))
      }
      ordered.forEach((row, i) => {
        if (list.children[i] !== row) list.insertBefore(row, list.children[i])
      })
    }
  }

  function sync() {
    for (const { key, count, rows } of sections) {
      const selected = filters[key]
      count.textContent = String(selected.size)
      for (const row of rows) {
        const input = row.querySelector('input')
        input.checked = selected.has(input.value)
        if (input.checked) row.hidden = false
      }
    }
    selectAll.disabled = groups.every(({ key, ids }) => filters[key].size === ids.length)
    if (sort.value === 'visible') sortRows()
  }

  function enableAll() {
    setTypes(TYPE_ORDER)
    setSea('all')
    applyFilters({ fit: true })
  }

  selectAll.addEventListener('click', enableAll)
  sort.addEventListener('change', sortRows)
  document.querySelector('#layer-reset').addEventListener('click', () => {
    sort.value = 'manual'
    for (const section of sections) {
      section.manual = [...section.rows]
      section.list.querySelectorAll('.layer-info[aria-expanded="true"]').forEach((button) => button.click())
    }
    sortRows()
    enableAll()
  })

  bindReordering(container, (row, target) => {
    const list = row.parentElement
    if (!target || target.parentElement !== list || target === row) return
    const rows = [...list.children]
    list.insertBefore(row, rows.indexOf(row) < rows.indexOf(target) ? target.nextElementSibling : target)
    sections.find((section) => section.list === list).manual = [...list.children]
    sort.value = 'manual'
    sortRows()
    row.querySelector('.layer-grip').focus({ preventScroll: true })
    row.scrollIntoView({ block: 'nearest' })
  })
  return sync
}

function bindReordering(container, move) {
  container.addEventListener('keydown', (event) => {
    if (!event.target.closest('.layer-grip') || !['ArrowUp', 'ArrowDown'].includes(event.key)) return
    event.preventDefault()
    const row = event.target.closest('li')
    const rows = [...row.parentElement.children].filter((item) => !item.hidden)
    move(row, rows[rows.indexOf(row) + (event.key === 'ArrowUp' ? -1 : 1)])
  })

  container.addEventListener('pointerdown', (event) => {
    const grip = event.target.closest('.layer-grip')
    if (!grip || event.button !== 0) return
    const row = grip.closest('li')
    let target
    grip.setPointerCapture(event.pointerId)
    grip.onpointermove = (e) => {
      row.classList.add('is-dragging')
      target?.classList.remove('is-drop-target')
      target = document.elementFromPoint(e.clientX, e.clientY)?.closest('.layer-row')
      if (target !== row && target?.parentElement === row.parentElement) target.classList.add('is-drop-target')
    }
    grip.onlostpointercapture = () => {
      row.classList.remove('is-dragging')
      target?.classList.remove('is-drop-target')
      grip.onpointermove = grip.onpointerup = grip.onlostpointercapture = null
    }
    grip.onpointerup = () => {
      grip.onlostpointercapture()
      move(row, target)
    }
  })
}
