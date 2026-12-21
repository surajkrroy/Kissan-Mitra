// Offline output only. No .env, credentials or database connections.
const { names } = require('../src/config/databaseTarget')
const { required, migration } = require('../src/config/databasePermissions')

function plan(stage) {
  if (!Object.hasOwn(names, stage)) throw Error('Choose staging or production.')
  return {
    stage,
    database: names[stage],
    roles: Object.entries({ runtime: required, migration }).map(([purpose, grants]) => ({
      name: 'km_' + stage + '_' + purpose,
      permissions: Object.entries(grants).map(([collection, actions]) => ({ collection, actions })),
    })),
  }
}

if (require.main === module) {
  const args = process.argv.slice(2)
  if (args.length !== 1 || !Object.hasOwn(names, args[0])) {
    console.error('Usage: npm run db:plan -- staging|production')
    process.exitCode = 1
  } else {
    const { stage, database, roles } = plan(args[0])
    console.log('OFFLINE | No database changes or connection checks')
    console.log('NODE_ENV=production | KM_ENV=' + stage + ' | Database=' + database)
    for (const role of roles) {
      console.log('Suggested custom role:', role.name)
      for (const { collection, actions } of role.permissions) {
        console.log(database + '.' + collection, '|', actions.join(', '))
      }
    }
    console.log('Use separate accounts restricted to the selected cluster. No built-in roles.')
  }
}
module.exports = { plan }
