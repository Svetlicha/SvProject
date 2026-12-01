(function (root) {
  'use strict';

  function parseReport(workbook, xlsx) {
    const results = [];
    const metrics = { 'стаи': 'room', 'леглодни': 'guest', 'приходи': 'revenue' };
    for (const sheetName of workbook.SheetNames) {
      const rows = xlsx.utils.sheet_to_json(workbook.Sheets[sheetName], { header: 1, raw: true, defval: '' });
      let columns = [], active = false;
      const found = new Map();
      for (const row of rows) {
        const header = row.map((cell, index) => {
          const match = String(cell).trim().match(/^(20\d{2})[\/.\-](0?[1-9]|1[0-2])$/);
          return match ? { index, year: Number(match[1]), month: Number(match[2]) } : null;
        }).filter(Boolean);
        if (header.length && row.some(cell => String(cell).trim().toLowerCase() === 'показател')) {
          columns = header;
          continue;
        }
        const grand = row.some(cell => String(cell).trim().toLowerCase() === 'grand total');
        if (grand) active = true;
        if (!active || !columns.length) continue;
        const metricIndex = row.findIndex(cell => Object.prototype.hasOwnProperty.call(metrics, String(cell).trim().toLowerCase()));
        if (metricIndex < 0) {
          if (row.some(cell => String(cell).trim().toLowerCase() === 'adr')) active = false;
          continue;
        }
        const metric = metrics[String(row[metricIndex]).trim().toLowerCase()];
        for (const col of columns) {
          const raw = row[col.index];
          const value = raw === '' || raw === null || raw === undefined ? 0 : (typeof raw === 'number' ? raw : Number(String(raw).replace(/\s/g, '').replace(',', '.')));
          if (!Number.isFinite(value) || value < 0) throw new Error('Невалидна стойност в Grand Total.');
          const key = `${col.year}-${String(col.month).padStart(2, '0')}`;
          const entry = found.get(key) || { year: col.year, month: col.month };
          if (entry[metric] !== undefined && entry[metric] !== value) throw new Error('Открити са различни стойности за един и същ месец.');
          entry[metric] = value;
          found.set(key, entry);
        }
      }
      if (found.size) results.push(...found.values());
    }
    if (!results.length || results.some(item => ['room', 'guest', 'revenue'].some(metric => item[metric] === undefined))) {
      throw new Error('Не са намерени всички стойности Стаи, Леглодни и Приходи в Grand Total.');
    }
    const keys = new Set(results.map(item => `${item.year}-${item.month}`));
    if (keys.size !== results.length) throw new Error('Открити са повтарящи се месеци в различни листове.');
    return results.sort((a, b) => a.year - b.year || a.month - b.month);
  }
  root.NightsReportImport = { parseReport };
})(typeof globalThis === 'undefined' ? window : globalThis);
