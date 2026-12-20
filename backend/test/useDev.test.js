const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const { tmpdir } = require('node:os')
const { join } = require('node:path')
const { parse } = require('dotenv')
const { databaseTarget } = require('../src/config/databaseTarget')
const { replaceCredentials, save } = require('../scripts/useDev')
const line = "MONGO_URI='mongodb+srv://old:pass@a.b.mongodb.net/kisanmitra?retryWrites=true&w=majority' # comment\r\n"

test('preserve quoted URI options, comments, CRLF and unrelated settings', () => {
  const password = "a:'@%# /?+$"
  const original = 'X=one\r\n' + line + 'Y=two'
  const next = replaceCredentials(original, password)
  const { client } = databaseTarget(parse(next))
  assert.equal(client.options.credentials.username, 'km_app_dev')
  assert.equal(client.options.credentials.password, password)
  assert.equal(next.replace(/km_app_dev:.*@/, 'old:pass@'), original)
  assert.throws(() => replaceCredentials(line + line, password))
})

test('refuse concurrent edit and clean up temporary file', async t => {
  const dir = await fs.mkdtemp(join(tmpdir(), 'km-'))
  t.after(() => fs.rm(dir, { recursive: true, force: true }))
  const file = join(dir, '.env')
  await fs.writeFile(file, 'current')
  await assert.rejects(save(file, 'old', 'new'), /changed/)
  assert.equal(await fs.readFile(file, 'utf8'), 'current')
  await save(file, 'current', 'new')
  assert.equal(await fs.readFile(file, 'utf8'), 'new')
  assert.deepEqual(await fs.readdir(dir), ['.env'])
})
