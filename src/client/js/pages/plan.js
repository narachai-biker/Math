/* แผนปฏิบัติการ (แยกตามปีงบประมาณ) */
function fmtBaht(v) {
  return v === '' || v === null || v === undefined ? '–' : Number(v).toLocaleString('th-TH');
}

function teacherChecks(selected) {
  var picked = {};
  (selected || []).forEach(function (e) { picked[e] = true; });
  var box = h('div', { class: 'check-list' }, loading());
  callApi('staff.list', {}).then(function (list) {
    clear(box);
    list.filter(function (p) { return p.email; }).forEach(function (p) {
      var c = h('input', { type: 'checkbox', onchange: function () { picked[p.email] = c.checked; } });
      c.checked = !!picked[p.email];
      box.appendChild(h('label', { class: 'check' }, c, p.name));
    });
  }).catch(function () { clear(box); });
  return { el: box, value: function () { return Object.keys(picked).filter(function (k) { return picked[k]; }); } };
}

function openProjectForm(fiscalYear, existing) {
  var x = existing || {};
  var name = h('input', { class: 'input', required: true, value: x.name || '', placeholder: 'ชื่อโครงการ' });
  var order = h('input', { class: 'input', type: 'number', min: 1, value: x.order || '' , placeholder: 'เว้นว่าง = ต่อท้าย' });
  var year = h('input', { class: 'input', type: 'number', min: 2500, max: 2700, value: x.fiscalYear || fiscalYear, disabled: !!x.id });
  var submit = h('button', { class: 'btn btn-accent', type: 'submit' }, 'บันทึก');
  var md;
  var form = h('form', { onsubmit: function (e) {
    e.preventDefault();
    busy(submit, 'กำลังบันทึก…', callApi('plan.project', { id: x.id, fiscalYear: year.value, name: name.value, order: order.value || undefined })
      .then(function () { md.close(); toast('บันทึกแล้ว', 'ok'); APP.params.fiscalYear = Number(year.value); refresh(); })
      .catch(function (err) { toast(err.message, 'error'); }));
  } }, field('ปีงบประมาณ', year), field('ชื่อโครงการ', name), field('ลำดับ', order), h('div', { class: 'card-actions' }, submit));
  md = openModal(x.id ? 'แก้ไขโครงการ' : 'เพิ่มโครงการ', form);
}

function openActivityForm(plan, project, existing) {
  var a = existing || {};
  var code = h('input', { class: 'input', required: true, value: a.code || '', placeholder: 'เช่น ค09' });
  var name = h('input', { class: 'input', required: true, value: a.name || '', placeholder: 'ชื่อกิจกรรม' });
  var proj = selectEl(plan.projects.map(function (x) { return { value: x.id, label: x.order + '. ' + x.name }; }), a.projectId || project.id);
  var strategy = h('input', { class: 'input', value: a.strategy || '', placeholder: 'เช่น 3' });
  var standard = h('input', { class: 'input', value: a.standard || '', placeholder: 'เช่น 1' });
  var budget = h('input', { class: 'input', type: 'number', min: 0, value: a.budget === '' || a.budget === undefined ? '' : a.budget, placeholder: 'เว้นว่าง = ไม่มีงบ' });
  var note = h('input', { class: 'input', value: a.budgetNote || '', placeholder: 'เช่น งบบุคคล' });
  var resp = teacherChecks(a.responsible);
  var respText = h('input', { class: 'input', value: a.responsibleText || '', placeholder: 'ชื่อผู้รับผิดชอบที่ไม่มีในรายชื่อครู (ไม่บังคับ)' });
  var status = a.status || 'ดำเนินการ';
  var stBox = h('div');
  var drawSt = function () {
    clear(stBox).appendChild(segmented([{ value: 'ดำเนินการ', label: 'ดำเนินการ' }, { value: 'ยุติ', label: 'ยุติ' }], status, function (v) { status = v; drawSt(); }));
  };
  drawSt();
  var submit = h('button', { class: 'btn btn-accent', type: 'submit' }, 'บันทึก');
  var md;
  var form = h('form', { onsubmit: function (e) {
    e.preventDefault();
    busy(submit, 'กำลังบันทึก…', callApi('plan.activity', { id: a.id, projectId: proj.value, code: code.value, name: name.value,
      strategy: strategy.value, standard: standard.value, budget: budget.value, budgetNote: note.value, responsible: resp.value(),
      responsibleText: respText.value, status: status })
      .then(function () { md.close(); toast('บันทึกแล้ว', 'ok'); refresh(); }).catch(function (err) { toast(err.message, 'error'); }));
  } },
    h('div', { class: 'row-2' }, field('รหัส', code), field('สถานะ', stBox)), field('ชื่อกิจกรรม', name), field('โครงการ', proj),
    h('div', { class: 'row-2' }, field('กลยุทธ์ สพฐ.', strategy), field('มาตรฐานการศึกษาขั้นพื้นฐาน', standard)),
    h('div', { class: 'row-2' }, field('งบประมาณ (บาท)', budget), field('หมายเหตุงบ', note)),
    field('ผู้รับผิดชอบ', resp.el),
    field('ผู้รับผิดชอบอื่น (พิมพ์ชื่อ)', respText, a.responsibleText ? 'ชื่อนี้จับคู่กับรายชื่อครูไม่ได้ ถ้าติ๊กครูคนนั้นด้านบนแล้ว ให้ลบชื่อในช่องนี้ออก' : null),
    h('div', { class: 'card-actions' }, a.id ? h('button', { class: 'btn btn-danger btn-sm', type: 'button', onclick: function () {
      confirmDialog('ลบกิจกรรม ' + a.code + ' ออกจากแผนปีนี้? (ถ้าเพียงหยุดทำ ให้เลือกสถานะ "ยุติ" แทน)', 'ลบ').then(function (ok) {
        if (ok) callApi('plan.activityDelete', { id: a.id }).then(function () { md.close(); toast('ลบแล้ว', 'ok'); refresh(); }).catch(function (er) { toast(er.message, 'error'); });
      });
    } }, '🗑 ลบ') : null, submit));
  md = openModal(a.id ? 'แก้ไขกิจกรรม ' + a.code : 'เพิ่มกิจกรรม', form);
}

function uploadDocs(a) {
  var input = h('input', { type: 'file', multiple: true, class: 'hidden' });
  input.addEventListener('change', function () {
    var files = Array.prototype.slice.call(input.files);
    var n = 0;
    files.reduce(function (chain, f) {
      return chain.then(function () { return fileToUpload(f).then(function (u) { return callApi('plan.doc', { id: a.id, upload: u }); }).then(function () { n++; }); });
    }, Promise.resolve()).then(function () { toast('อัปโหลด ' + n + ' ไฟล์แล้ว', 'ok'); refresh(); }).catch(function (e) { toast(e.message, 'error'); });
  });
  input.click();
}

function openSummaryForm(a) {
  var src = fileOrLinkField('application/pdf', false);
  var submit = h('button', { class: 'btn btn-accent', type: 'submit' }, 'ส่งสรุปกิจกรรม');
  var md;
  var form = h('form', { onsubmit: function (e) {
    e.preventDefault();
    busy(submit, 'กำลังบันทึก…', src.value().then(function (s) { return callApi('plan.summary', Object.assign({ id: a.id }, s)); })
      .then(function () { md.close(); toast('ส่งสรุปกิจกรรมแล้ว', 'ok'); refresh(); }).catch(function (err) { toast(err.message, 'error'); }));
  } }, h('p', null, h('b', null, a.code + ' ' + a.name)), h('p', { class: 'small muted' }, 'ไฟล์ PDF ไฟล์เดียว (ส่งใหม่จะแทนที่ของเดิม)'),
    field('สรุปกิจกรรม', src.el), h('div', { class: 'card-actions' }, submit));
  md = openModal('สรุปกิจกรรม', form);
}

function activityRow(plan, project, a) {
  return h('tr', { class: a.status === 'ยุติ' ? 'ended' : '' },
    h('td', { 'data-label': 'กิจกรรม' }, h('b', null, a.code), ' ', a.name, a.status === 'ยุติ' ? h('span', { class: 'tag' }, 'ยุติ') : null),
    h('td', { 'data-label': 'กลยุทธ์/มาตรฐาน', class: 'num' }, (a.strategy || '–') + ' / ' + (a.standard || '–')),
    h('td', { 'data-label': 'งบประมาณ', class: 'num' }, fmtBaht(a.budget), a.budgetNote ? h('div', { class: 'small muted' }, '(' + a.budgetNote + ')') : null),
    h('td', { 'data-label': 'ผู้รับผิดชอบ' }, a.responsibleNames.join(', ') || '–'),
    h('td', { 'data-label': 'เอกสารต่างๆ' },
      a.folderUrl ? h('a', { class: 'btn btn-ghost btn-sm', href: a.folderUrl, target: '_blank', rel: 'noopener' }, '📁 เปิด') : h('span', { class: 'muted small' }, '–'),
      a.canUpload ? h('button', { class: 'icon-btn', title: 'อัปโหลดเอกสาร', 'aria-label': 'อัปโหลดเอกสาร ' + a.code, onclick: function () { uploadDocs(a); } }, '⬆') : null),
    h('td', { 'data-label': 'สรุปกิจกรรม' },
      a.summaryUrl ? h('a', { class: 'summary-ok', href: a.summaryUrl, target: '_blank', rel: 'noopener' }, '✅ ส่งแล้ว') : h('span', { class: 'summary-no' }, '⬜ ยังไม่ส่ง'),
      a.canUpload ? h('button', { class: 'icon-btn', title: 'ส่งสรุปกิจกรรม', 'aria-label': 'ส่งสรุปกิจกรรม ' + a.code, onclick: function () { openSummaryForm(a); } }, '⬆') : null),
    plan.canEditPlan ? h('td', { 'data-label': '' }, h('button', { class: 'icon-btn', title: 'แก้ไข', 'aria-label': 'แก้ไข ' + a.code,
      onclick: function () { openActivityForm(plan, project, a); } }, '✎')) : null);
}

registerPage('plan', {
  render: function (root, ctx) {
    var p = APP.params;
    var head = h('div', { class: 'page-title' }, h('h1', null, 'แผนปฏิบัติการ'));
    root.appendChild(head);
    var body = h('div', null, loading());
    root.appendChild(body);
    return callApi('plan.get', { fiscalYear: p.fiscalYear }).then(function (plan) {
      clear(body);
      var fy = plan.fiscalYear;
      var bar = h('div', { class: 'filters', style: { margin: '14px 0' } });
      if (plan.years.length) bar.appendChild(selectEl(plan.years.map(function (y) { return { value: y, label: 'ปีงบประมาณ ' + y }; }), fy,
        function (v) { p.fiscalYear = Number(v); refresh(); }, { 'aria-label': 'ปีงบประมาณ' }));
      if (plan.canEditPlan) {
        bar.appendChild(h('button', { class: 'btn btn-ghost btn-sm', onclick: function () { openProjectForm(fy); } }, '+ โครงการ'));
        if (plan.projects.length) bar.appendChild(h('button', { class: 'btn btn-ghost btn-sm', onclick: function () {
          confirmDialog('คัดลอกแผนปีงบประมาณ ' + fy + ' (โครงการ กิจกรรม ผู้รับผิดชอบ ไม่รวมเอกสารและกิจกรรมที่ยุติ) ไปเป็นแผนปี ' + (fy + 1) + '?', 'คัดลอก')
            .then(function (ok) {
              if (ok) callApi('plan.copy', { from: fy, to: fy + 1 }).then(function (r) {
                toast('สร้างแผนปี ' + (fy + 1) + ' แล้ว: ' + r.projects + ' โครงการ ' + r.activities + ' กิจกรรม', 'ok');
                p.fiscalYear = fy + 1; refresh();
              }).catch(function (e) { toast(e.message, 'error'); });
            });
        } }, '⧉ คัดลอกไปปี ' + (fy + 1)));
      }
      body.appendChild(bar);
      if (!plan.projects.length) {
        body.appendChild(emptyState('ยังไม่มีแผนปีงบประมาณ ' + fy + (plan.canEditPlan ? ' — เพิ่มโครงการ หรือให้แอดมินใส่แผน 2570 ตั้งต้นจากเมนูในชีต' : '')));
        return;
      }
      body.appendChild(h('div', { class: 'tiles' },
        h('div', { class: 'tile' }, h('div', { class: 'label' }, 'งบประมาณรวม'), h('div', { class: 'value' }, fmtBaht(plan.totals.budget) + ' ฿')),
        h('div', { class: 'tile' }, h('div', { class: 'label' }, 'กิจกรรม'), h('div', { class: 'value' }, plan.totals.activities)),
        h('div', { class: 'tile' }, h('div', { class: 'label' }, 'ส่งสรุปกิจกรรมแล้ว'), h('div', { class: 'value' }, plan.totals.summarized + '/' + plan.totals.activities))));
      plan.projects.forEach(function (x) {
        body.appendChild(h('section', { class: 'card plan-project section' },
          h('div', { class: 'chart-card-head' }, h('h3', null, x.order + '. ' + x.name),
            plan.canEditPlan ? h('div', { class: 'card-actions' },
              h('button', { class: 'btn btn-ghost btn-sm', onclick: function () { openActivityForm(plan, x); } }, '+ กิจกรรม'),
              h('button', { class: 'icon-btn', title: 'แก้ไขโครงการ', 'aria-label': 'แก้ไขโครงการ ' + x.order, onclick: function () { openProjectForm(fy, x); } }, '✎'),
              x.activities.length ? null : h('button', { class: 'icon-btn', title: 'ลบโครงการ', 'aria-label': 'ลบโครงการ ' + x.order, onclick: function () {
                confirmDialog('ลบโครงการ "' + x.name + '"?', 'ลบ').then(function (ok) {
                  if (ok) callApi('plan.projectDelete', { id: x.id }).then(function () { toast('ลบแล้ว', 'ok'); refresh(); }).catch(function (e) { toast(e.message, 'error'); });
                });
              } }, '🗑')) : null),
          x.activities.length ? h('div', { class: 'table-wrap' }, h('table', { class: 'table plan-table' },
            h('thead', null, h('tr', null, ['กิจกรรม', 'กลยุทธ์/มาตรฐาน', 'งบประมาณ', 'ผู้รับผิดชอบ', 'เอกสารต่างๆ', 'สรุปกิจกรรม'].map(function (t) { return h('th', null, t); }),
              plan.canEditPlan ? h('th', null, '') : null)),
            h('tbody', null, x.activities.map(function (a) { return activityRow(plan, x, a); }))))
            : h('p', { class: 'muted small' }, 'ยังไม่มีกิจกรรม')));
      });
    });
  },
});
