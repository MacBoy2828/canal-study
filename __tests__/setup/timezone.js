/**
 * Runs once before Jest starts its workers, so every test sees the same
 * local time zone (Amsterdam, as on the phone this app is used on),
 * whatever the machine's own zone is. CI runs in UTC.
 */
module.exports = async () => {
  process.env.TZ = 'Europe/Amsterdam';
};
