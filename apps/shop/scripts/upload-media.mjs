// Uploads build/media/*.webp to the R2 bucket, a few at a time. --local fills the
// bucket that `wrangler dev` uses; --remote uploads to Cloudflare (logged-in wrangler).
import { execFile } from "node:child_process"
import { readdirSync } from "node:fs"
import { promisify } from "node:util"
import { bucket, mediaDir } from "./store.mjs"

const run = promisify(execFile)
const mode = process.argv.includes("--remote") ? "--remote" : "--local"
const dir = mediaDir
const files = readdirSync(dir).filter((f) => f.endsWith(".webp"))
const wrangler = "wrangler" // npm scripts put node_modules/.bin on PATH
const queue = [...files]
const put = async () => {
  for (let f; (f = queue.shift()); ) {
    await run(wrangler, ["r2", "object", "put", `${bucket}/${f}`, "--file", new URL(f, dir).pathname, "--content-type", "image/webp", "--cache-control", "public, max-age=31536000, immutable", mode])
  }
}
await Promise.all(Array.from({ length: 6 }, put))
console.log(`uploaded ${files.length} images to ${bucket} (${mode})`)
