import './style.css'

type Cloud = {
    x: number
    y: number
    size: number
    speed: number
    opacity: number
}

const cloudCanvas = document.querySelector<HTMLCanvasElement>('#cloud-background')
if (!cloudCanvas) {
    throw new Error('The cloud background canvas is missing.')
}

const cloudContext = cloudCanvas.getContext('2d')
if (!cloudContext) {
    throw new Error('The cloud background canvas could not be initialized.')
}

const cloudMotionPreference = window.matchMedia('(prefers-reduced-motion: reduce)')
const clouds: Cloud[] = []
let cloudWidth = 0
let cloudHeight = 0
let cloudFrame = 0
let previousCloudFrame = 0

const resizeCloudCanvas = () => {
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.5)
    cloudWidth = window.innerWidth
    cloudHeight = window.innerHeight
    cloudCanvas.width = Math.round(cloudWidth * pixelRatio)
    cloudCanvas.height = Math.round(cloudHeight * pixelRatio)
    cloudContext.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0)

    clouds.length = 0
    const cloudCount = Math.max(5, Math.min(10, Math.ceil(cloudWidth / 180)))

    for (let index = 0; index < cloudCount; index += 1) {
        const size = 90 + Math.random() * 150
        clouds.push({
            x: Math.random() * cloudWidth,
            y: Math.random() * cloudHeight,
            size,
            speed: 5 + Math.random() * 8,
            opacity: 0.08 + Math.random() * 0.08,
        })
    }
}

const drawCloud = ({ x, y, size, opacity }: Cloud) => {
    const height = size * 0.38
    cloudContext.globalAlpha = opacity
    cloudContext.fillStyle = '#f4f9ff'
    cloudContext.beginPath()
    cloudContext.ellipse(x, y, size * 0.54, height * 0.44, 0, 0, Math.PI * 2)
    cloudContext.ellipse(
        x - size * 0.25,
        y - height * 0.12,
        size * 0.3,
        height * 0.56,
        0,
        0,
        Math.PI * 2
    )
    cloudContext.ellipse(
        x + size * 0.06,
        y - height * 0.28,
        size * 0.32,
        height * 0.7,
        0,
        0,
        Math.PI * 2
    )
    cloudContext.ellipse(
        x + size * 0.32,
        y - height * 0.08,
        size * 0.3,
        height * 0.5,
        0,
        0,
        Math.PI * 2
    )
    cloudContext.fill()
}

const animateClouds = (time = 0) => {
    const delta = previousCloudFrame ? Math.min((time - previousCloudFrame) / 1000, 0.05) : 0
    previousCloudFrame = time
    cloudContext.clearRect(0, 0, cloudWidth, cloudHeight)

    clouds.forEach((cloud) => {
        cloud.x += cloud.speed * delta
        if (cloud.x - cloud.size > cloudWidth) {
            cloud.x = -cloud.size
        }
        drawCloud(cloud)
    })

    cloudContext.globalAlpha = 1
    if (!cloudMotionPreference.matches) {
        cloudFrame = requestAnimationFrame(animateClouds)
    }
}

const updateCloudMotion = () => {
    cancelAnimationFrame(cloudFrame)
    previousCloudFrame = 0
    if (cloudMotionPreference.matches) {
        animateClouds()
    } else {
        cloudFrame = requestAnimationFrame(animateClouds)
    }
}

window.addEventListener('resize', () => {
    resizeCloudCanvas()
    updateCloudMotion()
}, { passive: true })
cloudMotionPreference.addEventListener('change', updateCloudMotion)
resizeCloudCanvas()
updateCloudMotion()

const backgroundMusic = document.querySelector<HTMLAudioElement>('#background-music')
const backgroundMusicButton = document.querySelector<HTMLButtonElement>('.site-music-control')
const activePlayables = new Set<HTMLIFrameElement>()
let backgroundMusicStarted = false

if (backgroundMusic) {
    const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)')
    let borderSyncFrame = 0
    let borderAnimations: CSSAnimation[] = []

    const stopBorderAnimations = () => {
        document.body.classList.remove('music-playing')
        cancelAnimationFrame(borderSyncFrame)
    }

    const startBorderAnimations = () => {
        cancelAnimationFrame(borderSyncFrame)
        borderAnimations = Array.from(
            document.querySelectorAll<HTMLElement>(
                '.site-header, .about, .site-music-control, .player-control, .player-window, .press-to-play span, .contacts'
            )
        )
            .flatMap((element) => element.getAnimations())
            .filter(
                (animation): animation is CSSAnimation =>
                    animation instanceof CSSAnimation && animation.animationName === 'border-beat'
            )

        if (motionPreference.matches || borderAnimations.length === 0) {
            stopBorderAnimations()
            return
        }

        document.body.classList.add('music-playing')
        syncBorderAnimations()
    }

    const syncBorderAnimations = () => {
        const musicTime = backgroundMusic.currentTime * 1000

        borderAnimations.forEach((animation) => {
            animation.currentTime = musicTime
        })

        if (!backgroundMusic.paused) {
            borderSyncFrame = requestAnimationFrame(syncBorderAnimations)
        }
    }

    backgroundMusic.addEventListener('playing', startBorderAnimations)
    backgroundMusic.addEventListener('pause', stopBorderAnimations)
    motionPreference.addEventListener('change', () => {
        if (motionPreference.matches) {
            stopBorderAnimations()
        } else if (!backgroundMusic.paused) {
            startBorderAnimations()
        }
    })

    const startBackgroundMusic = () => {
        if (backgroundMusicStarted) {
            return
        }

        backgroundMusicStarted = true
        void backgroundMusic.play().catch((error: unknown) => {
            if (error instanceof DOMException && error.name === 'NotAllowedError') {
                backgroundMusicStarted = false
                document.addEventListener('pointerdown', startBackgroundMusic, { once: true })
                return
            }

            if (error instanceof DOMException && error.name === 'AbortError' && activePlayables.size > 0) {
                return
            }

            console.error('Background music could not be played.', error)
        })
    }

    document.addEventListener('pointerdown', startBackgroundMusic, { once: true })
}

if (backgroundMusic && backgroundMusicButton) {
    const updateBackgroundMusicButton = () => {
        const muted = backgroundMusic.muted
        backgroundMusicButton.setAttribute('aria-pressed', String(muted))
        backgroundMusicButton.setAttribute(
            'aria-label',
            `${muted ? 'Unmute' : 'Mute'} background music`
        )
        backgroundMusicButton.title = `${muted ? 'Unmute' : 'Mute'} background music`
        backgroundMusicButton.classList.toggle('is-muted', muted)
    }

    backgroundMusicButton.addEventListener('click', () => {
        backgroundMusic.muted = !backgroundMusic.muted
        updateBackgroundMusicButton()
    })

    updateBackgroundMusicButton()
}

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
        if (activePlayables.size === 0 && backgroundMusicStarted && backgroundMusic?.paused) {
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
