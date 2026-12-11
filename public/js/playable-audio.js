(() => {
    if (window.parent === window) {
        return
    }

    let muted = false
    const contexts = new Set()
    const contextsToResume = new Set()
    const originalResume = new WeakMap()
    const mediaMutedState = new Map()
    const patchedAudioContexts = new Set()

    const rememberMediaState = (media) => {
        if (!mediaMutedState.has(media)) {
            mediaMutedState.set(media, media.muted)
        }
        media.muted = true
    }

    const updateMediaMute = () => {
        document.querySelectorAll('audio, video').forEach((media) => {
            if (muted) {
                rememberMediaState(media)
            } else if (mediaMutedState.has(media)) {
                media.muted = mediaMutedState.get(media)
                mediaMutedState.delete(media)
            }
        })
    }

    const patchAudioContext = (name) => {
        const AudioContextConstructor = window[name]
        if (!AudioContextConstructor || patchedAudioContexts.has(AudioContextConstructor)) {
            return
        }

        const PatchedAudioContext = new Proxy(AudioContextConstructor, {
            construct(target, argumentsList, newTarget) {
                const context = Reflect.construct(target, argumentsList, newTarget)
                const resume = context.resume.bind(context)
                contexts.add(context)
                originalResume.set(context, resume)

                Object.defineProperty(context, 'resume', {
                    configurable: true,
                    value() {
                        if (muted) {
                            contextsToResume.add(context)
                            return Promise.resolve()
                        }
                        return resume()
                    },
                })

                if (muted && context.state === 'running') {
                    contextsToResume.add(context)
                    void context.suspend().catch((error) => {
                        console.error('Could not mute playable audio context.', error)
                    })
                }

                return context
            },
        })
        patchedAudioContexts.add(AudioContextConstructor)
        window[name] = PatchedAudioContext
    }

    patchAudioContext('AudioContext')
    patchAudioContext('webkitAudioContext')

    const originalPlay = HTMLMediaElement.prototype.play
    HTMLMediaElement.prototype.play = function () {
        if (muted) {
            rememberMediaState(this)
        }
        return originalPlay.call(this)
    }

    window.addEventListener('message', (event) => {
        if (
            event.source !== window.parent ||
            event.data?.type !== 'portfolio-audio-mute' ||
            typeof event.data.muted !== 'boolean'
        ) {
            return
        }

        muted = event.data.muted
        updateMediaMute()

        if (muted) {
            contextsToResume.clear()
            contexts.forEach((context) => {
                if (context.state === 'running') {
                    contextsToResume.add(context)
                    void context.suspend().catch((error) => {
                        console.error('Could not mute playable audio context.', error)
                    })
                }
            })
            return
        }

        contextsToResume.forEach((context) => {
            if (context.state !== 'closed') {
                void originalResume.get(context)?.().catch((error) => {
                    console.error('Could not unmute playable audio context.', error)
                })
            }
        })
        contextsToResume.clear()
    })
})()
