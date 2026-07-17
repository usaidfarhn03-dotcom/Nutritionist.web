// admin.js — Pür & Simple admin portal
(function () {
  const API = ''; // same-origin (server serves /admin itself)
  let TOKEN = localStorage.getItem('ps_admin_token') || null;

  // ---------- helpers ----------
  function toast(msg, isError) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.className = 'toast is-visible' + (isError ? ' is-error' : '');
    setTimeout(() => { el.className = 'toast'; }, 2600);
  }

  async function api(path, opts = {}) {
    const headers = opts.headers || {};
    if (!(opts.body instanceof FormData)) headers['Content-Type'] = 'application/json';
    if (TOKEN) headers['Authorization'] = 'Bearer ' + TOKEN;
    const res = await fetch(API + path, { ...opts, headers });
    let data = {};
    try { data = await res.json(); } catch (e) { /* no body */ }
    if (res.status === 401) {
      logout();
      throw new Error('Session expired — please log in again.');
    }
    if (!res.ok) throw new Error(data.error || 'Something went wrong.');
    return data;
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }

  // ---------- auth ----------
  function showApp() {
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('app').classList.add('is-visible');
    loadAll();
  }
  function showLogin() {
    document.getElementById('app').classList.remove('is-visible');
    document.getElementById('loginScreen').style.display = 'flex';
  }
  function logout() {
    TOKEN = null;
    localStorage.removeItem('ps_admin_token');
    showLogin();
  }

  document.getElementById('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const username = document.getElementById('loginUser').value.trim();
    const password = document.getElementById('loginPass').value;
    const errEl = document.getElementById('loginError');
    errEl.textContent = '';
    try {
      const data = await api('/api/auth/login', { method: 'POST', body: JSON.stringify({ username, password }) });
      TOKEN = data.token;
      localStorage.setItem('ps_admin_token', TOKEN);
      showApp();
    } catch (err) {
      errEl.textContent = err.message;
    }
  });

  document.getElementById('logoutBtn').addEventListener('click', logout);

  // ---------- nav ----------
  document.querySelectorAll('.nav-item[data-page]').forEach(item => {
    item.addEventListener('click', () => {
      document.querySelectorAll('.nav-item[data-page]').forEach(i => i.classList.remove('active'));
      item.classList.add('active');
      const page = item.dataset.page;
      document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
      document.getElementById('page-' + page).classList.add('active');
    });
  });

  function loadAll() {
    loadMenu();
    loadCoupons();
    loadSettings();
    loadLeads();
    loadNewsletter();
  }

  // ================= MENU =================
  let menuCache = [];

  async function loadMenu() {
    try {
      const data = await api('/api/admin/menu');
      menuCache = data.items;
      renderMenuTable();
    } catch (err) { toast(err.message, true); }
  }

  function renderMenuTable() {
    const tbody = document.querySelector('#menuTable tbody');
    const empty = document.getElementById('menuEmpty');
    tbody.innerHTML = '';
    empty.style.display = menuCache.length ? 'none' : 'block';
    menuCache.forEach(item => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td><img class="thumb" src="${escapeHtml(item.image || '')}" onerror="this.style.opacity=0"></td>
        <td><strong>${escapeHtml(item.name)}</strong>${item.badge ? ` <span class="tag-pill tag-active">${escapeHtml(item.badge)}</span>` : ''}</td>
        <td>${escapeHtml(item.tag)}</td>
        <td>${item.price != null ? '$' + Number(item.price).toFixed(2) : '—'}</td>
        <td><span class="tag-pill ${item.active ? 'tag-active' : 'tag-inactive'}">${item.active ? 'Live' : 'Hidden'}</span></td>
        <td class="row-actions">
          <button class="icon-btn" data-edit="${item.id}">Edit</button>
          <button class="icon-btn" data-delete="${item.id}">Delete</button>
        </td>`;
      tbody.appendChild(tr);
    });
    tbody.querySelectorAll('[data-edit]').forEach(b => b.addEventListener('click', () => openMenuModal(b.dataset.edit)));
    tbody.querySelectorAll('[data-delete]').forEach(b => b.addEventListener('click', () => deleteMenuItem(b.dataset.delete)));
  }

  const menuModalOverlay = document.getElementById('menuModalOverlay');
  const menuForm = document.getElementById('menuForm');

  function openMenuModal(id) {
    document.getElementById('menuFormMsg').textContent = '';
    menuForm.reset();
    const preview = document.getElementById('m_preview');
    preview.style.display = 'none';
    if (id) {
      const item = menuCache.find(i => i.id === id);
      document.getElementById('menuModalTitle').textContent = 'Edit Menu Item';
      document.getElementById('m_id').value = item.id;
      document.getElementById('m_name').value = item.name;
      document.getElementById('m_tag').value = item.tag || '';
      document.getElementById('m_badge').value = item.badge || '';
      document.getElementById('m_price').value = item.price != null ? item.price : '';
      document.getElementById('m_sortOrder').value = item.sortOrder != null ? item.sortOrder : '';
      document.getElementById('m_description').value = item.description || '';
      document.getElementById('m_image').value = item.image || '';
      document.getElementById('m_active').checked = !!item.active;
      if (item.image) { preview.src = item.image; preview.style.display = 'block'; }
    } else {
      document.getElementById('menuModalTitle').textContent = 'Add Menu Item';
      document.getElementById('m_id').value = '';
      document.getElementById('m_active').checked = true;
      document.getElementById('m_sortOrder').value = menuCache.length + 1;
    }
    menuModalOverlay.classList.add('is-visible');
  }
  function closeMenuModal() { menuModalOverlay.classList.remove('is-visible'); }

  document.getElementById('addMenuBtn').addEventListener('click', () => openMenuModal(null));
  document.getElementById('menuModalCancel').addEventListener('click', closeMenuModal);

  document.getElementById('m_imageFile').addEventListener('change', (e) => {
    const file = e.target.files[0];
    const preview = document.getElementById('m_preview');
    if (file) {
      preview.src = URL.createObjectURL(file);
      preview.style.display = 'block';
    }
  });

  menuForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = document.getElementById('menuFormMsg');
    msg.textContent = '';
    const saveBtn = menuForm.querySelector('button[type="submit"]');
    saveBtn.disabled = true;
    try {
      let imageUrl = document.getElementById('m_image').value.trim();
      const file = document.getElementById('m_imageFile').files[0];
      if (file) {
        const fd = new FormData();
        fd.append('image', file);
        const uploadRes = await api('/api/admin/upload', { method: 'POST', body: fd });
        imageUrl = uploadRes.url;
      }
      const id = document.getElementById('m_id').value;
      const payload = {
        name: document.getElementById('m_name').value.trim(),
        tag: document.getElementById('m_tag').value.trim(),
        badge: document.getElementById('m_badge').value.trim(),
        price: document.getElementById('m_price').value,
        sortOrder: document.getElementById('m_sortOrder').value || undefined,
        description: document.getElementById('m_description').value.trim(),
        image: imageUrl,
        active: document.getElementById('m_active').checked
      };
      if (id) {
        await api('/api/admin/menu/' + id, { method: 'PUT', body: JSON.stringify(payload) });
        toast('Menu item updated.');
      } else {
        await api('/api/admin/menu', { method: 'POST', body: JSON.stringify(payload) });
        toast('Menu item added.');
      }
      closeMenuModal();
      loadMenu();
    } catch (err) {
      msg.textContent = err.message;
    } finally {
      saveBtn.disabled = false;
    }
  });

  async function deleteMenuItem(id) {
    if (!confirm('Delete this menu item? This cannot be undone.')) return;
    try {
      await api('/api/admin/menu/' + id, { method: 'DELETE' });
      toast('Menu item deleted.');
      loadMenu();
    } catch (err) { toast(err.message, true); }
  }

  // ================= COUPONS =================
  let couponCache = [];

  async function loadCoupons() {
    try {
      const data = await api('/api/admin/coupons');
      couponCache = data.coupons;
      renderCouponTable();
    } catch (err) { toast(err.message, true); }
  }

  function renderCouponTable() {
    const tbody = document.querySelector('#couponTable tbody');
    const empty = document.getElementById('couponEmpty');
    tbody.innerHTML = '';
    empty.style.display = couponCache.length ? 'none' : 'block';
    couponCache.forEach(c => {
      const discount = c.type === 'percent' ? `${c.value}%` : `$${Number(c.value).toFixed(2)}`;
      const uses = c.usageLimit ? `${c.timesUsed}/${c.usageLimit}` : `${c.timesUsed}`;
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td><strong>${escapeHtml(c.code)}</strong><br><small class="hint">${escapeHtml(c.description || '')}</small></td>
        <td>${discount} off</td>
        <td>${c.expiresAt ? new Date(c.expiresAt).toLocaleDateString() : 'Never'}</td>
        <td>${uses}</td>
        <td><span class="tag-pill ${c.active ? 'tag-active' : 'tag-inactive'}">${c.active ? 'Active' : 'Inactive'}</span></td>
        <td class="row-actions">
          <button class="icon-btn" data-edit="${c.id}">Edit</button>
          <button class="icon-btn" data-delete="${c.id}">Delete</button>
        </td>`;
      tbody.appendChild(tr);
    });
    tbody.querySelectorAll('[data-edit]').forEach(b => b.addEventListener('click', () => openCouponModal(b.dataset.edit)));
    tbody.querySelectorAll('[data-delete]').forEach(b => b.addEventListener('click', () => deleteCoupon(b.dataset.delete)));
  }

  const couponModalOverlay = document.getElementById('couponModalOverlay');
  const couponForm = document.getElementById('couponForm');

  function openCouponModal(id) {
    document.getElementById('couponFormMsg').textContent = '';
    couponForm.reset();
    if (id) {
      const c = couponCache.find(x => x.id === id);
      document.getElementById('couponModalTitle').textContent = 'Edit Coupon';
      document.getElementById('c_id').value = c.id;
      document.getElementById('c_code').value = c.code;
      document.getElementById('c_description').value = c.description || '';
      document.getElementById('c_type').value = c.type;
      document.getElementById('c_value').value = c.value;
      document.getElementById('c_expiresAt').value = c.expiresAt ? c.expiresAt.slice(0, 10) : '';
      document.getElementById('c_usageLimit').value = c.usageLimit != null ? c.usageLimit : '';
      document.getElementById('c_active').checked = !!c.active;
    } else {
      document.getElementById('couponModalTitle').textContent = 'Add Coupon';
      document.getElementById('c_id').value = '';
      document.getElementById('c_active').checked = true;
    }
    couponModalOverlay.classList.add('is-visible');
  }
  function closeCouponModal() { couponModalOverlay.classList.remove('is-visible'); }

  document.getElementById('addCouponBtn').addEventListener('click', () => openCouponModal(null));
  document.getElementById('couponModalCancel').addEventListener('click', closeCouponModal);

  couponForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = document.getElementById('couponFormMsg');
    msg.textContent = '';
    try {
      const id = document.getElementById('c_id').value;
      const payload = {
        code: document.getElementById('c_code').value.trim(),
        description: document.getElementById('c_description').value.trim(),
        type: document.getElementById('c_type').value,
        value: document.getElementById('c_value').value,
        expiresAt: document.getElementById('c_expiresAt').value || null,
        usageLimit: document.getElementById('c_usageLimit').value || '',
        active: document.getElementById('c_active').checked
      };
      if (id) {
        await api('/api/admin/coupons/' + id, { method: 'PUT', body: JSON.stringify(payload) });
        toast('Coupon updated.');
      } else {
        await api('/api/admin/coupons', { method: 'POST', body: JSON.stringify(payload) });
        toast('Coupon created.');
      }
      closeCouponModal();
      loadCoupons();
    } catch (err) {
      msg.textContent = err.message;
    }
  });

  async function deleteCoupon(id) {
    if (!confirm('Delete this coupon?')) return;
    try {
      await api('/api/admin/coupons/' + id, { method: 'DELETE' });
      toast('Coupon deleted.');
      loadCoupons();
    } catch (err) { toast(err.message, true); }
  }

  // ================= SETTINGS =================
  async function loadSettings() {
    try {
      const data = await api('/api/settings');
      const s = data.settings || {};
      document.getElementById('s_heroEyebrow').value = s.heroEyebrow || '';
      document.getElementById('s_heroTitle').value = s.heroTitle || '';
      document.getElementById('s_heroSubtitle').value = s.heroSubtitle || '';
      document.getElementById('s_heroImage').value = s.heroImage || '';
      document.getElementById('s_menuEyebrow').value = s.menuEyebrow || '';
      document.getElementById('s_menuTitle').value = s.menuTitle || '';
      document.getElementById('s_menuSubtitle').value = s.menuSubtitle || '';
      document.getElementById('s_orderUrl').value = s.orderUrl || '';
    } catch (err) { toast(err.message, true); }
  }

  document.getElementById('settingsForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = document.getElementById('settingsMsg');
    msg.textContent = '';
    try {
      const payload = {
        heroEyebrow: document.getElementById('s_heroEyebrow').value,
        heroTitle: document.getElementById('s_heroTitle').value,
        heroSubtitle: document.getElementById('s_heroSubtitle').value,
        heroImage: document.getElementById('s_heroImage').value,
        menuEyebrow: document.getElementById('s_menuEyebrow').value,
        menuTitle: document.getElementById('s_menuTitle').value,
        menuSubtitle: document.getElementById('s_menuSubtitle').value,
        orderUrl: document.getElementById('s_orderUrl').value
      };
      await api('/api/admin/settings', { method: 'PUT', body: JSON.stringify(payload) });
      msg.textContent = 'Saved!';
      toast('Site content updated.');
      setTimeout(() => { msg.textContent = ''; }, 2000);
    } catch (err) {
      toast(err.message, true);
    }
  });

  // ================= LEADS =================
  async function loadLeads() {
    try {
      const data = await api('/api/admin/leads');
      renderLeadsTable(data.leads);
    } catch (err) { toast(err.message, true); }
  }

  function renderLeadsTable(leads) {
    const tbody = document.querySelector('#leadsTable tbody');
    const empty = document.getElementById('leadsEmpty');
    tbody.innerHTML = '';
    empty.style.display = leads.length ? 'none' : 'block';
    leads.forEach(l => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td><span class="tag-pill tag-active">${escapeHtml(l.type)}</span></td>
        <td>${escapeHtml(l.name)}</td>
        <td>${escapeHtml(l.email)}</td>
        <td>${escapeHtml(l.phone)}</td>
        <td>${escapeHtml(l.message)}</td>
        <td>
          <select data-status="${l.id}">
            <option value="new" ${l.status === 'new' ? 'selected' : ''}>New</option>
            <option value="contacted" ${l.status === 'contacted' ? 'selected' : ''}>Contacted</option>
            <option value="closed" ${l.status === 'closed' ? 'selected' : ''}>Closed</option>
          </select>
        </td>
        <td><button class="icon-btn" data-delete="${l.id}">Delete</button></td>`;
      tbody.appendChild(tr);
    });
    tbody.querySelectorAll('[data-status]').forEach(sel => sel.addEventListener('change', async () => {
      try {
        await api('/api/admin/leads/' + sel.dataset.status, { method: 'PUT', body: JSON.stringify({ status: sel.value }) });
        toast('Lead status updated.');
      } catch (err) { toast(err.message, true); }
    }));
    tbody.querySelectorAll('[data-delete]').forEach(b => b.addEventListener('click', async () => {
      if (!confirm('Delete this lead?')) return;
      try {
        await api('/api/admin/leads/' + b.dataset.delete, { method: 'DELETE' });
        toast('Lead deleted.');
        loadLeads();
      } catch (err) { toast(err.message, true); }
    }));
  }

  // ================= NEWSLETTER =================
  async function loadNewsletter() {
    try {
      const data = await api('/api/admin/newsletter');
      const tbody = document.querySelector('#newsletterTable tbody');
      const empty = document.getElementById('newsletterEmpty');
      tbody.innerHTML = '';
      empty.style.display = data.subscribers.length ? 'none' : 'block';
      data.subscribers.forEach(s => {
        const tr = document.createElement('tr');
        tr.innerHTML = `<td>${escapeHtml(s.firstName)}</td><td>${escapeHtml(s.email)}</td><td>${escapeHtml(s.state)}</td><td>${new Date(s.createdAt).toLocaleDateString()}</td>`;
        tbody.appendChild(tr);
      });
    } catch (err) { toast(err.message, true); }
  }

  // ================= ACCOUNT =================
  document.getElementById('passwordForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = document.getElementById('pwMsg');
    msg.textContent = '';
    msg.style.color = '';
    try {
      await api('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({
          currentPassword: document.getElementById('pw_current').value,
          newPassword: document.getElementById('pw_new').value
        })
      });
      msg.style.color = 'var(--green)';
      msg.textContent = 'Password updated.';
      document.getElementById('passwordForm').reset();
    } catch (err) {
      msg.textContent = err.message;
    }
  });

  // ---------- boot ----------
  if (TOKEN) {
    api('/api/auth/me').then(showApp).catch(showLogin);
  } else {
    showLogin();
  }
})();
