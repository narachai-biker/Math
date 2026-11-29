/* กราฟผลสัมฤทธิ์ (Chart.js 4.4.1)
 * สีแบ่งตามกลุ่มเกรด (ตรวจด้วย validate_palette แล้ว: CVD และ normal-vision ผ่าน)
 * สีอ่อนตัดกับพื้นหลังต่ำกว่า 3:1 จึงมีคำอธิบายสีและตารางข้อมูลประกอบทุกกราฟ
 */
var GRADE_GROUPS = [
  { key: 'top', label: 'ได้ 3 ขึ้นไป', keys: ['g4', 'g35', 'g3'], color: '#00806C' },
  { key: 'mid', label: 'ได้ 2–2.5', keys: ['g25', 'g2'], color: '#2EB89A' },
  { key: 'low', label: 'ต่ำกว่า 2', keys: ['g15', 'g1', 'g0'], color: '#E8871E' },
  { key: 'na', label: 'ร / มส', keys: ['gR', 'gMS'], color: '#8E9B99' },
];
var GRADE_KEYS = ['g4', 'g35', 'g3', 'g25', 'g2', 'g15', 'g1', 'g0', 'gR', 'gMS'];
var GRADE_LABELS = ['4', '3.5', '3', '2.5', '2', '1.5', '1', '0', 'ร', 'มส'];
var COMPARE_COLOR = '#E8871E';
var MAIN_COLOR = '#00806C';
var CHART_TEXT = '#1F3B37';
var CHART_MUTED = '#5E7C77';
var CHART_GRID = '#E3F0EC';

function gradeGroupOf(key) {
  return GRADE_GROUPS.filter(function (g) { return g.keys.indexOf(key) >= 0; })[0];
}

function chartsAvailable() {
  return typeof window.Chart === 'function';
}

function chartDefaults() {
  if (!chartsAvailable() || chartDefaults.done) return;
  chartDefaults.done = true;
  Chart.defaults.font.family = "'Prompt', system-ui, sans-serif";
  Chart.defaults.font.size = 12;
  Chart.defaults.color = CHART_MUTED;
  Chart.defaults.plugins.tooltip.backgroundColor = '#1F3B37';
  Chart.defaults.plugins.tooltip.padding = 10;
  Chart.defaults.plugins.tooltip.cornerRadius = 8;
  Chart.defaults.plugins.tooltip.titleFont = { weight: '500' };
  Chart.defaults.plugins.tooltip.bodyFont = { weight: '600' };
  Chart.defaults.maintainAspectRatio = false;
  Chart.defaults.animation = { duration: 250 };
}

function axis(extra) {
  return Object.assign({
    grid: { color: CHART_GRID, lineWidth: 1, drawTicks: false },
    border: { display: false },
    ticks: { color: CHART_MUTED, padding: 6 },
  }, extra || {});
}

function makeChart(canvas, config) {
  chartDefaults();
  if (canvas._chart) canvas._chart.destroy();
  canvas._chart = new Chart(canvas, config);
  return canvas._chart;
}

/** คำอธิบายสีแบบ HTML (ข้อความใช้สีตัวอักษรปกติ สีอยู่ที่สี่เหลี่ยมข้างหน้า) */
function groupLegend() {
  return h('div', { class: 'legend' }, GRADE_GROUPS.map(function (g) {
    return h('span', { class: 'legend-item' }, h('i', { style: { background: g.color } }), g.label);
  }));
}

function seriesLegend(items) {
  return h('div', { class: 'legend' }, items.map(function (it) {
    return h('span', { class: 'legend-item' }, h('i', { style: { background: it.color } }), it.label);
  }));
}

/** จำนวนนักเรียนแต่ละเกรด; ถ้ามี compareCounts จะเป็นแท่งคู่ (สองช่วงเวลา) */
function gradeDistributionChart(canvas, counts, compareCounts, labels) {
  var data = GRADE_KEYS.map(function (k) { return counts[k] || 0; });
  var datasets;
  if (compareCounts) {
    datasets = [
      { label: labels[0], data: data, backgroundColor: MAIN_COLOR },
      { label: labels[1], data: GRADE_KEYS.map(function (k) { return compareCounts[k] || 0; }), backgroundColor: COMPARE_COLOR },
    ];
  } else {
    datasets = [{ label: labels ? labels[0] : 'จำนวนนักเรียน', data: data,
      backgroundColor: GRADE_KEYS.map(function (k) { return gradeGroupOf(k).color; }) }];
  }
  datasets.forEach(function (d) {
    Object.assign(d, { maxBarThickness: 24, borderRadius: { topLeft: 4, topRight: 4 }, borderSkipped: 'bottom',
      hoverBackgroundColor: d.backgroundColor });
  });
  return makeChart(canvas, {
    type: 'bar',
    data: { labels: GRADE_LABELS, datasets: datasets },
    options: {
      plugins: {
        legend: { display: false },
        tooltip: { callbacks: {
          title: function (items) { return 'เกรด ' + items[0].label; },
          label: function (it) { return it.formattedValue + ' คน' + (compareCounts ? ' · ' + it.dataset.label : ''); },
        } },
      },
      scales: {
        x: axis({ grid: { display: false }, ticks: { color: CHART_TEXT } }),
        y: axis({ beginAtZero: true, ticks: { color: CHART_MUTED, precision: 0 } }),
      },
    },
  });
}

/** รายห้อง: แท่งแนวนอนซ้อน 100% แบ่งตามกลุ่มเกรด */
function roomStackedChart(canvas, rooms) {
  var pct = function (room, g) {
    var total = GRADE_KEYS.reduce(function (s, k) { return s + (room.counts[k] || 0); }, 0);
    var part = g.keys.reduce(function (s, k) { return s + (room.counts[k] || 0); }, 0);
    return total ? Math.round(part / total * 1000) / 10 : 0;
  };
  var datasets = GRADE_GROUPS.map(function (g) {
    return {
      label: g.label, backgroundColor: g.color, hoverBackgroundColor: g.color,
      data: rooms.map(function (r) { return pct(r, g); }),
      counts: rooms.map(function (r) { return g.keys.reduce(function (s, k) { return s + (r.counts[k] || 0); }, 0); }),
      borderColor: '#FFFFFF', borderWidth: { right: 2 }, borderSkipped: false, maxBarThickness: 20,
    };
  });
  return makeChart(canvas, {
    type: 'bar',
    data: { labels: rooms.map(function (r) { return r.label; }), datasets: datasets },
    options: {
      indexAxis: 'y',
      plugins: {
        legend: { display: false },
        tooltip: { mode: 'index', callbacks: {
          title: function (items) { return 'ห้อง ' + items[0].label; },
          label: function (it) { return it.dataset.label + ': ' + it.dataset.counts[it.dataIndex] + ' คน (' + it.formattedValue + '%)'; },
        } },
      },
      scales: {
        x: axis({ stacked: true, min: 0, max: 100, ticks: { color: CHART_MUTED, callback: function (v) { return v + '%'; } } }),
        y: axis({ stacked: true, grid: { display: false }, ticks: { color: CHART_TEXT, autoSkip: false } }),
      },
    },
  });
}

/** แนวโน้มร้อยละได้ 2 ขึ้นไป ทุกภาคเรียน */
function trendChart(canvas, trend) {
  return makeChart(canvas, {
    type: 'line',
    data: {
      labels: trend.map(function (t) { return t.label; }),
      datasets: [{
        label: 'ร้อยละได้ 2 ขึ้นไป', data: trend.map(function (t) { return t.pct2; }),
        borderColor: MAIN_COLOR, backgroundColor: 'rgba(0,128,108,.10)', fill: true,
        borderWidth: 2, tension: 0.25, pointRadius: 4, pointHoverRadius: 6,
        pointBackgroundColor: MAIN_COLOR, pointBorderColor: '#FFFFFF', pointBorderWidth: 2, spanGaps: true,
      }],
    },
    options: {
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: { callbacks: {
          title: function (items) { return 'ภาคเรียน ' + items[0].label; },
          label: function (it) { return it.formattedValue + '% ได้ 2 ขึ้นไป'; },
        } },
      },
      scales: {
        x: axis({ grid: { display: false }, ticks: { color: CHART_TEXT } }),
        y: axis({ suggestedMin: 50, max: 100, ticks: { color: CHART_MUTED, callback: function (v) { return v + '%'; } } }),
      },
    },
  });
}
