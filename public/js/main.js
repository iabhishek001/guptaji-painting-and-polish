(function () {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  // ---------- Mobile navigation ----------
  const toggle = $('.menu-toggle');
  const nav = $('#primary-nav');
  if (toggle && nav) {
    toggle.addEventListener('click', () => {
      const open = nav.classList.toggle('open');
      toggle.setAttribute('aria-expanded', String(open));
    });
    $$('a', nav).forEach(link => link.addEventListener('click', () => {
      nav.classList.remove('open');
      toggle.setAttribute('aria-expanded', 'false');
    }));
  }

  // ---------- Pre-fill service from card ----------
  $$('.service-enquire').forEach(link => {
    link.addEventListener('click', () => {
      const select = $('#service');
      if (select) select.value = link.dataset.service || '';
    });
  });

  // ---------- Date minimum ----------
  const dateInput = $('#b-date');
  if (dateInput) {
    const today = new Date();
    today.setMinutes(today.getMinutes() - today.getTimezoneOffset());
    dateInput.min = today.toISOString().slice(0, 10);
  }

  // ---------- Star picker ----------
  const starPicker = $('#star-picker');
  if (starPicker) {
    const paint = () => {
      const checked = $('input[name="rating"]:checked', starPicker);
      const value = Number(checked ? checked.value : 5);
      $$('label', starPicker).forEach((label, i) => {
        $('span', label).style.color = i < value ? '' : '#d9d0c4';
      });
    };
    $$('input[name="rating"]', starPicker).forEach(input => input.addEventListener('change', paint));
    $$('label', starPicker).forEach((label, i) => label.addEventListener('mouseenter', () => {
      $$('span', starPicker).forEach((span, j) => { span.style.color = j <= i ? '#c87d3e' : '#d9d0c4'; });
    }));
    starPicker.addEventListener('mouseleave', paint);
    paint();
  }

  // ---------- Form helper ----------
  function statusEl(id, text, kind) {
    const el = $('#' + id);
    if (!el) return;
    el.textContent = text;
    el.className = 'form-status' + (kind ? ' ' + kind : '');
  }

  function showWhatsAppFollowup(boxId, url, label) {
    const box = $('#' + boxId);
    if (!box || !url) return;
    box.hidden = false;
    box.innerHTML = '';
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener';
    a.textContent = '📲 ' + label;
    box.appendChild(a);
  }

  async function submitForm(form, endpoint, statusId, successMsg, waBoxId, waLabel, onSuccess) {
    const btn = $('button[type="submit"]', form);
    const original = btn ? btn.textContent : '';
    if (btn) { btn.disabled = true; btn.textContent = window.GJ_LANG === 'hi' ? 'भेजा जा रहा है...' : 'Sending...'; }
    statusEl(statusId, '');
    try {
      const body = Object.fromEntries(new FormData(form).entries());
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify(body)
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Submission failed. Please try again.');
      statusEl(statusId, successMsg, 'ok');
      if (waBoxId && data.whatsappUrl) showWhatsAppFollowup(waBoxId, data.whatsappUrl, waLabel);
      form.reset();
      if (onSuccess) onSuccess();
    } catch (err) {
      statusEl(statusId, err.message, 'err');
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = original; }
    }
  }

  const quoteForm = $('#quote-form');
  if (quoteForm) {
    quoteForm.addEventListener('submit', e => {
      e.preventDefault();
      submitForm(
        quoteForm, '/enquiry', 'form-status',
        window.GJ_LANG === 'hi'
          ? 'धन्यवाद! आपकी पूछताछ मिल गई है। हम जल्द संपर्क करेंगे।'
          : 'Thank you! Your enquiry has been received. We will contact you shortly.',
        'enquiry-wa',
        window.GJ_LANG === 'hi' ? 'इस पूछताछ को अभी WhatsApp पर भेजें' : 'Send this enquiry on WhatsApp now'
      );
    });
  }

  const bookingForm = $('#booking-form');
  if (bookingForm) {
    bookingForm.addEventListener('submit', e => {
      e.preventDefault();
      submitForm(
        bookingForm, '/booking', 'booking-status',
        window.GJ_LANG === 'hi'
          ? 'बुकिंग मिल गई! हम आपकी साइट विज़िट की पुष्टि जल्द करेंगे।'
          : 'Booking received! We will confirm your site visit shortly.',
        'booking-wa',
        window.GJ_LANG === 'hi' ? 'बुकिंग की जानकारी WhatsApp पर भेजें' : 'Send booking details on WhatsApp now'
      );
    });
  }

  const reviewForm = $('#review-form');
  if (reviewForm) {
    reviewForm.addEventListener('submit', e => {
      e.preventDefault();
      submitForm(
        reviewForm, '/review', 'review-status',
        window.GJ_LANG === 'hi'
          ? 'धन्यवाद! आपकी समीक्षा स्वीकृति के बाद दिखाई देगी।'
          : 'Thank you! Your review has been submitted and will appear once approved.'
      );
    });
  }
})();
