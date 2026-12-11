import { useEffect, useState } from 'react'

interface SplashScreenProps {
  onFinished: () => void
  durationMs?: number
}

export function SplashScreen({ onFinished, durationMs = 1750 }: SplashScreenProps) {
  const [leaving, setLeaving] = useState(false)

  useEffect(() => {
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const total = reduced ? 600 : durationMs
    const fadeTimer = window.setTimeout(() => setLeaving(true), Math.max(0, total - 350))
    const doneTimer = window.setTimeout(onFinished, total)
    return () => {
      window.clearTimeout(fadeTimer)
      window.clearTimeout(doneTimer)
    }
  }, [onFinished, durationMs])

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Cargando VoicePharma"
      className={`fixed inset-0 z-[100] bg-white flex flex-col items-center justify-center px-6 select-none transition-opacity duration-300 ease-out ${
        leaving ? 'opacity-0' : 'opacity-100'
      }`}
    >
      <div className="animate-splash-in w-full flex flex-col items-center justify-center">
        <div className="w-[62%] max-w-[340px] aspect-[4.6/1] overflow-hidden flex items-center justify-center">
          <img
            src="/logo.webp"
            alt="VoicePharma"
            className="w-[122%] max-w-none h-auto object-contain select-none pointer-events-none"
          />
        </div>

        <div className="mt-7 w-32 sm:w-36 h-[3px] rounded-full bg-[#00875A]/15 overflow-hidden relative">
          <div className="animate-splash-slide h-full w-3/5 rounded-full bg-[#00875A]" />
        </div>
      </div>
    </div>
  )
}
