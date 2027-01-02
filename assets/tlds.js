(() => {
  const $ = selector => document.querySelector(selector);
  const state = { all: [], filtered: [], compare: new Set(), page: 1, pageSize: 24, selected: null };
  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[char]));
  const titleCase = value => String(value || 'Unclassified').replace(/-/g, ' ').replace(/\b\w/g, char => char.toUpperCase());
  const formatDate = value => value ? new Date(value + (value.length === 10 ? 'T00:00:00Z' : '')).toLocaleDateString(undefined,{year:'numeric',month:'short',day:'numeric',timeZone:'UTC'}) : 'Not listed';
  const safeUrl = value => {
    try { const url = new URL(value); return ['http:','https:'].includes(url.protocol) ? url.href : null; }
    catch { return null; }
  };

  function applyFilters() {
    const term = $('#tld-search').value.trim().toLowerCase().replace(/^\./,'');
    const type = $('#tld-type').value;
    const status = $('#tld-status').value;
    const sort = $('#tld-sort').value;
    state.filtered = state.all.filter(item =>
      (!term || item.name.toLowerCase().includes(term) || (item.manager || '').toLowerCase().includes(term)) &&
      (type === 'all' || item.type === type) &&
      (status === 'all' || item.status === status)
    );
    state.filtered.sort((a,b) => {
      const exactA = Boolean(term) && a.name.toLowerCase() === term;
      const exactB = Boolean(term) && b.name.toLowerCase() === term;
      if (exactA !== exactB) return exactA ? -1 : 1;
      return sort === 'name-desc'
        ? b.name.localeCompare(a.name)
        : sort === 'manager'
          ? (a.manager || '').localeCompare(b.manager || '') || a.name.localeCompare(b.name)
          : a.name.localeCompare(b.name);
    });
    state.page = 1;
    renderStats();
    renderCards();
  }

  function renderStats() {
    const records = state.filtered;
    $('#tld-total').textContent = records.length.toLocaleString();
    $('#tld-active').textContent = records.filter(item => item.status === 'active').length.toLocaleString();
    $('#tld-generic').textContent = records.filter(item => item.type === 'generic').length.toLocaleString();
    $('#tld-country').textContent = records.filter(item => item.type === 'country-code').length.toLocaleString();

    const term = $('#tld-search').value.trim();
    const type = $('#tld-type').selectedOptions[0]?.textContent || 'All types';
    const status = $('#tld-status').selectedOptions[0]?.textContent || 'All statuses';
    $('#tld-stats-caption').textContent = term || $('#tld-type').value !== 'all' || $('#tld-status').value !== 'active'
      ? 'LIVE SUMMARY · CURRENT FILTERED RESULTS'
      : 'LIVE SUMMARY · ALL ACTIVE ROOT-ZONE TLDs';
  }

  function renderCards() {
    const total = state.filtered.length;
    const pages = Math.max(1,Math.ceil(total/state.pageSize));
    state.page = Math.min(state.page,pages);
    const start = (state.page-1)*state.pageSize;
    const visible = state.filtered.slice(start,start+state.pageSize);
    $('#tld-result-count').textContent = total ? 'Showing ' + (start+1) + '–' + Math.min(start+state.pageSize,total) + ' of ' + total.toLocaleString() + ' matching TLDs' : 'No matching TLDs';
    $('#tld-page-label').textContent = 'Page ' + state.page + ' of ' + pages;
    $('#tld-prev').disabled = state.page <= 1;
    $('#tld-next').disabled = state.page >= pages;
    $('#tld-results').innerHTML = visible.length ? visible.map(item => {
      const selected = state.compare.has(item.name);
      return '<article class="tld-card"><div class="tld-card-top"><strong class="tld-card-name">.' + escapeHtml(item.name) + '</strong><span class="tld-status ' + escapeHtml(item.status) + '">' + escapeHtml(item.status) + '</span></div><p class="tld-card-type">' + escapeHtml(titleCase(item.type)) + '</p><p class="tld-card-manager">' + escapeHtml(item.manager || 'Registry manager not listed') + '</p><div class="tld-card-meta"><span>' + (item.nameserverCount || 0) + ' nameservers</span><span>' + (item.dsRecordCount || 0) + ' DS records</span></div><div class="tld-card-actions"><button type="button" data-detail="' + escapeHtml(item.name) + '">View record</button><button type="button" data-compare="' + escapeHtml(item.name) + '" class="' + (selected?'is-selected':'') + '">' + (selected?'Added ✓':'Add to compare') + '</button></div></article>';
    }).join('') : '<div class="tld-empty">No TLDs match these filters. Try a different search or status.</div>';
    $('#tld-results').querySelectorAll('[data-detail]').forEach(button => button.addEventListener('click',()=>showDetail(button.dataset.detail)));
    $('#tld-results').querySelectorAll('[data-compare]').forEach(button => button.addEventListener('click',()=>toggleCompare(button.dataset.compare)));
  }

  function showDetail(name) {
    const item = state.all.find(entry=>entry.name===name);
    if(!item) return;
    state.selected = name;
    $('#tld-detail-title').textContent='.'+item.name;
    const rows = [
      ['Status',titleCase(item.status)],['Type',titleCase(item.type)],['Registry manager',item.manager || 'Not listed'],
      ['Delegation date',formatDate(item.delegationDate)],['Last registry update',formatDate(item.lastUpdated)],
      ['Writing system',item.scriptCode || 'Not listed'],['Authoritative nameservers',String(item.nameserverCount)],
      ['DS records',String(item.dsRecordCount)],['WHOIS server',item.whoisServer || 'Not listed']
    ];
    const reg=safeUrl(item.registrationUrl), rdap=safeUrl(item.rdapUrl);
    $('#tld-detail').innerHTML=rows.map(([label,value])=>'<div class="tld-detail-item"><span>'+escapeHtml(label)+'</span><strong>'+escapeHtml(value)+'</strong></div>').join('')+
      '<div class="tld-detail-item"><span>Registry website</span>'+(reg?'<a href="'+escapeHtml(reg)+'" target="_blank" rel="noopener noreferrer">Open registry ↗</a>':'<strong>Not listed</strong>')+'</div>'+
      '<div class="tld-detail-item"><span>RDAP service</span>'+(rdap?'<a href="'+escapeHtml(rdap)+'" target="_blank" rel="noopener noreferrer">Open RDAP ↗</a>':'<strong>Not listed</strong>')+'</div>';
    $('#tld-detail-section').hidden=false;
    $('#tld-detail-section').scrollIntoView({behavior:'smooth',block:'start'});
  }

  function toggleCompare(name) {
    if(state.compare.has(name)) state.compare.delete(name);
    else {
      if(state.compare.size>=3) { $('#tld-compare-count').textContent='Maximum 3 TLDs'; return; }
      state.compare.add(name);
    }
    renderCards(); renderCompare();
  }

  function renderCompare() {
    const selected=[...state.compare].map(name=>state.all.find(item=>item.name===name)).filter(Boolean);
    $('#tld-compare-count').textContent=selected.length+' / 3 selected';
    $('#tld-clear-compare').hidden=!selected.length;
    if(!selected.length) { $('#tld-compare').className='tld-compare-empty'; $('#tld-compare').textContent='Choose “Add to compare” on any TLD record.'; return; }
    const fields=[
      ['Type',item=>titleCase(item.type)],['Status',item=>titleCase(item.status)],['Registry manager',item=>item.manager||'Not listed'],
      ['Delegated',item=>formatDate(item.delegationDate)],['Nameservers',item=>item.nameserverCount],['DS records',item=>item.dsRecordCount],
      ['Last updated',item=>formatDate(item.lastUpdated)]
    ];
    $('#tld-compare').className='tld-compare-table-wrap';
    $('#tld-compare').innerHTML='<table class="tld-compare-table"><thead><tr><td></td>'+selected.map(item=>'<th>.'+escapeHtml(item.name)+'</th>').join('')+'</tr></thead><tbody>'+
      fields.map(([label,get])=>'<tr><td>'+escapeHtml(label)+'</td>'+selected.map(item=>'<td>'+escapeHtml(get(item))+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
  }

  function setError(message) {
    $('#tld-source-status').textContent='SOURCE UNAVAILABLE';
    $('#tld-source-status').style.color='#e5a995';
    const panel = document.createElement('div');
    panel.className = 'tld-empty';
    panel.setAttribute('role', 'alert');
    const detail = document.createElement('p');
    detail.textContent = message;
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'button secondary';
    retry.textContent = 'Try again';
    retry.addEventListener('click', init);
    const source = document.createElement('a');
    source.href = 'https://www.iana.org/domains/root/db';
    source.target = '_blank';
    source.rel = 'noopener noreferrer';
    source.textContent = 'Open IANA directly ↗';
    panel.append(detail, retry, source);
    $('#tld-results').replaceChildren(panel);
    $('#tld-result-count').textContent='Registry data could not be loaded';
  }

  async function init() {
    try {
      const response=await fetch('/api/tld-registry');
      const contentType=response.headers.get('content-type')||'';
      if(!/json/i.test(contentType)) throw new Error('IANA registry data is temporarily unavailable. Please try again.');
      let payload;
      try { payload=await response.json(); }
      catch (_) { throw new Error('IANA registry data is temporarily unavailable. Please try again.'); }
      if(!response.ok||!payload.ok||!Array.isArray(payload.domains)) throw new Error(payload.error||'Could not load IANA registry data.');
      state.all=payload.domains;
      $('#tld-source-status').textContent='LIVE IANA DATA';
      $('#tld-data-date').textContent=payload.sourceGeneratedAt?formatDate(payload.sourceGeneratedAt.slice(0,10)):'Not provided';
      $('#tld-retrieved-date').textContent=payload.retrievedAt?new Date(payload.retrievedAt).toLocaleString():'Not provided';
      applyFilters();
    } catch(error) { setError(error.message||'Could not load IANA registry data.'); }
  }

  ['#tld-search','#tld-type','#tld-status','#tld-sort'].forEach(selector=>$(selector).addEventListener(selector==='#tld-search'?'input':'change',applyFilters));
  $('#tld-clear').addEventListener('click',()=>{$('#tld-search').value='';$('#tld-type').value='all';$('#tld-status').value='active';$('#tld-sort').value='name';applyFilters();});
  $('#tld-prev').addEventListener('click',()=>{state.page=Math.max(1,state.page-1);renderCards();});
  $('#tld-next').addEventListener('click',()=>{state.page++;renderCards();});
  $('#tld-close-detail').addEventListener('click',()=>{$('#tld-detail-section').hidden=true;});
  $('#tld-clear-compare').addEventListener('click',()=>{state.compare.clear();renderCards();renderCompare();});
  const year=$('#year'); if(year) year.textContent=new Date().getFullYear();
  init();
})();