// Student and staff dashboard.

document.addEventListener('DOMContentLoaded', () => {
    if (!App.checkAuth(['student', 'staff'])) { return; }

    document.getElementById('welcome-msg').textContent = App.state.user.name || '';
    document.getElementById('role-badge').textContent = App.state.role;

    const $ = (id) => document.getElementById(id);
    const { esc, icon, formatDate } = App;

    const SPECIALTY_NOTE = {
        'General Medicine': 'General practitioner',
        Cardiology: 'Heart specialist',
        Pulmonology: 'Lung and breathing specialist',
        Gastroenterology: 'Digestive system specialist',
        Neurology: 'Brain and nerve specialist',
        Orthopedics: 'Bone and joint specialist',
        Dermatology: 'Skin specialist',
        Psychiatry: 'Mental health specialist',
        ENT: 'Ear, nose and throat specialist',
        Ophthalmology: 'Eye specialist',
        Endocrinology: 'Hormone and diabetes specialist',
        Nephrology: 'Kidney specialist',
        Dentistry: 'Dentist',
    };

    const shortDate = (iso) => new Date(`${String(iso).slice(0, 10)}T00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
    const nextVisit = App.nextVisit($('next-visit'), async (id) => {
        $('filter-form').reset();
        showView('view-visits', false);
        after.refresh();
        await loadAppointments();
        $('appointments-list').querySelector(`.reschedule-btn[data-apt-id="${id}"]`)?.focus();
    });
    void nextVisit.refresh();

    const skeleton = '<li class="skeleton" aria-hidden="true"></li><li class="skeleton" aria-hidden="true"></li>';
    const empty = (iconName, title, text) => `
        <div class="empty">
            ${icon(iconName)}
            <h3>${esc(title)}</h3>
            <p>${esc(text)}</p>
        </div>`;

    const after = App.patientHistory({ empty, skeleton });

    // ---------- Navigation ----------

    function showView(id, load = true) {
        $('next-visit').hidden = id !== 'view-book';
        document.querySelectorAll('.tab').forEach((n) => {
            if (n.dataset.view === id) { n.setAttribute('aria-current', 'page'); }
            else { n.removeAttribute('aria-current'); }
        });
        document.querySelectorAll('.view').forEach((v) => { v.hidden = v.id !== id; });
        if (load && id === 'view-visits') {
            void loadAppointments();
            after.refresh();
        }
    }
    document.querySelectorAll('.tab').forEach((item) => {
        item.addEventListener('click', () => showView(item.dataset.view));
    });

    // ---------- Booking ----------

    let booking = { dept: '', reason: '', doctor: null, doctorName: '', date: null, time: null };
    const sync = () => nextVisit.draft({
        dept: booking.dept,
        doctor: booking.doctorName,
        date: booking.date,
        time: booking.time,
        reason: $('symptom-input').value.trim(),
    });
    let doctorsById = new Map();
    const hoursText = (d) => `${App.formatDays(d.working_days)}, ${d.start_time} to ${d.end_time}`;
    let suggestedDept = null;
    let suggestedFor = '';
    let debounce;
    let suggestSeq = 0;

    function goToStep(step) {
        // Going back drops the later choices, so the block never shows a stale one.
        if (step < 3) {
            Object.assign(booking, { doctor: null, doctorName: '', date: null, time: null });
            $('slot-note').textContent = '';
        }
        if (step === 1) { booking.dept = ''; }
        [1, 2, 3].forEach((n) => { $(`book-step-${n}`).hidden = n !== step; });
        document.querySelectorAll('.steps li').forEach((li) => {
            const n = Number(li.dataset.step);
            if (n === step) { li.setAttribute('aria-current', 'step'); }
            else { li.removeAttribute('aria-current'); }
            li.classList.toggle('done', n < step);
        });
        sync();
    }

    // Fill the suggestion list from the symptom dictionary.
    void App.load('/appointments/symptoms').then((rows) => {
        if (rows) { $('symptoms-datalist').innerHTML = rows.map((r) => `<option value="${esc(r.name)}">`).join(''); }
    });

    function markSuggested(dept) {
        document.querySelectorAll('.dept').forEach((btn) => {
            const on = btn.dataset.dept === dept;
            btn.dataset.suggested = String(on);
            btn.querySelector('.dept-flag').hidden = !on;
        });
    }

    $('symptom-input').addEventListener('input', (e) => {
        sync();
        clearTimeout(debounce);
        const text = e.target.value.trim();
        const box = $('symptom-suggestion');
        if (text.length < 3) {
            box.hidden = true;
            suggestedDept = null;
            markSuggested(null);
            return;
        }
        debounce = setTimeout(async () => {
            const seq = ++suggestSeq;
            const matches = await App.load(`/appointments/symptoms?q=${encodeURIComponent(text)}`);
            if (seq !== suggestSeq || !matches) { return; } // a newer keystroke won
            if (matches.length) {
                suggestedDept = matches[0].department;
                suggestedFor = text;
                box.innerHTML = `<p>This sounds like <strong>${esc(suggestedDept)}</strong>. It is a keyword match on "${esc(matches[0].name)}", so pick another below if it does not fit.</p>
                    <button type="button" class="btn btn-primary">See ${esc(suggestedDept)} doctors</button>`;
                box.hidden = false;
            } else {
                suggestedDept = null;
                box.hidden = true;
            }
            markSuggested(suggestedDept);
        }, 300);
    });

    const openSuggested = () => {
        // The box lags the typing, so act only on a suggestion made for the text on screen.
        if (suggestedDept && suggestedFor === $('symptom-input').value.trim()) { document.querySelector(`.dept[data-dept="${suggestedDept}"]`).click(); }
    };
    $('symptom-suggestion').addEventListener('click', (e) => { if (e.target.closest('button')) { openSuggested(); } });
    $('symptom-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') { openSuggested(); } });

    $('back-to-step-1').addEventListener('click', () => goToStep(1));
    $('back-to-step-2').addEventListener('click', () => goToStep(2));

    document.querySelectorAll('.dept').forEach((card) => {
        card.addEventListener('click', async () => {
            const dept = card.dataset.dept;
            const reason = $('symptom-input').value.trim();
            if (!reason) {
                App.showToast('Describe the reason for the visit first.', 'error');
                $('symptom-input').focus();
                return;
            }
            if (suggestedDept && suggestedDept !== dept) {
                const go = await App.confirm(
                    `Your description points to ${suggestedDept}, but you chose ${dept}. Continue with ${dept}?`,
                    { confirmLabel: `Continue with ${dept}` }
                );
                if (!go) { return; }
            }

            booking = { dept, reason, doctor: null, doctorName: '', date: null, time: null };
            $('selected-dept').textContent = dept;

            const doctors = await App.load(`/appointments/doctors?department=${encodeURIComponent(dept)}`);
            if (!doctors) { return; }
            const list = $('doctors-list');
            doctorsById = new Map(doctors.map((d) => [d.id, d]));
            list.innerHTML = doctors.length
                ? doctors.map((d) => `
                    <li><button type="button" class="pick" data-doctor-id="${d.id}" data-name="${esc(d.name)}">
                        <span><span class="pick-name">${esc(d.name)}</span><span class="pick-sub">${esc(SPECIALTY_NOTE[d.department] || d.specialty || d.department)}</span><span class="pick-sub">Sees patients ${esc(hoursText(d))}</span></span>
                    </button></li>`).join('')
                : '<li class="hint">No doctors are listed in this department yet.</li>';
            goToStep(2);
            const first = list.querySelector('button');
            if (first) { first.focus(); }
        });
    });

    $('doctors-list').addEventListener('click', (e) => {
        const btn = e.target.closest('.pick');
        if (!btn) { return; }
        booking.doctor = Number(btn.dataset.doctorId);
        booking.doctorName = btn.dataset.name;
        booking.date = null;
        booking.time = null;
        $('selected-doctor').textContent = booking.doctorName;
        const date = $('book-date');
        date.min = App.todayISO();
        date.value = '';
        $('slots-container').replaceChildren();
        $('confirm-book-btn').hidden = true;
        goToStep(3);
        date.focus();
        void showFirstFreeDay(doctorsById.get(booking.doctor));
    });

    const weekdayOf = (iso) => new Date(`${iso}T00:00:00Z`).getUTCDay() || 7;

    // The server lists today's times that have already gone by.
    async function freeSlots(doctorId, date) {
        const slots = await App.load(`/appointments/slots?doctor_id=${doctorId}&date=${date}`);
        if (!slots || date !== App.todayISO()) { return slots; }
        const now = new Date().toTimeString().slice(0, 5);
        return slots.filter((t) => t > now);
    }

    function chooseTime(time) {
        booking.time = time;
        $('slots-container').querySelectorAll('.slot-block').forEach((s) => s.setAttribute('aria-pressed', String(s.dataset.time === time)));
        $('confirm-book-btn').textContent = `Book ${time} with ${booking.doctorName}`;
        $('confirm-book-btn').hidden = !time;
        sync();
    }

    // A time brought from the front page is chosen if the day has it, and dropped out loud if not.
    function showSlots(slots) {
        const pick = sessionStorage.getItem('slot');
        $('slots-container').innerHTML = slots.length
            ? App.slotButtons(slots, pick)
            : `<p class="hint">${esc(emptyDayMessage(doctorsById.get(booking.doctor), booking.date))}</p>`;
        const missed = pick && slots.length && !slots.includes(pick);
        $('slot-note').textContent = missed ? `${pick} is not free that day. Pick another time.` : '';
        if (missed) { sessionStorage.removeItem('slot'); }
        chooseTime(slots.includes(pick) ? pick : null);
    }

    // With a picked time, open the first day that has it, else the first day with any time at all.
    async function showFirstFreeDay(doc) {
        const pick = sessionStorage.getItem('slot');
        const wanted = pick && pick >= doc.start_time && pick < doc.end_time ? pick : null;
        let fallback = null;
        const open = ({ iso, slots }) => {
            $('book-date').value = iso;
            booking.date = iso;
            showSlots(slots);
        };
        const day = new Date();
        for (let ahead = 0; ahead < 14; ahead += 1, day.setDate(day.getDate() + 1)) {
            const iso = day.toLocaleDateString('en-CA');
            if (!doc.working_days.includes(weekdayOf(iso))) { continue; }
            const slots = await freeSlots(doc.id, iso);
            // Stop if the lookup failed, or the patient moved on or typed a date meanwhile.
            if (!slots || booking.doctor !== doc.id || $('book-date').value) { return; }
            if (!slots.length) { continue; }
            if (!wanted || slots.includes(wanted)) { return open({ iso, slots }); }
            fallback ||= { iso, slots };
        }
        if (fallback) { return open(fallback); }
        $('slots-container').innerHTML = '<p class="hint">No free times in the next two weeks. Pick a later date above.</p>';
    }

    // Say why a day has no times: the doctor does not work that weekday, or it is simply full or blocked.
    function emptyDayMessage(doc, date) {
        if (!doc) { return 'No free times on this date. Try another day.'; }
        return doc.working_days.includes(weekdayOf(date))
            ? 'No free times on this date. The day may be full or the doctor may be away. Try another day.'
            : `${doc.name} does not see patients on this weekday. Sees patients ${hoursText(doc)}.`;
    }

    $('book-date').addEventListener('change', async (e) => {
        booking.date = e.target.value;
        $('slot-note').textContent = '';
        chooseTime(null);
        const box = $('slots-container');
        if (!booking.date) { return box.replaceChildren(); }

        const slots = await freeSlots(booking.doctor, booking.date);
        if (slots) { showSlots(slots); }
    });

    $('slots-container').addEventListener('click', (e) => {
        const slot = e.target.closest('.slot-block');
        if (!slot) { return; }
        // Choosing another time replaces the one brought from the front page.
        if (slot.dataset.time !== sessionStorage.getItem('slot')) { sessionStorage.removeItem('slot'); }
        $('slot-note').textContent = '';
        chooseTime(slot.dataset.time);
    });

    $('confirm-book-btn').addEventListener('click', async () => {
        const btn = $('confirm-book-btn');
        btn.disabled = true;
        btn.textContent = 'Booking...';
        try {
            await App.api('/appointments/book', 'POST', {
                doctor_id: booking.doctor, date: booking.date, time: booking.time, symptom: booking.reason,
            });
            App.showToast(`Booked with ${booking.doctorName} on ${formatDate(booking.date)} at ${booking.time}.`, 'success');
            $('symptom-input').value = '';
            $('symptom-suggestion').hidden = true;
            suggestedDept = null;
            markSuggested(null);
            sessionStorage.removeItem('slot');
            await nextVisit.refresh({ date: booking.date, time: booking.time });
            goToStep(1);
            window.scrollTo({ top: 0 });
            $('next-visit').focus({ preventScroll: true });
        } catch (error) {
            App.showToast(error.error || 'Booking failed', 'error');
            if (error.status === 409) { $('book-date').dispatchEvent(new Event('change')); }
        } finally {
            btn.disabled = false;
            btn.textContent = `Book ${booking.time} with ${booking.doctorName}`;
        }
    });

    // ---------- Appointments ----------

    const appointmentRow = (a) => `
            <li class="row">
                <div class="slot-block ${a.status === 'Booked' ? 'is-chosen' : 'is-past'}">
                    <b>${esc(a.appointment_time)}</b>
                    <small>${esc(shortDate(a.appointment_date))}</small>
                </div>
                <div class="row-main">
                    <p class="row-title">${esc(a.doctor_name)} <small>${esc(a.department)}</small></p>
                    <p class="row-meta">Reason: ${esc(a.symptom_description || 'Not given')}</p>
                </div>
                <div class="row-side">
                    <span class="chip chip-${esc(a.status.toLowerCase())}">${esc(a.status)}</span>
                    ${a.status === 'Completed' ? `<button type="button" class="btn btn-primary btn-sm view-record-btn" data-apt-id="${a.id}">View record</button>` : ''}
                    ${a.status === 'Booked' ? `
                        <button type="button" class="btn btn-quiet btn-sm reschedule-btn" data-apt-id="${a.id}" data-doctor-id="${a.doctor_id}" data-doctor="${esc(a.doctor_name)}" data-when="${esc(`${formatDate(a.appointment_date)}, ${a.appointment_time}`)}">Reschedule</button>
                        <button type="button" class="btn btn-danger btn-sm cancel-apt-btn" data-apt-id="${a.id}" data-doctor="${esc(a.doctor_name)}" data-when="${esc(`${formatDate(a.appointment_date)}, ${a.appointment_time}`)}">Cancel</button>` : ''}
                </div>
            </li>`;

    async function loadAppointments() {
        const list = $('appointments-list');
        list.innerHTML = skeleton;

        const start = $('filter-start').value;
        const end = $('filter-end').value;
        const reason = $('filter-reason').value.trim();
        const params = new URLSearchParams();
        let scope = '';
        if (start && end) {
            params.set('filter', 'date'); params.set('start', start); params.set('end', end);
            scope = `Showing every appointment from ${formatDate(start)} to ${formatDate(end)}.`;
        } else if (reason) {
            params.set('filter', 'reason'); params.set('q', reason);
            scope = `Showing every appointment whose reason contains "${reason}".`;
        } else if (start || end) {
            scope = 'Set both dates to search by date.';
        }
        $('appointments-scope').textContent = scope;
        const searching = params.has('filter');
        $('h-coming').textContent = searching ? 'Search results' : 'Coming up';

        const data = await App.load(`/appointments/my-appointments?${params}`);
        if (!data) { list.innerHTML = '<li class="hint">Your visits did not load. Reload the page to try again.</li>'; return; }
        if (!data.length) {
            list.innerHTML = searching
                ? `<li>${empty('calendar', 'Nothing matches', 'Change the dates or the reason, or clear the search.')}</li>`
                : `<li>${empty('calendar', 'Nothing booked', 'Use Book a visit above to take a free half hour.')}</li>`;
            return;
        }

        if (searching) { list.innerHTML = data.map(appointmentRow).join(''); return; }
        const upcoming = data.filter((a) => !App.visitEnded(a)).sort((x, y) => App.visitStart(x) - App.visitStart(y));
        const passed = data.filter((a) => App.visitEnded(a));
        list.innerHTML = upcoming.map(appointmentRow).join('')
            + (passed.length ? `<li><h3 class="h-sub">Time passed, never marked done</h3></li>${passed.map(appointmentRow).join('')}` : '');
    }

    $('appointments-list').addEventListener('click', async (e) => {
        const view = e.target.closest('.view-record-btn');
        const move = e.target.closest('.reschedule-btn');
        const cancel = e.target.closest('.cancel-apt-btn');
        if (view) { void after.viewRecord(Number(view.dataset.aptId), view); }
        if (move) { openReschedule(move); }
        if (cancel) {
            const ok = await App.confirm(`Cancel your appointment with ${cancel.dataset.doctor} on ${cancel.dataset.when}? The time goes back to other patients.`, {
                confirmLabel: 'Cancel appointment', danger: true,
            });
            if (!ok) { return; }
            try {
                await App.api(`/appointments/${cancel.dataset.aptId}/cancel`, 'POST');
                App.showToast('Appointment cancelled.', 'success');
                void loadAppointments();
                void nextVisit.refresh();
            } catch (error) {
                App.showToast(error.error || 'Could not cancel the appointment.', 'error');
            }
        }
    });

    // ---------- Reschedule ----------

    const reModal = $('reschedule-modal');
    App.closeOnBackdrop(reModal);
    let re = null; // { id, doctorId, time, opener }

    function reError(message) {
        $('reschedule-error').textContent = message || '';
        $('reschedule-error').hidden = !message;
    }

    function openReschedule(btn) {
        re = { id: Number(btn.dataset.aptId), doctorId: Number(btn.dataset.doctorId), time: null, opener: btn };
        $('reschedule-summary').textContent = `${btn.dataset.doctor}, currently ${btn.dataset.when}. Pick a new date, then a time.`;
        const date = $('reschedule-date');
        date.min = App.todayISO();
        date.value = '';
        $('reschedule-slots').replaceChildren();
        $('reschedule-confirm').disabled = true;
        reError('');
        reModal.showModal();
        date.focus();
    }
    const closeReschedule = () => reModal.close();
    $('reschedule-close').addEventListener('click', closeReschedule);
    $('reschedule-cancel').addEventListener('click', closeReschedule);
    reModal.addEventListener('close', () => { if (re && re.opener.isConnected) {re.opener.focus();} });

    $('reschedule-date').addEventListener('change', async (e) => {
        re.time = null;
        $('reschedule-confirm').disabled = true;
        reError('');
        const box = $('reschedule-slots');
        if (!e.target.value) { return box.replaceChildren(); }
        const slots = await freeSlots(re.doctorId, e.target.value);
        if (!slots) { return; }
        box.innerHTML = slots.length
            ? App.slotButtons(slots)
            : '<p class="hint">No free times on this date. The doctor may not work that day or may be away.</p>';
    });
    $('reschedule-slots').addEventListener('click', (e) => {
        const slot = e.target.closest('.slot-block');
        if (!slot) { return; }
        $('reschedule-slots').querySelectorAll('.slot-block').forEach((s) => s.setAttribute('aria-pressed', String(s === slot)));
        re.time = slot.dataset.time;
        $('reschedule-confirm').disabled = false;
    });
    $('reschedule-confirm').addEventListener('click', async () => {
        const btn = $('reschedule-confirm');
        btn.disabled = true;
        try {
            await App.api(`/appointments/${re.id}/reschedule`, 'PUT', { date: $('reschedule-date').value, time: re.time });
            reModal.close();
            App.showToast(`Moved to ${formatDate($('reschedule-date').value)} at ${re.time}.`, 'success');
            void loadAppointments();
            void nextVisit.refresh();
        } catch (error) {
            reError(error.error || 'Could not move the appointment.');
            btn.disabled = false;
            if (error.status === 409) { $('reschedule-date').dispatchEvent(new Event('change')); }
        }
    });
    $('filter-form').addEventListener('submit', (e) => { e.preventDefault(); void loadAppointments(); });
    $('filter-clear').addEventListener('click', () => {
        $('filter-form').reset();
        void loadAppointments();
    });
});
