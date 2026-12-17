import OlMap from 'ol/Map.js'
import View from 'ol/View.js'
import Overlay from 'ol/Overlay.js'
import { defaults as defaultControls, ScaleLine } from 'ol/control.js'
import TileLayer from 'ol/layer/Tile.js'
import VectorLayer from 'ol/layer/Vector.js'
import XYZ from 'ol/source/XYZ.js'
import OSM from 'ol/source/OSM.js'
import VectorSource from 'ol/source/Vector.js'
import Feature from 'ol/Feature.js'
import Point from 'ol/geom/Point.js'
import { circular } from 'ol/geom/Polygon.js'
import { fromLonLat, toLonLat } from 'ol/proj.js'
import { boundingExtent, containsCoordinate, buffer as bufferExtent, getCenter } from 'ol/extent.js'
import { Circle as CircleStyle, Fill, Stroke, Style, Text } from 'ol/style.js'
import Draw from 'ol/interaction/Draw.js'
import { getArea, getLength } from 'ol/sphere.js'
import { TYPES, typeOf } from './data.js'
import { filters } from './list.js'

/** @type {[number, number, number, number]} lonLat extent [minX, minY, maxX, maxY] */
const KOREA_EXTENT_LONLAT = [124.3, 32.7, 131.9, 38.75]

const BASEMAP_URLS = {
  light: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  street: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
  satellite: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
}

export function basemapPreviewUrl(name) {
  // 세 지도 모두 여수 앞바다의 같은 구역을 비교한다.
  return BASEMAP_URLS[name].replace('{z}', '10').replace('{x}', '875').replace('{y}', '406')
}

function createBasemap(name) {
  const url = BASEMAP_URLS[name]
  const source = name === 'light'
    ? new OSM({ url, attributions: '© OpenStreetMap' })
    : new XYZ({ url, attributions: 'Tiles © Esri', maxZoom: 19, crossOrigin: 'anonymous' })
  return new TileLayer({ source, properties: { basemap: true } })
}

/** @type {OlMap | null} */
let map = null
/** @type {import('ol/layer/Base.js').default | null} */
let baseLayer = null
/** @type {VectorSource | null} */
let markerSource = null
/** @type {VectorLayer | null} */
let markerLayer = null
/** @type {VectorLayer | null} */
let radiusLayer = null
/** @type {Overlay | null} */
let popupOverlay = null
/** @type {HTMLElement | null} */
let popupEl = null
const featuresById = new Map()

let onSelect = () => {}
let onDetail = () => {}
let onMove = () => {}

function markerStyle(color, selected, name, zoom) {
  const showName = selected || zoom >= 9.2
  return [
    new Style({
      image: new CircleStyle({
        radius: selected ? 14 : 11,
        fill: new Fill({ color: `${color}2e` }),
      }),
      zIndex: selected ? 9 : 1,
    }),
    new Style({
      image: new CircleStyle({
        radius: selected ? 7.5 : 6,
        fill: new Fill({ color }),
        stroke: new Stroke({
          color: '#fff',
          width: selected ? 3 : 2,
        }),
      }),
      text: showName
        ? new Text({
            text: name,
            offsetY: selected ? -16 : -14,
            font: '700 12px Pretendard, "Noto Sans KR", sans-serif',
            fill: new Fill({ color: '#1b2430' }),
            stroke: new Stroke({ color: 'rgba(255,255,255,0.94)', width: 4 }),
          })
        : undefined,
      zIndex: selected ? 10 : 2,
    }),
  ]
}

function paintMarkers() {
  if (!markerSource) return
  const zoom = map?.getView().getZoom() ?? 7
  markerSource.forEachFeature((feature) => {
    const island = feature.get('island')
    if (!island) return
    const type = typeOf(island.type)
    feature.setStyle(markerStyle(type.color, island.id === filters.selectedId, island.name, zoom))
  })
}

function popupHtml(island) {
  const type = typeOf(island.type)
  return `<div class="island-popup">
      <button type="button" class="island-popup-close" data-popup-close aria-label="팝업 닫기" title="닫기">×</button>
      <p class="island-popup-type"><span class="legend-dot" style="background:${type.color}"></span>${type.label}</p>
      <strong>${island.name}</strong>
      <p>${island.address}</p>
      <p class="island-popup-meta">${island.code} · ${island.sea} · ${island.area.toFixed(1)}ha</p>
      <div class="island-popup-actions">
        <button type="button" class="krds-btn small primary" data-popup-detail="${island.id}">상세정보</button>
      </div>
    </div>`
}

function closePopup() {
  popupOverlay?.setPosition(undefined)
  if (popupEl) popupEl.innerHTML = ''
}

function openPopup(island) {
  if (!popupOverlay || !popupEl || !island) return
  popupEl.innerHTML = popupHtml(island)
  const coordinate = fromLonLat([island.lng, island.lat])
  popupOverlay.setPosition(coordinate)

  // 기본 autoPan은 지도 위를 덮는 검색 패널을 고려하지 않는다.
  const [top, left] = searchInsets()
  const pixel = map.getPixelFromCoordinate(coordinate)
  if (pixel && ((top && pixel[1] < top + popupEl.offsetHeight + 24) ||
    (left && pixel[0] < left + popupEl.offsetWidth / 2 + 12))) {
    const [width, height] = map.getSize()
    const visibleHeight = height - top
    map.getView().centerOn(coordinate, [width - left, visibleHeight], [
      (width - left) / 2, Math.min(popupEl.offsetHeight + 24, visibleHeight - 32),
    ])
  }
}

// 접힌 검색창은 지도 위에 떠 있다. 세로 화면은 아래쪽, 가로 화면은 오른쪽에 지도를 맞춘다.
function searchInsets() {
  if (document.body.dataset.layout !== 'type3') return [0, 0]
  const [width, height] = map.getSize()
  if (width <= 600 && height >= 500) return [214, 0]
  if (width <= 1240 && width > 450 && document.querySelector('.type3-rail:not(.is-expanded)')) {
    if (height > width) return [252, 0]
    return [0, Math.min(380, width - 280)]
  }
  return [0, 0]
}

function syncSearchPadding() {
  const view = map.getView()
  const [top, left] = searchInsets()
  if ((view.padding?.[0] ?? 0) === top && (view.padding?.[3] ?? 0) === left) return
  const center = view.getCenter()
  view.padding = [top, 0, 0, left]
  view.setCenter(center)
  const style = map.getTargetElement().style
  style.setProperty('--finder-x', `${left / 2}px`)
  style.setProperty('--finder-y', `${top / 2}px`)
}

function koreaExtent() {
  return boundingExtent([
    fromLonLat([KOREA_EXTENT_LONLAT[0], KOREA_EXTENT_LONLAT[1]]),
    fromLonLat([KOREA_EXTENT_LONLAT[2], KOREA_EXTENT_LONLAT[3]]),
  ])
}

export function initMap(handlers) {
  onSelect = handlers.onSelect
  onDetail = handlers.onDetail
  onMove = handlers.onMove

  popupEl = document.createElement('div')
  popupEl.className = 'ol-popup'
  popupEl.addEventListener('click', (event) => {
    const detail = event.target.closest?.('[data-popup-detail]')
    if (detail) {
      onDetail(detail.dataset.popupDetail)
      return
    }
    if (event.target.closest?.('[data-popup-close]')) closePopup()
  })

  popupOverlay = new Overlay({
    element: popupEl,
    autoPan: { animation: { duration: 250 }, margin: 48 },
    positioning: 'bottom-center',
    offset: [0, -12],
  })

  markerSource = new VectorSource()
  markerLayer = new VectorLayer({
    source: markerSource,
    zIndex: 10,
  })
  sketchSource = new VectorSource()
  sketchLayer = new VectorLayer({
    source: sketchSource,
    zIndex: 12,
    style: sketchStyle(),
  })

  baseLayer = createBasemap('light')

  map = new OlMap({
    target: 'map',
    layers: [baseLayer, markerLayer, sketchLayer],
    overlays: [popupOverlay],
    controls: defaultControls({
      attribution: true,
      zoom: false,
      rotate: false,
    }).extend([
      new ScaleLine({
        units: 'metric',
        bar: false,
      }),
    ]),
    view: new View({
      center: getCenter(koreaExtent()),
      zoom: 7.5,
      minZoom: 6.8,
      maxZoom: 16,
      constrainResolution: false,
    }),
  })

  map.once('postrender', () => frameKorea())

  map.on('singleclick', (event) => {
    if (sketchMode) return
    const feature = map.forEachFeatureAtPixel(event.pixel, (f) => f, {
      layerFilter: (layer) => layer === markerLayer,
    })
    if (!feature) {
      closePopup()
      return
    }
    const id = feature.get('islandId')
    if (id) onSelect(id, { fly: false, popup: true })
  })

  map.on('pointermove', (event) => {
    const hit = map.hasFeatureAtPixel(event.pixel, {
      layerFilter: (layer) => layer === markerLayer,
    })
    const target = map.getTargetElement()
    target.style.cursor = sketchMode ? 'crosshair' : hit ? 'pointer' : ''
    target.classList.toggle('is-sketching', Boolean(sketchMode))
  })

  map.on('moveend', () => onMove(countInView()))

  const resize = () => map?.updateSize()
  requestAnimationFrame(resize)
  setTimeout(resize, 120)
  return map
}

export function setBasemap(name) {
  if (!map) return
  const next = createBasemap(name)
  if (baseLayer) map.removeLayer(baseLayer)
  baseLayer = next
  map.getLayers().insertAt(0, baseLayer)
}

export function getMapCenter() {
  const center = map?.getView().getCenter()
  return center ? toLonLat(center) : null
}

export function showSearchRadius(center, km) {
  if (!map) return
  if (radiusLayer) {
    map.removeLayer(radiusLayer)
    radiusLayer = null
  }
  if (!center || !Number.isFinite(km) || km <= 0) return

  const ring = circular(center, km * 1000, 128).transform('EPSG:4326', map.getView().getProjection())
  radiusLayer = new VectorLayer({
    zIndex: 5,
    source: new VectorSource({
      features: [new Feature(ring), new Feature(new Point(fromLonLat(center)))],
    }),
    style: new Style({
      fill: new Fill({ color: 'rgba(37, 110, 244, 0.09)' }),
      stroke: new Stroke({ color: '#0b50d0', width: 2, lineDash: [6, 4] }),
      image: new CircleStyle({
        radius: 5,
        fill: new Fill({ color: '#0b50d0' }),
        stroke: new Stroke({ color: '#fff', width: 2 }),
      }),
    }),
  })
  map.addLayer(radiusLayer)
}

export function syncMarkers(islands) {
  if (!map || !markerSource) return
  closePopup()
  markerSource.clear()
  featuresById.clear()

  islands.forEach((island) => {
    const feature = new Feature({
      geometry: new Point(fromLonLat([island.lng, island.lat])),
      islandId: island.id,
      island,
    })
    markerSource.addFeature(feature)
    featuresById.set(island.id, feature)
  })
  paintMarkers()
}

export function focusIsland(island, { popup = true, fly = true } = {}) {
  if (!map || !island) return
  const coordinate = fromLonLat([island.lng, island.lat])
  const view = map.getView()
  const open = () => {
    if (popup) openPopup(island)
  }

  if (!fly) {
    open()
    return
  }

  const targetZoom = Math.max(view.getZoom() ?? 7, 11)
  view.animate(
    {
      center: coordinate,
      zoom: targetZoom,
      duration: 700,
    },
    open,
  )
}

function homeZoom() {
  const view = map?.getView()
  const size = map?.getSize()
  if (!view || !size?.[0] || !size?.[1]) return 7.5
  const extent = koreaExtent()
  const width = extent[2] - extent[0]
  const height = extent[3] - extent[1]
  // 세로형 화면에서도 서해와 동해의 끝 도서가 잘리지 않도록 폭을 기준으로 맞춘다.
  const [top, left] = searchInsets()
  const availW = Math.max(size[0] - left - (size[0] < 560 ? 56 : 96), 220)
  const availH = Math.max(size[1] - top - 96, 280)
  const contain = Math.max(width / availW, height / availH)
  const zoom = view.getZoomForResolution(contain)
  return Math.max(5.3, Math.min(9, zoom))
}

export function frameKorea({ duration = 0 } = {}) {
  if (!map) return
  map.updateSize()
  const view = map.getView()
  const zoom = homeZoom()
  zoomMin = zoom
  view.setMinZoom(zoom)
  syncSearchPadding()
  const ladder = document.querySelector('#zoom-ladder')
  if (ladder) {
    ladder.innerHTML = ''
    ladder.setAttribute('aria-valuemin', String(zoomMin))
  }
  const center = getCenter(koreaExtent())
  // 작은 화면은 오른쪽 도구 모음과 동해 도서 사이를 띄운다.
  if (map.getSize()[0] < 380) center[0] += 16 * view.getResolutionForZoom(zoom)
  if (duration) view.animate({ center, zoom, duration })
  else {
    view.setCenter(center)
    view.setZoom(zoom)
  }
  paintZoomLadder(zoom)
}

function zoomForExtent(extent) {
  const view = map.getView()
  const size = map.getSize()
  if (!size?.[0] || !size?.[1]) return zoomMin
  const width = Math.max(extent[2] - extent[0], 1)
  const height = Math.max(extent[3] - extent[1], 1)
  const [top, left] = searchInsets()
  const availW = Math.max(size[0] - left - 120, 280)
  const availH = Math.max(size[1] - top - 120, 280)
  const contain = Math.max(width / availW, height / availH)
  return Math.max(zoomMin, Math.min(12, view.getZoomForResolution(contain)))
}

function coversKorea(extent) {
  const korea = koreaExtent()
  const koreaW = korea[2] - korea[0]
  const koreaH = korea[3] - korea[1]
  return extent[2] - extent[0] > koreaW * 0.7 && extent[3] - extent[1] > koreaH * 0.7
}

export function fitIslands(islands) {
  if (!map) return
  map.updateSize()
  if (!islands.length) {
    frameKorea({ duration: 250 })
    return
  }
  const coords = islands.map((island) => fromLonLat([island.lng, island.lat]))
  let extent = boundingExtent(coords)
  if (coversKorea(extent)) {
    frameKorea({ duration: 250 })
    return
  }
  const span = extent[2] - extent[0]
  extent = bufferExtent(extent, Math.max(span * 0.22, 24000))
  const view = map.getView()
  view.animate({
    center: getCenter(extent),
    zoom: zoomForExtent(extent),
    duration: 350,
  })
}

let zoomMin = 7
const ZOOM_MAX = 16

function clampZoom(level) {
  const value = Number(level)
  if (!Number.isFinite(value)) return zoomMin
  return Math.min(ZOOM_MAX, Math.max(zoomMin, value))
}

function paintZoomLadder(level) {
  const ladder = document.querySelector('#zoom-ladder')
  const label = document.querySelector('#zoom-level')
  if (!ladder) return
  const current = clampZoom(level)
  if (!ladder.childElementCount) {
    const steps = []
    for (let zoom = ZOOM_MAX; zoom > zoomMin + 0.05; zoom -= 0.5) {
      steps.push(`<span class="zoom-step" data-zoom="${zoom}"></span>`)
    }
    steps.push(`<span class="zoom-step" data-zoom="${zoomMin}"></span>`)
    ladder.innerHTML = steps.join('')
  }
  const span = ZOOM_MAX - zoomMin
  const ratio = span > 0 ? (current - zoomMin) / span : 0
  ladder.style.setProperty('--zoom-fill', `${Math.max(0, Math.min(1, ratio)) * 100}%`)
  let currentStep = null
  ladder.querySelectorAll('.zoom-step').forEach((step) => {
    const value = Number(step.dataset.zoom)
    const on = value <= current + 0.05
    step.classList.toggle('is-on', on)
    if (on && (!currentStep || value > Number(currentStep.dataset.zoom))) currentStep = step
  })
  ladder.querySelectorAll('.zoom-step.is-current').forEach((step) => step.classList.remove('is-current'))
  currentStep?.classList.add('is-current')
  ladder.setAttribute('aria-valuenow', String(current))
  if (label) label.textContent = String(Math.round(current))
}

export function setZoom(level, { animate = true } = {}) {
  const view = map?.getView()
  if (!view) return
  const next = clampZoom(level)
  paintZoomLadder(next)
  if (animate) view.animate({ zoom: next, duration: 160 })
  else view.setZoom(next)
}

export function zoomBy(delta) {
  const view = map?.getView()
  if (!view) return
  setZoom((view.getZoom() ?? 7) + delta)
}

export function bindZoomLadder() {
  const ladder = document.querySelector('#zoom-ladder')
  const view = map?.getView()
  if (!ladder || !view) return

  const zoomFromPointer = (clientY) => {
    const rect = ladder.getBoundingClientRect()
    const ratio = Math.min(1, Math.max(0, (clientY - rect.top) / rect.height))
    return ZOOM_MAX - ratio * (ZOOM_MAX - zoomMin)
  }

  let dragging = false
  const start = (event) => {
    dragging = true
    ladder.setPointerCapture?.(event.pointerId)
    setZoom(zoomFromPointer(event.clientY), { animate: false })
  }
  const move = (event) => {
    if (!dragging) return
    setZoom(zoomFromPointer(event.clientY), { animate: false })
  }
  const end = () => {
    dragging = false
  }

  ladder.addEventListener('pointerdown', start)
  ladder.addEventListener('pointermove', move)
  ladder.addEventListener('pointerup', end)
  ladder.addEventListener('pointercancel', end)
  ladder.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowUp' || event.key === 'ArrowRight') {
      event.preventDefault()
      zoomBy(1)
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowLeft') {
      event.preventDefault()
      zoomBy(-1)
    }
  })

  view.on('change:resolution', () => {
    paintZoomLadder(view.getZoom() ?? zoomMin)
    paintMarkers()
  })
  paintZoomLadder(view.getZoom() ?? zoomMin)
}

export function locate() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('이 브라우저에서는 위치 정보를 사용할 수 없습니다.'))
      return
    }
    if (!map) {
      reject(new Error('지도가 준비되지 않았습니다.'))
      return
    }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const coordinate = fromLonLat([position.coords.longitude, position.coords.latitude])
        map.getView().animate({ center: coordinate, zoom: 11, duration: 700 })
        resolve([position.coords.latitude, position.coords.longitude])
      },
      () => reject(new Error('위치 정보를 가져오지 못했습니다. 브라우저 권한을 확인해 주세요.')),
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 },
    )
  })
}

export function countInView() {
  if (!map || !markerSource) return 0
  const extent = map.getView().calculateExtent(map.getSize())
  let count = 0
  markerSource.forEachFeature((feature) => {
    const coord = feature.getGeometry()?.getCoordinates()
    if (coord && containsCoordinate(extent, coord)) count += 1
  })
  return count
}

export function refreshMapSize() {
  if (!map) return
  const zoom = map.getView().getZoom() ?? zoomMin
  const wasHome = Math.abs(zoom - zoomMin) < 0.01
  map.updateSize()
  const nextMin = homeZoom()
  if (nextMin !== zoomMin) {
    if (wasHome) {
      frameKorea()
      return
    }
    zoomMin = nextMin
    map.getView().setMinZoom(nextMin)
    const ladder = document.querySelector('#zoom-ladder')
    if (ladder) {
      ladder.innerHTML = ''
      ladder.setAttribute('aria-valuemin', String(zoomMin))
    }
  }
  syncSearchPadding()
  if (zoom < nextMin - 0.01) frameKorea()
  else paintZoomLadder(map.getView().getZoom() ?? nextMin)
}

export function markerColors() {
  return TYPES
}

/** lon/lat helper for debugging overlays */
export function toLonLatSafe(coordinate) {
  return toLonLat(coordinate)
}

/** @type {VectorSource | null} */
let sketchSource = null
/** @type {VectorLayer | null} */
let sketchLayer = null
/** @type {Draw | null} */
let drawInteraction = null
/** @type {string | null} */
let sketchMode = null

function sketchStyle(label = '') {
  return new Style({
    fill: new Fill({ color: 'rgba(27, 79, 216, 0.16)' }),
    stroke: new Stroke({ color: '#1b4fd8', width: 2.5 }),
    image: new CircleStyle({
      radius: 5,
      fill: new Fill({ color: '#1b4fd8' }),
      stroke: new Stroke({ color: '#fff', width: 2 }),
    }),
    text: label
      ? new Text({
          text: label,
          font: '700 13px Pretendard, "Noto Sans KR", sans-serif',
          fill: new Fill({ color: '#142033' }),
          stroke: new Stroke({ color: '#fff', width: 4 }),
          offsetY: -16,
        })
      : undefined,
  })
}

function formatLength(geometry) {
  const meters = getLength(geometry)
  if (meters >= 1000) return `${(meters / 1000).toFixed(2)}km`
  return `${Math.round(meters)}m`
}

function formatArea(geometry) {
  const area = getArea(geometry)
  if (area >= 1_000_000) return `${(area / 1_000_000).toFixed(2)}km²`
  return `${Math.round(area).toLocaleString('ko-KR')}m²`
}

export function stopSketch() {
  if (drawInteraction && map) map.removeInteraction(drawInteraction)
  drawInteraction = null
  sketchMode = null
  const target = map?.getTargetElement()
  if (target) {
    target.classList.remove('is-sketching')
    target.style.cursor = ''
  }
}

export function startSketch(mode, group) {
  if (!map || !sketchSource) return
  stopSketch()
  const type = mode === 'point' ? 'Point' : mode === 'polygon' || mode === 'area' ? 'Polygon' : 'LineString'
  sketchMode = mode
  drawInteraction = new Draw({
    source: sketchSource,
    type,
    style: sketchStyle(),
  })
  drawInteraction.on('drawend', (event) => {
    event.feature.set('sketchGroup', group)
    const geometry = event.feature.getGeometry()
    let label = ''
    if (mode === 'distance') label = formatLength(geometry)
    if (mode === 'area') label = formatArea(geometry)
    event.feature.setStyle(sketchStyle(label))
  })
  map.addInteraction(drawInteraction)
  map.getTargetElement()?.classList.add('is-sketching')
}

export function clearSketch(group) {
  for (const feature of sketchSource.getFeatures()) {
    if (feature.get('sketchGroup') === group) sketchSource.removeFeature(feature)
  }
}

export function resetMapView() {
  stopSketch()
  sketchSource?.clear()
  closePopup()
  frameKorea({ duration: 350 })
}
