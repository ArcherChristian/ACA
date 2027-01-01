/* Archer Christian Academy — analytics.js
   Google Analytics for archerchristian.org, plus the few things worth counting:
   applications, messages, teacher applications, newsletter sign-ups, gifts, and phone calls.
   Google Ads reads these same counts, and the Google Ad Grant requires them.

   Every page loads this in <head>, right after the viewport line and WITHOUT "defer":
       <script src="../analytics.js"></script>
   It has to be listening before a Little Green Light form loads. */
(function () {
  'use strict';

  var ID = 'G-CRB3MKDHH2';                      /* Analytics property "Archer Christian Academy" */
  var LGL = 'https://secure.lglforms.com';

  /* The form on each page, and the name its submission is counted under. */
  var FORMS = {
    '/apply/':          'application_submitted',
    '/contact/':        'message_sent',
    '/careers/':        'teacher_application_submitted',
    '/newsletters/':    'newsletter_signup',
    '/partner/':        'donation_completed',
    '/launch/':         'donation_completed',
    '/partner/update/': 'gift_update_requested'
  };

  /* Count the real site only, never a preview on someone's own computer. */
  if (!/(^|\.)archerchristian\.org$/.test(location.hostname)) return;

  var path = location.pathname.replace(/index\.html$/, '').replace(/\/*$/, '/');

  /* A gift form can send the donor to /thank-you/ inside its own small frame.
     Open that page full size instead; the full-size page does the counting. */
  if (window.top !== window.self) {
    if (path === '/thank-you/') {
      try { window.top.location.replace(location.href); } catch (e) { /* leave it in the frame */ }
    }
    return;
  }

  /* ---- Google tag ---- */
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { window.dataLayer.push(arguments); };
  window.gtag('js', new Date());
  window.gtag('config', ID, { allow_google_signals: false });
  var tag = document.createElement('script');
  tag.async = true;
  tag.src = 'https://www.googletagmanager.com/gtag/js?id=' + ID;
  document.head.appendChild(tag);

  /* Count something once per visit, so a reload or a second tap does not count twice. */
  function countOnce(name) {
    try {
      if (sessionStorage.getItem('counted:' + name)) return;
      sessionStorage.setItem('counted:' + name, '1');
    } catch (e) { /* private browsing: count it anyway */ }
    window.gtag('event', name);
  }

  /* ---- Phone and email links ---- */
  document.addEventListener('click', function (e) {
    var link = e.target && e.target.closest && e.target.closest('a[href]');
    var href = link ? link.getAttribute('href') : '';
    if (/^tel:/i.test(href)) countOnce('phone_call_click');
    else if (/^mailto:/i.test(href)) countOnce('email_click');
  }, true);

  /* ---- The page a donor lands on after giving ---- */
  if (path === '/thank-you/') countOnce('donation_completed');

  /* ---- Little Green Light forms ----
     The form sits in a frame from another site, so this page cannot see inside it. What it can see:
       - the frame loads once with the empty form, and again when the form has been sent;
       - when something needs fixing, the form also sends a "scroll-N" message to bring it into view.
     So a second load with no "scroll-N" message around it means the form went through. */
  var sent = FORMS[path];
  if (!sent) return;

  var forms = [];
  function isForm(el) {
    return !!el && el.tagName === 'IFRAME' && String(el.src).indexOf(LGL) === 0;
  }
  function record(frame) {
    for (var i = 0; i < forms.length; i++) if (forms[i].frame === frame) return forms[i];
    var r = { frame: frame, loads: 0, scrolled: 0 };
    forms.push(r);
    return r;
  }

  window.addEventListener('message', function (e) {
    if (e.origin !== LGL || String(e.data).indexOf('scroll-') !== 0) return;
    forms.forEach(function (r) {
      if (r.frame.contentWindow === e.source) r.scrolled = Date.now();
    });
  }, true);

  document.addEventListener('load', function (e) {
    if (!isForm(e.target)) return;
    var r = record(e.target);
    r.loads += 1;
    if (r.loads < 2) return;
    var at = Date.now();
    setTimeout(function () {
      if (r.scrolled < at - 1500) countOnce(sent);
    }, 2000);
  }, true);

  /* A family that has clicked into the application has started it. */
  if (path === '/apply/') {
    var watch = setInterval(function () {
      if (!isForm(document.activeElement)) return;
      clearInterval(watch);
      countOnce('application_started');
    }, 1000);
  }
})();
