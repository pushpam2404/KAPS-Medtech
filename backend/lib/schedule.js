// Database-backed view of when a doctor can be booked.
const db = require('../db');
const { addDays, offeredSlots } = require('./clinic');

/**
 * What each doctor offers from `from` for `count` days. Booked slots are those
 * of non-cancelled appointments. Unknown doctors are left out.
 * Returns [{ doctorId, days: [{ date, offered, free, dayOff }] }].
 */
async function getDoctorDays(doctorIds, from, count) {
    const to = addDays(from, count - 1);
    const [docs, off, booked] = await Promise.all([
        db.query(
            `SELECT id, to_char(availability_start, 'HH24:MI') AS start, to_char(availability_end, 'HH24:MI') AS "end", working_days
             FROM Doctors WHERE id = ANY($1::int[]) ORDER BY id`,
            [doctorIds]
        ),
        db.query(
            `SELECT doctor_id, start_date, end_date FROM DoctorDaysOff
             WHERE doctor_id = ANY($1::int[]) AND start_date <= $3 AND end_date >= $2`,
            [doctorIds, from, to]
        ),
        db.query(
            `SELECT doctor_id, appointment_date AS date, to_char(appointment_time, 'HH24:MI') AS t FROM Appointments
             WHERE doctor_id = ANY($1::int[]) AND appointment_date BETWEEN $2 AND $3 AND status <> 'Cancelled'`,
            [doctorIds, from, to]
        ),
    ]);
    const taken = new Set(booked.rows.map((r) => `${r.doctor_id} ${r.date} ${r.t}`));

    return docs.rows.map(({ id, start, end, working_days: workingDays }) => {
        const daysOff = off.rows.filter((o) => o.doctor_id === id);
        const days = Array.from({ length: count }, (_, n) => {
            const date = addDays(from, n);
            const offered = offeredSlots({ start, end, workingDays }, date, daysOff);
            return {
                date,
                offered,
                free: offered.filter((t) => !taken.has(`${id} ${date} ${t}`)),
                dayOff: daysOff.some((o) => o.start_date <= date && date <= o.end_date),
            };
        });
        return { doctorId: id, days };
    });
}

/** One doctor on one date, or null if the doctor does not exist. */
async function getDoctorDay(doctorId, date) {
    const [doctor] = await getDoctorDays([doctorId], date, 1);
    return doctor ? doctor.days[0] : null;
}

// Server and users may sit in different timezones; allow one day of slack
// rather than reject someone booking or blocking "today" late in the evening.
const notInThePast = (dateExpr = '$1::date') => `${dateExpr} >= CURRENT_DATE - 1`;

module.exports = { getDoctorDay, getDoctorDays, notInThePast };
