// Store and compare only approximate areas. No geocoding or raw GPS history.
function area(value) {
  if (!value || !Number.isFinite(value.lat) || !Number.isFinite(value.lng) ||
      Math.abs(value.lat) > 90 || Math.abs(value.lng) > 180) return null
  return { lat: Number(value.lat.toFixed(2)), lng: Number(value.lng.toFixed(2)) }
}

// Haversine distance on a sphere in km. Apply the radius before sorting and paging.
function nearbyPipeline(filter, center, radius, sort, page, limit) {
  const radians = Math.PI / 180
  const square = x => ({ $pow: [x, 2] })
  const halfSin = (field, origin) => square({ $sin: { $multiply: [
    { $subtract: [field, origin] }, radians / 2,
  ] } })
  const a = { $add: [
    halfSin('$farmArea.lat', center.lat),
    { $multiply: [
      Math.cos(center.lat * radians),
      { $cos: { $multiply: ['$farmArea.lat', radians] } },
      halfSin('$farmArea.lng', center.lng),
    ] },
  ] }
  const latitudeSpan = radius / 110
  return [
    { $match: { ...filter,
      'farmArea.lat': { $gte: center.lat - latitudeSpan, $lte: center.lat + latitudeSpan },
      'farmArea.lng': { $gte: -180, $lte: 180 },
    } },
    { $set: { distanceKm: { $multiply: [12742, { $asin: { $sqrt: { $min: [1, { $max: [0, a] }] } } }] } } },
    { $match: { distanceKm: { $lte: radius }, $or: [{ pickupKg: { $gte: 5 } }, { $expr: { $lte: ["$distanceKm", { $ifNull: ["$delivery.rangeKm", radius] }] } }] } },
    { $sort: { ...sort, createdAt: -1, _id: -1 } },
    { $facet: {
      items: [
        { $skip: (page - 1) * limit }, { $limit: limit },
        { $unset: 'farmArea' },
        { $set: { distanceKm: { $round: ['$distanceKm', 0] } } },
      ],
      counts: [{ $count: 'total' }],
    } },
  ]
}

module.exports = { area, nearbyPipeline }
