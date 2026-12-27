// Puts the parts into one page: node build.mjs writes index.html
import { readFileSync, writeFileSync } from 'node:fs'
const here = new URL('.', import.meta.url).pathname, read = f => readFileSync(here + 'src/' + f, 'utf8')
const code = ['data', 'rocket', 'gl', 'hand', 'mesh', 'shaders', 'air', 'flight', 'sound', 'draw', 'main'].map(n => read(n + '.js')).join('\n')
writeFileSync(here + 'index.html', read('page.html').replace('%CODE%', () => code))
