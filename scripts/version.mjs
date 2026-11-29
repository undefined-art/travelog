// Runs on `npm version`. Android and tauri.conf.json read package.json directly.
import { readFileSync, writeFileSync } from 'node:fs'
const v = JSON.parse(readFileSync('package.json', 'utf8')).version
const [a, b, c] = v.split('.').map(Number)
const p = 'ios/App/App.xcodeproj/project.pbxproj'
writeFileSync(p, readFileSync(p, 'utf8')
  .replace(/MARKETING_VERSION = [^;]+;/g, `MARKETING_VERSION = ${v};`)
  .replace(/CURRENT_PROJECT_VERSION = [^;]+;/g, `CURRENT_PROJECT_VERSION = ${a * 10000 + b * 100 + c};`))
const cargo = 'src-tauri/Cargo.toml'
writeFileSync(cargo, readFileSync(cargo, 'utf8').replace(/^version = ".*"$/m, `version = "${v}"`))
console.log('version', v)
