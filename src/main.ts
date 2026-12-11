import './style.css'

document.querySelectorAll<HTMLElement>('.project-card').forEach((card) => {
    const playerWindow = card.querySelector<HTMLDivElement>('.player-window')!
    const frame = card.querySelector<HTMLIFrameElement>('iframe')!
    const muteButton = card.querySelector<HTMLButtonElement>('.mute-control')!
    const fullscreenButton = card.querySelector<HTMLButtonElement>('.fullscreen-control')!
    const closeButton = card.querySelector<HTMLButtonElement>('.close-control')!
    const restartButton = card.querySelector<HTMLButtonElement>('.restart-control')!
    const file = frame.getAttribute('src')
    const name = frame.title.replace(' playable ad', '')
    let muted = false

    const updateMuteButton = () => {
        muteButton.textContent = muted ? '×' : '♪'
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
        playerWindow.classList.add('is-closed')
        card.classList.remove('is-fullscreen')
        restartButton.hidden = false
        updateFullscreenLabel()
    }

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

    restartButton.addEventListener('click', () => {
        if (!file) {
            throw new Error(`${name} playable is missing its source file.`)
        }

        playerWindow.classList.remove('is-closed')
        frame.src = file
        restartButton.hidden = true
    })

    updateMuteButton()
})
