const { test } = require('node:test')
const assert = require('node:assert/strict')
const { plan } = require('../scripts/databasePlan')
const { enforceDeploymentGrants } = require('../src/config/databasePermissions')
const { databaseTarget } = require('../src/config/databaseTarget')

function fixture(stage, migrate, database) {
  const profile = plan(stage)
  const privileges = profile.roles[Number(migrate)].permissions.map(({ collection, actions }) => ({
    resource: { db: profile.database, collection }, actions: [...actions],
  }))
  const authInfo = { authenticatedUsers: [{ user: 'fixture' }], authenticatedUserPrivileges: privileges }
  return { privileges, db: () => ({ databaseName: database || profile.database, command: async () => ({ authInfo }) }) }
}

for (const stage of ['staging', 'production']) {
  test(stage + ' separates runtime and schema rights, blocks unknown or excessive permissions', async () => {
    for (const migration of [false, true]) {
      const client = fixture(stage, migration)
      await enforceDeploymentGrants(client, migration)
      await assert.rejects(enforceDeploymentGrants(client, !migration), /rejected/)
      await assert.rejects(enforceDeploymentGrants(fixture(stage, migration, 'kisanmitra'), migration), /rejected/)
      client.privileges[0].actions.push('dropCollection')
      await assert.rejects(enforceDeploymentGrants(client, migration), /rejected/)
      client.privileges.length = 0
      await assert.rejects(enforceDeploymentGrants(client, migration), /rejected/)
    }
  })
}
test('offline plan and TLS reject unsafe deployment settings', () => {
  for (const stage of ['development', 'constructor', 'bad']) assert.throws(() => plan(stage))
  assert.throws(() => databaseTarget({
    NODE_ENV: 'production', KM_ENV: 'staging', NODE_TLS_REJECT_UNAUTHORIZED: '0',
    MONGO_URI: 'mongodb+srv://fixture:fixture@cluster.example.test/kisanmitra_staging',
  }), /verified TLS/)
})
