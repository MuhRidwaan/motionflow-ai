import { cpSync, existsSync, mkdirSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..")
const source = resolve(root, "node_modules/piper-tts-web/dist")
const target = resolve(root, "public/piper-tts")

const folders = [
  { from: "onnx", to: "onnx" },
  { from: "piper", to: "piper" },
]

for (const folder of folders) {
  const from = resolve(source, folder.from)
  const to = resolve(target, folder.to)

  if (!existsSync(from)) {
    console.error(`[assets:piper] missing ${from} — run npm install first.`)
    process.exit(1)
  }

  mkdirSync(to, { recursive: true })
  cpSync(from, to, { recursive: true })
}

console.log(`[assets:piper] copied ${folders.length} folders into public/piper-tts.`)
