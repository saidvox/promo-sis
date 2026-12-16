import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react"

export type PageView = "dashboard" | "students" | "payments" | "expenses" | "activities" | "settings" | "audit" | "mesas" | "permissions"

interface NavigationContextType {
  currentPage: PageView
  detailId: string | null
  navigate: (page: PageView) => void
}

const NavigationContext = createContext<NavigationContextType | undefined>(undefined)
const DEFAULT_PAGE: PageView = "dashboard"
const VALID_PAGES = new Set<PageView>([
  "dashboard",
  "students",
  "payments",
  "expenses",
  "activities",
  "settings",
  "audit",
  "mesas",
  "permissions",
])

function getLocationFromHash(hash: string) {
  const [path, query] = hash.replace(/^#\/?/, "").trim().split("?")
  const currentPage = VALID_PAGES.has(path as PageView) ? (path as PageView) : DEFAULT_PAGE
  const detailId = currentPage === "mesas" || currentPage === "payments"
    ? new URLSearchParams(query).get("detalle") : null
  return { currentPage, detailId }
}

export function getPageHref(page: PageView, detailId?: string | null) {
  const path = page === DEFAULT_PAGE ? "#/" : `#/${page}`
  return detailId ? `${path}?detalle=${encodeURIComponent(detailId)}` : path
}

export function NavigationProvider({ children }: { readonly children: ReactNode }) {
  const [location, setLocation] = useState(() => getLocationFromHash(globalThis.location?.hash ?? ""))

  useEffect(() => {
    const syncPageFromHash = () => {
      const nextLocation = getLocationFromHash(globalThis.location.hash)
      setLocation(nextLocation)

      const expectedHash = getPageHref(nextLocation.currentPage, nextLocation.detailId)
      if (globalThis.location.hash !== expectedHash) {
        globalThis.history.replaceState(null, "", expectedHash)
      }
    }

    syncPageFromHash()
    globalThis.addEventListener("hashchange", syncPageFromHash)
    return () => globalThis.removeEventListener("hashchange", syncPageFromHash)
  }, [])

  const navigate = useCallback((page: PageView) => {
    const nextHash = getPageHref(page)
    globalThis.location.hash = nextHash
  }, [])
  const value = useMemo(() => ({ ...location, navigate }), [location, navigate])

  return (
    <NavigationContext.Provider value={value}>
      {children}
    </NavigationContext.Provider>
  )
}

export function useNavigation() {
  const context = useContext(NavigationContext)
  if (context === undefined) {
    throw new Error("useNavigation must be used within a NavigationProvider")
  }
  return context
}
