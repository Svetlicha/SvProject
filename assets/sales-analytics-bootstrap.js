'use strict';
(() => {
  const byId = id => document.getElementById(id);
  const shell = byId('appShell'), gate = byId('analyticsGate'), app = byId('analyticsApp');
  const message = byId('gateMessage'), error = byId('gateError'), input = byId('privateDataInput');
  const update = byId('updateAnalytics');
  const local = location.protocol === 'file:' || ['localhost','127.0.0.1','[::1]'].includes(location.hostname);
  const codes = ['ALG','GRV','STM','AZR','MLN-S','MLN-W'];
  let cloud = null, version = null;

  function validate(data) {
    if (!data?.hotels || !codes.every(code => {
      const hotel = data.hotels[code];
      const snapshots = Object.entries(hotel?.snapshots || {});
      return snapshots.length && snapshots.length === hotel.dates &&
        snapshots.every(([date, report]) => /^\d{4}-\d{2}-\d{2}$/.test(date) &&
          Number.isInteger(report?.season) && report.monthly && report.partner);
    })) throw new Error('Невалиден архив Sales Analytics.');
    return data;
  }

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = src;
      script.onload = resolve;
      script.onerror = reject;
      document.body.appendChild(script);
    });
  }

  async function activate(data) {
    byId('data').textContent = JSON.stringify(validate(data));
    await loadScript('assets/sales-analytics.js?v=season-result-1');
    byId('data').textContent = '';
    gate.hidden = true;
    app.hidden = false;
    update.hidden = !cloud;
    if (cloud) byId('analyticsStatus').textContent = '● Supabase';
    window.dispatchEvent(new Event('resize'));
  }

  async function compress(data) {
    const stream = new Blob([JSON.stringify(data)]).stream().pipeThrough(new CompressionStream('gzip'));
    const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
    let binary = '';
    for (let i = 0; i < bytes.length; i += 32768) binary += String.fromCharCode(...bytes.subarray(i, i + 32768));
    return btoa(binary);
  }

  async function unpack(archive) {
    const bytes = Uint8Array.from(atob(archive), c => c.charCodeAt(0));
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    return validate(await new Response(stream).json());
  }

  async function readArchive() {
    const { data, error } = await cloud.client.from('sales_analytics').select('archive,updated_at')
      .eq('owner_id', cloud.owner).maybeSingle();
    if (error) throw error;
    return data;
  }

  window.openSalesAnalytics = async (client, owner) => {
    cloud = { client, owner };
    try {
      const row = await readArchive();
      if (row) {
        version = row.updated_at;
        await activate(await unpack(row.archive));
      } else {
        message.textContent = 'Избери sales-analytics.local.json, за да запазиш справките в личния си профил в Supabase.';
        input.hidden = false;
      }
    } catch (reason) {
      message.textContent = 'Справките не са заредени.';
      error.textContent = reason.code === 'PGRST205'
        ? 'Таблицата за Sales Analytics още не е създадена в Supabase.'
        : 'Провери връзката със Supabase и презареди страницата.';
      input.hidden = true;
    }
  };

  async function upload(data) {
    const archive = await compress(data);
    const table = cloud.client.from('sales_analytics');
    const query = version
      ? table.update({ archive }).eq('owner_id', cloud.owner).eq('updated_at', version)
      : table.insert({ owner_id: cloud.owner, archive });
    const result = await query.select('updated_at').single();
    if (result.error) throw new Error('Записът не е потвърден. Презареди страницата и провери за по-нова версия.');
    const saved = await readArchive();
    if (saved?.archive !== archive) throw new Error('Неуспешна проверка на записа. Презареди страницата.');
    version = saved.updated_at;
  }

  update.onclick = () => input.click();
  input.onchange = async () => {
    const file = input.files[0];
    if (!file) return;
    input.disabled = update.disabled = true;
    error.textContent = '';
    try {
      const data = validate(JSON.parse(await file.text()));
      if (!cloud) return await activate(data);
      if (version && !confirm('Да заменя ли текущия архив на Sales Analytics в Supabase с избрания файл?')) return;
      const status = app.hidden ? message : byId('analyticsStatus');
      status.textContent = 'Записвам и проверявам архива в Supabase…';
      await upload(data);
      if (app.hidden) await activate(data);
      else location.reload();
    } catch (reason) {
      const text = reason instanceof SyntaxError ? 'Невалиден JSON файл.' : reason.message || 'Неуспешно зареждане.';
      if (app.hidden) error.textContent = text;
      else { byId('analyticsStatus').textContent = '● Supabase'; alert(text); }
    } finally {
      input.value = '';
      input.disabled = update.disabled = false;
    }
  };

  async function boot() {
    if (local) {
      shell.hidden = false;
      shell.removeAttribute('inert');
      if (location.protocol !== 'file:') {
        try {
          const response = await fetch('data/sales-analytics.local.json', { cache: 'no-store' });
          if (response.ok) return await activate(await response.json());
        } catch { /* Allow manual selection if the offline file is absent. */ }
      }
      message.textContent = 'Избери локален JSON файл. Данните остават в браузъра.';
      input.hidden = false;
      return;
    }
    document.body.classList.add('sv-auth-pending');
    byId('svLoginGate').hidden = false;
    await loadScript('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.57.4/dist/umd/supabase.min.js');
    await loadScript('https://unpkg.com/lucide@0.468.0/dist/umd/lucide.min.js').catch(() => {});
    await loadScript('assets/supabase-config.js?v=20260823-1');
    await loadScript('assets/supabase-auth.js?v=sales-cloud-1');
  }
  boot().catch(() => { byId('svLoginError').textContent = 'Неуспешно зареждане. Провери връзката и презареди.'; });
  if (document.referrer.endsWith('/mobile.html')) document.querySelectorAll('.back-link').forEach(x => x.href = 'mobile.html');
})();
