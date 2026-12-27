// The department signs, and the board of doctors beside the symptom box that they switch.

(() => {
    // shortcut: names, hours and taken times are copied from the demo seed, because openings need a login. Replace with a public openings endpoint.
    const DOCTORS = {
        'General Medicine': ['Anil Sharma', 'Kavya Rao', 'Neha Verma', 'Rohan Mehta', 'Suresh Iyer'],
        Cardiology: ['Arjun Patel', 'Aman Gupta', 'Pooja Nair', 'Sneha Kulkarni', 'Vikram Singh'],
        Pulmonology: ['Ayesha Khan', 'Kiran Joshi', 'Mehul Shah', 'Rahul Das', 'Tanya Roy'],
        Gastroenterology: ['Isha Jain', 'Nitin Malhotra', 'Pankaj Arora', 'Ritu Bansal', 'Sanjay Kulkarni'],
        Neurology: ['Mohit Khanna', 'Abhishek Roy', 'Nisha Kapoor', 'Ramesh Pillai', 'Swati Mishra'],
        Orthopedics: ['Pradeep Menon', 'Akash Verma', 'Harish Shetty', 'Nilesh Patil', 'Sunita Rao'],
        Dermatology: ['Aditi Chawla', 'Meera Iyer', 'Pritam Bose', 'Raghav Soni', 'Shalini Gupta'],
        Psychiatry: ['Ananya Sen', 'Deepak Nair', 'Farhan Ali', 'Lavanya Rao', 'Sameer Kulkarni'],
        ENT: ['Kunal Mehta', 'Mahesh Patkar', 'Riya Agarwal', 'Sonal Joshi', 'Vinod Kulkarni'],
        Ophthalmology: ['Alok Srivastava', 'Nikhil Jain', 'Pooja Malhotra', 'Renu Thomas', 'Sandeep Rao'],
        Endocrinology: ['Kanchan Shah', 'Neelam Joshi', 'Prakash Nair', 'Shyam Iyer', 'Varun Malhotra'],
        Nephrology: ['Ashok Reddy', 'Imran Khan', 'Monica Jain', 'Rajiv Bansal', 'Snehal Patil'],
        Dentistry: ['Amit Kulkarni', 'Karthik R', 'Preeti Sinha', 'Shruti Mehra', 'Vinay Deshpande'],
    };
    const HOURS = {
        'Mohit Khanna': { days: [1, 2, 3, 4, 5, 6] },
        'Arjun Patel': { days: [2, 3, 4, 5, 6], from: 10, to: 16 },
        'Pradeep Menon': { days: [1, 3, 5], to: 15 },
    };
    const TAKEN = {
        'Mohit Khanna': ['09:00', '09:30', '10:00', '10:30', '11:00', '11:30', '14:00'],
        'Arjun Patel': ['11:00', '12:00', '15:00'],
        'Anil Sharma': ['09:30', '10:30', '11:00'],
        'Pradeep Menon': ['14:00'],
    };
    const SHOWN = matchMedia('(max-width: 700px)').matches ? 2 : 4;
    const list = new Intl.ListFormat('en-GB');

    const clock = (hour) => `${String(Math.floor(hour)).padStart(2, '0')}:${hour % 1 ? '30' : '00'}`;
    const board = document.getElementById('board');
    board.tabIndex = -1;
    const select = document.getElementById('board-dept');
    const signs = document.getElementById('signs');

    function rowHtml(name) {
        const { days = [1, 2, 3, 4, 5], from = 9, to = 17 } = HOURS[name] || {};
        const times = Array.from({ length: (to - from) * 2 }, (_, i) => clock(from + i / 2));
        const slots = times.map((t) => (TAKEN[name]?.includes(t)
            ? `<li><s>${t}</s><span class="visually-hidden"> taken</span></li>`
            : `<li class="is-open">${t}</li>`));
        return `
            <li class="board-row">
                <div><h3>Dr. ${name}</h3><p>${App.formatDays(days)}, ${clock(from)} to ${clock(to)}</p></div>
                <ul class="slots">${slots.join('')}</ul>
            </li>`;
    }

    function show(dept) {
        if (board.dataset.dept === dept) { return; }
        board.dataset.dept = dept;
        select.value = dept;
        document.getElementById('board-sign').setAttribute('href', App.signHref(dept));
        const names = DOCTORS[dept];
        document.getElementById('board-rows').innerHTML = names.slice(0, SHOWN).map(rowHtml).join('');
        document.getElementById('board-more').textContent = `Also here: ${list.format(names.slice(SHOWN).map((n) => `Dr. ${n}`))}.`;
        for (const b of signs.querySelectorAll('[data-dept]')) { b.setAttribute('aria-pressed', String(b.dataset.dept === dept)); }
    }

    select.innerHTML = Object.keys(DOCTORS).map((d) => `<option>${d}</option>`).join('');
    signs.innerHTML = `${Object.keys(DOCTORS).map((d) => `
        <li><button type="button" class="sign" data-dept="${d}"><svg class="pictogram" aria-hidden="true"><use href="${App.signHref(d)}"/></svg><span>${d}</span></button></li>`).join('')}
        <li class="sign-unsure"><button type="button" class="sign"><b aria-hidden="true">?</b><span>Not sure? Type what's wrong</span></button></li>`;

    select.addEventListener('change', () => show(select.value));
    signs.addEventListener('click', (e) => {
        const b = e.target.closest('.sign');
        if (!b) { return; }
        if (!b.dataset.dept) { App.front.toInput(); return; }
        show(b.dataset.dept);
        board.scrollIntoView({ block: 'center' });
        board.focus({ preventScroll: true });
    });
    document.addEventListener('department', (e) => { if (e.detail) { show(e.detail); } });
    show('Neurology');
    App.front.start();
})();
