/* Newsletter lists. Keeps the newsletters page and the archive page current between rebuilds.

   A workflow in the site's GitHub repository (.github/workflows/newsletter-feed.yml) copies the list of
   emails sent from Mailchimp into newsletters/feed.json a few times a day. This script reads that list and
     1. shows an issue that was written into a page ahead of time (data-await) once Mailchimp reports it sent;
     2. adds one plain line, linked to Mailchimp's copy, for an email sent after the newest issue written
        into the page: an email nobody prepared a page or a card for. It never gets a card of its own;
     3. on the newsletters page, shows the card of the newest issue that has one (data-card), leaves that
        issue out of Past Issues, and keeps Past Issues to its newest few (data-show).
   An issue is matched to its email by the subject line (data-mc; several subjects are separated by |).
   data-sent is the day the issue first went out. data-reveal is the day a waiting issue appears even if
   the list cannot be read. When the list cannot be read at all, each page stays exactly as it is written. */
(function () {
    // Subject lines that must never be listed, for an email that is not a newsletter: ['Office closed Friday', ...]
    var SKIP = [];

    var FEEDS = ['https://raw.githubusercontent.com/ArcherChristian/ACA/main/newsletters/feed.json'];
    try { FEEDS.push(new URL('feed.json', document.currentScript.src).href); } catch (e) {}
    var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    var lists = [].slice.call(document.querySelectorAll('ol.issue-list'));   // one on the newsletters page, one for each year in the archive
    if (!lists.length) return;
    var box = document.getElementById('latest');                            // the lead card: newsletters page only
    var capped = document.querySelector('ol.issue-list[data-show]');
    var show = capped ? parseInt(capped.getAttribute('data-show'), 10) || 0 : 0;

    function norm(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').replace(/^ | $/g, ''); }
    function same(a, b) { return a === b || (a.length > 11 && b.length > 11 && (a.indexOf(b) > -1 || b.indexOf(a) > -1)); }
    function dateOf(day) { return MONTHS[+day.slice(5, 7) - 1] + ' ' + (+day.slice(8, 10)) + ', ' + day.slice(0, 4); }
    function make(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; }
    function rows() { var all = []; lists.forEach(function (ol) { all = all.concat([].slice.call(ol.children)); }); return all; }   // newest first

    // What the page already knows: the subjects its issues went out under, and the newest send among them.
    var claims = [], cutoff = '', skip = SKIP.map(norm).filter(Boolean);
    rows().forEach(function (li) {
        (li.getAttribute('data-mc') || '').split('|').forEach(function (s) { if (norm(s)) claims.push({ key: norm(s), li: li }); });
        var day = li.getAttribute('data-sent') || '';
        if (day > cutoff) cutoff = day;
    });

    // c is the email that proved the issue sent; without it the issue is shown on the strength of its date alone.
    function reveal(li, c) {
        li.hidden = false;
        li.removeAttribute('data-await');
        if (!c) return;
        li.setAttribute('data-sent', c.at);
        var when = li.querySelector('.issue-date');
        if (when) when.textContent = dateOf(c.sent);
    }

    // The one plain line an unprepared email gets: its date and its subject, linked to Mailchimp's copy.
    function plainRow(c) {
        var li = make('li'), title = make('span', 'issue-title'), a = make('a', '', c.title);
        a.href = c.url; a.target = '_blank'; a.rel = 'noopener';
        a.appendChild(make('span', 'visually-hidden', ' (opens in a new window)'));
        title.appendChild(a);
        li.appendChild(make('span', 'issue-date', dateOf(c.sent)));
        li.appendChild(title);
        return li;
    }

    // The list an email belongs in. The archive keeps one list for each year and starts a new year when it must.
    function listFor(day) {
        var year = day.slice(0, 4), found = null;
        if (!lists[0].hasAttribute('data-year')) return lists[0];
        lists.forEach(function (ol) { if (!found && ol.getAttribute('data-year') === year) found = ol; });
        if (found) return found;
        var first = lists[0].parentNode, block = make(first.tagName, first.className), heading = make('h2', '', year);
        found = make('ol', 'issue-list');
        found.setAttribute('data-year', year);
        block.appendChild(heading);
        block.appendChild(found);
        first.parentNode.insertBefore(block, first);
        lists.unshift(found);
        return found;
    }

    // Newsletters page only. The lead card is the card of the newest listed issue that has one; that issue is
    // then left out of Past Issues. If an unprepared email is newer still, the card drops the word "Latest".
    function lead(fresh) {
        if (!box) return;
        var card = null, owner = null, since = '';
        rows().some(function (li) {
            if (li.hidden || !li.getAttribute('data-card')) return false;
            card = document.getElementById(li.getAttribute('data-card'));
            if (!card) return false;
            owner = li;
            since = li.getAttribute('data-sent') || '9';   // shown for its date, send time unknown: treat as newest
            return true;
        });
        if (!card) return;
        [].forEach.call(box.querySelectorAll('.latest-card'), function (other) { other.hidden = other !== card; });
        rows().forEach(function (li) { li.classList.toggle('is-lead', li === owner); });
        card.classList.toggle('is-earlier', !!(fresh && fresh[0] && fresh[0].at > since));
    }

    // Past Issues keeps to its newest few; the rest are a click away in the archive.
    function trim() {
        if (!show) return;
        var n = 0;
        [].forEach.call(capped.children, function (li) {
            var counts = !li.hidden && !li.classList.contains('is-lead');
            if (counts) n++;
            li.classList.toggle('is-beyond', counts && n > show);
        });
    }

    function apply(feed) {
        var seen = {}, order = [], fresh = [], top = [];
        feed.campaigns.forEach(function (c) {
            if (!c || typeof c.title !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(c.sent)) return;
            if (!/^https:\/\/(mailchi\.mp|[a-z0-9]+\.campaign-archive\.com|eepurl\.com)\//.test(c.url)) return;
            var key = norm(c.title), at = String(c.at || c.sent);
            if (!key) return;
            if (!seen[key]) { seen[key] = { title: c.title, sent: c.sent, at: at, url: c.url }; order.push(key); }
            else if (at < seen[key].at) { seen[key] = { title: c.title, sent: c.sent, at: at, url: c.url }; }   // a resend: keep the first send
        });
        order.forEach(function (key) {
            var c = seen[key], owner = null;
            if (skip.some(function (s) { return same(s, key); })) return;
            claims.forEach(function (k) { if (!owner && same(k.key, key)) owner = k.li; });
            if (owner) {
                if (!owner.getAttribute('data-sent')) { reveal(owner, c); top.push({ at: c.at, node: owner, home: owner.parentNode }); }
            } else if (cutoff && c.sent > cutoff) {
                fresh.push(c);
                top.push({ at: c.at, node: plainRow(c), home: listFor(c.sent) });
            }
        });
        top.sort(function (a, b) { return a.at < b.at ? -1 : a.at > b.at ? 1 : 0; });
        top.forEach(function (t) { t.home.insertBefore(t.node, t.home.firstChild); });   // newest ends on top
        fresh.sort(function (a, b) { return a.at < b.at ? 1 : a.at > b.at ? -1 : 0; });
        lead(fresh);
        trim();
    }

    // A waiting issue appears on its data-reveal day whether or not the list can be read.
    var now = new Date();
    var today = now.getFullYear() + '-' + ('0' + (now.getMonth() + 1)).slice(-2) + '-' + ('0' + now.getDate()).slice(-2);
    rows().forEach(function (li) {
        if (li.hasAttribute('data-await') && li.getAttribute('data-reveal') && today >= li.getAttribute('data-reveal')) reveal(li);
    });
    lead(null);
    trim();

    (function load(i) {
        if (i >= FEEDS.length || !window.fetch) return;
        fetch(FEEDS[i])
            .then(function (r) { if (!r.ok) throw 0; return r.json(); })
            .then(function (feed) { if (!feed || !feed.campaigns || !feed.campaigns.forEach) throw 0; return feed; })
            .then(function (feed) { try { apply(feed); } catch (e) {} }, function () { load(i + 1); });
    })(0);
})();
