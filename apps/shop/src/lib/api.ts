/** Calls the shop's API. Errors come back as Arabic messages ready to show. */
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message)
  }
}

export async function api<T>(path: string, opts: { method?: string; body?: unknown; raw?: Blob } = {}): Promise<T> {
  let res: Response
  try {
    res = await fetch(path, {
      method: opts.method ?? (opts.body || opts.raw ? "POST" : "GET"),
      headers: opts.raw ? { "content-type": opts.raw.type } : opts.body ? { "content-type": "application/json" } : {},
      body: opts.raw ?? (opts.body ? JSON.stringify(opts.body) : undefined),
      credentials: "same-origin",
    })
  } catch {
    throw new ApiError("ماكو اتصال بالإنترنت", 0)
  }
  const data = (await res.json().catch(() => ({}))) as T & { error?: string }
  if (!res.ok) throw new ApiError(data.error ?? "صار خطأ، حاولي مرة ثانية", res.status)
  return data
}

export type Me = { id: number; name: string; phone: string; role: "customer" | "admin" | "owner"; since?: number }

const KEY = "spir.me"

/** The signed-in person as last seen, kept on the device so pages need no request to know it. */
export const meCache = {
  get(): Me | null {
    try {
      return JSON.parse(localStorage.getItem(KEY) ?? "null")
    } catch {
      return null
    }
  },
  set(me: Me | null) {
    try {
      if (me) localStorage.setItem(KEY, JSON.stringify(me))
      else localStorage.removeItem(KEY)
    } catch {
      /* storage blocked */
    }
  },
}

export const STATUS: Record<string, string> = {
  new: "جديد",
  confirmed: "مؤكَّد",
  shipped: "بالطريق",
  delivered: "تم التوصيل",
  cancelled: "ملغي",
}

export const dateAr = (ms: number) =>
  new Intl.DateTimeFormat("ar-IQ-u-nu-latn", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Baghdad" }).format(ms)
