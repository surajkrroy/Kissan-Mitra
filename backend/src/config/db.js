const mongoose = require('mongoose')
const { databaseTarget, TargetError } = require('./databaseTarget')
const { checkConnection, missingIndexes } = require('./databaseChecks')
const diagnosis = require('./databaseError')

async function connectDB() {
  const { deployed, client } = databaseTarget()
  const provisioned = deployed || client.options.credentials?.username === "km_app_dev"
  try {
    await mongoose.connect(process.env.MONGO_URI, {
      serverSelectionTimeoutMS: 10000,
      ...(provisioned && { autoIndex: false, autoCreate: false }),
    })
    if (deployed) {
      await require('./databasePermissions').enforceDeploymentGrants(mongoose.connection.getClient())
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
