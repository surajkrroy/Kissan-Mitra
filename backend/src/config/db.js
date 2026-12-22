const mongoose = require('mongoose')
const { databaseTarget, TargetError } = require('./databaseTarget')
const { checkConnection, missingIndexes } = require('./databaseChecks')
const diagnosis = require('./databaseError')

async function connectDB() {
  const { deployed, client, stage } = databaseTarget()
  const modes = stage === 'staging' ? ['0', 'review', '1'] : ['0', '1']
  if (!modes.includes(process.env.KM_FARMER_VERIFICATION || '0')) {
    throw new TargetError('Invalid KM_FARMER_VERIFICATION for this environment.')
  }
  const provisioned = deployed || client.options.credentials?.username === "km_app_dev"
  try {
    await mongoose.connect(process.env.MONGO_URI, {
      serverSelectionTimeoutMS: 10000,
      ...(provisioned && { autoIndex: false, autoCreate: false }),
    })
    if (deployed) {
      await require('./databasePermissions').enforceDeploymentGrants(mongoose.connection.getClient())
      if (stage === 'staging' && ['review', '1'].includes(process.env.KM_FARMER_VERIFICATION) &&
          !await mongoose.connection.db.collection('users').findOne({ role: 'admin', isActive: true }, { projection: { _id: 1 } })) {
        throw new TargetError('Staging farmer review needs an active admin. Run npm run admin:staging.')
      }
    }
    if (provisioned) {
      await checkConnection(mongoose.connection.getClient())
      if ((await missingIndexes(mongoose.connection.db)).length) {
        throw new TargetError('Database schema incomplete. Run npm run db:check.')
      }
    } else {
      const hello = await mongoose.connection.db.admin().command({ hello: 1 })
      if (!hello.setName && hello.msg !== 'isdbgrid') throw Object.assign(Error(), { code: 20 })
    }
    console.log('MongoDB connected:', mongoose.connection.name)
    mongoose.connection.on('error', error => console.error('MongoDB connection error:', diagnosis(error)))
  } catch (error) {
    await mongoose.disconnect()
    throw Error(diagnosis(error))
  }
}
module.exports = connectDB
