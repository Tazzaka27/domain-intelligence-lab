(() => {
  const form = document.querySelector('#doma-wallet-form');
  const addressInput = document.querySelector('#doma-wallet-input');
  const chainSelect = document.querySelector('#wallet-balance-chain');
  const button = document.querySelector('#wallet-balance-submit');
  const output = document.querySelector('#wallet-balance-result');
  if (!form || !addressInput || !chainSelect || !button || !output) return;

  const modeOptions = Array.from(document.querySelectorAll('[data-wallet-mode-choice]'));
  const domaResult = document.querySelector('#doma-wallet-result');
  const domaSubmit = document.querySelector('#doma-wallet-button');
  const evmTools = document.querySelector('#wallet-evm-tools');
  const domainTools = document.querySelector('#wallet-domain-tools');
  const activeNetworkLabel = document.querySelector('#wallet-active-network');
  let walletMode = 'doma';
  const syncWalletMode = () => {
    for (const option of modeOptions) {
      const active = option.dataset.walletModeChoice === walletMode;
      option.classList.toggle('is-active', active);
      option.setAttribute('aria-pressed', String(active));
    }
    const isDoma = walletMode === 'doma';
    if (evmTools) evmTools.hidden = isDoma;
    if (domainTools) domainTools.hidden = isDoma;
    if (domaResult) domaResult.hidden = !isDoma;
    if (domaSubmit) domaSubmit.hidden = !isDoma;
    if (activeNetworkLabel) activeNetworkLabel.textContent = walletMode === 'doma'
      ? 'Doma selected · wallet profile, rank and indexed activity'
      : walletMode === 'base'
        ? 'Base selected · native ETH balance and Basenames lookup'
        : 'Ethereum selected · native ETH balance and ENS lookup';
    if (isDoma) return;
    const balanceOutput = document.querySelector('#wallet-balance-result');
    const namesOutput = document.querySelector('#wallet-names-result');
    if (balanceOutput) {
      balanceOutput.replaceChildren();
      const message = document.createElement('p');
      message.className = 'wallet-balance-message';
      message.textContent = 'Choose Check native balance to query the selected network.';
      balanceOutput.append(message);
    }
    if (namesOutput) {
      namesOutput.replaceChildren();
      const message = document.createElement('p');
      message.className = 'wallet-names-message';
      message.textContent = 'Choose Find associated names to query the selected network.';
      namesOutput.append(message);
    }
  };
  for (const option of modeOptions) {
    option.addEventListener('click', () => {
      const mode = option.dataset.walletModeChoice;
      if (!['doma', 'ethereum', 'base'].includes(mode)) return;
      walletMode = mode;
      if (mode !== 'doma') {
        chainSelect.value = mode;
        chainSelect.dispatchEvent(new Event('change', { bubbles: true }));
      }
      syncWalletMode();
    });
  }
  chainSelect.addEventListener('change', () => {
    if (walletMode !== 'doma') walletMode = chainSelect.value;
    syncWalletMode();
  });
  syncWalletMode();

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
