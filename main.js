/* Kitabghar — small, dependency-free interactions */
(() => {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------------- Opening hours ---------------- */
  // 0 = Sunday ... 1 = Monday (closed)
  /* editor:hours:start */
  const HOURS = {
    0: { open: 10, close: 18, label: 'Sunday' },
    1: null,
    2: { open: 10, close: 20, label: 'Tuesday' },
    3: { open: 10, close: 20, label: 'Wednesday' },
    4: { open: 10, close: 20, label: 'Thursday' },
    5: { open: 10, close: 20, label: 'Friday' },
    6: { open: 9, close: 21, label: 'Saturday' }
  };
  /* editor:hours:end */
  const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const fmtHour = (h) => `${h % 12 === 0 ? 12 : h % 12}${h < 12 ? 'am' : 'pm'}`;

  // Clock in the library's own timezone, not the visitor's.
  function kolkataNow() {
    const p = Object.fromEntries(
      new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Kolkata', weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false
      }).formatToParts(new Date()).map((part) => [part.type, part.value])
    );
    const idx = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday);
    return { day: idx < 0 ? 3 : idx, hour: Number(p.hour) % 24, mins: Number(p.minute) };
  }

  function nextOpening(day, hour) {
    const today = HOURS[day];
    if (today && hour < today.open) {
      return { day, open: today.open, today: true, tomorrow: false };
    }
    for (let i = 1; i <= 7; i++) {
      const d = (day + i) % 7;
      if (HOURS[d]) {
        return { day: d, open: HOURS[d].open, today: false, tomorrow: i === 1 };
      }
    }
    return { day: 2, open: 10, today: false, tomorrow: false };
  }

  function updateOpen() {
    const { day, hour, mins } = kolkataNow();
    const today = HOURS[day];
    const isOpen = !!today && hour >= today.open && hour < today.close;

    const chip = $('[data-status]');
    if (chip) {
      const text = chip.querySelector('[data-status-text]');
      chip.dataset.state = isOpen ? 'open' : 'closed';
      if (text) {
        if (isOpen) {
          text.textContent = `Open now · until ${fmtHour(today.close)}`;
        } else {
          const next = nextOpening(day, hour);
          const when = next.today ? 'today' : next.tomorrow ? 'tomorrow' : DAY_NAMES[next.day];
          text.textContent = `Closed · opens ${when} at ${fmtHour(next.open)}`;
        }
      }
    }

    const line = $('[data-open-line]');
    const detail = $('[data-open-detail]');
    const seats = $('[data-seats]');
    if (line) {
      if (isOpen) {
        line.innerHTML = 'We are <span class="live">open right now</span>';
        if (detail) detail.textContent = `Today until ${fmtHour(today.close)} · no card, no fee, no appointment.`;
        if (seats) {
          const free = ((day * 5 + hour * 3 + mins) % 11) + 4;
          seats.textContent = `${free} seats free`;
        }
      } else {
        const next = nextOpening(day, hour);
        const when = next.today ? 'today' : next.tomorrow ? 'tomorrow' : DAY_NAMES[next.day];
        line.innerHTML = 'The door is <span class="closed">closed</span>';
        if (detail) detail.textContent = `We open ${when} at ${fmtHour(next.open)}.${next.day === 1 ? ' Mondays are for restocking.' : ''}`;
        if (seats) seats.textContent = next.today ? '31 seats at 10am' : `Back ${DAY_NAMES[next.day].slice(0, 3)}`;
      }
    }

    const clock = $('[data-clock]');
    if (clock) {
      const h12 = hour % 12 === 0 ? 12 : hour % 12;
      const mm = String(mins).padStart(2, '0');
      clock.textContent = `${DAY_NAMES[day].slice(0, 3)} · ${h12}.${mm} ${hour < 12 ? 'am' : 'pm'} · Kolkata`;
    }
  }

  /* ---------------- Header menu ---------------- */
  const menuBtn = $('[data-menu-toggle]');
  const nav = $('#primary-nav');
  if (menuBtn && nav) {
    menuBtn.addEventListener('click', () => {
      const open = nav.classList.toggle('is-open');
      menuBtn.setAttribute('aria-expanded', String(open));
    });
    nav.addEventListener('click', (e) => {
      if (e.target.closest('a')) {
        nav.classList.remove('is-open');
        menuBtn.setAttribute('aria-expanded', 'false');
      }
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && nav.classList.contains('is-open')) {
        nav.classList.remove('is-open');
        menuBtn.setAttribute('aria-expanded', 'false');
        menuBtn.focus();
      }
    });
  }

  /* ---------------- Marquee ---------------- */
  $$('.marquee-track').forEach((track) => {
    if (reduceMotion) return;
    const items = Array.from(track.children);
    items.forEach((item) => track.appendChild(item.cloneNode(true)));
  });

  /* ---------------- Shelf scrolling ---------------- */
  $$('[data-shelf-prev], [data-shelf-next]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const row = btn.closest('section')?.querySelector('.shelf-scroll');
      if (!row) return;
      const dir = btn.hasAttribute('data-shelf-next') ? 1 : -1;
      row.scrollBy({ left: dir * Math.min(row.clientWidth * 0.7, 520), behavior: reduceMotion ? 'auto' : 'smooth' });
    });
  });

  /* ---------------- Shelf shimmer (slow, pausable) ---------------- */
  const autoShelf = $('[data-shelf-auto]');
  if (autoShelf && !reduceMotion) {
    let shelfPaused = false;
    let holdUntil = 0;
    const shelfStep = () => {
      if (!shelfPaused && performance.now() > holdUntil) {
        const end = autoShelf.scrollWidth - autoShelf.clientWidth;
        if (end > 4) {
          autoShelf.scrollLeft = autoShelf.scrollLeft >= end - 1 ? 0 : autoShelf.scrollLeft + 0.4;
        }
      }
      window.requestAnimationFrame(shelfStep);
    };
    autoShelf.addEventListener('mouseenter', () => { shelfPaused = true; });
    autoShelf.addEventListener('mouseleave', () => { shelfPaused = false; });
    autoShelf.addEventListener('focusin', () => { shelfPaused = true; });
    autoShelf.addEventListener('focusout', () => { shelfPaused = false; });
    autoShelf.addEventListener('pointerdown', () => { shelfPaused = true; holdUntil = performance.now() + 5000; });
    autoShelf.addEventListener('pointerup', () => { shelfPaused = false; });
    document.addEventListener('visibilitychange', () => { shelfPaused = document.hidden; });
    window.requestAnimationFrame(shelfStep);
  }

  /* ---------------- Hours / day highlight ---------------- */
  const today = kolkataNow().day;
  $$('[data-day]').forEach((el) => {
    if (Number(el.dataset.day) === today) el.classList.add('is-today');
  });

  /* ---------------- Collection filtering ---------------- */
  const catGrid = $('[data-cat-grid]');
  if (catGrid) {
    const cards = $$('.cat-card', catGrid);
    const tabs = $$('.shelf-tab');
    const chips = $$('.chip[data-filter]');
    const count = $('[data-cat-count]');
    const empty = $('[data-empty]');
    let shelf = 'all';
    let lang = 'all';
    const tags = new Set();

    const apply = () => {
      let shown = 0;
      cards.forEach((card) => {
        const cardTags = (card.dataset.tags || '').split(' ');
        const ok = (shelf === 'all' || card.dataset.shelf === shelf)
          && (lang === 'all' || card.dataset.lang === lang)
          && Array.from(tags).every((t) => cardTags.includes(t));
        card.hidden = !ok;
        if (ok) shown++;
      });
      if (count) count.textContent = String(shown);
      if (empty) empty.classList.toggle('is-visible', shown === 0);
    };

    tabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        shelf = tab.dataset.shelf;
        tabs.forEach((t) => t.setAttribute('aria-selected', String(t === tab)));
        apply();
      });
    });

    chips.forEach((chip) => {
      chip.addEventListener('click', () => {
        const type = chip.dataset.filter;
        const value = chip.dataset.value;
        if (type === 'lang') {
          const langChips = chips.filter((c) => c.dataset.filter === 'lang');
          const wasActive = chip.getAttribute('aria-pressed') === 'true';
          langChips.forEach((c) => c.setAttribute('aria-pressed', 'false'));
          if (wasActive) {
            const anyChip = langChips.find((c) => c.dataset.value === 'all');
            if (anyChip) anyChip.setAttribute('aria-pressed', 'true');
            lang = 'all';
          } else {
            chip.setAttribute('aria-pressed', 'true');
            lang = value;
          }
        } else {
          const active = chip.getAttribute('aria-pressed') !== 'true';
          chip.setAttribute('aria-pressed', String(active));
          if (active) tags.add(value);
          else tags.delete(value);
        }
        apply();
      });
    });

    apply();

    // Request buttons pre-fill the form
    const requestForm = $('#request-book');
    $$('[data-request-title]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!requestForm) return;
        const title = requestForm.querySelector('#req-title');
        const author = requestForm.querySelector('#req-author');
        if (title) title.value = btn.dataset.requestTitle || '';
        if (author) author.value = btn.dataset.requestAuthor || '';
        requestForm.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
        window.setTimeout(() => title?.focus({ preventScroll: true }), reduceMotion ? 0 : 500);
      });
    });
  }

  /* ---------------- Counters ---------------- */
  const counters = $$('[data-count]');
  const animateCounter = (el) => {
    if (el.dataset.done) return;
    el.dataset.done = '1';
    const target = Number(el.dataset.count);
    if (reduceMotion) { el.textContent = target.toLocaleString('en-IN'); return; }
    const start = performance.now();
    const dur = 1300;
    const tick = (t) => {
      const p = Math.min(1, (t - start) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      el.textContent = Math.round(target * eased).toLocaleString('en-IN');
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };
  if (counters.length && 'IntersectionObserver' in window) {
    const cObs = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) { animateCounter(entry.target); cObs.unobserve(entry.target); }
      });
    }, { threshold: 0.4 });
    counters.forEach((el) => cObs.observe(el));
  } else {
    counters.forEach(animateCounter);
  }

  /* ---------------- Reveal on scroll ---------------- */
  const reveals = $$('.reveal');
  if (reveals.length && 'IntersectionObserver' in window && !reduceMotion) {
    const rObs = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-in');
          rObs.unobserve(entry.target);
        }
      });
    }, { threshold: 0.1, rootMargin: '0px 0px -40px 0px' });
    reveals.forEach((el) => rObs.observe(el));
  } else {
    reveals.forEach((el) => el.classList.add('is-in'));
  }

  /* ---------------- Demo forms ---------------- */
  $$('[data-demo-form]').forEach((form) => {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!form.checkValidity()) { form.reportValidity(); return; }
      const status = form.querySelector('[data-form-status]');
      form.classList.remove('is-stamped');
      // restart the stamp animation
      void form.offsetWidth;
      form.classList.add('is-stamped');
      if (status) {
        status.textContent = form.dataset.success || 'Stamped and shelved. This is a demo — nothing was sent anywhere.';
        status.classList.add('is-ok');
      }
      const submit = form.querySelector('[type="submit"]');
      if (submit) {
        submit.dataset.original = submit.dataset.original || submit.textContent;
        submit.textContent = 'Received ✓';
        window.setTimeout(() => { if (submit.dataset.original) submit.textContent = submit.dataset.original; }, 3200);
      }
    });
  });

  /* ---------------- Small utility bits ---------------- */
  $$('[data-year]').forEach((el) => { el.textContent = String(new Date().getFullYear()); });

  $$('.faq').forEach((faq) => {
    const items = $$('details', faq);
    items.forEach((item) => {
      item.addEventListener('toggle', () => {
        if (item.open) items.forEach((other) => { if (other !== item) other.open = false; });
      });
    });
  });

  updateOpen();
  window.setInterval(updateOpen, 60000);
})();
