const mongoose = require('mongoose')
const { databaseTarget, TargetError } = require('./databaseTarget')
const { checkConnection, missingIndexes } = require('./databaseChecks')
const diagnosis = require('./databaseError')

async function connectDB() {
  const { deployed } = databaseTarget()
  try {
    await mongoose.connect(process.env.MONGO_URI, {
      serverSelectionTimeoutMS: 10000,
      ...(deployed && { autoIndex: false, autoCreate: false }),
    })
    if (deployed) {
      await checkConnection(mongoose.connection.getClient())
      if ((await missingIndexes(mongoose.connection.db)).length) {
        throw new TargetError('Deployment schema incomplete. Run npm run db:check.')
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
