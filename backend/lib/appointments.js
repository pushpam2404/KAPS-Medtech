const db = require('../db');
const { toId } = require('./validate');

/**
 * Load an appointment by id and verify ownership (patient, or treating doctor
 * when `allowDoctor` is true) and optionally expected `status`.
 * Returns `{ appointment }` or `{ error: { status, message } }`.
 */
async function loadOwnedAppointment(rawId, user, { status, allowDoctor = false, statusError } = {}) {
    const id = toId(rawId);
    if (!id) { return { error: { status: 404, message: 'Appointment not found' } }; }

    const { rows } = await db.query(
        `SELECT a.id, a.patient_id, a.doctor_id, a.status, d.user_id AS doctor_user_id
         FROM Appointments a JOIN Doctors d ON a.doctor_id = d.id
         WHERE a.id = $1`,
        [id]
    );
    if (!rows.length) { return { error: { status: 404, message: 'Appointment not found' } }; }

    const appointment = rows[0];
    const isOwner = appointment.patient_id === user.id || (allowDoctor && appointment.doctor_user_id === user.id);
    if (!isOwner) { return { error: { status: 403, message: 'Access denied' } }; }

    if (status && appointment.status !== status) {
        return { error: { status: 400, message: statusError || `Appointment must be ${status.toLowerCase()}` } };
    }

    return { appointment };
}

module.exports = { loadOwnedAppointment };
