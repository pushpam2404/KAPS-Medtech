// The doctor's day as a band of half hours, with booked visits as the blocks on it.

App.doctorDay = (box, { onSelect, onDay }) => {
    const { esc } = App;
    const el = (id) => box.querySelector(`#${id}`);
    const list = el('appointments-list');
    const strip = el('day-strip');

    const toDate = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
    const addDays = (iso, n) => {
        const d = toDate(iso);
        d.setDate(d.getDate() + n);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    };
    const dayName = (iso, options) => toDate(iso).toLocaleDateString(undefined, options);

    function workingTimes({ start_time: start, end_time: end }) {
        const minutes = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
        const times = [];
        for (let m = minutes(start); m < minutes(end); m += 30) {
            times.push(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
        }
        return times;
    }

    // Working half hours for a date, and why there are none when there are none.
    function openHours(day, hours) {
        if (hours === undefined) { return { times: [], note: '' }; } // still loading
        if (!hours) { return { times: [], note: 'Your working hours could not be loaded, so only booked visits are shown.' }; }
        const off = hours.days_off.find((o) => o.start_date.slice(0, 10) <= day && day <= o.end_date.slice(0, 10));
        if (off) { return { times: [], note: off.reason ? `Day off: ${off.reason}` : 'This is a day off.' }; }
        if (!hours.working_days.includes(toDate(day).getDay() || 7)) {
            return { times: [], note: `You don't work on ${dayName(day, { weekday: 'long' })}s.` };
        }
        return { times: workingTimes(hours), note: '' };
    }

    const halfHourAfter = (t) => (t.endsWith('00') ? `${t.slice(0, 2)}:30` : `${String(Number(t.slice(0, 2)) + 1).padStart(2, '0')}:00`);

    const gapRow = ({ from, to }) => `
        <li class="slot-block is-empty gap-row">${to === halfHourAfter(from)
            ? `<b>${from}</b><small>no booked visit</small>`
            : `<b>${from} to ${to}</b><small>no booked visits</small>`}</li>`;

    // Neighbouring empty half hours become one gap.
    function bandItems(times, visits) {
        const items = [];
        for (const time of times) {
            const booked = visits.filter((a) => a.appointment_time === time);
            const last = items.at(-1);
            if (booked.length) { items.push(...booked.map((visit) => ({ visit }))); }
            else if (last?.to === time) { last.to = halfHourAfter(time); }
            else { items.push({ from: time, to: halfHourAfter(time) }); }
        }
        return items;
    }

    function visitRow(a, { shownId, nextId, outside }) {
        const tags = [a.id === nextId && 'Next', outside && 'outside your hours'].filter(Boolean).join(', ').replace(/^o/, 'O');
        return `
        <li>
            <button type="button" class="slot-block is-booked visit-block${a.id === nextId ? ' is-next' : ''}" aria-pressed="${a.id === shownId}" data-apt-id="${a.id}">
                <b>${esc(a.appointment_time)}</b>
                <span class="visit-who">
                    ${tags ? `<small class="visit-tag">${tags}</small>` : ''}
                    <strong>${esc(a.patient_name)}</strong>
                    <small class="visit-why">${esc(a.symptom_description || 'No reason given')}</small>
                </span>
            </button>
        </li>`;
    }

    // Swap markup only when it changed, and keep keyboard focus on the same control.
    function update(target, html, key) {
        if (target.dataset.rendered === html) { return false; }
        const focused = target.contains(document.activeElement) ? document.activeElement.dataset[key] : null;
        target.innerHTML = html;
        target.dataset.rendered = html;
        if (focused) { [...target.querySelectorAll('button')].find((b) => b.dataset[key] === focused)?.focus({ preventScroll: true }); }
        return true;
    }

    function renderStrip(rows, day) {
        const today = App.todayISO();
        const counts = new Map([[today, 0]]);
        for (const a of rows) { counts.set(a.appointment_date, (counts.get(a.appointment_date) || 0) + 1); }
        strip.hidden = counts.size === 1;
        const changed = update(strip, [...counts].sort(([a], [b]) => a.localeCompare(b)).map(([d, n]) => `
            <button type="button" class="day-pick" data-day="${d}" aria-pressed="${d === day}">
                <b>${d === today ? 'Today' : esc(dayName(d, { weekday: 'short', day: 'numeric', month: 'short' }))}</b>
                <small>${n} ${d < today ? 'still open' : 'booked'}</small>
            </button>`).join(''), 'day');
        const picked = strip.querySelector('[aria-pressed="true"]');
        if (changed && picked) { strip.scrollLeft = picked.offsetLeft - (strip.clientWidth - picked.offsetWidth) / 2; }
    }

    let shownDay = App.todayISO();
    const go = (day) => { shownDay = day; onDay(day); };
    el('day-prev').addEventListener('click', () => go(addDays(shownDay, -1)));
    el('day-next').addEventListener('click', () => go(addDays(shownDay, 1)));
    strip.addEventListener('click', (e) => {
        const pick = e.target.closest('[data-day]');
        if (pick) { go(pick.dataset.day); }
    });
    list.addEventListener('click', (e) => {
        const block = e.target.closest('[data-apt-id]');
        if (block) { onSelect(Number(block.dataset.aptId)); }
    });

    function setHead(day, summary, note) {
        el('day-title').textContent = dayName(day, { weekday: 'long', day: 'numeric', month: 'long' });
        el('day-summary').textContent = summary;
        el('day-note').textContent = note;
        el('day-note').hidden = !note;
    }

    return {
        render({ rows, hours, day, shownId, nextId }) {
            shownDay = day;
            const visits = rows.filter((a) => a.appointment_date === day);
            const { times, note } = openHours(day, hours);
            const count = visits.length === 1 ? '1 booked visit' : `${visits.length || 'No'} booked visits`;
            setHead(day, day === App.todayISO() ? `Today, ${count.toLowerCase()}` : count, note);
            renderStrip(rows, day);

            const all = [...new Set([...times, ...visits.map((a) => a.appointment_time)])].sort((a, b) => a.localeCompare(b));
            const outside = (a) => Boolean(hours) && !times.includes(a.appointment_time);
            const items = bandItems(all, visits);
            const html = items.map((item) => (item.visit
                ? visitRow(item.visit, { shownId, nextId, outside: outside(item.visit) })
                : gapRow(item)));
            // A line across today's band where the clock is now.
            if (day === App.todayISO() && visits.length) {
                const now = new Date().toTimeString().slice(0, 5);
                const at = items.findIndex((item) => (item.visit?.appointment_time ?? item.from) > now);
                html.splice(at < 0 ? html.length : at, 0, `<li class="now-row">Now ${now}</li>`);
            }
            update(list, html.join(''), 'aptId');
        },
        // Without the queue nothing can be said about any half hour.
        renderFailed(day) {
            setHead(day, '', 'Booked visits could not be loaded.');
            update(strip, '', 'day');
            update(list, '', 'aptId');
        },
    };
};
