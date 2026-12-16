import AsyncStorage from "@react-native-async-storage/async-storage"
import Constants from "expo-constants"
import * as SecureStore from "expo-secure-store"
import * as WebBrowser from "expo-web-browser"
import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from "react"
import { Platform } from "react-native"
import { setCustomerToken, storeFetch } from "./api"
import { getBackendUrl } from "./config"

/**
 * Customer account: sign in with Google, then add a phone number (kept as the
 * customer's contact, no SMS check). The token is kept in the phone's secure
 * storage and sent with every store request, so orders are linked to the account.
 */

export type Customer = { id: string; email: string; first_name: string | null; last_name: string | null; phone: string | null }

const TOKEN_KEY = "spir_customer_token"
const storage = {
  get: (k: string) => (Platform.OS === "web" ? AsyncStorage.getItem(k) : SecureStore.getItemAsync(k)),
  set: (k: string, v: string) => (Platform.OS === "web" ? AsyncStorage.setItem(k, v) : SecureStore.setItemAsync(k, v)),
  remove: (k: string) => (Platform.OS === "web" ? AsyncStorage.removeItem(k) : SecureStore.deleteItemAsync(k)),
}

type TokenPayload = { actor_id?: string; user_metadata?: { email?: string; given_name?: string; family_name?: string; name?: string } }

function decodeToken(token: string): TokenPayload {
  try {
    const part = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")
    const json = decodeURIComponent(
      atob(part + "===".slice((part.length + 3) % 4))
        .split("")
        .map((c) => "%" + c.charCodeAt(0).toString(16).padStart(2, "0"))
        .join("")
    )
    return JSON.parse(json)
  } catch {
    return {}
  }
}

async function authFetch<T>(path: string, init: { method?: string; token?: string } = {}): Promise<T> {
  const res = await fetch(`${getBackendUrl()}${path}`, {
    method: init.method ?? "POST",
    headers: { "content-type": "application/json", ...(init.token ? { authorization: `Bearer ${init.token}` } : {}) },
  })
  const json = (await res.json().catch(() => ({}))) as T & { message?: string }
  if (!res.ok) throw new Error(json.message || `HTTP ${res.status}`)
  return json
}

/** This app's deep-link scheme (each store's app has its own, see app.config.js). */
const appScheme = () => {
  const s = Constants.expoConfig?.scheme
  return (Array.isArray(s) ? s[0] : s) || "spirshop"
}

type Ctx = {
  ready: boolean
  customer: Customer | null
  /** signed in but no phone yet: the app asks for it */
  needsPhone: boolean
  signInWithGoogle: () => Promise<boolean>
  /** finishes a Google sign-in from the code the server sent back (web route /auth/google) */
  finishGoogle: (code: string, state: string) => Promise<void>
  updateProfile: (data: { first_name?: string; last_name?: string; phone?: string }) => Promise<void>
  signOut: () => Promise<void>
}

const CustomerContext = createContext<Ctx | null>(null)

export function CustomerProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false)
  const [customer, setCustomer] = useState<Customer | null>(null)

  const loadMe = useCallback(async () => {
    const { customer: me } = await storeFetch<{ customer: Customer }>("/customers/me?fields=id,email,first_name,last_name,phone")
    setCustomer(me)
    return me
  }, [])

  const signOut = useCallback(async () => {
    setCustomerToken(null)
    setCustomer(null)
    await storage.remove(TOKEN_KEY).catch(() => undefined)
  }, [])

  useEffect(() => {
    ;(async () => {
      const saved = await storage.get(TOKEN_KEY).catch(() => null)
      if (saved) {
        setCustomerToken(saved)
        try {
          // refresh keeps the session alive; falls back to the saved token
          const { token } = await authFetch<{ token: string }>("/auth/token/refresh", { token: saved }).catch(() => ({ token: saved }))
          setCustomerToken(token)
          await storage.set(TOKEN_KEY, token)
          await loadMe()
        } catch {
          await signOut()
        }
      }
      setReady(true)
    })()
  }, [loadMe, signOut])

  const finishGoogle = useCallback(
    async (code: string, state: string) => {
      const qs = new URLSearchParams({ code, state })
      let { token } = await authFetch<{ token: string }>(`/auth/customer/google/callback?${qs}`)
      const payload = decodeToken(token)
      if (!payload.actor_id) {
        // first sign-in: create the customer from the Google profile
        const m = payload.user_metadata ?? {}
        await storeFetch("/customers", {
          method: "POST",
          token,
          body: { email: m.email, first_name: m.given_name ?? m.name ?? "", last_name: m.family_name ?? "" },
        })
        token = (await authFetch<{ token: string }>("/auth/token/refresh", { token })).token
      }
      setCustomerToken(token)
      await storage.set(TOKEN_KEY, token)
      await loadMe()
    },
    [loadMe]
  )

  const signInWithGoogle = useCallback(async () => {
    const base = getBackendUrl()
    if (Platform.OS === "web") {
      // the web app gets the code back on its /auth/google page
      window.location.href = `${base}/mobile/auth/google/start?web=${encodeURIComponent(window.location.origin)}`
      return false
    }
    const returnUrl = `${appScheme()}://auth/google`
    const result = await WebBrowser.openAuthSessionAsync(`${base}/mobile/auth/google/start?scheme=${appScheme()}`, returnUrl)
    if (result.type !== "success") return false
    const url = new URL(result.url)
    const error = url.searchParams.get("error")
    if (error) throw new Error("تم إلغاء تسجيل الدخول")
    const code = url.searchParams.get("code")
    const state = url.searchParams.get("state")
    if (!code || !state) throw new Error("تعذّر تسجيل الدخول، حاول مرة ثانية")
    await finishGoogle(code, state)
    return true
  }, [finishGoogle])

  const updateProfile = useCallback(async (data: { first_name?: string; last_name?: string; phone?: string }) => {
    const { customer: me } = await storeFetch<{ customer: Customer }>("/customers/me?fields=id,email,first_name,last_name,phone", { method: "POST", body: data })
    setCustomer(me)
  }, [])

  const value = useMemo<Ctx>(
    () => ({ ready, customer, needsPhone: !!customer && !customer.phone, signInWithGoogle, finishGoogle, updateProfile, signOut }),
    [ready, customer, signInWithGoogle, finishGoogle, updateProfile, signOut]
  )
  return <CustomerContext.Provider value={value}>{children}</CustomerContext.Provider>
}

export function useCustomer() {
  const ctx = useContext(CustomerContext)
  if (!ctx) throw new Error("useCustomer must be used inside CustomerProvider")
  return ctx
}
