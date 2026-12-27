const express = require('express');
const db = require('../db');
const { authenticateToken } = require('../middleware/auth');
const { DEPARTMENTS, isHalfHour, isMedicineActive, matchSymptoms } = require('../lib/clinic');
const { getDoctorDay, getDoctorDays, notInThePast } = require('../lib/schedule');
const { loadOwnedAppointment } = require('../lib/appointments');
const { toId, toDate, optionalText, requiredText, likePattern } = require('../lib/validate');

const router = express.Router();

const PRESCRIPTIONS_JSON = `
    (SELECT json_agg(json_build_object('medicine', p.medicine_name, 'dosage', p.dosage,
                                       'frequency', p.frequency, 'duration', p.duration) ORDER BY p.id)
     FROM Prescriptions p WHERE p.record_id = mr.id)`;

// GET /api/appointments/symptoms?q=  (public: a static dictionary)
router.get('/symptoms', async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.slice(0, 200) : '';
    const { rows } = await db.query('SELECT id, name, department FROM Symptoms ORDER BY id');
    res.json(q ? matchSymptoms(q, rows).slice(0, 10) : rows);
});

// GET /api/appointments/doctors?department=  (public: the front page lists who works here)
router.get('/doctors', async (req, res) => {
    const { department } = req.query;
    if (department !== undefined && !DEPARTMENTS.includes(department)) {
        return res.status(400).json({ error: 'Unknown department' });
    }
    const { rows } = await db.query(
        `SELECT d.id, u.name, d.department, d.specialty, d.working_days,
                to_char(d.availability_start, 'HH24:MI') AS start_time, to_char(d.availability_end, 'HH24:MI') AS end_time
         FROM Doctors d JOIN Users u ON d.user_id = u.id
         ${department ? 'WHERE d.department = $1' : ''}
         ORDER BY u.name`,
        department ? [department] : []
    );
    res.json(rows);
});

// GET /api/appointments/slots?doctor_id=&date=
router.get('/slots', authenticateToken, async (req, res) => {
    const doctorId = toId(req.query.doctor_id);
    const date = toDate(req.query.date);
    if (!doctorId || !date) { return res.status(400).json({ error: 'A valid doctor_id and date (YYYY-MM-DD) are required' }); }

    const day = await getDoctorDay(doctorId, date);
    if (!day) { return res.status(404).json({ error: 'Unknown doctor' }); }
    res.json(day.free);
});

// GET /api/appointments/openings?department= | doctor_id= &from=
// Two weeks of free slots per doctor, so a page can show the next free time without asking day by day.
// Public, and only ever free times: a taken one is left out without saying whose it is.
router.get('/openings', async (req, res) => {
    const { department } = req.query;
    const doctorId = toId(req.query.doctor_id);
    const from = toDate(req.query.from);
    if (!from || (!doctorId && !DEPARTMENTS.includes(department))) {
        return res.status(400).json({ error: 'A valid from date (YYYY-MM-DD) and a department or doctor_id are required' });
    }

    let ids = [doctorId];
    if (!doctorId) {
        const { rows } = await db.query('SELECT id FROM Doctors WHERE department = $1', [department]);
        ids = rows.map((d) => d.id);
    }
    const doctors = await getDoctorDays(ids, from, 14);
    if (doctorId && !doctors.length) { return res.status(404).json({ error: 'Unknown doctor' }); }
    res.json(doctors.map((d) => ({ doctor_id: d.doctorId, days: d.days.map(({ date, free }) => ({ date, free })) })));
});

// Shared by booking and rescheduling. Returns an error string, or null when the slot is acceptable.
async function checkSlotInput(doctorId, date, time) {
    if (!date || !isHalfHour(time)) { return 'A valid date (YYYY-MM-DD) and a half-hour time (HH:MM) are required'; }
    const { rows } = await db.query(`SELECT ${notInThePast()} AS ok`, [date]);
    if (!rows[0].ok) { return 'Appointments cannot be in the past'; }
    const day = await getDoctorDay(doctorId, date);
    if (!day) { return 'Unknown doctor'; }
    if (!day.offered.includes(time)) {
        return day.dayOff ? 'The doctor is away on that day' : 'The doctor does not see patients at that time';
    }
    return null;
}

// POST /api/appointments/book
router.post('/book', authenticateToken, async (req, res) => {
    const doctorId = toId(req.body?.doctor_id);
    const date = toDate(req.body?.date);
    const time = req.body?.time;
    const symptom = optionalText(req.body?.symptom, 255);

    if (!doctorId) { return res.status(400).json({ error: 'A valid doctor_id is required' }); }
    if (symptom === null) { return res.status(400).json({ error: 'Reason must be 255 characters or fewer' }); }
    const problem = await checkSlotInput(doctorId, date, time);
    if (problem) { return res.status(400).json({ error: problem }); }

    try {
        await db.query(
            `INSERT INTO Appointments (patient_id, doctor_id, appointment_date, appointment_time, symptom_description)
             VALUES ($1, $2, $3, $4, $5)`,
            [req.user.id, doctorId, date, time, symptom]
        );
        res.status(201).json({ message: 'Appointment booked' });
    } catch (error) {
        // The partial unique index is the real guard against double booking.
        if (error.code === '23505') { return res.status(409).json({ error: 'This time slot has already been booked' }); }
        if (error.code === '23503') { return res.status(400).json({ error: 'Unknown doctor' }); }
        throw error;
    }
});

// GET /api/appointments/my-appointments
router.get('/my-appointments', authenticateToken, async (req, res) => {
    const { filter } = req.query;
    let where = `AND a.status = 'Booked'`;
    const params = [req.user.id];

    if (filter === 'date') {
        const start = toDate(req.query.start);
        const end = toDate(req.query.end);
        if (!start || !end) { return res.status(400).json({ error: 'start and end must be YYYY-MM-DD' }); }
        where = 'AND a.appointment_date BETWEEN $2 AND $3';
        params.push(start, end);
    } else if (filter === 'reason') {
        const q = requiredText(req.query.q, 100);
        if (!q) { return res.status(400).json({ error: 'Search text is required' }); }
        where = `AND a.symptom_description ILIKE $2`;
        params.push(likePattern(q));
    }

    const { rows } = await db.query(
        `SELECT a.id, a.doctor_id, a.appointment_date, to_char(a.appointment_time, 'HH24:MI') AS appointment_time,
                a.status, a.symptom_description,
                u.name AS doctor_name, d.department, u.phone AS doctor_phone
         FROM Appointments a
         JOIN Doctors d ON a.doctor_id = d.id
         JOIN Users u ON d.user_id = u.id
         WHERE a.patient_id = $1 ${where}
         ORDER BY a.appointment_date DESC, a.appointment_time DESC`,
        params
    );
    res.json(rows);
});

// GET /api/appointments/medical-records
router.get('/medical-records', authenticateToken, async (req, res) => {
    const { rows } = await db.query(
        `SELECT mr.id, mr.diagnosis, mr.advice, mr.follow_up_date, mr.attached_reports,
                a.appointment_date, u.name AS doctor_name, ${PRESCRIPTIONS_JSON} AS prescriptions
         FROM MedicalRecords mr
         JOIN Appointments a ON mr.appointment_id = a.id
         JOIN Doctors d ON a.doctor_id = d.id
         JOIN Users u ON d.user_id = u.id
         WHERE a.patient_id = $1
         ORDER BY a.appointment_date DESC, mr.id DESC`,
        [req.user.id]
    );
    res.json(rows);
});

// GET /api/appointments/my-medicine
router.get('/my-medicine', authenticateToken, async (req, res) => {
    const { rows } = await db.query(
        `SELECT p.id, p.medicine_name, p.dosage, p.frequency, p.duration, u.name AS doctor_name, a.appointment_date
         FROM Prescriptions p
         JOIN MedicalRecords mr ON p.record_id = mr.id
         JOIN Appointments a ON mr.appointment_id = a.id
         JOIN Doctors d ON a.doctor_id = d.id
         JOIN Users u ON d.user_id = u.id
         WHERE a.patient_id = $1
         ORDER BY a.appointment_date DESC, p.id`,
        [req.user.id]
    );
    const today = new Date().toISOString().slice(0, 10);
    res.json(rows.filter((m) => isMedicineActive(m.appointment_date, m.duration, today)));
});

// GET /api/appointments/reminders
router.get('/reminders', authenticateToken, async (req, res) => {
    const { rows } = await db.query(
        `SELECT mr.follow_up_date, mr.advice, u.name AS doctor_name
         FROM MedicalRecords mr
         JOIN Appointments a ON mr.appointment_id = a.id
         JOIN Doctors d ON a.doctor_id = d.id
         JOIN Users u ON d.user_id = u.id
         WHERE a.patient_id = $1 AND mr.follow_up_date >= CURRENT_DATE
         ORDER BY mr.follow_up_date ASC`,
        [req.user.id]
    );
    res.json(rows);
});

// GET /api/appointments/:id/record  (the patient or the treating doctor)
router.get('/:id/record', authenticateToken, async (req, res) => {
    const { appointment, error } = await loadOwnedAppointment(req.params.id, req.user, { allowDoctor: true });
    if (error) { return res.status(error.status).json({ error: error.message }); }

    const { rows } = await db.query(
        `SELECT mr.diagnosis, mr.advice, mr.follow_up_date, mr.attached_reports, ${PRESCRIPTIONS_JSON} AS prescriptions
         FROM MedicalRecords mr WHERE mr.appointment_id = $1`,
        [appointment.id]
    );
    if (!rows.length) { return res.status(404).json({ error: 'Record not found' }); }
    res.json(rows[0]);
});

// PUT /api/appointments/:id/reschedule
router.put('/:id/reschedule', authenticateToken, async (req, res) => {
    const { appointment, error } = await loadOwnedAppointment(req.params.id, req.user, {
        status: 'Booked',
        statusError: 'Only booked appointments can be rescheduled',
    });
    if (error) { return res.status(error.status).json({ error: error.message }); }

    const date = toDate(req.body?.date);
    const time = req.body?.time;
    const problem = await checkSlotInput(appointment.doctor_id, date, time);
    if (problem) { return res.status(400).json({ error: problem }); }

    try {
        await db.query('UPDATE Appointments SET appointment_date = $1, appointment_time = $2 WHERE id = $3', [date, time, appointment.id]);
        res.json({ message: 'Rescheduled' });
    } catch (error_) {
        if (error_.code === '23505') { return res.status(409).json({ error: 'This time slot has already been booked' }); }
        throw error_;
    }
});

// POST /api/appointments/:id/cancel  (the patient cancels their own booked appointment)
router.post('/:id/cancel', authenticateToken, async (req, res) => {
    const { appointment, error } = await loadOwnedAppointment(req.params.id, req.user, {
        status: 'Booked',
        statusError: 'Only booked appointments can be cancelled',
    });
    if (error) { return res.status(error.status).json({ error: error.message }); }

    await db.query(`UPDATE Appointments SET status = 'Cancelled' WHERE id = $1 AND status = 'Booked'`, [appointment.id]);
    res.json({ message: 'Appointment cancelled' });
});

module.exports = router;
