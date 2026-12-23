MOTOR CONGELADO. No reescribir, no migrar a TS, no refactorizar, no auditar.
runSession({ videoId, proxyUrl, doLike, doSub, minWatchS, quality }) -> { ok, watchMs } | { ok:false, err }
egress(proxyUrl) -> { ip, country }
rotate(proxyUrl, country='US') -> nuevo ip
reserve(db, videoId) -> { proxy, ip } | null
release(db, proxy, ok)
weights / quotas / DIURNAL / ratePerHour
monetizePlan / planFor / RPM_PRESET / YPP
schema.sql -> esquema Postgres para la app
