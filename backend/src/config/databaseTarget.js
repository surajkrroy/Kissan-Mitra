const { mongo } = require('mongoose')

const names = { staging: 'kisanmitra_staging', production: 'kisanmitra_production' }

class TargetError extends Error {}

function databaseTarget(env = process.env, developmentOnly = false) {
  const stage = env.KM_ENV || (env.NODE_ENV === 'production' ? 'production' : 'development')
  if (!['development', 'staging', 'production'].includes(stage)) throw new TargetError('Invalid KM_ENV.')
  const deployed = stage !== 'development'
  if (developmentOnly && deployed) throw new TargetError('The network launcher accepts development settings only.')
  if (deployed !== (env.NODE_ENV === 'production')) {
    throw new TargetError('Use NODE_ENV=production for staging and production only.')
  }
  const uri = env.MONGO_URI
  if (!uri) throw new TargetError('Configure MONGO_URI in the backend environment.')
  let client
  try {
    client = new mongo.MongoClient(uri, { serverSelectionTimeoutMS: 10000 })
  } catch {
    throw new TargetError('Invalid MongoDB connection string.')
  }
  const options = client.options
  const database = options.dbName
  if (!database || ['test', 'admin', 'config', 'local'].includes(database)) {
    throw new TargetError('Specify an application database in MONGO_URI.')
  }
  if (deployed && names[stage] !== database) throw new TargetError('Expected database ' + names[stage] + '.')
  if (!deployed && Object.values(names).includes(database.toLowerCase())) {
    throw new TargetError('Reserved deployment database blocked in development.')
  }
  if (developmentOnly && database === 'kisanmitra_local') throw new TargetError('Local database blocked on network site.')
  if (deployed) {
    const params = new URLSearchParams(uri.split('?')[1])
    const unsafe = [...params].some(([name, value]) =>
      /^(tlsInsecure|tlsAllowInvalidCertificates|tlsAllowInvalidHostnames)$/i.test(name) && value.toLowerCase() !== 'false')
    if (!options.tls || unsafe || options.rejectUnauthorized === false || options.checkServerIdentity ||
        env.NODE_TLS_REJECT_UNAUTHORIZED === '0' || process.env.NODE_TLS_REJECT_UNAUTHORIZED === '0') {
      throw new TargetError('Staging and production require verified TLS.')
    }
    if (!options.credentials?.username) throw new TargetError('Deployment database credentials required.')
  }
  return { stage, database, deployed, client }
}

module.exports = { databaseTarget, TargetError, names }
