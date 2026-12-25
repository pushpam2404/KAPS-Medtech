// The doctor's working hours and days off.

App.doctorSchedule = ({ onChange }) => {
    const $ = (id) => document.getElementById(id);
    const { esc, formatDate } = App;

    const halfHours = [];
    for (let m = 6 * 60; m <= 22 * 60; m += 30) {
        halfHours.push(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
    }
    $('hours-start').innerHTML = halfHours.slice(0, -1).map((t) => `<option>${t}</option>`).join('');
    $('hours-end').innerHTML = halfHours.slice(1).map((t) => `<option>${t}</option>`).join('');

    function setError(id, message) {
        $(id).textContent = message || '';
        $(id).hidden = !message;
    }

    function renderHours(a) {
        $('hours-start').value = a.start_time;
        $('hours-end').value = a.end_time;
        document.querySelectorAll('#hours-form input[name="day"]').forEach((box) => {
            box.checked = a.working_days.includes(Number(box.value));
        });
        renderWeek();
    }

    const WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

    // The week as patients would be offered it, drawn from the form as it stands.
    function renderWeek() {
        const days = new Set([...document.querySelectorAll('#hours-form input[name="day"]:checked')].map((b) => Number(b.value)));
        const start = $('hours-start').value;
        const end = $('hours-end').value;
        const shown = halfHours.filter((t) => t >= (start < '08:00' ? start : '08:00') && t < (end > '18:00' ? end : '18:00'));
        $('week-hours').innerHTML = `<b></b>${shown.map((t) => `<i>${t.endsWith('00') ? t : ''}</i>`).join('')}`;
        $('week-days').innerHTML = WEEK.map((name, n) => `
            <div><b>${name}</b>${shown.map((t) => `<i class="${days.has(n + 1) && t >= start && t < end ? 'is-open' : ''}"></i>`).join('')}</div>`).join('');
        const open = WEEK.filter((_, n) => days.has(n + 1));
        $('week-caption').textContent = open.length && end > start
            ? `Open ${open.join(', ')} from ${start} to ${end}. Patients get this once saved. Days off are not drawn here.`
            : 'No half hours open as the form stands.';
    }
    $('hours-form').addEventListener('change', renderWeek);

    function renderDaysOff(a) {
        const list = $('days-off-list');
        list.innerHTML = a.days_off.length
            ? a.days_off.map((o) => `
                <li class="off-item">
                    <div>
                        <p class="row-title">${esc(formatDate(o.start_date))}${o.end_date !== o.start_date ? ` to ${esc(formatDate(o.end_date))}` : ''}</p>
                        <p class="row-meta">${esc(o.reason || 'No reason given')}</p>
                    </div>
                    <button type="button" class="btn btn-quiet btn-sm off-remove" data-id="${o.id}">Remove</button>
                </li>`).join('')
            : '<li class="hint">No days off planned.</li>';
    }

    let state = 'idle';

    async function load() {
        if (state !== 'idle') { return; }
        state = 'loading';
        $('schedule-loading').hidden = false;
        $('schedule-failed').hidden = true;
        const a = await App.load('/doctor/availability');
        state = a ? 'loaded' : 'idle';
        $('schedule-loading').hidden = true;
        $('schedule-failed').hidden = Boolean(a);
        $('schedule-body').hidden = !a;
        onChange(a);
        if (!a) { return; }
        renderHours(a);
        renderDaysOff(a);
        $('off-start').min = App.todayISO();
        $('off-end').min = App.todayISO();
    }
    $('schedule-retry').addEventListener('click', () => { $('tab-schedule').focus(); void load(); });

    async function refreshDaysOff() {
        const a = await App.api('/doctor/availability');
        renderDaysOff(a);
        onChange(a);
    }

    $('hours-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        setError('hours-error');
        const days = [...document.querySelectorAll('#hours-form input[name="day"]:checked')].map((b) => Number(b.value));
        if (!days.length) { return setError('hours-error', 'Choose at least one working day.'); }
        const start = $('hours-start').value;
        const end = $('hours-end').value;
        if (end <= start) { return setError('hours-error', 'The last slot must end after the first one starts.'); }

        const btn = e.target.querySelector('[type="submit"]');
        btn.disabled = true;
        try {
            const a = await App.api('/doctor/availability', 'PUT', { start_time: start, end_time: end, working_days: days });
            renderHours(a);
            onChange(a);
            App.showToast(a.outside_new_hours
                ? `Hours saved. ${a.outside_new_hours} booked appointment(s) fall outside them; cancel or keep them under Visits.`
                : 'Hours saved.', 'success');
        } catch (error) {
            setError('hours-error', error.error || 'Could not save the hours.');
        } finally {
            btn.disabled = false;
        }
    });

    $('days-off-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        setError('days-off-error');
        const start = $('off-start').value;
        if (!start) { return setError('days-off-error', 'Choose the first day off.'); }
        const end = $('off-end').value || start;
        if (end < start) { return setError('days-off-error', 'The last day cannot be before the first.'); }
        try {
            const r = await App.api('/doctor/days-off', 'POST', { start_date: start, end_date: end, reason: $('off-reason').value });
            e.target.reset();
            await refreshDaysOff();
            App.showToast(r.booked_in_range
                ? `Days off added. ${r.booked_in_range} booked appointment(s) fall in that range; cancel them under Visits if you will be away.`
                : 'Days off added.', r.booked_in_range ? 'info' : 'success');
        } catch (error) {
            setError('days-off-error', error.error || 'Could not add the days off.');
        }
    });

    $('days-off-list').addEventListener('click', async (e) => {
        const btn = e.target.closest('.off-remove');
        if (!btn) { return; }
        try {
            await App.api(`/doctor/days-off/${btn.dataset.id}`, 'DELETE');
            await refreshDaysOff();
            App.showToast('Days off removed.', 'success');
            $('off-start').focus();
        } catch (error) {
            App.showToast(error.error || 'Could not remove the days off.', 'error');
        }
    });

    return { load };
};
