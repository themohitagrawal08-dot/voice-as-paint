'use client'

import { useEffect, useRef, useState } from 'react'

export default function VoiceAsPaintApp() {
  const [entered, setEntered] = useState(false)
  const [sharedMode, setSharedMode] = useState(false)
  const [message, setMessage] = useState('tap to begin the installation')
  const [audioLevel, setAudioLevel] = useState(0)
  const [micActive, setMicActive] = useState(false)
  const [permissionState, setPermissionState] = useState<'idle' | 'granted' | 'denied'>('idle')
  const [particles, setParticles] = useState<any[]>([])
  const lastPointRef = useRef<{ x: number; y: number } | null>(null)
  const [sessionTitle, setSessionTitle] = useState('')
  const [showEnding, setShowEnding] = useState(false)
  const [silenceAmount, setSilenceAmount] = useState(0)
  const [sessionEnded, setSessionEnded] = useState(false)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  const animationRef = useRef<number | null>(null)
  const particleId = useRef(0)
  const drawingRef = useRef(false)
  const audioContextRef = useRef<AudioContext | null>(null)
  const streamRef = useRef<MediaStream | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current

    if (!canvas) return

    const ctx = canvas.getContext('2d')

    if (!ctx) return

    canvas.width = canvas.offsetWidth * window.devicePixelRatio
    canvas.height = canvas.offsetHeight * window.devicePixelRatio

    ctx.scale(window.devicePixelRatio, window.devicePixelRatio)

    ctx.fillStyle = 'rgb(3,3,5)'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current

    if (!canvas) return

    const ctx = canvas.getContext('2d')

    if (!ctx) return

    particles.forEach((particle) => {
      ctx.save()

      ctx.globalCompositeOperation = 'screen'
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'

      const points = particle.points

      if (!points || points.length < 2) {
        ctx.restore()
        return
      }

      for (let i = 1; i < points.length; i++) {
        const prev = points[i - 1]
        const curr = points[i]

        const velocity = curr.velocity || 0.5
        const pressure = curr.pressure || 0.5

        ctx.strokeStyle = particle.stroke
        ctx.globalAlpha = 0.035 + pressure * 0.16
        ctx.lineWidth = Math.max(0.35, particle.size * pressure * (1.2 - velocity * 0.35))

        if (particle.brush === 'watercolor') {
          ctx.filter = `blur(${particle.blur * 0.3}px)`
        }

        if (particle.brush === 'oil') {
          ctx.lineWidth *= 1.4
          ctx.globalAlpha *= 0.8
        }

        if (particle.brush === 'ink') {
          ctx.lineWidth *= 0.45
          ctx.globalAlpha *= 0.9
        }

        ctx.beginPath()
        ctx.moveTo(prev.x, prev.y)

        const midX = (prev.x + curr.x) / 2
        const midY = (prev.y + curr.y) / 2

        ctx.quadraticCurveTo(prev.x, prev.y, midX, midY)
        ctx.stroke()

        ctx.beginPath()
        ctx.fillStyle = particle.color
        ctx.shadowColor = particle.stroke
        ctx.shadowBlur = particle.blur * 2.5
        ctx.globalAlpha *= 0.18
        ctx.arc(curr.x, curr.y, ctx.lineWidth * 0.22, 0, Math.PI * 2)
        ctx.fill()
      }

      ctx.restore()

      if (silenceAmount > 0.2) {
        ctx.save()
        ctx.globalAlpha = silenceAmount * 0.015
        ctx.fillStyle = 'rgba(255,255,255,0.03)'
        ctx.fillRect(0, 0, canvas.width, canvas.height)
        ctx.restore()
      }
    })
  }, [particles])

  const generateTitle = () => {
    const moods = ['humid', 'electric', 'fragmented', 'distant', 'neon', 'soft']
    const nouns = ['memory', 'laughter', 'rain', 'echo', 'frequency', 'silence']

    return `${moods[Math.floor(Math.random() * moods.length)]} ${nouns[Math.floor(Math.random() * nouns.length)]}`
  }

  const endSession = async () => {
    if (animationRef.current) {
      cancelAnimationFrame(animationRef.current)
      animationRef.current = null
    }

    drawingRef.current = false

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop())
      streamRef.current = null
    }

    if (audioContextRef.current) {
      await audioContextRef.current.close()
      audioContextRef.current = null
    }

    lastPointRef.current = null

    setMicActive(false)
    setAudioLevel(0)
    setParticles([])
    setShowEnding(false)
    setSessionTitle('')
    setEntered(false)
    setSessionEnded(true)
    setMessage('tap to begin the installation')

    const canvas = canvasRef.current

    if (canvas) {
      const ctx = canvas.getContext('2d')

      if (ctx) {
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        ctx.clearRect(0, 0, canvas.width, canvas.height)
        ctx.fillStyle = 'rgb(3,3,5)'
        ctx.fillRect(0, 0, canvas.width, canvas.height)
        ctx.scale(window.devicePixelRatio, window.devicePixelRatio)
      }
    }
  }

  const downloadArtwork = () => {
    const canvas = canvasRef.current

    if (!canvas) return

    const link = document.createElement('a')
    link.download = `voice-as-paint-${Date.now()}.png`
    link.href = canvas.toDataURL('image/png')
    link.click()
  }

  useEffect(() => {
    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current)
      }

      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop())
      }

      if (audioContextRef.current) {
        audioContextRef.current.close()
      }
    }
  }, [])

  const startMicrophone = async () => {
    if (typeof window === 'undefined') {
      return
    }

    const secure = window.isSecureContext || location.hostname === 'localhost'

    if (!secure) {
      setPermissionState('denied')
      setMessage('microphone requires https or localhost')
      return
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setPermissionState('denied')
      setMessage('browser does not support microphone access')
      return
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      })

      streamRef.current = stream

      const AudioContextClass =
        window.AudioContext ||
        (window as typeof window & {
          webkitAudioContext?: typeof AudioContext
        }).webkitAudioContext

      if (!AudioContextClass) {
        setMessage('audio context unavailable')
        return
      }

      const audioContext = new AudioContextClass()
      audioContextRef.current = audioContext

      if (audioContext.state === 'suspended') {
        await audioContext.resume()
      }

      const analyser = audioContext.createAnalyser()
      analyser.fftSize = 256
      analyser.smoothingTimeConstant = 0.85

      const source = audioContext.createMediaStreamSource(stream)
      source.connect(analyser)

      const dataArray = new Uint8Array(analyser.frequencyBinCount)
      let lastStrokeTime = 0

      setMicActive(true)
      setPermissionState('granted')
      setMessage('microphone connected • the room is listening')

      const updateAudio = () => {
        analyser.getByteFrequencyData(dataArray)

        const average =
          dataArray.reduce((sum, value) => sum + value, 0) / dataArray.length

        let dominantIndex = 0

        for (let i = 1; i < dataArray.length; i++) {
          if (dataArray[i] > dataArray[dominantIndex]) {
            dominantIndex = i
          }
        }

        const frequencyRatio = dominantIndex / dataArray.length

        const normalized = Math.min(average / 90, 1)

        if (normalized < 0.03) {
          setSilenceAmount((prev) => Math.min(prev + 0.003, 1))
        } else {
          setSilenceAmount((prev) => Math.max(prev - 0.02, 0))
        }

        setAudioLevel(normalized)

        const now = Date.now()

        if (normalized > 0.045 && now - lastStrokeTime > 80) {
          lastStrokeTime = now

          const centerX = canvasRef.current!.offsetWidth / 2
          const centerY = canvasRef.current!.offsetHeight / 2

          const angle = frequencyRatio * Math.PI * 2
          const radius = 60 + normalized * 280

          const x = centerX + Math.cos(angle) * radius * 0.55 + (Math.random() - 0.5) * 6
          const y = centerY + Math.sin(angle) * radius * 0.55 + (Math.random() - 0.5) * 6

          const brushTypes = ['watercolor', 'ink', 'oil']

          const selectedBrush = brushTypes[Math.floor(frequencyRatio * brushTypes.length)]

          const palettes = [
            {
              color: 'rgba(255,0,110,0.18)',
              secondary: 'rgba(255,120,180,0.22)',
              stroke: 'rgba(255,80,160,0.95)',
            },
            {
              color: 'rgba(0,200,255,0.16)',
              secondary: 'rgba(120,240,255,0.22)',
              stroke: 'rgba(80,230,255,0.92)',
            },
            {
              color: 'rgba(255,220,0,0.18)',
              secondary: 'rgba(255,245,120,0.22)',
              stroke: 'rgba(255,235,80,0.95)',
            },
            {
              color: 'rgba(140,80,255,0.18)',
              secondary: 'rgba(210,180,255,0.22)',
              stroke: 'rgba(190,140,255,0.92)',
            },
            {
              color: 'rgba(0,255,170,0.16)',
              secondary: 'rgba(140,255,220,0.22)',
              stroke: 'rgba(120,255,210,0.92)',
            },
            {
              color: 'rgba(255,120,0,0.18)',
              secondary: 'rgba(255,190,120,0.22)',
              stroke: 'rgba(255,160,60,0.95)',
            },
          ]

          const selectedPalette = palettes[Math.floor(frequencyRatio * palettes.length) % palettes.length]

          const previous = lastPointRef.current || { x, y }

          const distance = Math.hypot(x - previous.x, y - previous.y)
          const velocity = Math.min(distance / 40, 1)

          const steps = 18
          const strokePoints = Array.from({ length: steps }).map((_, i) => {
            const t = i / (steps - 1)

            return {
              x: previous.x + (x - previous.x) * t + Math.sin(t * Math.PI) * (Math.random() - 0.5) * 8,
              y: previous.y + (y - previous.y) * t + Math.cos(t * Math.PI) * (Math.random() - 0.5) * 8,
              pressure: normalized,
              velocity,
            }
          })

          lastPointRef.current = { x, y }

          const newParticle = {
            brush: selectedBrush,
            id: particleId.current++,
            points: strokePoints,
            x,
            y,
            size: 0.8 + normalized * 5.5,
            color: selectedPalette.color,
            secondary: selectedPalette.secondary,
            stroke: selectedPalette.stroke,
            blur: 1 + normalized * 6,
            life: 1,
            dx: Math.cos(angle) * 0.1,
            dy: Math.sin(angle) * 0.1,
          }

          setParticles((prev) => [...prev, newParticle])
        }

        if (normalized > 0.55) {
          setMessage('laughter fractures into light')
        } else if (normalized > 0.25) {
          setMessage('your voice becomes watercolor')
        } else if (normalized > 0.08) {
          setMessage('soft trails drifting through fog')
        } else {
          setMessage('silence creates atmosphere')
        }

        animationRef.current = requestAnimationFrame(updateAudio)
      }

      updateAudio()

      const particleAnimation = () => {
        setParticles((prev) =>
          prev
            .map((p) => ({
              ...p,
              x: p.x + p.dx,
              y: p.y + p.dy,
              life: Math.max(p.life - 0.00002, 0.92),
              size: p.size * 0.999,
            }))
            .filter((p) => p.life > 0)
        )

        requestAnimationFrame(particleAnimation)
      }

      particleAnimation()
    } catch (error) {
      console.error(error)

      setMicActive(false)
      setPermissionState('denied')
      setAudioLevel(0)

      if (error instanceof DOMException) {
        if (error.name === 'NotAllowedError') {
          setMessage('microphone blocked • allow permissions in your browser')
          return
        }

        if (error.name === 'NotFoundError') {
          setMessage('no microphone detected on this device')
          return
        }
      }

      setMessage('unable to access microphone')
    }
  }

  return (
    <main className="min-h-screen touch-none overscroll-none bg-black text-neutral-100 overflow-hidden relative font-sans">
      <div className="fixed inset-0 flex items-center justify-center z-0 p-2 sm:p-4 md:p-10 bg-black">
        <div className="relative w-full max-w-6xl h-[70vh] sm:h-[78vh] md:h-[82vh] rounded-[1.8rem] sm:rounded-[3rem] overflow-hidden border border-neutral-800 shadow-2xl bg-[#020202] before:absolute before:inset-0 before:bg-[url('https://www.transparenttextures.com/patterns/canvas-fabric.png')] before:opacity-20">
          <canvas
            ref={canvasRef}
            className="absolute inset-0 w-full h-full"
          />

          <div className="absolute inset-0 pointer-events-none bg-[radial-gradient(circle_at_center,rgba(255,255,255,0.08),transparent_65%)]" />
        </div>
      </div>
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        {particles.map((particle) => (
          <div
            key={particle.id}
            className="absolute rounded-full mix-blend-screen"
            style={{
              left: particle.x,
              top: particle.y,
              width: particle.size,
              height: particle.size,
              background: particle.color,
              filter: `blur(${particle.blur}px)`,
              opacity: particle.life,
              transform: 'translate(-50%, -50%)',
              transition: 'transform 0.08s linear',
            }}
          />
        ))}
      </div>
      <div className="absolute inset-0 opacity-20 pointer-events-none bg-[radial-gradient(circle_at_center,rgba(255,255,255,0.08),transparent_60%)]" />

      <div className="absolute inset-0 bg-gradient-to-b from-neutral-900 via-black to-black opacity-80" />

      <section className="relative z-10 min-h-screen flex flex-col items-center justify-start px-6 pt-10 text-center pointer-events-none">
        {entered && !sessionEnded && (
          <div className="fixed top-3 right-3 z-50 flex flex-col sm:flex-row gap-3 pointer-events-auto">
            <button
              onClick={downloadArtwork}
              className="px-3 sm:px-5 py-2 sm:py-3 rounded-full bg-white text-black text-sm uppercase tracking-[0.2em]"
            >
              download artwork
            </button>

            <button
              onClick={endSession}
              className="px-5 py-3 rounded-full border border-neutral-700 text-sm uppercase tracking-[0.2em]"
            >
              end session
            </button>
          </div>
        )}
        {!entered && (
        <div className="max-w-3xl space-y-6 sm:space-y-8 px-4 sm:px-0 pointer-events-auto">
          <p className="uppercase tracking-[0.35em] text-xs text-neutral-500">
            interactive audio installation
          </p>

          <h1 className="text-3xl sm:text-5xl md:text-7xl font-light leading-tight tracking-tight">
            Your Voice as Paint
          </h1>

          <p className="text-neutral-400 text-base sm:text-lg md:text-xl leading-relaxed max-w-2xl mx-auto">
            whispers become watercolor. silence becomes fog. laughter breaks into light.
          </p>

          <p className="text-xs tracking-[0.15em] uppercase text-neutral-600 max-w-xl mx-auto">
            microphone access works on localhost or secure https connections
          </p>

          <div className="flex flex-wrap gap-4 justify-center pt-6">
            <button
              onClick={async () => {
                setEntered(true)
                await startMicrophone()
              }}
              className="px-8 py-4 rounded-full bg-white text-black hover:scale-105 transition-transform duration-300 active:scale-95"
            >
              enter installation
            </button>

            <button
              onClick={() => {
                setSharedMode((prev) => !prev)
                setMessage(
                  !sharedMode
                    ? 'shared canvas activated'
                    : 'shared canvas disabled'
                )
              }}
              className="px-8 py-4 rounded-full border border-neutral-700 hover:border-neutral-400 transition-colors duration-300 active:scale-95"
            >
              {sharedMode ? 'shared canvas active' : 'shared canvas mode'}
            </button>
          </div>

          <div className="pt-8 flex flex-col items-center relative z-20">
            <p className="text-sm tracking-[0.2em] uppercase text-neutral-500 animate-pulse text-center">
              {message}
            </p>

            {showEnding && (
        <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-black/80 backdrop-blur-2xl">
          <p className="uppercase tracking-[0.4em] text-xs text-neutral-600 mb-6">
            session archived
          </p>

          <h2 className="text-5xl md:text-7xl font-light text-white mb-6">
            {sessionTitle}
          </h2>

          <p className="text-neutral-500 text-sm tracking-[0.25em] uppercase">
            emotional generative portraiture
          </p>
        </div>
      )}

      {entered && (
              <div
                className="mt-10 rounded-full bg-white/20 blur-3xl transition-all duration-100"
                style={{
                  width: `${180 + audioLevel * 260}px`,
                  height: `${180 + audioLevel * 260}px`,
                  opacity: 0.2 + audioLevel,
                  transform: `scale(${1 + audioLevel * 0.35})`,
                }}
              />
            )}

            {micActive && (
              <div className="mt-8 flex items-center justify-center gap-4 backdrop-blur-xl bg-black/20 px-3 sm:px-6 py-3 rounded-full border border-neutral-800">
                <div className="w-24 sm:w-40 md:w-64 h-2 rounded-full bg-neutral-900 overflow-hidden border border-neutral-800">
                  <div
                    className="h-full bg-white transition-all duration-75"
                    style={{ width: `${Math.max(audioLevel * 100, 3)}%` }}
                  />
                </div>

                <span className="text-xs uppercase tracking-[0.25em] text-neutral-500">
                  live input
                </span>
              </div>
            )}

            {permissionState === 'denied' && (
              <div className="mt-8 max-w-md rounded-3xl border border-neutral-800 bg-neutral-950/60 p-6 text-left backdrop-blur-xl">
                <p className="text-sm text-neutral-300 leading-relaxed">
                  To enable microphone access:
                </p>

                <ul className="mt-4 space-y-3 text-sm text-neutral-500 leading-relaxed list-disc pl-5">
                  <li>Run the app on localhost or HTTPS.</li>
                  <li>Click the browser lock icon near the URL bar.</li>
                  <li>Allow microphone permissions.</li>
                  <li>Refresh the page and try again.</li>
                </ul>
              </div>
            )}
          </div>
        </div>
      )}

      {entered && (
        <div className="fixed bottom-4 sm:bottom-8 left-1/2 -translate-x-1/2 z-40 w-[92vw] sm:w-auto flex items-center gap-5 backdrop-blur-2xl bg-black/50 border border-neutral-800 rounded-full px-6 py-4 pointer-events-auto">
          <div className="w-40 h-[2px] bg-neutral-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-white transition-all duration-75"
              style={{ width: `${Math.max(audioLevel * 100, 2)}%` }}
            />
          </div>

          <p className="text-[9px] sm:text-[10px] uppercase tracking-[0.35em] text-neutral-500 whitespace-nowrap">
            {message}
          </p>
        </div>
      )}
      </section>

      </main>
  )
}
