// Privacy-conscious GA4 page measurement for DomainScope.
// Send GA4 events only from the canonical production hostname; ignore Vercel previews and localhost.
if (location.hostname === 'www.domainscopelab.xyz' && !window.__domainscopeGa4Initialized) {
  window.__domainscopeGa4Initialized = true;
  window.dataLayer = window.dataLayer || [];
  window.gtag = function(){ window.dataLayer.push(arguments); };
  window.gtag('js', new Date());
  const safePageLocation = new URL(window.location.href);
  safePageLocation.search = '';
  safePageLocation.hash = '';
  let safePageReferrer = '';
  try {
    if (document.referrer) {
      const referrer = new URL(document.referrer);
      referrer.search = '';
      referrer.hash = '';
      safePageReferrer = referrer.toString();
    }
  } catch (_) {}
  window.gtag('config', 'G-VR7TWXEDL4', {
    page_location: safePageLocation.toString(),
    page_referrer: safePageReferrer
  });
  const gaScript = document.createElement('script');
  gaScript.async = true;
  gaScript.src = 'https://www.googletagmanager.com/gtag/js?id=G-VR7TWXEDL4';
  document.head.appendChild(gaScript);
}

(() => {
  const KEY = 'domainscope.activity.v1';
  const getTimeZone = () => {
    try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; }
    catch (_) { return 'UTC'; }
  };
  const dateKeyInZone = (date, timeZone) => {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone, year: 'numeric', month: '2-digit', day: '2-digit'
    }).formatToParts(date);
    const part = type => parts.find(item => item.type === type)?.value || '';
    return part('year') + '-' + part('month') + '-' + part('day');
  };
  const shiftDayKey = (key, amount) => {
    const date = new Date(key + 'T12:00:00Z');
    date.setUTCDate(date.getUTCDate() + amount);
    return date.toISOString().slice(0, 10);
  };
  const read = () => {
    try {
      const value = JSON.parse(localStorage.getItem(KEY) || '{}');
      const lastCheckIn = value.lastCheckIn || null;
      const logs = Array.isArray(value.logs) ? value.logs : [];
      const checkIns = Array.isArray(value.checkIns)
        ? value.checkIns
        : logs.filter(item => item.label === 'Daily check-in' && item.day).map(item => item.day);
      if (lastCheckIn && !checkIns.includes(lastCheckIn)) checkIns.push(lastCheckIn);
      // Lock the calendar to the first recorded IANA timezone so travel/DST changes
      // cannot move an existing check-in across a day boundary.
      const timeZone = value.timeZone || getTimeZone();
      const todayKey = dateKeyInZone(new Date(), timeZone);
      const yesterdayKey = shiftDayKey(todayKey, -1);
      const isCurrentStreak = lastCheckIn === todayKey || lastCheckIn === yesterdayKey;
      return {
        timeZone,
        lastCheckIn,
        streak: isCurrentStreak ? Number(value.streak) || 0 : 0,
        longest: Number(value.longest) || 0,
        logs,
        checkIns: [...new Set(checkIns)].slice(-365)
      };
    } catch (_) {
      return { timeZone: getTimeZone(), lastCheckIn: null, streak: 0, longest: 0, logs: [], checkIns: [] };
    }
  };
  const save = data => {
    try { localStorage.setItem(KEY, JSON.stringify(data)); return true; }
    catch (_) { return false; }
  };
  const dayKey = (date, timeZone) => dateKeyInZone(date, timeZone || state.timeZone);
  const addLog = (label, data) => {
    const now = new Date();
    data.logs.unshift({ label, at: now.toISOString(), day: dayKey(now, data.timeZone) });
    data.logs = data.logs.slice(0, 50);
    save(data);
  };
  const state = read();
  const pageName = location.pathname === '/' ? 'Home' :
    (location.pathname.split('/').pop() || 'Home').replace('.html', '').replace(/[-_]/g, ' ');
  if (!document.body.dataset.activityVisited) {
    document.body.dataset.activityVisited = 'true';
    const today = dayKey(new Date(), state.timeZone);
    if (!state.logs.some(item => item.day === today && item.label === 'Visited ' + pageName)) {
      addLog('Visited ' + pageName, state);
    }
  }

  if (location.pathname.endsWith('/streak.html')) {
    const streakCount = document.querySelector('[data-streak-count]');
    const longestCount = document.querySelector('[data-longest-count]');
    const lastCheck = document.querySelector('[data-last-checkin]');
    const logList = document.querySelector('[data-activity-log]');
    const checkButton = document.querySelector('[data-check-in]');
    const render = () => {
      const current = read();
      if (streakCount) streakCount.textContent = current.streak;
      if (longestCount) longestCount.textContent = current.longest;
      if (lastCheck) lastCheck.textContent = current.lastCheckIn || 'Not checked in yet';
      const weekTrack = document.querySelector('[data-week-track]');
      const weekLabel = document.querySelector('[data-week-label]');
      const rewardCard = document.querySelector('[data-streak-reward]');
      const todayKey = dayKey(new Date(), current.timeZone);
      const weekStartKey = shiftDayKey(todayKey, -((new Date(todayKey + 'T12:00:00Z').getUTCDay() + 6) % 7));
      const checkedDays = new Set(current.checkIns || []);
      const weekDays = Array.from({ length: 7 }, (_, index) => {
        const key = shiftDayKey(weekStartKey, index);
        const date = new Date(key + 'T12:00:00Z');
        return { date, key, checked: checkedDays.has(key), isToday: key === todayKey };
      });
      const weeklyCheckins = weekDays.filter(day => day.checked).length;
      if (weekLabel) weekLabel.textContent = weeklyCheckins + ' of 7 check-in days';
      if (weekTrack) weekTrack.innerHTML = weekDays.map(day => {
        const weekday = day.date.toLocaleDateString(undefined, { weekday: 'short', timeZone: 'UTC' });
        const classes = ['streak-day', day.checked ? 'is-done' : '', day.isToday ? 'is-today' : ''].filter(Boolean).join(' ');
        return '<div class="' + classes + '" aria-label="' + weekday + ' ' + day.date.getUTCDate() + (day.checked ? ', checked in' : ', not checked in') + '"><span>' + weekday + '</span><b>' + (day.checked ? '✓' : day.date.getUTCDate()) + '</b></div>';
      }).join('');
      if (rewardCard) {
        const unlocked = current.streak >= 7;
        rewardCard.classList.toggle('is-unlocked', unlocked);
        rewardCard.innerHTML = unlocked
          ? '<span class="reward-spark">✦</span><div><small>7-DAY MILESTONE</small><h3>Week One reward unlocked!</h3><p>You earned the DomainScope Week One badge. Keep your streak alive for the next milestone.</p><span class="reward-badge">✧ WEEK ONE · EARNED</span></div>'
          : '<span class="reward-spark">✧</span><div><small>NEXT MILESTONE</small><h3>7-day consistency reward</h3><p>Complete ' + (7 - current.streak) + ' more daily check-in' + (7 - current.streak === 1 ? '' : 's') + ' to unlock your Week One badge.</p><div class="reward-progress"><i style="width:' + (current.streak / 7 * 100) + '%"></i></div></div>';
      }
      if (logList) logList.innerHTML = current.logs.length
        ? current.logs.map(item => '<li><span>' + escapeHtml(item.label) + '</span><time>' +
            new Date(item.at).toLocaleString() + '</time></li>').join('')
        : '<li class="activity-empty">Your activity will appear here.</li>';
      if (checkButton) {
        const done = current.lastCheckIn === dayKey(new Date(), current.timeZone);
        checkButton.disabled = done;
        checkButton.textContent = done ? 'Checked in today' : 'Check in for today';
      }
    };
    if (checkButton) checkButton.addEventListener('click', () => {
      const current = read();
      const today = dayKey(new Date(), current.timeZone);
      if (current.lastCheckIn === today) return;
      const yesterday = shiftDayKey(today, -1);
      current.streak = current.lastCheckIn === yesterday ? current.streak + 1 : 1;
      current.longest = Math.max(current.longest, current.streak);
      current.lastCheckIn = today;
      current.checkIns = [...new Set([...(current.checkIns || []), today])].slice(-365);
      addLog('Daily check-in', current);
      if (current.streak === 7) addLog('Unlocked Week One streak reward', current);
      render();
    });
    render();
  }

  if (!sessionStorage.getItem('domainscope-streak-widget-dismissed') && !document.querySelector('.ds-floating-streak')) {
    const widget = document.createElement('aside');
    widget.className = 'ds-floating-streak';
    widget.innerHTML = '<a class="ds-streak-link" href="/streak.html" aria-label="Open DomainScope activity and streak">' +
      '<span class="ds-streak-icon" aria-hidden="true">✦</span><span class="ds-streak-copy"><strong>Activity streak</strong><small><b data-widget-streak>0</b> day streak · View log</small></span><span class="ds-streak-arrow">↗</span></a>' +
      '<button class="ds-streak-close" type="button" aria-label="Dismiss activity widget">×</button>';
    document.body.appendChild(widget);
    const widgetCount = widget.querySelector('[data-widget-streak]');
    if (widgetCount) {
      const streakValue = read().streak;
      widgetCount.textContent = streakValue;
      const intensity = Math.max(0.12, Math.min(1, streakValue / 30));
      widget.style.setProperty('--streak-power', intensity.toFixed(2));
      widget.dataset.streakLevel = String(Math.min(30, streakValue));
    }
    widget.querySelector('.ds-streak-close').addEventListener('click', () => {
      sessionStorage.setItem('domainscope-streak-widget-dismissed', '1');
      widget.remove();
    });
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, char => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[char]));
  }
})();