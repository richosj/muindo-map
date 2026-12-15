import { typeOf } from './data.js'
import { escapeHtml, filteredIslands, filters } from './list.js'

/** @typedef {'checkbox' | 'radio'} TreeSelectMode */

export const treeState = {
  mode: /** @type {TreeSelectMode} */ ('checkbox'),
  expanded: new Set(['root']),
  checked: new Set(),
  radioId: null,
}

const MAX_DEPTH = 6

function nodeKey(parts) {
  return parts.join('::')
}

/**
 * 전국 > 해역 > 시도 > 시군구 > 관리유형 > 도서 (최대 6단)
 */
export function buildTree(islands = filteredIslands()) {
  const root = {
    id: 'root',
    label: '전국',
    level: 1,
    kind: 'root',
    legend: null,
    islandIds: [],
    children: new Map(),
  }

  islands.forEach((island) => {
    const type = typeOf(island.type)
    const path = [
      { key: 'sea', label: island.sea, kind: 'sea', legend: null },
      { key: 'sido', label: island.sido, kind: 'region', legend: null },
      { key: 'sigungu', label: island.sigungu, kind: 'region', legend: null },
      { key: 'type', label: type.label, kind: 'type', legend: type.color, typeId: island.type },
      {
        key: 'island',
        label: island.name,
        kind: 'island',
        legend: type.color,
        islandId: island.id,
      },
    ]

    let current = root
    const keys = ['root']
    root.islandIds.push(island.id)

    path.forEach((part, index) => {
      keys.push(`${part.key}:${part.label}`)
      const id = nodeKey(keys)
      const level = index + 2
      if (level > MAX_DEPTH) return

      if (!current.children.has(id)) {
        current.children.set(id, {
          id,
          label: part.label,
          level,
          kind: part.kind,
          legend: part.legend,
          typeId: part.typeId || null,
          islandId: part.islandId || null,
          islandIds: [],
          children: new Map(),
        })
      }
      const child = current.children.get(id)
      child.islandIds.push(island.id)
      current = child
    })
  })

  return root
}

function sortNodes(nodes) {
  return [...nodes].sort((a, b) => a.label.localeCompare(b.label, 'ko'))
}

function collectDescendantIds(node, out = []) {
  sortNodes(node.children.values()).forEach((child) => {
    out.push(child.id)
    collectDescendantIds(child, out)
  })
  return out
}

function uncheckAncestors(node, targetId, trail = []) {
  if (node.id === targetId) {
    trail.forEach((id) => treeState.checked.delete(id))
    return true
  }
  for (const child of node.children.values()) {
    if (uncheckAncestors(child, targetId, [...trail, node.id])) return true
  }
  return false
}

function collectLeafIslandIds(node) {
  if (node.islandId) return [node.islandId]
  const ids = []
  sortNodes(node.children.values()).forEach((child) => {
    ids.push(...collectLeafIslandIds(child))
  })
  return ids
}

export function setTreeMode(mode) {
  treeState.mode = mode === 'radio' ? 'radio' : 'checkbox'
  if (treeState.mode === 'radio') {
    treeState.checked.clear()
  } else {
    treeState.radioId = null
  }
}

export function toggleExpanded(id) {
  if (treeState.expanded.has(id)) treeState.expanded.delete(id)
  else treeState.expanded.add(id)
}

function setCheckedCascade(node, checked) {
  const ids = [node.id, ...collectDescendantIds(node)]
  ids.forEach((id) => {
    if (checked) treeState.checked.add(id)
    else treeState.checked.delete(id)
  })
  if (!checked) uncheckAncestors(buildTree(), node.id)
}

export function toggleTreeCheck(node, checked) {
  if (treeState.mode === 'radio') {
    treeState.radioId = checked ? node.id : null
    return
  }
  setCheckedCascade(node, checked)
}

/** 관리유형·도서만 색점 — 폴더/해역 장식 점 제거 */
function legendHtml(node) {
  if (node.kind === 'type' || node.kind === 'island') {
    if (!node.legend) return ''
    return `<span class="tree-legend" style="--legend:${node.legend}" aria-hidden="true"></span>`
  }
  return ''
}

function controlBlock(node) {
  const inputId = `tree-input-${encodeURIComponent(node.id).replace(/%/g, '_')}`
  const count =
    node.kind !== 'island'
      ? `<span class="tree-count" aria-label="${node.islandIds.length}건">${node.islandIds.length}</span>`
      : ''
  const legend = legendHtml(node)

  if (treeState.mode === 'radio') {
    const checked = treeState.radioId === node.id
    return `<label class="tree-check" for="${inputId}">
      <input type="radio" class="tree-control" name="island-tree" id="${inputId}" data-tree-id="${escapeHtml(node.id)}" ${checked ? 'checked' : ''} />
      <span class="tree-box is-radio" aria-hidden="true"></span>
      ${legend}
      <span class="tree-text">${escapeHtml(node.label)}</span>
      ${count}
    </label>`
  }

  const checked = treeState.checked.has(node.id)
  return `<label class="tree-check" for="${inputId}">
    <input type="checkbox" class="tree-control" id="${inputId}" data-tree-id="${escapeHtml(node.id)}" ${checked ? 'checked' : ''} />
    <span class="tree-box" aria-hidden="true"></span>
    ${legend}
    <span class="tree-text">${escapeHtml(node.label)}</span>
    ${count}
  </label>`
}

function toggleHtml(node, hasChildren, expanded) {
  if (hasChildren) {
    return `<button type="button" class="tree-toggle${expanded ? ' is-open' : ''}" data-tree-toggle="${escapeHtml(node.id)}" aria-expanded="${expanded}" aria-label="${expanded ? '접기' : '펼치기'}">
      <span class="tree-toggle-icon" aria-hidden="true"></span>
    </button>`
  }
  return `<span class="tree-toggle is-leaf" aria-hidden="true"></span>`
}

/**
 * 행 단위 │ ├ └ 가이드
 * 분기 셀 안에 토글을 넣어 가로선이 토글에 붙도록 함
 */
function guidesHtml(ancestorContinues, selfContinues, toggle) {
  // 조상 열은 빈 칸(너비만). 세로선은 조상 li의 .tree-vline 이 한 번에 이음
  const cells = ancestorContinues.map(() => `<span class="tree-guide is-empty"></span>`)
  cells.push(
    `<span class="tree-guide ${selfContinues ? 'is-fork' : 'is-corner'} has-toggle">${toggle}</span>`,
  )
  return `<span class="tree-guides">${cells.join('')}</span>`
}

function renderNode(node, { isLast = true, isRoot = false, ancestorContinues = [] } = {}) {
  const hasChildren = node.children.size > 0
  const expanded = treeState.expanded.has(node.id)
  const selected =
    (node.islandId && node.islandId === filters.selectedId) ||
    (treeState.mode === 'radio' && treeState.radioId === node.id)

  const childNodes = sortNodes(node.children.values())
  const nextAncestors = isRoot ? [] : [...ancestorContinues, !isLast]
  const children =
    hasChildren && expanded
      ? `<ul class="tree-children" role="group">${childNodes
          .map((child, index) =>
            renderNode(child, {
              isLast: index === childNodes.length - 1,
              isRoot: false,
              ancestorContinues: nextAncestors,
            }),
          )
          .join('')}</ul>`
      : ''

  const depth = Math.min(node.level, MAX_DEPTH)
  const classes = [
    'tree-node',
    `level-${depth}`,
    selected ? 'is-selected' : '',
    isLast ? 'is-last' : '',
    isRoot ? 'is-root' : '',
    hasChildren ? 'has-children' : 'is-leaf-node',
  ]
    .filter(Boolean)
    .join(' ')

  const toggle = toggleHtml(node, hasChildren, expanded)
  const lead = isRoot ? toggle : guidesHtml(ancestorContinues, !isLast, toggle)
  const vline =
    !isRoot && !isLast
      ? `<span class="tree-vline" style="--col:${ancestorContinues.length}" aria-hidden="true"></span>`
      : ''

  return `<li class="${classes}" role="treeitem" aria-expanded="${hasChildren ? expanded : undefined}" data-tree-node="${escapeHtml(node.id)}" data-island-id="${node.islandId || ''}" data-level="${depth}">
    ${vline}
    <div class="tree-row">
      ${lead}
      ${controlBlock(node)}
      ${
        node.islandId
          ? `<button type="button" class="tree-detail" data-action="detail" data-id="${escapeHtml(node.islandId)}" aria-label="${escapeHtml(node.label)} 상세정보">상세</button>`
          : ''
      }
    </div>
    ${children}
  </li>`
}

function ensureDefaultExpanded(root, depth = 1) {
  treeState.expanded.add(root.id)
  // 전국 + 해역만 기본 펼침 (과도한 전개로 선·가독성 저하 방지)
  if (depth >= 2) return
  sortNodes(root.children.values()).forEach((child) => {
    ensureDefaultExpanded(child, depth + 1)
  })
}

export function renderTree() {
  const host = document.querySelector('#island-tree')
  const empty = document.querySelector('#island-empty')
  const pager = document.querySelector('#island-pagination')
  const count = document.querySelector('#result-count')
  const toggleCount = document.querySelector('#list-toggle-count')
  if (!host) return

  const islands = filteredIslands()
  if (count) count.innerHTML = `총 <strong>${islands.length}</strong>건`
  if (toggleCount) toggleCount.textContent = String(islands.length)

  if (!islands.length) {
    host.innerHTML = ''
    host.hidden = true
    if (empty) empty.hidden = false
    if (pager) pager.hidden = true
    return
  }

  if (empty) empty.hidden = true
  host.hidden = false
  if (pager) pager.hidden = true

  const root = buildTree(islands)
  if (treeState.expanded.size <= 1) ensureDefaultExpanded(root)
  host.innerHTML = `<ul class="tree-root" role="tree" aria-label="무인도서 트리">${renderNode(root, { isRoot: true, isLast: true })}</ul>`

  document.querySelectorAll('input[name="tree-select-mode"]').forEach((input) => {
    input.checked = input.value === treeState.mode
  })
}

export function findNodeById(root, id) {
  if (root.id === id) return root
  for (const child of root.children.values()) {
    const found = findNodeById(child, id)
    if (found) return found
  }
  return null
}

export function getCheckedIslandIds() {
  if (treeState.mode === 'radio') {
    if (!treeState.radioId) return []
    const root = buildTree()
    const node = findNodeById(root, treeState.radioId)
    return node ? collectLeafIslandIds(node) : []
  }
  const root = buildTree()
  const ids = new Set()
  treeState.checked.forEach((nodeId) => {
    const node = findNodeById(root, nodeId)
    if (!node) return
    collectLeafIslandIds(node).forEach((id) => ids.add(id))
  })
  return [...ids]
}

export function nodeFromEventTarget(target) {
  const id = target?.dataset?.treeId || target?.closest?.('[data-tree-node]')?.dataset?.treeNode
  if (!id) return null
  return findNodeById(buildTree(), id)
}
