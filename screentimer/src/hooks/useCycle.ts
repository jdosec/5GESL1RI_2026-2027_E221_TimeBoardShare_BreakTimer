import { useEffect, useState } from 'react'

/** Counter incremented every `intervalSeconds` while `running`. */
export function useTicker(intervalSeconds: number, running: boolean): number {
  const [tick, setTick] = useState(0)

  useEffect(() => {
    if (!running) return
    const id = setInterval(() => setTick((prev) => prev + 1), intervalSeconds * 1000)
    return () => clearInterval(id)
  }, [intervalSeconds, running])

  return tick
}

/** Index cycling through `length` items, advancing every `intervalSeconds`. */
export function useCycle(length: number, intervalSeconds: number, paused = false): number {
  const tick = useTicker(intervalSeconds, length >= 2 && !paused)
  return length > 0 ? tick % length : 0
}
