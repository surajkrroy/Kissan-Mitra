const { test } = require('node:test')
const assert = require('node:assert/strict')
const { candidateClient } = require('../scripts/permissions')
const { databaseTarget } = require('../src/config/databaseTarget')
const { audit } = require('../src/config/databasePermissions')

const target = (host = 'cluster.example.mongodb.net', db = 'kisanmitra') =>
  databaseTarget({ MONGO_URI: 'mongodb+srv://old:old@' + host + '/' + db + '?authSource=other' })

test('development check isolates credentials including reserved characters', async () => {
  const original = target()
  const secret = 'a@:/?#%+ b'
  const client = await candidateClient(original, async () => secret)
  const { credentials, srvHost, dbName, tls } = client.options
  assert.equal(credentials.username, 'km_app_dev')
  assert.equal(credentials.password, secret)
  assert.equal(credentials.source, 'admin')
  assert.equal(srvHost, original.client.options.srvHost)
  assert.equal(original.client.options.credentials.username, 'old')
  assert.equal(dbName, 'kisanmitra')
  assert.equal(tls, true)
  await client.close()
})

test('reject unexpected targets before prompting and never fall back on empty input', async () => {
  for (const invalid of [target('cluster.mongodb.net.example.org'), target(undefined, 'other'),
    { ...target(), stage: 'production' }]) {
    await assert.rejects(candidateClient(invalid, () => assert.fail()), /Expected a development/)
  }
  await assert.rejects(candidateClient(target(), async () => ''), /Password required/)
})

test('unexpected identity cannot pass the development audit or leak account names', async () => {
  for (const user of [{ user: 'old-account', db: 'admin' }, { user: 'km_app_dev', db: 'other' }]) {
    const client = { db: () => ({ command: async () => ({
      authInfo: { authenticatedUsers: [user], authenticatedUserPrivileges: [] },
    }) }) }
    const result = await audit(client, 'km_app_dev')
    assert.equal(result.known, false)
    assert.doesNotMatch(JSON.stringify(result), /old-account|km_app_dev/)
  }
})
