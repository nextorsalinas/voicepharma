export const DEMO_PASSWORD = 'DemoBuilder2026!'
export const PRESENTER_EMAIL = 'rep.cdmx.d1.r1@crm-suplementos.mx'
const DEMO_STORAGE_KEY = 'voicepharma_demo_email'

const REGIONS = ['cdmx', 'gdl', 'mty'] as const

function buildDemoPool(): string[] {
  const pool: string[] = []
  for (const region of REGIONS) {
    for (let d = 1; d <= 5; d++) {
      for (let r = 1; r <= 5; r++) {
        const email = `rep.${region}.d${d}.r${r}@crm-suplementos.mx`
        if (email !== PRESENTER_EMAIL) {
          pool.push(email)
        }
      }
    }
  }
  return pool
}

export const DEMO_POOL = buildDemoPool()

export function getOrAssignDemoEmail(): string {
  try {
    const saved = localStorage.getItem(DEMO_STORAGE_KEY)
    if (saved && DEMO_POOL.includes(saved)) {
      return saved
    }
    const chosen = DEMO_POOL[Math.floor(Math.random() * DEMO_POOL.length)]
    localStorage.setItem(DEMO_STORAGE_KEY, chosen)
    return chosen
  } catch {
    return DEMO_POOL[Math.floor(Math.random() * DEMO_POOL.length)]
  }
}

export function getSavedDemoEmail(): string | null {
  try {
    return localStorage.getItem(DEMO_STORAGE_KEY)
  } catch {
    return null
  }
}

export function clearAssignedDemoEmail(): void {
  try {
    localStorage.removeItem(DEMO_STORAGE_KEY)
  } catch {
    // ignore storage errors
  }
}
