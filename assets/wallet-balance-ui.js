(() => {
  const form = document.querySelector('#doma-wallet-form');
  const addressInput = document.querySelector('#doma-wallet-input');
  const chainSelect = document.querySelector('#wallet-balance-chain');
  const button = document.querySelector('#wallet-balance-submit');
  const output = document.querySelector('#wallet-balance-result');
  if (!form || !addressInput || !chainSelect || !button || !output) return;

  const chainOptions = Array.from(document.querySelectorAll('[data-chain-choice]'));
  const syncChainOptions = () => {
    for (const option of chainOptions) {
      const active = option.dataset.chainChoice === chainSelect.value;
      option.classList.toggle('is-active', active);
      option.setAttribute('aria-pressed', String(active));
    }
  };
  for (const option of chainOptions) {
    option.addEventListener('click', () => {
      if (option.dataset.chainChoice !== 'ethereum' && option.dataset.chainChoice !== 'base') return;
      chainSelect.value = option.dataset.chainChoice;
      chainSelect.dispatchEvent(new Event('change', { bubbles: true }));
      syncChainOptions();
    });
  }
  chainSelect.addEventListener('change', syncChainOptions);
  syncChainOptions();

  const addressPattern = /^0x[a-fA-F0-9]{40}$/;
  const setMessage = (message, state = 'info') => {
    output.replaceChildren();
    const p = document.createElement('p');
    p.className = 'wallet-balance-message' + (state === 'error' ? ' is-error' : '');
    p.setAttribute('role', state === 'error' ? 'alert' : 'status');
    p.textContent = message;
    output.append(p);
  };

  const renderBalance = data => {
    output.replaceChildren();
    const card = document.createElement('article');
    card.className = 'wallet-balance-card';
    const heading = document.createElement('div');
    heading.className = 'wallet-balance-card-heading';
    const title = document.createElement('div');
    const eyebrow = document.createElement('span');
    eyebrow.className = 'eyebrow';
    eyebrow.textContent = 'NATIVE ASSET BALANCE';
    const h3 = document.createElement('h3');
    h3.textContent = data.chainName + ' · ' + data.asset;
    title.append(eyebrow, h3);
    const status = document.createElement('span');
    status.className = 'wallet-balance-status';
    status.textContent = 'LIVE RPC';
    heading.append(title, status);

    const amount = document.createElement('p');
    amount.className = 'wallet-balance-amount';
    amount.textContent = data.balance + ' ' + data.asset;
    const meta = document.createElement('dl');
    meta.className = 'wallet-balance-meta';
    const rows = [
      ['Network', data.chainName + ' (chain ID ' + data.chainId + ')'],
      ['Wallet', data.address],
      ['Source', 'PublicNode JSON-RPC'],
      ['Checked', new Date(data.checkedAt).toLocaleString()]
    ];
    for (const [label, value] of rows) {
      const wrapper = document.createElement('div');
      const dt = document.createElement('dt');
      const dd = document.createElement('dd');
      dt.textContent = label;
      dd.textContent = value;
      wrapper.append(dt, dd);
      meta.append(wrapper);
    }
    const note = document.createElement('p');
    note.className = 'wallet-balance-note';
    note.textContent = 'Native coin balance only. This does not include ERC-20 tokens, NFTs, transaction history, fiat value, or proof of wallet ownership.';
    card.append(heading, amount, meta, note);
    output.append(card);
  };

  button.addEventListener('click', async () => {
    const address = addressInput.value.trim();
    const chain = chainSelect.value;
    if (!addressPattern.test(address)) {
      setMessage('Enter a valid 0x wallet address to check Ethereum or Base native balance.', 'error');
      addressInput.focus();
      return;
    }
    button.disabled = true;
    button.textContent = 'Checking…';
    setMessage('Requesting a read-only balance from ' + (chain === 'ethereum' ? 'Ethereum' : 'Base') + ' public RPC…');
    try {
      const params = new URLSearchParams({ chain, address });
      const response = await fetch('/api/wallet-balance?' + params.toString(), {
        headers: { Accept: 'application/json' },
        cache: 'no-store'
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.ok || !payload.data) {
        throw new Error(payload?.error || 'Native balance is temporarily unavailable. Please retry.');
      }
      if (addressInput.value.trim() !== address || chainSelect.value !== chain) {
        setMessage('The wallet address or network changed while the request was running. Run the balance check again.');
        return;
      }
      renderBalance(payload.data);
    } catch (error) {
      if (addressInput.value.trim() !== address || chainSelect.value !== chain) {
        setMessage('The wallet address or network changed while the request was running. Run the balance check again.');
      } else {
        setMessage(error.message || 'Native balance is temporarily unavailable. Please retry.', 'error');
      }
    } finally {
      button.disabled = false;
      button.textContent = 'Check native balance';
    }
  });

  form.addEventListener('submit', () => {
    // Keep the existing Doma wallet profile form behavior unchanged.
  });
})();
