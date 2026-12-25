// The patient's next booked visit, drawn as the largest slot block on screen.

App.visitStart = (a) => new Date(`${String(a.appointment_date).slice(0, 10)}T${a.appointment_time}`);
// Past visits can still read "Booked" when a doctor never closed them.
App.visitEnded = (a) => App.visitStart(a).getTime() + 30 * 60 * 1000 <= Date.now();

App.nextVisit = (box, onManage) => {
    const { esc } = App;
    box.addEventListener('click', (e) => {
        if (e.target.closest('[data-next="manage"]')) { onManage(Number(e.target.closest('[data-next]').dataset.aptId)); }
    });

    const soonest = (rows) => rows
        .filter((a) => !App.visitEnded(a))
        .sort((x, y) => App.visitStart(x) - App.visitStart(y))[0];

    function render(a) {
        box.classList.remove('is-loading');
        // With nothing booked, the booking form below is the whole message.
        box.classList.toggle('is-none', !a);
        if (!a) { return; }
        const day = App.visitStart(a).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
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
