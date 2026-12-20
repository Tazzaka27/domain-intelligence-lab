(() => {
  const KEY = 'domainscope.activity.v1';
  const read = () => {
    try {
      const value = JSON.parse(localStorage.getItem(KEY) || '{}');
      return {
        lastCheckIn: value.lastCheckIn || null,
        streak: Number(value.streak) || 0,
        longest: Number(value.longest) || 0,
        logs: Array.isArray(value.logs) ? value.logs : []
      };
    } catch (_) {
      return { lastCheckIn: null, streak: 0, longest: 0, logs: [] };
    }
  };
  const save = data => {
    try { localStorage.setItem(KEY, JSON.stringify(data)); return true; }
    catch (_) { return false; }
  };
  const dayKey = date => {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + d;
  };
  const addLog = (label, data) => {
    const now = new Date();
    data.logs.unshift({ label, at: now.toISOString(), day: dayKey(now) });
    data.logs = data.logs.slice(0, 50);
    save(data);
  };
  const state = read();
  const pageName = location.pathname === '/' ? 'Home' :
    (location.pathname.split('/').pop() || 'Home').replace('.html', '').replace(/[-_]/g, ' ');
  if (!document.body.dataset.activityVisited) {
    document.body.dataset.activityVisited = 'true';
    const today = dayKey(new Date());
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
      if (logList) logList.innerHTML = current.logs.length
        ? current.logs.map(item => '<li><span>' + escapeHtml(item.label) + '</span><time>' +
            new Date(item.at).toLocaleString() + '</time></li>').join('')
        : '<li class="activity-empty">Your activity will appear here.</li>';
      if (checkButton) {
        const done = current.lastCheckIn === dayKey(new Date());
        checkButton.disabled = done;
        checkButton.textContent = done ? 'Checked in today' : 'Check in for today';
      }
    };
    if (checkButton) checkButton.addEventListener('click', () => {
      const current = read();
      const today = dayKey(new Date());
      if (current.lastCheckIn === today) return;
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      current.streak = current.lastCheckIn === dayKey(yesterday) ? current.streak + 1 : 1;
      current.longest = Math.max(current.longest, current.streak);
      current.lastCheckIn = today;
      addLog('Daily check-in', current);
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
    if (widgetCount) widgetCount.textContent = read().streak;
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