(function () {
  'use strict';
  const types = {
    discounts: ['Отстъпки', 'percent'], nights: ['Нощувки · Pickup', 'bed-double'],
    advertisements: ['Реклами', 'megaphone'], tasks: ['Задачи', 'list-todo']
  };
  const button = document.getElementById('changesBtn');
  const count = document.getElementById('changesCount');
  const panel = document.createElement('dialog');
  panel.id = 'changesPanel';
  panel.setAttribute('aria-labelledby', 'changesTitle');
  panel.innerHTML = `
    <div class="changes-head">
      <div><h2 id="changesTitle">Промени</h2><p id="changesSummary" aria-live="polite"></p></div>
      <button type="button" class="icon-btn" data-close title="Затвори" aria-label="Затвори"><i data-lucide="x"></i></button>
    </div>
    <div class="changes-filters">
      <select aria-label="Хотел" data-hotel></select>
      <select aria-label="Раздел" data-type><option value="">Всички раздели</option>
        ${Object.entries(types).map(([key,[label]])=>`<option value="${key}">${label}</option>`).join('')}
      </select>
      <div class="changes-tabs" role="group" aria-label="Преглед">
        <button type="button" data-unread="false" aria-pressed="true">Всички</button>
        <button type="button" data-unread="true" aria-pressed="false">Непрегледани</button>
      </div>
    </div>
    <div class="changes-list"></div>
    <div class="changes-footer"><span data-visible></span><button type="button" data-mark>Отбележи видимите като прегледани</button></div>`;
  document.body.append(panel);
  const find = selector => panel.querySelector(selector);
  const list = find('.changes-list');
  const hotels = find('[data-hotel]');
  const type = find('[data-type]');
  let onlyUnread = false, entries = [], visible = [], timer;
  const dateLabel = iso => formatHotelNightsImportDate(iso);

  // Compare saved weeks, not the order of buttons in the sidebar.
  function discountChanges(week, previous, hotel, name) {
    if (!previous) return [];
    const same = (items, source) => items.find(item=>item.id===source.id) ||
      items.find(item=>source.name?.trim() && item.name?.trim().toLowerCase()===source.name.trim().toLowerCase());
    const oldHotel = same(previous.hotels, hotel);
    if (!oldHotel) return [];
    const changes = [];
    for (const channel of hotel.subsections) {
      const old = same(oldHotel.subsections, channel);
      if (!old) continue;
      const remaining = old.periods.slice();
      for (const period of channel.periods) {
        if (!period.fromDate || !period.toDate || period.discount === '') continue;
        const index = remaining.findIndex(p=>p.fromDate===period.fromDate && p.toDate===period.toDate);
        const before = index < 0 ? null : remaining.splice(index,1)[0].discount;
        if (before !== null && Number(before) === Number(period.discount) && before !== '') continue;
        const delta = before === null || before === '' ? null : Number(period.discount)-Number(before);
        const title = channel.name + ': ' + (delta === null ? 'Нова отстъпка ' : before+'% → ') + period.discount+'%';
        changes.push({
          kind:'discounts', hotel:hotel.id, name, channel:channel.id, period:period.id, date:week.startDate,
          key:JSON.stringify(['discount',week.id,hotel.id,channel.id,period.fromDate,period.toDate,before,period.discount]),
          title, delta:delta===null?'':(delta>0?'+':'')+formatHotelNightsNumber(delta)+' п.п.',
          detail:dateLabel(period.fromDate)+' – '+dateLabel(period.toDate),
          context:'Седмици: '+dateLabel(previous.startDate)+' → '+dateLabel(week.startDate)
        });
      }
    }
    return changes;
  }

  function pickupChanges(hotel, name) {
    const years = new Set();
    for (const daily of [hotel.roomNightsDaily,hotel.guestNightsDaily,hotel.revenueDaily]) {
      for (const key of Object.keys(daily||{})) {
        const year = Number(hotelNightsRecordTargetMonthFromKey(key).slice(0,4));
        if (year) years.add(year);
      }
    }
    const changes = [];
    for (const year of years) {
      const report = hotelNightsPickupHistory(hotel,year)[0];
      if (!report?.previousDate) continue;
      const metrics = report.metrics.filter(item=>item.values);
      if (!metrics.length) continue;
      changes.push({
        kind:'nights', hotel:hotel.id, name, year, date:report.date,
        key:JSON.stringify(['pickup',hotel.id,year,report.previousDate,report.date,metrics.map(item=>item.values)]),
        title:'Общ Pickup · '+year,
        detail:dateLabel(report.previousDate)+' → '+dateLabel(report.date)+' · '+(report.monthCount===1?'1 сравним месец':report.monthCount+' сравними месеца'),
        metrics
      });
    }
    return changes;
  }

  function collect() {
    const weeks = state.weeks.slice().sort((a,b)=>b.startDate.localeCompare(a.startDate));
    const week = weeks[0];
    if (!week) return [];
    const previous = weeks.find(w=>w.startDate<week.startDate);
    const today = todayISO(), since = toISODate(addDays(parseISODate(today),-7));
    const changes = [];
    week.hotels.forEach((hotel,index)=>{
      const name = hotel.name.trim() || 'Хотел '+(index+1);
      changes.push(...discountChanges(week,previous,hotel,name),...pickupChanges(hotel,name));
      for (const ad of hotel.advertisements||[]) {
        const urgent = advertisementIsExpiring(ad);
        if (!urgent && (ad.toDate<today || ad.updatedAt?.slice(0,10)<since)) continue;
        const task = findAdvertisementExpiryTask(ad.id)?.task;
        changes.push({
          kind:'advertisements', hotel:hotel.id, name, ad:ad.id, date:ad.toDate, urgent,
          key:JSON.stringify(['ad',hotel.id,ad.id,ad.updatedAt,urgent?ad.toDate:'',task?.done===true]),
          title:ad.title||'Реклама', detail:advertisementStatusLabel(ad)+' · до '+dateLabel(ad.toDate),
          context:task?(task.done?'Задачата е изпълнена':'Отворена задача за рекламата'):''
        });
      }
    });
    for (const [date,tasks] of Object.entries(state.tasksByDate||{})) {
      for (const task of tasks) {
        if (task.done || task.autoSource==='advertisementExpiry' || !task.text.trim()) continue;
        const urgent = date<=today;
        if (!urgent && task.updatedAt?.slice(0,10)<since) continue;
        changes.push({
          kind:'tasks', name:'Общи задачи', hotel:'', date, urgent, task:task.id,
          key:JSON.stringify(['task',task.id,date,task.updatedAt,urgent]),
          title:task.text, detail:(date<today?'Просрочена':date===today?'Днес':'Срок')+' · '+dateLabel(date)
        });
      }
    }
    const seen = new Set();
    return changes.filter(item=>!seen.has(item.key) && seen.add(item.key))
      .sort((a,b)=>Number(!!b.urgent)-Number(!!a.urgent) ||
        (a.urgent ? a.date.localeCompare(b.date) : a.name.localeCompare(b.name,'bg')||b.date.localeCompare(a.date)));
  }

  function renderList() {
    const reviewed = new Set(state.reviewedChanges);
    const unread = entries.filter(item=>!reviewed.has(item.key)).length;
    count.textContent = unread;
    button.setAttribute('aria-label','Промени: '+unread+' непрегледани');
    if (!panel.open) return;
    find('#changesSummary').textContent = unread+' непрегледани · '+entries.filter(item=>item.urgent).length+' спешни';
    visible = entries.filter(item=>(!hotels.value||(item.hotel||'general')===hotels.value) &&
      (!type.value||item.kind===type.value) && (!onlyUnread||!reviewed.has(item.key)));
    let group = '';
    list.innerHTML = visible.map((item,index)=>{
      const [label,icon] = types[item.kind];
      const read = reviewed.has(item.key);
      const heading = item.urgent?'Спешни':item.name;
      const separator = group===heading?'':`<h3>${escapeHtml(heading)}</h3>`;
      group = heading;
      const values = item.metrics?.map(({metric,values})=>`<span>${metric.label} ${hotelNightsPickupChange(values,metric)}${metric.key==='revenue'?' €':''}</span>`).join('')||'';
      return `${separator}<article data-kind="${item.kind}" class="${read?'reviewed':''}">
        <button class="changes-entry" type="button" data-open="${index}">
          <span class="changes-symbol"><i data-lucide="${icon}" aria-hidden="true"></i></span>
          <span class="changes-copy"><small>${escapeHtml(label)}${item.urgent&&item.hotel?' · '+escapeHtml(item.name):''}</small>
            <strong>${escapeHtml(item.title)} ${item.delta?`<span class="${item.delta.startsWith('+')?'hotel-pickup-positive':'hotel-pickup-negative'}">${escapeHtml(item.delta)}</span>`:''}</strong>
            <span class="changes-detail">${escapeHtml(item.detail)}</span>
            ${item.context?`<span class="changes-detail">${escapeHtml(item.context)}</span>`:''}
            ${values?`<span class="changes-metrics">${values}</span>`:''}
          </span><i data-lucide="chevron-right" aria-hidden="true"></i>
        </button>
        <button class="changes-check icon-btn" type="button" data-read="${index}" aria-pressed="${read}"
          title="${read?'Върни в непрегледани':'Отбележи като прегледано'}" aria-label="Прегледано: ${escapeAttr(item.title)}"><i data-lucide="check" aria-hidden="true"></i></button>
      </article>`;
    }).join('') || '<div class="empty">Няма промени за този избор.</div>';
    find('[data-visible]').textContent = visible.length+' показани';
    find('[data-mark]').disabled = visible.every(item=>reviewed.has(item.key));
    window.lucide?.createIcons({root:panel});
  }

  function refresh() {
    entries = collect();
    if (panel.open) {
      const selection = hotels.value;
      hotels.replaceChildren(new Option('Всички хотели',''));
      const names = new Map(entries.filter(item=>item.hotel).map(item=>[item.hotel,item.name]));
      names.forEach((name,id)=>hotels.add(new Option(name,id)));
      if (entries.some(item=>!item.hotel)) hotels.add(new Option('Общи задачи','general'));
      hotels.value = [...hotels.options].some(option=>option.value===selection)?selection:'';
    }
    renderList();
  }

  function scheduleRefresh() {
    clearTimeout(timer);
    timer = setTimeout(refresh,250);
  }

  function review(items, checked) {
    const reviews = new Set(state.reviewedChanges);
    items.forEach(item=>checked?reviews.add(item.key):reviews.delete(item.key));
    state.reviewedChanges = [...reviews].slice(-2000);
    saveStateSafe({skipWorkFormSync:true});
    renderList();
  }

  function openEntry(item) {
    panel.close();
    const week = state.weeks.slice().sort((a,b)=>b.startDate.localeCompare(a.startDate))[0];
    if (!week) return;
    if (item.hotel && getActiveWeek()!==week) {
      activeWeekId = week.id;
      render();
    }
    const hotel = week.hotels.find(h=>h.id===item.hotel);
    if(item.hotel&&!hotel)return;
    let target;
    if (item.kind==='nights') {
      hotelNightsYear = item.year;
      setHotelNightsPreviewRecord(hotel.id,item.year,'pickup',item.date);
      selectHotelNightsHotel(hotel.id);
      setSectionOpen('nights',true);
      target = document.querySelector('[data-hotel-pickup-summary]');
    } else if (item.kind==='discounts') {
      selectHotel(hotel.id);
      selectSubsection(item.channel);
      setSectionOpen('discounts',true);
      target = document.querySelector('[data-period-row="'+CSS.escape(item.period)+'"]');
    } else if (item.kind==='advertisements') {
      week.selectedAdvertisementsHotelId = hotel.id;
      advertisementEditingId = null;
      setSectionOpen('advertisements',true);
      renderAdvertisements();
      target = document.querySelector('.advertisement-ad-button[data-advertisement-edit="'+CSS.escape(item.ad)+'"]');
    } else {
      setSectionOpen('tasks',true);
      setTasksSelectedDate(item.date);
      target = document.querySelector('[data-change-task="'+CSS.escape(item.task)+'"]');
    }
    if (target) {
      target.classList.add('changes-target');
      setTimeout(()=>target.classList.remove('changes-target'),2200);
      scrollQuickSectionTarget(target);
    } else openQuickSection(item.kind);
  }

  button.addEventListener('click',()=>{panel.showModal();refresh();});
  find('[data-close]').onclick = ()=>panel.close();
  hotels.onchange = type.onchange = renderList;
  find('[data-mark]').onclick = ()=>review(visible,true);
  panel.querySelectorAll('[data-unread]').forEach(tab=>tab.onclick=()=>{
    onlyUnread = tab.dataset.unread==='true';
    panel.querySelectorAll('[data-unread]').forEach(option=>option.setAttribute('aria-pressed',String(option===tab)));
    renderList();
  });
  list.onclick = event=>{
    const control=event.target.closest('button');
    if (!control) return;
    if (control.dataset.read!==undefined) review([visible[control.dataset.read]],control.getAttribute('aria-pressed')!=='true');
    else if (control.dataset.open!==undefined) openEntry(visible[control.dataset.open]);
  };
  window.SVChanges = {scheduleRefresh};
})();
