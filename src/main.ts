import './style.css'

const backgroundMusic = document.querySelector<HTMLAudioElement>('#background-music')
const backgroundMusicButton = document.querySelector<HTMLButtonElement>('.site-music-control')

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
        void backgroundMusic.play().catch((error: unknown) => {
            if (error instanceof DOMException && error.name === 'NotAllowedError') {
                document.addEventListener('pointerdown', startBackgroundMusic, { once: true })
                document.addEventListener('keydown', startBackgroundMusic, { once: true })
                return
            }

            console.error('Background music could not be played.', error)
        })
    }

    startBackgroundMusic()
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
        updateFullscreenLabel()
    }

    startButton.addEventListener('click', () => {
        if (!file) {
            throw new Error(`${name} playable is missing its source file.`)
        }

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
