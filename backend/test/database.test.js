const { test } = require('node:test')
const assert = require('node:assert/strict')
const { databaseTarget } = require('../src/config/databaseTarget')
const diagnosis = require('../src/config/databaseError')

const uri = name => 'mongodb+srv://demo:fakepassword@cluster.example.test/' + name
test('legacy development and local remain available, deployment targets stay separate', () => {
  assert.equal(databaseTarget({ MONGO_URI: uri('kisanmitra') }, true).stage, 'development')
  const local = { MONGO_URI: 'mongodb://127.0.0.1:27018/kisanmitra_local?replicaSet=kmLocal' }
  assert.equal(databaseTarget(local).deployed, false)
  assert.throws(() => databaseTarget(local, true))
  for (const stage of ['staging', 'production']) {
    const MONGO_URI = uri('kisanmitra_' + stage)
    const env = { MONGO_URI, KM_ENV: stage, NODE_ENV: 'production' }
    assert.equal(databaseTarget(env).stage, stage)
    assert.throws(() => databaseTarget(env, true))
    assert.throws(() => databaseTarget({ MONGO_URI }))
    assert.throws(() => databaseTarget({ ...env, MONGO_URI: uri('kisanmitra') }))
    assert.throws(() => databaseTarget({ ...env, NODE_ENV: 'development' }))
    for (const option of ['tls=false', 'tlsInsecure=true', 'tlsAllowInvalidHostnames=true']) {
      assert.throws(() => databaseTarget({ ...env, MONGO_URI: MONGO_URI + '?' + option }))
    }
  }
  assert.throws(() => databaseTarget({ NODE_ENV: 'production', KM_ENV: 'staging', MONGO_URI: uri('kisanmitra_production') }))
  assert.throws(() => databaseTarget({ MONGO_URI: uri('') }))
})
test('diagnostics do not leak driver inputs', () => {
  assert.doesNotMatch(diagnosis(Error(uri('demo'))), /fakepassword|cluster.example/)
  assert.throws(() => databaseTarget({ MONGO_URI: 'invalid:fakepassword' }), /Invalid MongoDB connection string/)
})
