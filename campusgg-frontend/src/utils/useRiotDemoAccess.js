import { useEffect, useState } from 'react'
import { request } from '../api/request.js'

export default function useRiotDemoAccess(token, enabled = true) {
  const [available, setAvailable] = useState(false)

  useEffect(() => {
    if (!enabled || !token) return undefined

    const controller = new AbortController()
    request('/api/riot-demo/access', { token, signal: controller.signal })
      .then(result => {
        if (!controller.signal.aborted) setAvailable(result.enabled === true)
      })
      .catch(() => {
        if (!controller.signal.aborted) setAvailable(false)
      })

    return () => controller.abort()
  }, [token, enabled])

  return Boolean(enabled && token && available)
}
