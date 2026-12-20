const { TargetError } = require('./databaseTarget')
// Only print known diagnostic labels. Driver messages can contain connection details.
function diagnosis(err) {
  if (err instanceof TargetError) return err.message
  const errors = [err, ...Array.from(err.reason?.servers?.values?.() || [], s => s.error)]
  const codes = errors.flatMap(e => [e?.code, e?.cause?.code, e?.cause?.cause?.code]).filter(Boolean)
  const has = (...values) => values.some(code => codes.includes(code))
  if (err.code === 'NO_URI') return 'CONFIG: MONGO_URI missing in backend/.env'
  if (err.name === 'MongoParseError') return 'CONFIG: invalid MongoDB connection string'
  if (has(11000)) return 'CONFLICT: account already exists. Run the read-only check.'
  if (has(13)) return 'PERMISSION: database user lacks access for this operation.'
  if (has(18) || errors.some(e => /authentication failed|bad auth/i.test(e?.message))) {
    return 'AUTH: verify Atlas database credentials.'
  }
  if (has('ENOTFOUND', 'EAI_AGAIN', 'ENODATA', 'ESERVFAIL')) return 'DNS: cluster name lookup failed.'
  if (has('ERR_SSL_TLSV1_ALERT_INTERNAL_ERROR')) {
    return 'TLS: ERR_SSL_TLSV1_ALERT_INTERNAL_ERROR. Compare current public IP with Atlas IP Access List.'
  }
  if (codes.some(c => /^(ERR_TLS|ERR_SSL|CERT_|UNABLE_TO_)/.test(c))) {
    return 'TLS: secure connection failed. Check system clock and network.'
  }
  if (has('ETIMEDOUT', 'ECONNRESET', 'ECONNREFUSED', 'ENETUNREACH') ||
      err.name === 'MongooseServerSelectionError' || err.name === 'MongoServerSelectionError') {
    return 'NETWORK: cluster unreachable. Check Atlas status, IP access and network.'
  }
  if (has(20)) return 'TRANSACTION: check replica set support.'
  return 'UNKNOWN: operation failed. No credentials printed.'
}

module.exports = diagnosis
