// The patient's next booked visit, drawn as the largest slot block on screen.

App.nextVisit = (box, onManage, onBook) => {
    const { esc } = App;
    box.addEventListener('click', (e) => {
        if (e.target.closest('[data-next="manage"]')) { onManage(Number(e.target.closest('[data-next]').dataset.aptId)); }
        if (e.target.closest('[data-next="book"]')) { onBook(); }
    });

    // Past visits can still read "Booked", so take the earliest one that has not ended.
    const soonest = (rows) => rows
        .map((a) => ({ ...a, starts: new Date(`${String(a.appointment_date).slice(0, 10)}T${a.appointment_time}`) }))
        .filter((a) => a.starts.getTime() + 30 * 60 * 1000 > Date.now())
        .sort((x, y) => x.starts - y.starts)[0];

    function render(a) {
        box.classList.remove('is-loading');
        box.classList.toggle('is-empty', !a);
        if (!a) {
            box.innerHTML = `
                <p class="slot-feature-time" aria-hidden="true">--:--</p>
                <div>
                    <h2 class="slot-feature-title">No visit booked</h2>
                    <p>Pick a reason below and take a free half hour.</p>
                </div>
                <button type="button" class="btn" data-next="book">Book a visit</button>`;
            return;
        }
        const day = a.starts.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
        box.innerHTML = `
            <p class="slot-feature-time">${esc(a.appointment_time)}</p>
            <div>
                <h2 class="slot-feature-title">Your next visit is ${esc(day)}</h2>
                <p><strong>${esc(a.doctor_name)}</strong>, ${esc(a.department)}</p>
                <p>Reason: ${esc(a.symptom_description || 'Not given')}</p>
            </div>
            <button type="button" class="btn" data-next="manage" data-apt-id="${a.id}">Reschedule or cancel</button>`;
    }

    // The time picked on the front page, mentioned where booking starts.
    function notePick() {
        const pick = sessionStorage.getItem('slot');
        document.getElementById('picked-note')?.remove();
        if (!pick) { return; }
        document.getElementById('symptom-hint').insertAdjacentHTML('afterend', `<p class="hint" id="picked-note"><strong>You picked ${esc(pick)}.</strong> We will mark it if the doctor is free then.</p>`);
    }

    return {
        async refresh() {
            notePick();
            const rows = await App.load('/appointments/my-appointments');
            if (rows) { render(soonest(rows)); return; }
            box.classList.remove('is-loading');
            box.classList.add('is-empty');
            box.innerHTML = '<p>Your next visit could not be loaded. Reload the page to try again.</p>';
        },
    };
};
