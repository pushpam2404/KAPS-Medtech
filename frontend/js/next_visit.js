// The block that holds the patient's half hour: the choices while booking, then the booked visit.

App.visitStart = (a) => new Date(`${String(a.appointment_date).slice(0, 10)}T${a.appointment_time}`);
// Past visits can still read "Booked" when a doctor never closed them.
App.visitEnded = (a) => App.visitStart(a).getTime() + 30 * 60 * 1000 <= Date.now();

// The page change lands on the block, so the picked time has to be in it at first paint.
window.addEventListener('pagereveal', () => {
    const pick = sessionStorage.getItem('slot');
    const box = document.getElementById('next-visit');
    if (!box) { return; }
    // Nothing picked: the old page's block has no time to carry, so let the pages simply cross.
    if (!pick) {
        box.style.viewTransitionName = 'none';
        setTimeout(() => { box.style.viewTransitionName = ''; }, 1000);
        return;
    }
    box.querySelector('[data-f="time"]').textContent = pick;
    box.querySelector('[data-f="title"]').textContent = 'If your doctor is free';
    box.classList.remove('is-open', 'is-loading');
});

App.nextVisit = (box, onManage) => {
    const manage = box.querySelector('[data-next="manage"]');
    const still = window.matchMedia('(prefers-reduced-motion: reduce)');
    let rows = null;
    let failed = false;
    let draft = {};
    let booked = null;

    manage.addEventListener('click', () => onManage(Number(manage.dataset.aptId)));

    const longDay = (date) => new Date(`${String(date).slice(0, 10)}T00:00`)
        .toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });

    const soonest = () => (rows || [])
        .filter((a) => !App.visitEnded(a))
        .sort((x, y) => App.visitStart(x) - App.visitStart(y))[0];

    const justBooked = () => booked && rows?.find((a) => a.status === 'Booked'
        && String(a.appointment_date).slice(0, 10) === booked.date && a.appointment_time === booked.time);

    const shortDay = (date) => new Date(`${String(date).slice(0, 10)}T00:00`)
        .toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });

    function put(name, text) {
        const el = box.querySelector(`[data-f="${name}"]`);
        if (el.textContent === text) { return; }
        el.textContent = text;
        if (text && !still.matches) {
            el.animate([{ opacity: 0, transform: 'translateY(0.4rem)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: 'ease-out' });
        }
    }

    function fill({ time, title, lines, note = '', visit = null }) {
        box.classList.toggle('is-open', !time);
        put('time', time || '--:--');
        if (time) { box.style.setProperty('--at', Math.min(1, Math.max(0, (Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5)) - 480) / 600)).toFixed(3)); }
        put('title', title);
        ['one', 'two', 'three'].forEach((name, i) => put(name, lines[i] || ''));
        put('note', note);
        manage.hidden = !visit;
        if (visit) { manage.dataset.aptId = visit.id; }
    }

    function render() {
        const pick = sessionStorage.getItem('slot');
        const next = soonest();
        const visit = justBooked() || next;
        box.classList.toggle('is-loading', rows === null && !failed && !pick);
        box.classList.remove('is-just-booked');

        // Choosing a department, or bringing a time from the front page, turns the block into the new visit.
        if (draft.dept || pick || (rows && !visit)) {
            const { dept, doctor, date, time, reason } = draft;
            fill({
                time: time || pick,
                title: time ? 'Not booked yet' : pick ? 'If your doctor is free' : 'Your visit',
                lines: [
                    doctor ? `${doctor}, ${dept}` : dept ? `${dept}, no doctor chosen yet` : 'No doctor chosen yet',
                    date ? longDay(date) : 'No day chosen yet',
                    reason ? `For: ${reason}` : 'No reason given yet',
                ],
                note: (next ? `Also booked: ${next.appointment_time}, ${shortDay(next.appointment_date)}` : ''),
            });
            return;
        }
        if (!visit) {
            fill({ time: '', title: failed ? 'Your next visit could not be loaded' : 'Looking for your next visit', lines: [failed ? 'Reload the page to try again.' : ''] });
            return;
        }
        box.classList.toggle('is-just-booked', visit === justBooked());
        fill({
            time: visit.appointment_time,
            title: visit === next ? `Your next visit is ${longDay(visit.appointment_date)}` : `Booked for ${longDay(visit.appointment_date)}`,
            lines: [`${visit.doctor_name}, ${visit.department}`, `Reason: ${visit.symptom_description || 'Not given'}`],
            visit,
        });
    }

    return {
        draft(choices) {
            draft = choices;
            if (choices.dept) { booked = null; }
            render();
        },
        // `just` is the visit that was booked a moment ago: the block becomes that one.
        async refresh(just) {
            const loaded = await App.load('/appointments/my-appointments');
            failed = !loaded;
            rows = loaded || rows;
            if (just) {
                booked = just;
                draft = {};
            }
            render();
        },
    };
};
