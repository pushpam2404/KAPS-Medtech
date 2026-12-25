// Booking, moving and cancelling: one sentence with the open part of it below.

App.patientBooking = ({ onDone, onLeave }) => {
    const $ = (id) => document.getElementById(id);
    const { esc, dayName, dayParts, onDay } = App;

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

    const blank = () => ({ mode: 'book', visit: null, reason: '', suggested: undefined, dept: '', doctor: null, date: null, time: null, open: 'reason' });
    let state = blank();
    let doctors = []; // of state.dept, each with `days`: [{ date, free }]
    let stripFrom = App.todayISO();
    let busy = false;
    let goOn = false; // the visitor is done typing, but the department is still being looked up

    // ---------- The sentence ----------

    // "I have my knee hurts" is not a sentence, so words that already start one are quoted instead.
    const startsOwnSentence = (text) => /^(i|i['\u2019]?m|i['\u2019]?ve|my|we|it|the|there|can['\u2019]?t|cannot|can|not|no|when|since|need|want|feel|feeling|had|have|having|just|please|follow)\b/i.test(text);

    const part = (name, text, empty, cls = '') => `<button type="button" class="part ${cls}${text ? '' : ' is-empty'}" data-part="${name}" aria-expanded="${state.open === name}" data-len="${App.lengthOf(text || '')}">${esc(text || empty)}</button>`;

    function sentenceHtml() {
        const [on, day] = state.date ? dayParts(state.date) : ['on ', ''];
        const when = `${on}${part('day', day, 'a day')} at ${part('time', state.time, 'a time')}.`;
        const a = state.visit;
        const about = a?.symptom_description ? ` about <span class="words said-words" data-len="${App.lengthOf(a.symptom_description)}">${esc(a.symptom_description)}</span>` : '';
        if (state.mode === 'cancel') {
            const [bookedOn, bookedDay] = dayParts(a.appointment_date.slice(0, 10));
            return `I'm cancelling my visit${about} with <b>${esc(a.doctor_name)}</b> ${bookedOn}<b>${esc(bookedDay)}</b> at <b>${esc(a.appointment_time)}</b>.`;
        }
        if (state.mode === 'move') { return `I'm moving my visit${about} with <b>${esc(a.doctor_name)}</b>. I'll come ${when}`; }
        const lead = startsOwnSentence(state.reason) ? '' : 'I have ';
        return `${lead}${part('reason', state.reason, 'this trouble', 'words')}, so I'm seeing ${part('doctor', state.doctor?.name, state.dept ? `${/^[AEIO]/.test(state.dept) ? 'an' : 'a'} ${state.dept} doctor` : 'a doctor')} ${when}`;
    }

    const complete = () => state.mode === 'cancel' || Boolean(state.date && state.time && (state.mode === 'move' || (state.reason && state.doctor)));

    function nextHint() {
        if (state.mode === 'cancel') { return 'The time goes back to other patients.'; }
        if (complete()) { return state.mode === 'move' ? 'Your old time goes back to other patients.' : 'Half an hour. You can move or cancel it later.'; }
        if (state.mode === 'book' && !state.reason) { return state.time ? 'One thing left: what should the doctor know?' : 'Start with what is wrong, or pick a department.'; }
        if (state.mode === 'book' && !state.doctor) { return 'Pick a doctor, or tap a free time to fill in the rest.'; }
        return state.date ? 'Pick a time.' : 'Pick a day.';
    }

    const CONFIRM = { book: ['Book this visit', 'Booking...'], move: ['Move my visit', 'Moving...'], cancel: ['Cancel this visit', 'Cancelling...'] };

    function renderSentence() {
        const active = document.activeElement?.dataset?.part;
        $('sentence').innerHTML = sentenceHtml();
        if (active) { $('sentence').querySelector(`[data-part="${active}"]`)?.focus({ preventScroll: true }); }
        const [idle, working] = CONFIRM[state.mode];
        const button = $('book-confirm');
        button.hidden = !complete();
        button.disabled = busy;
        button.textContent = busy ? working : idle;
        button.classList.toggle('btn-danger', state.mode === 'cancel');
        $('book-leave').textContent = state.mode === 'book' ? 'Not now' : 'Keep it as it is';
        const hint = nextHint();
        if ($('book-next').textContent !== hint) { $('book-next').textContent = hint; }
    }

    function showError(message) {
        $('book-error').textContent = message || '';
        $('book-error').hidden = !message;
    }

    // ---------- Panels ----------

    // Opens a part. `focus` moves the keyboard there too, for changes the visitor asked for.
    function open(name, { focus = true } = {}) {
        state.open = name;
        renderSentence();
        const when = name === 'day' || name === 'time';
        $('part-reason').hidden = name !== 'reason';
        $('part-doctor').hidden = name !== 'doctor';
        $('part-when').hidden = !when;
        if (name === 'doctor') { renderDoctors(); }
        if (when) { renderWhen(); }
        if (!focus) { return; }
        const target = {
            reason: () => $('symptom-input'),
            doctor: () => $('doctors-list').querySelector('button') || $('dept-select'),
            day: () => $('days').querySelector('[aria-pressed="true"]') || $('days').querySelector('button:not(:disabled)') || $('book-date'),
            time: () => $('times').querySelector('[aria-pressed="true"]') || $('times').querySelector('button') || $('book-date'),
        }[name]();
        target.focus({ preventScroll: true });
        if ($('book-panel').getBoundingClientRect().top < 0) { $('book-panel').scrollIntoView(); }
    }

    // The next part still missing, or the confirm button when nothing is.
    function advance() {
        if (complete()) { open(state.open, { focus: false }); $('book-confirm').focus(); return; }
        if (state.mode === 'book' && !state.doctor) { open(state.dept ? 'doctor' : 'reason'); return; }
        if (!state.date) { open('day'); return; }
        open(state.time ? 'reason' : 'time');
    }

    // ---------- Reason and department ----------

    const ask = App.ask({
        input: $('symptom-input'),
        answer: $('reason-answer'),
        onChange({ text, dept }) {
            if (state.mode !== 'book') { return; }
            state.reason = text;
            state.suggested = dept;
            if (dept === undefined) { App.words.set(text); }
            document.querySelectorAll('.dept').forEach((b) => b.classList.toggle('is-suggested', b.dataset.dept === state.suggested));
            $('reason-go').textContent = !state.doctor && state.suggested ? `See ${state.suggested} doctors` : 'Next';
            renderSentence();
            if (state.open === 'doctor') { renderDeptNote(); }
            if (dept === undefined || !goOn) { return; }
            goOn = false;
            if (dept) { void openDepartment(dept); } else { open('reason'); }
        },
        onEnter: () => $('reason-form').requestSubmit(),
    });

    $('reason-form').addEventListener('submit', (e) => {
        e.preventDefault();
        if (!state.reason) { $('symptom-input').focus(); return; }
        if (state.doctor) { advance(); return; }
        const dept = state.suggested || state.dept;
        if (state.suggested === undefined && state.reason.length > 2) { goOn = true; return; }
        if (dept) { void openDepartment(dept); } else { document.querySelector('.dept').focus(); }
    });
    document.querySelectorAll('.dept').forEach((b) => b.addEventListener('click', () => void openDepartment(b.dataset.dept)));
    $('dept-select').addEventListener('change', (e) => void openDepartment(e.target.value, { focus: false }));

    // Today's times that have gone by are still in the list the server sends.
    function dropPast(days) {
        const today = App.todayISO();
        const now = new Date().toTimeString().slice(0, 5);
        return days.map((d) => (d.date === today ? { ...d, free: d.free.filter((t) => t > now) } : d));
    }

    async function loadDepartment(dept) {
        const q = encodeURIComponent(dept);
        const [people, openings] = await Promise.all([
            App.load(`/appointments/doctors?department=${q}`),
            App.load(`/appointments/openings?department=${q}&from=${App.todayISO()}`),
        ]);
        if (!people || !openings) { return null; }
        const days = new Map(openings.map((o) => [o.doctor_id, dropPast(o.days)]));
        return people.map((d) => ({ ...d, days: days.get(d.id) || [] }));
    }

    let deptRun = 0;
    async function openDepartment(dept, { focus = true } = {}) {
        deptRun += 1;
        const mine = deptRun;
        goOn = false;
        const found = await loadDepartment(dept);
        if (mine !== deptRun || state.mode !== 'book') { return; }
        if (!found) {
            showError(`The ${dept} doctors did not load. Pick the department again to retry.`);
            open('reason', { focus });
            return;
        }
        showError('');
        if (state.doctor?.department !== dept) { Object.assign(state, { doctor: null, date: null, time: null }); }
        state.dept = dept;
        doctors = found;
        open('doctor', { focus });
    }

    function renderDeptNote() {
        const other = state.suggested && state.suggested !== state.dept;
        $('dept-note').hidden = !other;
        $('dept-note').innerHTML = other
            ? `Your words matched ${esc(state.suggested)}. These are ${esc(state.dept)} doctors, which is fine if you meant that. <button type="button" class="link" data-dept="${esc(state.suggested)}">See ${esc(state.suggested)} instead</button>`
            : '';
    }
    $('dept-note').addEventListener('click', (e) => {
        const b = e.target.closest('[data-dept]');
        if (b) { void openDepartment(b.dataset.dept); }
    });

    // ---------- Doctors ----------

    const firstFree = (d) => {
        const day = d.days.find((x) => x.free.length);
        return day && { date: day.date, time: day.free[0] };
    };

    function renderDoctors() {
        $('dept-select').value = state.dept;
        renderDeptNote();
        const rows = doctors.map((d) => ({ d, next: firstFree(d) }))
            .sort((x, y) => `${x.next?.date || '9'}${x.next?.time || ''}`.localeCompare(`${y.next?.date || '9'}${y.next?.time || ''}`));
        const none = rows.length && rows.every((r) => !r.next) ? `<li class="note">No one in ${esc(state.dept)} is free in the next two weeks. Pick a later date with one of them, or try another department.</li>` : '';
        $('doctors-list').innerHTML = none + (rows.map(({ d, next }) => `
            <li class="doc${d.id === state.doctor?.id ? ' is-picked' : ''}">
                <p class="doc-name"><b>${esc(d.name)}</b><span>${esc(SPECIALTY_NOTE[d.department] || d.specialty || d.department)}</span></p>
                <p class="doc-hours">${esc(App.formatDays(d.working_days))}, ${esc(d.start_time)} to ${esc(d.end_time)}</p>
                ${next
                    ? `<button type="button" class="btn doc-next" data-doctor="${d.id}" data-date="${next.date}" data-time="${next.time}"><span class="visually-hidden">Next free with ${esc(d.name)}: </span>${esc(dayName(next.date))}, ${esc(next.time)}</button>`
                    : '<p class="doc-full">Full for two weeks</p>'}
                <button type="button" class="btn btn-quiet" data-doctor="${d.id}">${next ? 'Other times' : 'Later dates'}<span class="visually-hidden"> with ${esc(d.name)}</span></button>
            </li>`).join('') || '<li class="nothing">No doctors are listed in this department yet.</li>');
    }

    $('doctors-list').addEventListener('click', (e) => {
        const b = e.target.closest('[data-doctor]');
        if (!b) { return; }
        const doctor = doctors.find((d) => d.id === Number(b.dataset.doctor));
        const { date, time } = state;
        state.doctor = doctor;
        stripFrom = App.todayISO();
        $('book-date').value = '';
        $('when-note').textContent = '';
        if (b.dataset.time) {
            Object.assign(state, { date: b.dataset.date, time: b.dataset.time });
            advance();
            return;
        }
        // Another doctor keeps the day and time already chosen when they are free then.
        const same = doctor.days.find((x) => x.date === date)?.free || [];
        state.date = same.length ? date : firstFree(doctor)?.date || null;
        state.time = same.includes(time) ? time : null;
        if (time && !state.time) { $('when-note').textContent = `${doctor.name} is not free at ${time} ${onDay(date)}.`; }
        open(state.date ? 'time' : 'day');
    });

    // ---------- Day and time ----------

    function renderWhen() {
        const { doctor } = state;
        $('book-date').min = App.todayISO();
        $('days').innerHTML = doctor.days.map((d) => {
            const works = doctor.working_days.includes(new Date(`${d.date}T00:00Z`).getUTCDay() || 7);
            const label = d.free.length ? `${d.free.length} free` : (works ? 'none free' : 'not in');
            const name = dayName(d.date);
            return `<button type="button" class="day" data-date="${d.date}" aria-pressed="${d.date === state.date}"${d.free.length ? '' : ' disabled'}><b>${esc(name)}</b><small>${label}</small></button>`;
        }).join('');

        const free = doctor.days.find((d) => d.date === state.date)?.free || [];
        const group = (title, times) => (times.length ? `<h3>${title}</h3><div class="times">${times.map((t) => `<button type="button" class="time" data-time="${t}" aria-pressed="${t === state.time}">${t}</button>`).join('')}</div>` : '');
        let empty = '<p class="nothing">Pick a day first.</p>';
        if (!doctor.days.some((d) => d.free.length)) { empty = `<p class="nothing">${esc(doctor.name)} has nothing free in these two weeks. Pick a later date.</p>`; }
        $('times').innerHTML = group('Morning', free.filter((t) => t < '12:00')) + group('Afternoon', free.filter((t) => t >= '12:00')) || empty;
    }

    async function loadDays(from) {
        const found = await App.load(`/appointments/openings?doctor_id=${state.doctor.id}&from=${from}`);
        if (!found) { return false; }
        stripFrom = from;
        state.doctor = { ...state.doctor, days: dropPast(found[0].days) };
        return true;
    }

    const freeOn = (date) => state.doctor.days.find((d) => d.date === date)?.free || [];

    // Settle on `date`, or on the nearest free day around it, and say so when it is not the one asked for.
    function settleOn(date) {
        const days = state.doctor.days.filter((d) => d.free.length);
        const gap = (d) => Math.abs(new Date(d.date) - new Date(date));
        const nearest = days.sort((x, y) => gap(x) - gap(y))[0];
        state.date = nearest?.date || null;
        if (!freeOn(state.date).includes(state.time)) { state.time = null; }
        $('when-note').textContent = nearest && nearest.date !== date
            ? `${state.doctor.name} has no free time ${onDay(date)}. ${dayName(nearest.date)} is the closest day that has.` : '';
    }

    // Picking another time while cancelling means moving the visit after all.
    const insteadOfCancelling = () => { if (state.mode === 'cancel') { state.mode = 'move'; } };

    $('days').addEventListener('click', (e) => {
        const b = e.target.closest('.day');
        if (!b) { return; }
        const had = state.time;
        state.date = b.dataset.date;
        insteadOfCancelling();
        if (!freeOn(state.date).includes(had)) { state.time = null; }
        $('when-note').textContent = had && !state.time ? `${had} is not free ${onDay(state.date)}.` : '';
        if (complete()) { advance(); } else { open('time'); }
    });
    $('book-date').addEventListener('change', async (e) => {
        const date = e.target.value;
        if (!date || date < App.todayISO()) { return; }
        if (!(await loadDays(date))) { return; }
        settleOn(date);
        open('time', { focus: false });
    });
    $('times').addEventListener('click', (e) => {
        const b = e.target.closest('.time');
        if (!b) { return; }
        state.time = b.dataset.time;
        insteadOfCancelling();
        $('when-note').textContent = '';
        advance();
    });

    // ---------- Sending it ----------

    const REQUEST = {
        book: () => ['/appointments/book', 'POST', { doctor_id: state.doctor.id, date: state.date, time: state.time, symptom: state.reason }],
        move: () => [`/appointments/${state.visit.id}/reschedule`, 'PUT', { date: state.date, time: state.time }],
        cancel: () => [`/appointments/${state.visit.id}/cancel`, 'POST'],
    };
    const DONE = {
        book: () => `Booked for ${dayParts(state.date)[1]} at ${state.time}. ${state.doctor.name} will read your words before you come in.`,
        move: () => `Moved to ${dayParts(state.date)[1]} at ${state.time}.`,
        cancel: () => `Cancelled. ${state.visit.doctor_name} no longer expects you.`,
    };

    async function confirm() {
        if (busy) { return; }
        busy = true;
        showError('');
        renderSentence();
        try {
            await App.api(...REQUEST[state.mode]());
            const done = { mode: state.mode, message: DONE[state.mode](), doctorId: state.doctor?.id, date: state.date, time: state.time };
            if (state.mode === 'book') { App.words.set(''); }
            await onDone(done);
        } catch (error) {
            if (error.status === 409) {
                const taken = state.time;
                state.time = null;
                await loadDays(stripFrom);
                settleOn(state.date);
                showError(`Someone just took ${taken}. Your words are still here, so pick another time.`);
                open('time');
            } else {
                showError(`${(error.error || 'That did not go through').replace(/\.?$/, '.')} Nothing was changed, so you can try again.`);
            }
        } finally {
            busy = false;
            renderSentence();
        }
    }
    $('book-confirm').addEventListener('click', () => void confirm());
    $('book-leave').addEventListener('click', () => onLeave(state.mode));
    $('sentence').addEventListener('click', async (e) => {
        const name = e.target.closest('.part')?.dataset.part;
        if (!name) { return; }
        if (name === 'reason') { open('reason'); return; }
        if (!state.dept && state.mode === 'book') { open('reason'); return; }
        if (name === 'doctor' && !doctors.length) { await openDepartment(state.dept); return; }
        open(name !== 'doctor' && !state.doctor ? 'doctor' : name);
    });

    // ---------- Ways in ----------

    function reset(next) {
        state = { ...blank(), ...next };
        doctors = [];
        deptRun += 1;
        showError('');
        $('when-note').textContent = '';
        $('book-date').value = '';
        stripFrom = App.todayISO();
    }

    // From the question: `dept` when the match is already known, otherwise it is looked up here.
    function start({ reason, dept }) {
        reset({ reason, dept: '' });
        ask.set(reason);
        goOn = !dept && reason.length > 2;
        if (!dept && !goOn) { open('reason'); return; }
        open(null, { focus: false }); // nothing below until the doctors are here
        if (dept) { state.suggested = dept; void openDepartment(dept); }
    }

    // A doctor asked the patient back: doctor and date are known, only the time is open.
    async function comeBack({ visit, follow_up_date: date }) {
        const reason = `Follow-up: ${visit.symptom_description || 'last visit'}`.slice(0, 255);
        const found = await loadDepartment(visit.department);
        const doctor = found?.find((d) => d.id === visit.doctor_id);
        if (!doctor) { return false; }
        reset({ reason, dept: visit.department, doctor });
        doctors = found;
        ask.set(reason);
        App.words.set(''); // the clinic's wording, not something they typed
        const early = App.dayISO(-3, date);
        if (!(await loadDays(early < App.todayISO() ? App.todayISO() : early))) { return false; }
        settleOn(date);
        return () => open('time');
    }

    // Moving and cancelling both show the doctor's other times. Returns false if those did not load.
    async function change(mode, visit) {
        const people = await App.load(`/appointments/doctors?department=${encodeURIComponent(visit.department)}`);
        const doctor = people?.find((d) => d.id === visit.doctor_id);
        if (!doctor) { return false; }
        reset({ mode, visit, doctor });
        if (!(await loadDays(App.todayISO()))) { return false; }
        settleOn(visit.appointment_date.slice(0, 10));
        $('when-note').textContent = mode === 'move'
            ? `It is now booked for ${dayParts(visit.appointment_date.slice(0, 10))[1]} at ${visit.appointment_time}.`
            : 'Would another time work instead? Pick one and the visit moves there.';
        return () => {
            open(mode === 'move' ? 'time' : 'day', { focus: mode === 'move' });
            if (mode === 'cancel') { $('book-leave').focus({ preventScroll: true }); }
        };
    }

    return { start, comeBack, change, words: () => $('sentence').querySelector('.words') };
};
