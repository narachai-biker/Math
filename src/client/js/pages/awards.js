/* รางวัลและเกียรติบัตร (นักเรียนและครู) */
var AWARD_LEVELS = ['โรงเรียน', 'เขตพื้นที่', 'จังหวัด', 'ภาค', 'ประเทศ', 'นานาชาติ'];

function awardCard(a, ctx) {
  return h('article', { class: 'card award-card' },
    h('span', { class: 'badge' }, 'ระดับ' + a.level),
    h('div', { class: 'award-title' }, '🏆 ', a.title),
    h('div', { class: 'small' }, a.competition + (a.organizer ? ' · ' + a.organizer : '')),
    h('div', { class: 'tags', style: { justifyContent: 'flex-start', margin: '6px 0' } },
      h('span', { class: 'tag' }, a.recipientType + (a.grade ? ' ' + a.grade : '')),
      a.recipientList.map(function (n) { return h('span', { class: 'tag' }, n); })),
    a.advisorNames.length ? h('div', { class: 'small muted' }, 'ครูที่ปรึกษา: ' + a.advisorNames.join(', ')) : null,
    h('div', { class: 'meta small muted' }, formatThaiDate(a.date), a.visibility === 'เฉพาะครู' ? ' · 🔒' : ''),
    /^https?:\/\//.test(a.url) ? h('a', { class: 'folder-link small', href: a.url, target: '_blank', rel: 'noopener' }, '📎 เกียรติบัตร') : null,
    ownerActions(a, function () { openAwardForm(a); }, 'awards.delete', a.title));
}

function openAwardForm(existing) {
  var a = existing || {};
  var title = h('input', { class: 'input', required: true, value: a.title || '', placeholder: 'เช่น เหรียญทอง, รองชนะเลิศอันดับ 1' });
  var competition = h('input', { class: 'input', required: true, value: a.competition || '', placeholder: 'เช่น การแข่งขันคณิตศาสตร์ ม.ต้น' });
  var organizer = h('input', { class: 'input', value: a.organizer || '', placeholder: 'เช่น สพม.สุพรรณบุรี' });
  var level = selectEl(AWARD_LEVELS, a.level || 'โรงเรียน');
  var rtype = a.recipientType || 'นักเรียน';
  var rtypeBox = h('div');
  var gradeField = h('div');
  var grade = selectEl([{ value: '', label: 'ไม่ระบุ' }].concat(['ม.1', 'ม.2', 'ม.3', 'ม.4', 'ม.5', 'ม.6']), a.grade || '');
  var recipients = h('textarea', { class: 'input', rows: 2, placeholder: 'ชื่อผู้ได้รับ คั่นด้วยจุลภาค เช่น ด.ช.สมชาย ใจดี, ด.ญ.สมหญิง รักเรียน' });
  recipients.value = a.recipients || '';
  var date = h('input', { class: 'input', type: 'date', required: true, value: a.date || todayIso() });
  var advisorBox = h('div', { class: 'check-list' }, loading());
  var teacherBox = h('div', { class: 'check-list' });
  var picked = {}; (a.advisors || []).forEach(function (e) { picked[e] = true; });
  var pickedT = {}; (a.recipientEmails || []).forEach(function (e) { pickedT[e] = true; });
  var staff = [];
  var drawChecks = function () {
    clear(advisorBox);
    clear(teacherBox);
    staff.forEach(function (p) {
      var c = h('input', { type: 'checkbox', onchange: function () { picked[p.email] = c.checked; } });
      c.checked = !!picked[p.email];
      advisorBox.appendChild(h('label', { class: 'check' }, c, p.name));
      var t = h('input', { type: 'checkbox', onchange: function () { pickedT[p.email] = t.checked; } });
      t.checked = !!pickedT[p.email];
      teacherBox.appendChild(h('label', { class: 'check' }, t, p.name));
    });
  };
  callApi('staff.list', {}).then(function (list) { staff = list.filter(function (p) { return p.email; }); drawChecks(); }).catch(function () { clear(advisorBox); });
  var drawType = function () {
    clear(rtypeBox).appendChild(segmented([{ value: 'นักเรียน', label: '🎒 นักเรียน' }, { value: 'ครู', label: '👩‍🏫 ครู' }], rtype, function (v) { rtype = v; drawType(); }));
    clear(gradeField);
    if (rtype === 'นักเรียน') gradeField.appendChild(field('ชั้น', grade));
    else gradeField.appendChild(field('ครูผู้ได้รับ (ให้ขึ้นในโปรไฟล์ครู)', teacherBox));
  };
  drawType();
  var src = fileOrLinkField('application/pdf,image/*', true);
  var vis = visibilityField(a.visibility);
  var submit = h('button', { class: 'btn btn-accent', type: 'submit' }, 'บันทึก');
  var m;
  var form = h('form', { onsubmit: function (e) {
    e.preventDefault();
    var emails = function (o) { return Object.keys(o).filter(function (k) { return o[k]; }); };
    busy(submit, 'กำลังบันทึก…', src.value().then(function (s) {
      return callApi('awards.save', Object.assign({ id: a.id, title: title.value.trim(), competition: competition.value.trim(), organizer: organizer.value.trim(),
        level: level.value, recipientType: rtype, recipients: recipients.value, grade: rtype === 'นักเรียน' ? grade.value : '',
        recipientEmails: rtype === 'ครู' ? emails(pickedT) : [], advisors: emails(picked), date: date.value, visibility: vis.value() }, s || {}));
    }).then(function () { m.close(); toast('บันทึกแล้ว', 'ok'); if (APP.page === 'awards' || APP.page === 'home' || APP.page === 'staff') refresh(); else go('awards'); })
      .catch(function (err) { toast(err.message, 'error'); }));
  } },
    field('ชื่อรางวัล', title), field('รายการแข่งขัน', competition), field('หน่วยงานผู้จัด', organizer),
    h('div', { class: 'row-2' }, field('ระดับ', level), field('วันที่ได้รับ', date)),
    field('ผู้ได้รับ', rtypeBox), field('รายชื่อผู้ได้รับ', recipients), gradeField,
    field('ครูที่ปรึกษา', advisorBox), field('เกียรติบัตร (ไม่บังคับ)', src.el), field('ใครเห็นได้', vis.el),
    h('div', { class: 'card-actions' }, submit));
  m = openModal(a.id ? 'แก้ไขรางวัล' : 'บันทึกรางวัล', form);
}

registerPage('awards', {
  render: function (root, ctx) {
    var p = { year: 'all', level: 'all', recipientType: 'all', q: ctx.params.q || '' };
    root.appendChild(h('div', { class: 'page-title' }, h('h1', null, 'รางวัลและเกียรติบัตร'),
      ctx.user.isTeacher ? h('button', { class: 'btn btn-accent', onclick: function () { openAwardForm(); } }, '+ บันทึกรางวัล') : null));
    var filters = h('div', { class: 'filters', style: { margin: '14px 0' } });
    var list = h('div', { class: 'grid grid-2' });
    root.appendChild(filters);
    root.appendChild(list);
    if (p.q) root.insertBefore(h('div', { class: 'notice', style: { margin: '10px 0' } }, 'ผลการค้นหา "' + p.q + '" · ',
      h('button', { class: 'link-btn', type: 'button', onclick: function () { ctx.go('awards'); } }, 'ล้างการค้นหา ✕')), list);
    var years = [];
    function load() {
      clear(list).appendChild(loading());
      return callApi('awards.list', p).then(function (items) {
        items.forEach(function (a) { if (a.year && years.indexOf(a.year) < 0) years.push(a.year); });
        years.sort(function (x, y) { return y - x; });
        clear(filters);
        filters.appendChild(selectEl([{ value: 'all', label: 'ทุกปีการศึกษา' }].concat(years.map(function (y) { return { value: y, label: 'ปีการศึกษา ' + y }; })),
          p.year, function (v) { p.year = v; load(); }, { 'aria-label': 'ปีการศึกษา' }));
        filters.appendChild(selectEl([{ value: 'all', label: 'ทุกระดับ' }].concat(AWARD_LEVELS), p.level, function (v) { p.level = v; load(); }, { 'aria-label': 'ระดับ' }));
        filters.appendChild(segmented([{ value: 'all', label: 'ทั้งหมด' }, { value: 'นักเรียน', label: 'นักเรียน' }, { value: 'ครู', label: 'ครู' }],
          p.recipientType, function (v) { p.recipientType = v; load(); }));
        clear(list);
        if (!items.length) list.appendChild(emptyState('ยังไม่มีรางวัลที่ตรงกับตัวกรอง'));
        items.forEach(function (a) { list.appendChild(awardCard(a, ctx)); });
      }).catch(function (e) { clear(list).appendChild(errorBox(e)); });
    }
    return load();
  },
});
