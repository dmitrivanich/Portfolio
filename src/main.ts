import './style.css'

type Cloud = {
    x: number
    y: number
    size: number
    speed: number
    offsetX: number
    velocityX: number
    opacity: number
}

type Point = {
    x: number
    y: number
}

type FieldSite = Point & {
    column: number
    row: number
}

type FieldCell = {
    points: Point[]
    top: number
    bottom: number
    site: Point
    hatchAngle: number
    hatchSpacing: number
    hatchOffset: number
    hatchExtent: number
    fillOpacity: number
}

type SkyTheme = {
    background: string
    ink: string
    dim: string
    line: string
    accent: string
    red: string
}

const cloudCanvas = document.querySelector<HTMLCanvasElement>('#cloud-background')
if (!cloudCanvas) {
    throw new Error('The cloud background canvas is missing.')
}

const scrollEndIndicator = document.querySelector<HTMLButtonElement>('#scroll-end-indicator')
if (!scrollEndIndicator) {
    throw new Error('The scroll progress indicator is missing.')
}

const cloudContext = cloudCanvas.getContext('2d')
if (!cloudContext) {
    throw new Error('The cloud background canvas could not be initialized.')
}

const cloudMotionPreference = window.matchMedia('(prefers-reduced-motion: reduce)')
const clouds: Cloud[] = []
const fieldCellsByBand: FieldCell[][] = []
const fieldTileCanvases = new Map<number, HTMLCanvasElement>()
const cloudSpriteBaseSize = 256
const cloudMaximumSize = 252
const fieldCellSize = 112
const minimumFieldCellSize = fieldCellSize / 10
const fieldDrawBandHeight = 512
const fieldScrollSpeed = 180
let cloudSpriteCanvas: HTMLCanvasElement | null = null
let cloudSpritePixelRatio = 0
const skyThemes: SkyTheme[] = [
    {
        background: '#819464',
        ink: '#0c1710',
        dim: '#17291d',
        line: '#243c2b',
        accent: '#1e3928',
        red: '#682923',
    },
    {
        background: '#6f91c7',
        ink: '#101d2b',
        dim: '#182c40',
        line: '#1c344b',
        accent: '#203a55',
        red: '#6a2925',
    },
    {
        background: '#c4a85f',
        ink: '#2b210d',
        dim: '#3a2d15',
        line: '#4a3917',
        accent: '#3b2b0d',
        red: '#67271d',
    },
    {
        background: '#9a7658',
        ink: '#080b08',
        dim: '#151b12',
        line: '#252c1b',
        accent: '#1b2818',
        red: '#63231d',
    },
    {
        background: '#56443b',
        ink: '#fff4df',
        dim: '#f0dfc0',
        line: '#ead9bd',
        accent: '#ffe7b0',
        red: '#ffb5ad',
    },
    {
        background: '#755d8d',
        ink: '#fff6e6',
        dim: '#f2e5cf',
        line: '#ead8bd',
        accent: '#ffe7b0',
        red: '#ffb5ad',
    },
    {
        background: '#6f91c7',
        ink: '#101d2b',
        dim: '#182c40',
        line: '#1c344b',
        accent: '#203a55',
        red: '#6a2925',
    },
    {
        background: '#c4a85f',
        ink: '#2b210d',
        dim: '#3a2d15',
        line: '#4a3917',
        accent: '#3b2b0d',
        red: '#67271d',
    },
    {
        background: '#755d8d',
        ink: '#fff6e6',
        dim: '#f2e5cf',
        line: '#ead8bd',
        accent: '#ffe7b0',
        red: '#ffb5ad',
    },
    {
        background: '#c1a17d',
        ink: '#24180e',
        dim: '#39291b',
        line: '#493522',
        accent: '#3c2917',
        red: '#6d2b21',
    },
    {
        background: '#c98250',
        ink: '#21140c',
        dim: '#382116',
        line: '#45291a',
        accent: '#3a2112',
        red: '#66251d',
    },
    {
        background: '#819464',
        ink: '#0c1710',
        dim: '#17291d',
        line: '#243c2b',
        accent: '#1e3928',
        red: '#682923',
    },
    {
        background: '#6f91c7',
        ink: '#101d2b',
        dim: '#182c40',
        line: '#1c344b',
        accent: '#203a55',
        red: '#6a2925',
    },
]
const beatsPerSkyPart = 32
const skyPartDuration = (60 / 125) * beatsPerSkyPart
const cloudBeatDuration = 60 / 125
const backgroundMusic = document.querySelector<HTMLAudioElement>('#background-music')
const backgroundMusicVolume = document.querySelector<HTMLInputElement>('#background-music-volume')
const backgroundMusicVolumeValue = document.querySelector<HTMLOutputElement>('.site-volume-value')
if (!backgroundMusicVolume || !backgroundMusicVolumeValue) {
    throw new Error('The background music volume control is missing.')
}
const backgroundMusicVolumeControl = backgroundMusicVolume.closest<HTMLElement>('.site-music-control')
if (!backgroundMusicVolumeControl) {
    throw new Error('The background music volume container is missing.')
}
const activePlayables = new Set<HTMLIFrameElement>()
let backgroundMusicStarted = false
let backgroundMusicPausedByUser = false
let currentSkyPart = -1
let cloudWidth = 0
let cloudHeight = 0
let fieldWorldHeight = 0
let fieldTileWidth = 0
let fieldOffset = 0
let fieldPixelRatio = 1
let cloudFrame = 0
let previousCloudFrame = 0
let lastCloudBeat = -1

const clipVoronoiCell = (polygon: Point[], site: FieldSite, neighbor: FieldSite): Point[] => {
    const normalX = neighbor.x - site.x
    const normalY = neighbor.y - site.y
    const limit = (neighbor.x ** 2 + neighbor.y ** 2 - site.x ** 2 - site.y ** 2) / 2
    const clipped: Point[] = []

    for (let index = 0; index < polygon.length; index += 1) {
        const start = polygon[index]
        const end = polygon[(index + 1) % polygon.length]
        const startDistance = normalX * start.x + normalY * start.y - limit
        const endDistance = normalX * end.x + normalY * end.y - limit
        const startInside = startDistance <= 0
        const endInside = endDistance <= 0

        if (startInside !== endInside) {
            const progress = startDistance / (startDistance - endDistance)
            if (progress > 1e-8 && progress < 1 - 1e-8) {
                clipped.push({
                    x: start.x + (end.x - start.x) * progress,
                    y: start.y + (end.y - start.y) * progress,
                })
            }
        }

        if (endInside) {
            const lastPoint = clipped[clipped.length - 1]
            if (!lastPoint || Math.hypot(lastPoint.x - end.x, lastPoint.y - end.y) > 1e-8) {
                clipped.push(end)
            }
        }
    }

    if (clipped.length > 1) {
        const firstPoint = clipped[0]
        const lastPoint = clipped[clipped.length - 1]
        if (Math.hypot(firstPoint.x - lastPoint.x, firstPoint.y - lastPoint.y) <= 1e-8) {
            clipped.pop()
        }
    }

    return clipped
}

const drawField = () => {
    fieldCellsByBand.length = 0
    fieldTileCanvases.clear()
    const getCellSize = (y: number) => {
        const progress = Math.max(0, Math.min(1, y / fieldWorldHeight))
        return minimumFieldCellSize + (fieldCellSize - minimumFieldCellSize) * progress
    }
    const siteRows: { y: number; sites: FieldSite[] }[] = []
    let rowY = -fieldCellSize * 2

    while (rowY <= fieldWorldHeight + fieldCellSize * 2) {
        const rowIndex = siteRows.length
        const localCellSize = getCellSize(rowY)
        const columns = Math.max(1, Math.round(fieldTileWidth / localCellSize))
        const columnSpacing = fieldTileWidth / columns
        const xOffsets = Array.from(
            { length: columns },
            () => (Math.random() - 0.5) * columnSpacing * 0.36
        )
        const yOffsets = Array.from(
            { length: columns },
            () => (Math.random() - 0.5) * localCellSize * 0.36
        )
        const sites: FieldSite[] = []

        for (let column = -2; column <= columns + 1; column += 1) {
            const baseColumn = ((column % columns) + columns) % columns
            sites.push({
                x: (column + 0.5) * columnSpacing + xOffsets[baseColumn],
                y: rowY + yOffsets[baseColumn],
                column,
                row: rowIndex,
            })
        }

        siteRows.push({ y: rowY, sites })
        rowY += localCellSize
    }

    const angles = [0, Math.PI / 4, Math.PI / 2, Math.PI * 3 / 4]
    const cellVisuals = new Map<string, {
        hatchAngle: number
        hatchSpacing: number
        hatchOffset: number
        fillOpacity: number
    }>()

    siteRows.forEach((row, rowIndex) => {
        if (row.y < -fieldCellSize || row.y > fieldWorldHeight + fieldCellSize) {
            return
        }

        const columns = row.sites.length - 4
        row.sites
            .filter((site) => site.column >= -1 && site.column <= columns)
            .forEach((site) => {
                let polygon: Point[] = [
                    { x: 0, y: 0 },
                    { x: fieldTileWidth, y: 0 },
                    { x: fieldTileWidth, y: fieldWorldHeight },
                    { x: 0, y: fieldWorldHeight },
                ]

                for (
                    let neighborRowIndex = Math.max(0, rowIndex - 2);
                    neighborRowIndex <= Math.min(siteRows.length - 1, rowIndex + 2);
                    neighborRowIndex += 1
                ) {
                    const neighborRow = siteRows[neighborRowIndex]
                    const neighborRadius = Math.max(getCellSize(row.y), getCellSize(neighborRow.y)) * 2.5
                    let low = 0
                    let high = neighborRow.sites.length
                    while (low < high) {
                        const middle = Math.floor((low + high) / 2)
                        if (neighborRow.sites[middle].x < site.x - neighborRadius) {
                            low = middle + 1
                        } else {
                            high = middle
                        }
                    }

                    for (
                        let neighborIndex = low;
                        neighborIndex < neighborRow.sites.length
                            && neighborRow.sites[neighborIndex].x <= site.x + neighborRadius;
                        neighborIndex += 1
                    ) {
                        const neighbor = neighborRow.sites[neighborIndex]
                        if (site.column === neighbor.column && site.row === neighbor.row) {
                            continue
                        }
                        polygon = clipVoronoiCell(polygon, site, neighbor)
                    }
                }

                if (polygon.length < 3) {
                    return
                }

                const cellTop = Math.min(...polygon.map((point) => point.y))
                const cellBottom = Math.max(...polygon.map((point) => point.y))
                const baseColumn = ((site.column % columns) + columns) % columns
                const visualKey = `${rowIndex}:${baseColumn}`
                let visual = cellVisuals.get(visualKey)
                if (!visual) {
                    visual = {
                        hatchAngle: angles[Math.floor(Math.random() * angles.length)]
                            + (Math.random() - 0.5) * 0.2,
                        hatchSpacing: 7 + Math.random() * 12,
                        hatchOffset: Math.random(),
                        fillOpacity: 0.12 + Math.random() * 0.04,
                    }
                    cellVisuals.set(visualKey, visual)
                }
                const hatchExtent = Math.max(
                    ...polygon.map((point) => Math.hypot(point.x - site.x, point.y - site.y))
                ) + 2
                const cell: FieldCell = {
                    points: polygon,
                    top: cellTop,
                    bottom: cellBottom,
                    site,
                    hatchAngle: visual.hatchAngle,
                    hatchSpacing: visual.hatchSpacing,
                    hatchOffset: visual.hatchOffset,
                    hatchExtent,
                    fillOpacity: visual.fillOpacity,
                }
                const firstBand = Math.max(0, Math.floor(cellTop / fieldDrawBandHeight))
                const lastBand = Math.min(
                    Math.ceil(fieldWorldHeight / fieldDrawBandHeight) - 1,
                    Math.floor(cellBottom / fieldDrawBandHeight)
                )
                for (let band = firstBand; band <= lastBand; band += 1) {
                    fieldCellsByBand[band] ??= []
                    fieldCellsByBand[band].push(cell)
                }
            })
    })
}

const getFieldTileCanvas = (tileIndex: number) => {
    const cachedCanvas = fieldTileCanvases.get(tileIndex)
    if (cachedCanvas) {
        fieldTileCanvases.delete(tileIndex)
        fieldTileCanvases.set(tileIndex, cachedCanvas)
        return cachedCanvas
    }

    const tileTop = tileIndex * fieldDrawBandHeight
    const tileBottom = Math.min(fieldWorldHeight, tileTop + fieldDrawBandHeight)
    const renderTop = Math.max(0, tileTop - 1)
    const renderBottom = Math.min(fieldWorldHeight, tileBottom + 1)
    const tileCanvas = document.createElement('canvas')
    tileCanvas.width = Math.round(fieldTileWidth * fieldPixelRatio)
    tileCanvas.height = Math.round((renderBottom - renderTop) * fieldPixelRatio)
    const tileContext = tileCanvas.getContext('2d')
    if (!tileContext) {
        throw new Error('A Voronoi render tile could not be initialized.')
    }
    tileContext.setTransform(
        fieldPixelRatio,
        0,
        0,
        fieldPixelRatio,
        0,
        -renderTop * fieldPixelRatio
    )

    fieldCellsByBand[tileIndex]?.forEach((cell) => {
        tileContext.save()
        tileContext.beginPath()
        tileContext.moveTo(cell.points[0].x, cell.points[0].y)
        for (let index = 1; index < cell.points.length; index += 1) {
            tileContext.lineTo(cell.points[index].x, cell.points[index].y)
        }
        tileContext.closePath()
        tileContext.fillStyle = `rgba(255, 255, 255, ${cell.fillOpacity})`
        tileContext.fill()
        tileContext.clip()

        tileContext.translate(cell.site.x, cell.site.y)
        tileContext.rotate(cell.hatchAngle)
        tileContext.strokeStyle = 'rgba(255, 255, 255, 0.22)'
        tileContext.lineWidth = 1
        tileContext.beginPath()
        const firstHatchOffset = Math.ceil(
            (-cell.hatchExtent - cell.hatchOffset) / cell.hatchSpacing
        ) * cell.hatchSpacing + cell.hatchOffset
        for (let offset = firstHatchOffset; offset <= cell.hatchExtent; offset += cell.hatchSpacing) {
            tileContext.moveTo(offset, -cell.hatchExtent)
            tileContext.lineTo(offset, cell.hatchExtent)
        }
        tileContext.stroke()
        tileContext.restore()
    })

    fieldTileCanvases.set(tileIndex, tileCanvas)
    const maxCachedTiles = Math.ceil(cloudHeight / fieldDrawBandHeight) + 2
    while (fieldTileCanvases.size > maxCachedTiles) {
        const oldestTile = fieldTileCanvases.keys().next().value
        if (oldestTile === undefined) {
            break
        }
        fieldTileCanvases.delete(oldestTile)
    }

    return tileCanvas
}

const resizeCloudCanvas = () => {
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.5)
    cloudWidth = window.innerWidth
    cloudHeight = window.innerHeight
    fieldWorldHeight = Math.max(
        cloudHeight,
        document.documentElement.scrollHeight,
        document.body.scrollHeight
    )
    fieldPixelRatio = pixelRatio
    cloudCanvas.width = Math.round(cloudWidth * pixelRatio)
    cloudCanvas.height = Math.round(cloudHeight * pixelRatio)
    cloudContext.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0)
    const baseFieldTileWidth = Math.max(
        fieldCellSize,
        Math.ceil(cloudWidth / fieldCellSize) * fieldCellSize
    )
    fieldTileWidth = Math.ceil(baseFieldTileWidth * pixelRatio) / pixelRatio
    fieldOffset %= fieldTileWidth

    clouds.length = 0
    const layers = [
        {
            count: 480,
            minSpeed: 40,
            maxSpeed: 84,
            minOpacity: 0.06,
            maxOpacity: 0.11,
        },
        {
            count: 240,
            minSpeed: 96,
            maxSpeed: 168,
            minOpacity: 0.07,
            maxOpacity: 0.13,
        },
        {
            count: 80,
            minSpeed: 200,
            maxSpeed: 300,
            minOpacity: 0.09,
            maxOpacity: 0.16,
        },
    ]

    const worldBandHeight = fieldWorldHeight / layers.length
    const getCloudSize = (y: number) => {
        const progress = Math.max(0, Math.min(1, y / fieldWorldHeight))
        const smoothProgress = progress * progress * (3 - 2 * progress)
        return (24 + 216 * smoothProgress) * (0.95 + Math.random() * 0.1)
    }

    layers.forEach((layer, layerIndex) => {
        const bandTop = worldBandHeight * layerIndex

        for (let index = 0; index < layer.count; index += 1) {
            const y = bandTop + Math.random() * worldBandHeight
            clouds.push({
                x: Math.random() * cloudWidth,
                y,
                size: getCloudSize(y),
                speed: layer.minSpeed + Math.random() * (layer.maxSpeed - layer.minSpeed),
                offsetX: 0,
                velocityX: 0,
                opacity: layer.minOpacity + Math.random() * (layer.maxOpacity - layer.minOpacity),
            })
        }
    })

    clouds.sort((firstCloud, secondCloud) => firstCloud.y - secondCloud.y)
    drawField()
}

const drawCloud = ({ x, y, size, offsetX, opacity }: Cloud, scrollTop: number) => {
    x += offsetX
    y -= scrollTop
    if (!cloudSpriteCanvas || cloudSpritePixelRatio !== fieldPixelRatio) {
        const spriteCanvas = document.createElement('canvas')
        const spriteWidth = cloudSpriteBaseSize * 1.2
        const spriteHeight = cloudSpriteBaseSize * 0.56
        spriteCanvas.width = Math.ceil(spriteWidth * fieldPixelRatio)
        spriteCanvas.height = Math.ceil(spriteHeight * fieldPixelRatio)
        const spriteContext = spriteCanvas.getContext('2d')
        if (!spriteContext) {
            throw new Error('The cloud sprite could not be initialized.')
        }

        spriteContext.setTransform(fieldPixelRatio, 0, 0, fieldPixelRatio, 0, 0)
        spriteContext.fillStyle = '#f4f9ff'
        spriteContext.beginPath()
        spriteContext.ellipse(
            cloudSpriteBaseSize * 0.56,
            cloudSpriteBaseSize * 0.38,
            cloudSpriteBaseSize * 0.54,
            cloudSpriteBaseSize * 0.38 * 0.44,
            0,
            0,
            Math.PI * 2
        )
        spriteContext.ellipse(
            cloudSpriteBaseSize * 0.31,
            cloudSpriteBaseSize * 0.38 - cloudSpriteBaseSize * 0.38 * 0.12,
            cloudSpriteBaseSize * 0.3,
            cloudSpriteBaseSize * 0.38 * 0.56,
            0,
            0,
            Math.PI * 2
        )
        spriteContext.ellipse(
            cloudSpriteBaseSize * 0.62,
            cloudSpriteBaseSize * 0.38 - cloudSpriteBaseSize * 0.38 * 0.28,
            cloudSpriteBaseSize * 0.32,
            cloudSpriteBaseSize * 0.38 * 0.7,
            0,
            0,
            Math.PI * 2
        )
        spriteContext.ellipse(
            cloudSpriteBaseSize * 0.88,
            cloudSpriteBaseSize * 0.38 - cloudSpriteBaseSize * 0.38 * 0.08,
            cloudSpriteBaseSize * 0.3,
            cloudSpriteBaseSize * 0.38 * 0.5,
            0,
            0,
            Math.PI * 2
        )
        spriteContext.fill()
        cloudSpriteCanvas = spriteCanvas
        cloudSpritePixelRatio = fieldPixelRatio
    }

    cloudContext.globalAlpha = opacity
    cloudContext.drawImage(
        cloudSpriteCanvas,
        x - size * 0.6,
        y - size * 0.38,
        size * 1.2,
        size * 0.56
    )
}

const drawFieldOutlines = (scrollTop: number) => {
    const playing = Boolean(backgroundMusic && !backgroundMusic.paused)
    const musicTime = backgroundMusic?.currentTime ?? 0
    const beatProgress = playing
        ? (musicTime % cloudBeatDuration) / cloudBeatDuration
        : 1
    const pulse = playing ? (1 - beatProgress) ** 3 : 0
    const offsets = [-fieldOffset, fieldTileWidth - fieldOffset]

    cloudContext.strokeStyle = `rgba(255, 231, 176, ${0.16 + pulse * 0.34})`
    cloudContext.lineWidth = 3 + pulse * 0.9

    const drawnEdges = new Set<string>()
    const boundaryTolerance = 0.01
    cloudContext.beginPath()

    const firstVisibleBand = Math.max(0, Math.floor(scrollTop / fieldDrawBandHeight))
    const lastVisibleBand = Math.min(
        fieldCellsByBand.length - 1,
        Math.floor((scrollTop + cloudHeight) / fieldDrawBandHeight)
    )
    const visibleCells = new Set<FieldCell>()
    for (let band = firstVisibleBand; band <= lastVisibleBand; band += 1) {
        fieldCellsByBand[band]?.forEach((cell) => {
            if (cell.bottom >= scrollTop && cell.top <= scrollTop + cloudHeight) {
                visibleCells.add(cell)
            }
        })
    }

    visibleCells.forEach(({ points }) => {

        offsets.forEach((offset) => {
            for (let index = 0; index < points.length; index += 1) {
                const first = points[index]
                const second = points[(index + 1) % points.length]
                const onVerticalBoundary =
                    (Math.abs(first.x) < boundaryTolerance
                        && Math.abs(second.x) < boundaryTolerance)
                    || (Math.abs(first.x - fieldTileWidth) < boundaryTolerance
                        && Math.abs(second.x - fieldTileWidth) < boundaryTolerance)
                const onHorizontalBoundary =
                    (Math.abs(first.y) < boundaryTolerance
                        && Math.abs(second.y) < boundaryTolerance)
                    || (Math.abs(first.y - fieldWorldHeight) < boundaryTolerance
                        && Math.abs(second.y - fieldWorldHeight) < boundaryTolerance)
                if (onVerticalBoundary || onHorizontalBoundary) {
                    continue
                }

                const firstX = first.x + offset
                const firstY = first.y - scrollTop
                const secondX = second.x + offset
                const secondY = second.y - scrollTop
                const firstKey = `${Math.round(firstX * 10)},${Math.round(firstY * 10)}`
                const secondKey = `${Math.round(secondX * 10)},${Math.round(secondY * 10)}`
                const edgeKey = firstKey < secondKey
                    ? `${firstKey}:${secondKey}`
                    : `${secondKey}:${firstKey}`
                if (drawnEdges.has(edgeKey)) {
                    continue
                }

                drawnEdges.add(edgeKey)
                cloudContext.moveTo(firstX, firstY)
                cloudContext.lineTo(secondX, secondY)
            }
        })
    })

    cloudContext.stroke()
}

const drawClouds = () => {
    const scrollTop = Math.min(window.scrollY, fieldWorldHeight - cloudHeight)
    cloudContext.clearRect(0, 0, cloudWidth, cloudHeight)
    cloudContext.globalAlpha = 1
    const firstVisibleTile = Math.floor(scrollTop / fieldDrawBandHeight)
    const lastVisibleTile = Math.min(
        Math.ceil(fieldWorldHeight / fieldDrawBandHeight) - 1,
        Math.floor((scrollTop + cloudHeight) / fieldDrawBandHeight)
    )
    for (let tileIndex = firstVisibleTile; tileIndex <= lastVisibleTile; tileIndex += 1) {
        const tileTop = tileIndex * fieldDrawBandHeight
        const tileBottom = Math.min(fieldWorldHeight, tileTop + fieldDrawBandHeight)
        const renderTop = Math.max(0, tileTop - 1)
        const overlapTop = Math.max(scrollTop, tileTop)
        const overlapBottom = Math.min(scrollTop + cloudHeight, tileBottom)
        if (overlapBottom <= overlapTop) {
            continue
        }

        const tileCanvas = getFieldTileCanvas(tileIndex)
        const sourceY = (overlapTop - renderTop) * fieldPixelRatio
        const sourceHeight = (overlapBottom - overlapTop) * fieldPixelRatio
        const destinationY = overlapTop - scrollTop
        const destinationHeight = overlapBottom - overlapTop
        cloudContext.drawImage(
            tileCanvas,
            0,
            sourceY,
            tileCanvas.width,
            sourceHeight,
            -fieldOffset,
            destinationY,
            fieldTileWidth,
            destinationHeight
        )
        cloudContext.drawImage(
            tileCanvas,
            0,
            sourceY,
            tileCanvas.width,
            sourceHeight,
            fieldTileWidth - fieldOffset,
            destinationY,
            fieldTileWidth,
            destinationHeight
        )
    }
    drawFieldOutlines(scrollTop)
    const earliestVisibleCloudY = scrollTop - cloudMaximumSize
    let firstCloudIndex = 0
    let lastCloudIndex = clouds.length
    while (firstCloudIndex < lastCloudIndex) {
        const middleCloudIndex = Math.floor((firstCloudIndex + lastCloudIndex) / 2)
        if (clouds[middleCloudIndex].y < earliestVisibleCloudY) {
            firstCloudIndex = middleCloudIndex + 1
        } else {
            lastCloudIndex = middleCloudIndex
        }
    }

    const latestVisibleCloudY = scrollTop + cloudHeight + cloudMaximumSize
    const visibleClouds: Cloud[] = []
    for (let index = firstCloudIndex; index < clouds.length; index += 1) {
        const cloud = clouds[index]
        if (cloud.y > latestVisibleCloudY) {
            break
        }
        if (cloud.y + cloud.size >= scrollTop && cloud.y - cloud.size <= scrollTop + cloudHeight) {
            visibleClouds.push(cloud)
        }
    }
    const opacities = visibleClouds.map((cloud) => cloud.opacity)
    const proximityCellSize = 200
    const cloudBuckets = new Map<string, number[]>()

    visibleClouds.forEach((cloud, index) => {
        const bucketX = Math.floor((cloud.x + cloud.offsetX) / proximityCellSize)
        const bucketY = Math.floor(cloud.y / proximityCellSize)
        const bucketKey = `${bucketX},${bucketY}`
        const bucket = cloudBuckets.get(bucketKey) ?? []
        bucket.push(index)
        cloudBuckets.set(bucketKey, bucket)
    })

    visibleClouds.forEach((firstCloud, firstIndex) => {
        const firstX = firstCloud.x + firstCloud.offsetX
        const firstBucketX = Math.floor(firstX / proximityCellSize)
        const firstBucketY = Math.floor(firstCloud.y / proximityCellSize)

        for (let bucketX = firstBucketX - 1; bucketX <= firstBucketX + 1; bucketX += 1) {
            for (let bucketY = firstBucketY - 1; bucketY <= firstBucketY + 1; bucketY += 1) {
                const bucket = cloudBuckets.get(`${bucketX},${bucketY}`)
                if (!bucket) {
                    continue
                }

                bucket.forEach((secondIndex) => {
                    if (secondIndex <= firstIndex) {
                        return
                    }

                    const secondCloud = visibleClouds[secondIndex]
                    const dx = firstX - secondCloud.x - secondCloud.offsetX
                    const dy = firstCloud.y - secondCloud.y
                    const proximity = (firstCloud.size + secondCloud.size) * 0.45
                    const distanceSquared = dx * dx + dy * dy

                    if (distanceSquared < proximity * proximity) {
                        const closeness = 1 - Math.sqrt(distanceSquared) / proximity
                        const opacityBoost = closeness * 0.12
                        opacities[firstIndex] += opacityBoost
                        opacities[secondIndex] += opacityBoost
                    }
                })
            }
        }
    })

    visibleClouds.forEach((cloud, index) => {
        drawCloud({ ...cloud, opacity: Math.min(0.38, opacities[index]) }, scrollTop)
    })
}

const updateScrollIndicator = () => {
    const documentHeight = Math.max(
        document.documentElement.scrollHeight,
        document.body.scrollHeight
    )
    const maxScroll = Math.max(0, documentHeight - window.innerHeight)
    const scrollTop = Math.min(window.scrollY, maxScroll)
    const progress = maxScroll === 0 ? 1 : scrollTop / maxScroll
    const atEnd = progress >= 0.999
    const topSpacing = 60
    const bottomSpacing = 67
    const bottomTrackSpacing = 10
    const defaultMinimumIndicatorSize = 24 * 1.3 * 1.5
    const defaultMaximumIndicatorSize = defaultMinimumIndicatorSize * 4 * 0.7
    const pageLeft = document.querySelector<HTMLElement>('#app')?.getBoundingClientRect().left ?? 24
    const helloParagraph = document.querySelector<HTMLElement>('.about-copy-p')
    const helloTextNode = helloParagraph?.firstChild
    let helloCenterY = topSpacing + defaultMinimumIndicatorSize / 4
    let helloGlyphHeight = 0
    if (helloParagraph && helloTextNode instanceof Text) {
        const helloRange = document.createRange()
        helloRange.setStart(helloTextNode, 0)
        helloRange.setEnd(helloTextNode, Math.min(1, helloTextNode.length))
        const helloRect = helloRange.getBoundingClientRect()
        if (helloRect.height > 0) {
            helloCenterY = helloRect.top + window.scrollY + helloRect.height / 2 + 2
        }
        const helloStyle = getComputedStyle(helloParagraph)
        cloudContext.font = `${helloStyle.fontStyle} ${helloStyle.fontWeight} ${helloStyle.fontSize} ${helloStyle.fontFamily}`
        const helloMetrics = cloudContext.measureText('H')
        helloGlyphHeight = helloMetrics.actualBoundingBoxAscent + helloMetrics.actualBoundingBoxDescent
    }

    const wideTrackFits = window.innerWidth > 600
        && helloGlyphHeight > 0
        && pageLeft >= helloGlyphHeight * 2 + 24
    const minimumIndicatorSize = wideTrackFits
        ? helloGlyphHeight * 2
        : defaultMinimumIndicatorSize
    const maximumIndicatorSize = Math.max(defaultMaximumIndicatorSize, minimumIndicatorSize)
    const indicatorSize = Math.min(
        minimumIndicatorSize + (maximumIndicatorSize - minimumIndicatorSize) * progress,
        Math.max(
            0,
            Math.min(
                window.innerWidth - 40,
                (window.innerHeight - topSpacing - bottomSpacing) * 2
            )
        )
    )
    const useBottomTrack = window.innerWidth <= 600
        || !wideTrackFits
        || pageLeft < indicatorSize + 24
    const indicatorHeight = indicatorSize / 2

    scrollEndIndicator.style.setProperty('--indicator-width', `${indicatorSize}px`)
    scrollEndIndicator.style.setProperty('--indicator-height', `${indicatorHeight}px`)
    if (useBottomTrack) {
        const horizontalTravel = Math.max(0, window.innerWidth - indicatorSize - 40)
        const left = 20 + indicatorSize / 2 + progress * horizontalTravel
        scrollEndIndicator.style.left = `${left}px`
        scrollEndIndicator.style.top = `${window.innerHeight - bottomTrackSpacing - indicatorHeight / 2}px`
    } else {
        const verticalStartTop = Math.max(
            0,
            Math.min(
                helloCenterY - indicatorHeight / 2,
                window.innerHeight - indicatorHeight - bottomSpacing
            )
        )
        const verticalTravel = Math.max(
            0,
            window.innerHeight - indicatorHeight - verticalStartTop - bottomSpacing
        )
        scrollEndIndicator.style.left = `${pageLeft / 2}px`
        scrollEndIndicator.style.top = `${verticalStartTop + indicatorHeight / 2 + progress * verticalTravel}px`
    }
    scrollEndIndicator.classList.toggle('is-at-end', atEnd)
    scrollEndIndicator.setAttribute(
        'aria-description',
        atEnd ? 'Reached the end of the page' : `Page scroll progress ${Math.round(progress * 100)}%`
    )
}

const updateSkyColor = () => {
    if (!backgroundMusic || backgroundMusic.paused) {
        return
    }

    const part = Math.min(
        skyThemes.length - 1,
        Math.floor(backgroundMusic.currentTime / skyPartDuration)
    )

    if (part !== currentSkyPart) {
        currentSkyPart = part
        const theme = skyThemes[part]
        const root = document.documentElement.style
        root.setProperty('--sky-color', theme.background)
        root.setProperty('--ink', theme.ink)
        root.setProperty('--dim', theme.dim)
        root.setProperty('--line', theme.line)
        root.setProperty('--accent', theme.accent)
        root.setProperty('--red', theme.red)
    }
}

const animateClouds = (time = 0) => {
    if (!backgroundMusic || backgroundMusic.paused || cloudMotionPreference.matches) {
        cloudFrame = 0
        previousCloudFrame = 0
        return
    }

    const delta = previousCloudFrame ? Math.min((time - previousCloudFrame) / 1000, 0.05) : 0
    previousCloudFrame = time
    const beat = Math.floor(backgroundMusic.currentTime / cloudBeatDuration)
    fieldOffset = (fieldOffset + fieldScrollSpeed * delta) % fieldTileWidth

    if (beat !== lastCloudBeat) {
        clouds.forEach((cloud) => {
            cloud.velocityX += (14 + Math.random() * 42) * 10
        })
        lastCloudBeat = beat
    }

    clouds.forEach((cloud) => {
        cloud.x += cloud.speed * delta
        if (cloud.x - cloud.size > cloudWidth) {
            cloud.x = -cloud.size
        }

        cloud.velocityX += (-560 * cloud.offsetX - 24 * cloud.velocityX) * delta
        cloud.offsetX += cloud.velocityX * delta
    })

    drawClouds()
    updateSkyColor()
    cloudFrame = requestAnimationFrame(animateClouds)
}

const stopCloudMotion = () => {
    cancelAnimationFrame(cloudFrame)
    cloudFrame = 0
    previousCloudFrame = 0
    drawClouds()
}

const startCloudMotion = () => {
    updateSkyColor()
    if (backgroundMusic && !backgroundMusic.paused && !cloudMotionPreference.matches && cloudFrame === 0) {
        const currentBeat = Math.floor(backgroundMusic.currentTime / cloudBeatDuration)
        lastCloudBeat = backgroundMusic.currentTime < cloudBeatDuration ? currentBeat - 1 : currentBeat
        previousCloudFrame = 0
        cloudFrame = requestAnimationFrame(animateClouds)
    }
}

let canvasResizeTimeout = 0
let scrollUpdateFrame = 0
const scheduleCanvasResize = () => {
    window.clearTimeout(canvasResizeTimeout)
    canvasResizeTimeout = window.setTimeout(() => {
        resizeCloudCanvas()
        drawClouds()
        updateScrollIndicator()
        startCloudMotion()
    }, 120)
}

window.addEventListener('resize', () => {
    scheduleCanvasResize()
    updateScrollIndicator()
}, { passive: true })
window.addEventListener('scroll', () => {
    if (scrollUpdateFrame !== 0) {
        return
    }

    scrollUpdateFrame = requestAnimationFrame(() => {
        scrollUpdateFrame = 0
        updateScrollIndicator()
        if (cloudFrame === 0) {
            drawClouds()
        }
    })
}, { passive: true })
cloudMotionPreference.addEventListener('change', () => {
    if (cloudMotionPreference.matches) {
        stopCloudMotion()
    } else {
        startCloudMotion()
    }
})
backgroundMusic?.addEventListener('playing', startCloudMotion)
backgroundMusic?.addEventListener('pause', stopCloudMotion)
backgroundMusic?.addEventListener('timeupdate', updateSkyColor)
resizeCloudCanvas()
drawClouds()
updateScrollIndicator()

const page = document.querySelector<HTMLElement>('#app')
if (page) {
    const pageResizeObserver = new ResizeObserver(() => {
        const documentHeight = Math.max(
            document.documentElement.scrollHeight,
            document.body.scrollHeight
        )
        if (documentHeight !== fieldWorldHeight) {
            scheduleCanvasResize()
        }
        updateScrollIndicator()
    })
    pageResizeObserver.observe(page)
}

if (backgroundMusic) {
    const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)')
    let borderSyncFrame = 0
    let beatAnimations: CSSAnimation[] = []
    let startOnFirstInteraction: ((event: PointerEvent) => void) | undefined

    const updateMusicButton = () => {
        const isPlaying = !backgroundMusic.paused
        const action = isPlaying ? 'Pause' : 'Play'
        scrollEndIndicator.classList.toggle('is-playing', isPlaying)
        scrollEndIndicator.classList.toggle('is-paused', !isPlaying)
        scrollEndIndicator.setAttribute('aria-pressed', String(isPlaying))
        scrollEndIndicator.setAttribute('aria-label', `${action} background music`)
        scrollEndIndicator.title = `${action} background music`
    }

    const stopBorderAnimations = () => {
        document.body.classList.remove('music-playing')
        cancelAnimationFrame(borderSyncFrame)
    }

    const startBorderAnimations = () => {
        cancelAnimationFrame(borderSyncFrame)
        if (motionPreference.matches) {
            stopBorderAnimations()
            return
        }

        document.body.classList.add('music-playing')
        beatAnimations = Array.from(
            document.querySelectorAll<HTMLElement>(
                '.site-header, .about, .site-music-control, .player-control, .player-window, .press-to-play span, .contacts, .scroll-end-indicator'
            )
        )
            .flatMap((element) => element.getAnimations())
            .filter(
                (animation): animation is CSSAnimation =>
                    animation instanceof CSSAnimation &&
                    (animation.animationName === 'border-beat' ||
                        animation.animationName === 'scroll-end-pulse')
            )

        if (beatAnimations.length === 0) {
            stopBorderAnimations()
            return
        }

        syncBorderAnimations()
    }

    const syncBorderAnimations = () => {
        const musicTime = backgroundMusic.currentTime * 1000

        beatAnimations.forEach((animation) => {
            animation.currentTime = musicTime
        })

        if (!backgroundMusic.paused) {
            borderSyncFrame = requestAnimationFrame(syncBorderAnimations)
        }
    }

    backgroundMusic.addEventListener('playing', startBorderAnimations)
    backgroundMusic.addEventListener('pause', stopBorderAnimations)
    backgroundMusic.addEventListener('play', updateMusicButton)
    backgroundMusic.addEventListener('pause', updateMusicButton)
    motionPreference.addEventListener('change', () => {
        if (motionPreference.matches) {
            stopBorderAnimations()
        } else if (!backgroundMusic.paused) {
            startBorderAnimations()
        }
    })

    const startBackgroundMusic = () => {
        if (!backgroundMusic.paused) {
            return
        }

        backgroundMusicStarted = true
        backgroundMusicPausedByUser = false
        if (startOnFirstInteraction) {
            document.removeEventListener('pointerdown', startOnFirstInteraction)
        }
        void backgroundMusic.play().catch((error: unknown) => {
            if (error instanceof DOMException && error.name === 'NotAllowedError') {
                backgroundMusicStarted = false
                if (startOnFirstInteraction) {
                    document.addEventListener('pointerdown', startOnFirstInteraction)
                }
                updateMusicButton()
                return
            }

            if (error instanceof DOMException && error.name === 'AbortError' && activePlayables.size > 0) {
                return
            }

            console.error('Background music could not be played.', error)
        })
    }

    startOnFirstInteraction = (event) => {
        if (event.target instanceof Node && scrollEndIndicator.contains(event.target)) {
            return
        }
        startBackgroundMusic()
    }
    document.addEventListener('pointerdown', startOnFirstInteraction)

    scrollEndIndicator.addEventListener('click', () => {
        if (backgroundMusic.paused) {
            startBackgroundMusic()
        } else {
            backgroundMusicPausedByUser = true
            backgroundMusic.pause()
        }
        updateMusicButton()
    })

    updateMusicButton()
}

const updateVolumeValuePosition = () => {
    const controlRect = backgroundMusicVolumeControl.getBoundingClientRect()
    const sliderRect = backgroundMusicVolume.getBoundingClientRect()
    const valueRect = backgroundMusicVolumeValue.getBoundingClientRect()
    const value = Number(backgroundMusicVolume.value) / 100

    if (getComputedStyle(backgroundMusicVolume).writingMode.startsWith('vertical')) {
        const rangeTop = sliderRect.top - controlRect.top - backgroundMusicVolumeControl.clientTop
        const minTop = rangeTop + valueRect.height / 2
        const maxTop = rangeTop + sliderRect.height - valueRect.height / 2
        backgroundMusicVolumeValue.style.left = `${backgroundMusicVolumeControl.clientWidth / 2}px`
        backgroundMusicVolumeValue.style.top = `${maxTop - value * Math.max(0, maxTop - minTop)}px`
        return
    }

    const rangeLeft = sliderRect.left - controlRect.left - backgroundMusicVolumeControl.clientLeft
    const minLeft = rangeLeft + valueRect.width / 2
    const maxLeft = rangeLeft + sliderRect.width - valueRect.width / 2
    backgroundMusicVolumeValue.style.left = `${
        minLeft + value * Math.max(0, maxLeft - minLeft)
    }px`
    backgroundMusicVolumeValue.style.top = `${backgroundMusicVolumeControl.clientHeight / 2}px`
}

const updateBackgroundMusicVolume = () => {
    const volume = Number(backgroundMusicVolume.value)
    if (backgroundMusic) {
        backgroundMusic.volume = volume / 100
        backgroundMusic.muted = volume === 0
    }
    backgroundMusicVolumeValue.value = String(volume)
    backgroundMusicVolumeValue.textContent = String(volume)
    backgroundMusicVolume.setAttribute('aria-valuetext', String(volume))
    backgroundMusicVolume.style.setProperty('--volume-level', `${volume}%`)
    updateVolumeValuePosition()
}
backgroundMusicVolume.addEventListener('input', updateBackgroundMusicVolume)
window.addEventListener('resize', updateVolumeValuePosition, { passive: true })
const volumeControlResizeObserver = new ResizeObserver(updateVolumeValuePosition)
volumeControlResizeObserver.observe(backgroundMusicVolumeControl)
volumeControlResizeObserver.observe(backgroundMusicVolumeValue)
updateBackgroundMusicVolume()

document.querySelectorAll<HTMLElement>('.project-card').forEach((card) => {
    const playerWindow = card.querySelector<HTMLDivElement>('.player-window')!
    const frame = card.querySelector<HTMLIFrameElement>('iframe')!
    const startButton = card.querySelector<HTMLButtonElement>('.press-to-play')!
    const muteButton = card.querySelector<HTMLButtonElement>('.mute-control')!
    const fullscreenButton = card.querySelector<HTMLButtonElement>('.fullscreen-control')!
    const closeButton = card.querySelector<HTMLButtonElement>('.close-control')!
    const file = frame.dataset.src
    const name = frame.title.replace(' playable ad', '')
    let muted = false

    const updateMuteButton = () => {
        muteButton.setAttribute('aria-pressed', String(muted))
        muteButton.setAttribute('aria-label', `${muted ? 'Unmute' : 'Mute'} ${name} sound`)
        muteButton.title = muted ? 'Unmute sound' : 'Mute sound'
        muteButton.classList.toggle('is-muted', muted)
    }

    const sendMuteState = () => {
        frame.contentWindow?.postMessage(
            { type: 'portfolio-audio-mute', muted },
            '*'
        )
    }

    frame.addEventListener('load', sendMuteState)

    const updateFullscreenLabel = () => {
        const active = card.classList.contains('is-fullscreen')
        fullscreenButton.setAttribute('aria-label', `${active ? 'Exit' : 'Open'} ${name} fullscreen`)
        fullscreenButton.title = active ? 'Exit fullscreen' : 'Fullscreen'
    }

    const closePlayer = () => {
        frame.src = 'about:blank'
        playerWindow.classList.remove('is-playing')
        card.classList.remove('is-fullscreen')
        activePlayables.delete(frame)
        if (
            activePlayables.size === 0
            && backgroundMusicStarted
            && backgroundMusic?.paused
            && !backgroundMusicPausedByUser
        ) {
            void backgroundMusic.play().catch((error: unknown) => {
                console.error('Background music could not be resumed.', error)
            })
        }
        updateFullscreenLabel()
    }

    startButton.addEventListener('click', () => {
        if (!file) {
            throw new Error(`${name} playable is missing its source file.`)
        }

        activePlayables.add(frame)
        backgroundMusic?.pause()
        playerWindow.classList.add('is-playing')
        frame.src = file
    })

    fullscreenButton.addEventListener('click', () => {
        card.classList.toggle('is-fullscreen')
        updateFullscreenLabel()
    })

    muteButton.addEventListener('click', () => {
        muted = !muted
        updateMuteButton()
        sendMuteState()
    })

    closeButton.addEventListener('click', () => {
        closePlayer()
    })

    updateMuteButton()
})
