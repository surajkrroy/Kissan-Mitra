// Runtime baseline for pre-provisioned collections. Index creation and local
// development bootstrap are separate from the deployed service's privileges.
const required = {
  // CLI tools can load their environment after importing this module.
  get users() {
    return ['find', 'insert', 'listIndexes', ...(process.env.KM_PROFILE_EDITS === '1' || process.env.KM_FARMER_VERIFICATION === '1' ||
      (process.env.KM_ENV === 'staging' && process.env.KM_FARMER_VERIFICATION === 'review') ? ['update'] : [])]
  },
  products: ['find', 'insert', 'update', 'remove', 'listIndexes'],
  orders: ['find', 'insert', 'update', 'listIndexes'],
  testreceipts: ['find', 'insert', 'update', 'listIndexes'],
}

const migration = Object.fromEntries(Object.keys(required).map(name =>
  [name, ['find', 'listIndexes', 'createCollection', 'createIndex']]))

function assess(auth, database, baseline = required) {
  const missing = []
  const review = new Set()
  const grants = auth?.authenticatedUserPrivileges
  if (!Array.isArray(auth?.authenticatedUsers) || auth.authenticatedUsers.length !== 1 ||
      !Array.isArray(grants)) {
    return { known: false, missing, review: ['Cannot verify privileges for a single authenticated identity.'] }
  }
  const granted = Object.fromEntries(Object.keys(required).map(name => [name, new Set()]))
  for (const grant of grants) {
    const resource = grant?.resource
    if (!resource || !Array.isArray(grant.actions) || !grant.actions.every(a => typeof a === 'string')) {
      return { known: false, missing: [], review: ['Unrecognized privilege data.'] }
    }
    const actions = grant.actions
    if (!actions.length) continue
    if (actions.some(a => ['anyAction', 'dropDatabase', 'dropCollection', 'dropIndex', 'renameCollectionSameDB'].includes(a))) {
      review.add('Destructive schema privileges.')
    }
    if (actions.some(a => /User|Role|^anyAction$|^shutdown$|^setParameter$/.test(a))) {
      review.add('Account, role or server administration privileges.')
    }
    if (baseline === required && actions.some(a => ['createIndex', 'createCollection', 'collMod'].includes(a))) {
      review.add('Schema management privileges beyond deployed runtime needs.')
    }
    if (typeof resource.system_buckets === 'string') {
      review.add('Time-series bucket privileges outside application needs.')
      continue
    }
    if (resource.cluster === true) {
      review.add('Cluster-level privileges.')
      continue
    }
    const all = resource.anyResource === true
    const { db, collection } = resource
    if (!all && (typeof db !== 'string' || typeof collection !== 'string')) {
      return { known: false, missing: [], review: ['Unrecognized privilege scope.'] }
    }
    if (all || db !== database) review.add('Access outside the application database.')
    if (!all && db !== '' && db !== database) continue
    if (all || collection === '') review.add('Database-wide collection access.')
    else if (!Object.hasOwn(required, collection)) review.add('Access to additional collections.')
    for (const [name, expected] of Object.entries(baseline)) {
      if (!all && collection !== '' && collection !== name) continue
      for (const action of actions) {
        if (action === 'anyAction') expected.forEach(value => granted[name].add(value))
        else granted[name].add(action)
        if (!expected.includes(action)) review.add('Extra actions on application collections.')
        if ((action === 'remove' || action === 'anyAction') && name !== 'products') {
          review.add('Delete allowed on ' + name + '.')
        }
      }
    }
  }
  for (const [name, expected] of Object.entries(baseline)) {
    for (const action of expected) {
      if (!granted[name].has(action)) missing.push(name + '.' + action)
    }
  }
  return { known: true, missing, review: [...review] }
}

async function audit(client, expectedUser, baseline = required) {
  const result = await client.db('admin').command({ connectionStatus: 1, showPrivileges: true }, { timeoutMS: 10000 })
  if (expectedUser) {
    const users = result.authInfo?.authenticatedUsers
    if (!Array.isArray(users) || users.length !== 1 || users[0]?.user !== expectedUser || users[0]?.db !== 'admin') {
      return { known: false, missing: [], review: ['Unexpected authenticated identity.'] }
    }
  }
  return assess(result.authInfo, client.db().databaseName, baseline)
}

async function enforceDeploymentGrants(client, prepare = false, expectedUser) {
  const result = await audit(client, expectedUser, prepare ? migration : required)
  if (!result.known || result.review.length || result.missing.length) {
    const { TargetError } = require('./databaseTarget')
    const role = prepare ? 'migration' : 'runtime'
    const reasons = [...result.missing, ...result.review].join(', ')
    throw new TargetError('Deployment ' + role + ' grants rejected. ' + reasons)
  }
}

module.exports = { assess, audit, enforceDeploymentGrants, required, migration }
