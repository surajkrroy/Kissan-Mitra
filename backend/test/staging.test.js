const test = require('node:test')
const assert = require('node:assert/strict')
const { stagingHost, stagingClient } = require('../scripts/staging')
const { enforceDeploymentGrants, required } = require('../src/config/databasePermissions')

const source = 'mongodb+srv://dev:fake@cluster.example.mongodb.net/kisanmitra?retryWrites=true'
const args = ['kisanmitra_staging']
test('staging requires an explicit target and a development Atlas host', () => {
  for (const input of [[], ['kisanmitra'], ['kisanmitra_production'], [...args, 'extra']]) {
    assert.throws(() => stagingHost({ MONGO_URI: source }, input))
  }
  for (const uri of [source + '&tls=false', source.replace('mongodb.net', 'mongodb.net.invalid'),
    source.replace('kisanmitra', 'kisanmitra_production'), 'mongodb://localhost/kisanmitra']) {
    assert.throws(() => stagingHost({ MONGO_URI: uri }, args))
  }
})
test('the staging client inherits only the host, never the development login', async () => {
  const host = stagingHost({ MONGO_URI: source }, args)
  const password = 'test@#?+%:/'
  const client = await stagingClient(host, 'km_app_staging', async () => password)
  const o = client.options
  assert.equal(o.dbName, 'kisanmitra_staging')
  assert.equal(o.srvHost, 'cluster.example.mongodb.net')
  assert.equal(o.credentials.username, 'km_app_staging')
  assert.equal(o.credentials.password, password)
  assert.equal(o.credentials.source, 'admin')
  assert.equal(o.tls, true)
  await client.close()
  await assert.rejects(stagingClient(host, 'km_app_staging', async () => ''), /Password required/)
})
test('matching staging grants cannot substitute for the requested identity', async () => {
  const db = 'kisanmitra_staging'
  const authInfo = {
    authenticatedUsers: [{ user: 'other', db: 'admin' }],
    authenticatedUserPrivileges: Object.entries(required).map(([collection, actions]) =>
      ({ resource: { db, collection }, actions })),
  }
  const client = { db: () => ({ databaseName: db, command: async () => ({ authInfo }) }) }
  await assert.rejects(enforceDeploymentGrants(client, false, 'km_app_staging'), /Unexpected authenticated identity/)
})

test('staging admin requires an exact target and allows only the optional check switch', () => {
  const { options } = require('../scripts/stagingAdmin')
  assert.deepEqual(options(args, {}), { checkOnly: false })
  assert.deepEqual(options([...args, '--check'], {}), { checkOnly: true })
  for (const input of [[], ['kisanmitra'], ['kisanmitra_production'], [...args, '--create'], [...args, '--check', 'other']]) {
    assert.throws(() => options(input, {}))
  }
  for (const env of [{ NODE_ENV: 'production' }, { KM_ENV: 'staging' }]) assert.throws(() => options(args, env))
})

test('staging admin recognises only the exact runtime identity and the two expected grant sets', async () => {
  const { inspectGrants } = require('../scripts/stagingAdmin')
  const db = 'kisanmitra_staging'
  const grant = (collection, actions) => ({ resource: { db, collection }, actions })
  const authInfo = {
    authenticatedUsers: [{ user: 'km_app_staging', db: 'admin' }],
    authenticatedUserPrivileges: Object.entries(required).map(([key, actions]) =>
      grant(key, key === 'users' ? ['find', 'insert', 'listIndexes'] : actions)),
  }
  const client = { db: () => ({ databaseName: db, command: async () => ({ authInfo }) }) }
  assert.equal(await inspectGrants(client), false)
  authInfo.authenticatedUserPrivileges.push(grant('users', ['update']))
  assert.equal(await inspectGrants(client), true)
  authInfo.authenticatedUserPrivileges.push(grant('users', ['remove']))
  await assert.rejects(inspectGrants(client))
  authInfo.authenticatedUserPrivileges.pop()
  authInfo.authenticatedUsers[0].user = 'km_migrate_staging'
  await assert.rejects(inspectGrants(client))
  await assert.rejects(inspectGrants({ db: () => ({ databaseName: 'kisanmitra' }) }))
})
