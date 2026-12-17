// Which store a build is for. Every store is fully separate: its own Worker, database,
// photo bucket and domain, all built from this same code.
//   (no STORE)    Spir: data/catalog.json + data/images, Worker "spir-shop"
//   STORE=<id>    stores/<id>/catalog.json + stores/<id>/images, Worker "<id>-shop"
//                 (wrangler.jsonc has an "env" block named <id>; deploy with --env <id>)
const root = new URL("../", import.meta.url)
export const store = (process.env.STORE ?? "").trim()
if (store && !/^[a-z][a-z0-9-]{1,30}$/.test(store)) throw new Error(`STORE must be lowercase letters, digits and "-": ${store}`)
export const worker = store ? `${store}-shop` : "spir-shop"
export const bucket = `${worker}-media`
export const dataDir = new URL(store ? `stores/${store}/` : "data/", root)
export const mediaDir = new URL(store ? `build/${store}/media/` : "build/media/", root)
export const envFlag = store ? ["--env", store] : []
