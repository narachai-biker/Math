/* งานของฉัน: เอกสารและการอบรมที่ครูคนนี้บันทึก */
registerPage('my', {
  render: function (root, ctx) {
    root.appendChild(h('div', { class: 'page-title' }, h('h1', null, 'งานของฉัน')));
    if (!ctx.user.isTeacher) {
      root.appendChild(h('div', { class: 'notice' }, 'หน้านี้สำหรับครูในกลุ่มสาระ กรุณาเข้าสู่ระบบด้วยบัญชี @smschool.ac.th'));
      return;
    }
    var box = h('div', null, loading());
    root.appendChild(box);
    return callApi('my.items', {}).then(function (data) {
      clear(box);
      box.appendChild(h('div', { class: 'section' },
        h('div', { class: 'section-head' }, h('h2', null, 'การอบรมของฉัน (' + data.trainings.length + ')'),
          h('button', { class: 'btn btn-accent btn-sm', onclick: openTrainingForm }, '+ บันทึกการอบรม')),
        data.trainings.length ? h('div', { class: 'grid grid-2' }, data.trainings.map(function (t) {
          var c = trainingCard(t, ctx);
          c.appendChild(trainingActions(t, ctx));
          return c;
        })) : emptyState('ยังไม่มีการอบรมที่บันทึกไว้', h('button', { class: 'btn btn-accent', onclick: openTrainingForm }, '+ บันทึกการอบรมแรก'))));
      var acts = data.activities || [];
      if (acts.length) box.appendChild(h('div', { class: 'section' },
        h('div', { class: 'section-head' }, h('h2', null, 'กิจกรรมตามแผนที่ฉันรับผิดชอบ (' + acts.length + ')'),
          h('button', { class: 'link-btn', type: 'button', onclick: function () { ctx.go('plan'); } }, 'ไปหน้าแผนปฏิบัติการ →')),
        h('div', { class: 'grid grid-2' }, acts.map(function (a) {
          return h('div', { class: 'card' }, h('b', null, a.code + ' ' + a.name), h('div', { class: 'small muted' }, 'ปีงบประมาณ ' + a.fiscalYear + (a.status === 'ยุติ' ? ' · ยุติ' : '')),
            h('div', { class: 'card-actions', style: { justifyContent: 'flex-start', marginTop: '8px', flexWrap: 'wrap' } },
              a.summaryUrl ? h('a', { class: 'summary-ok', href: a.summaryUrl, target: '_blank', rel: 'noopener' }, '✅ ส่งสรุปแล้ว')
                : h('button', { class: 'btn btn-accent btn-sm', onclick: function () { openSummaryForm(a); } }, '📄 ส่งสรุปกิจกรรม'),
              h('button', { class: 'btn btn-ghost btn-sm', onclick: function () { uploadDocs(a); } }, '📁 อัปโหลดเอกสาร')));
        }))));
      box.appendChild(h('div', { class: 'section' },
        h('div', { class: 'section-head' }, h('h2', null, 'เอกสารของฉัน (' + data.docs.length + ')'),
          h('button', { class: 'btn btn-sm', onclick: function () { openDocForm(); } }, '+ เพิ่มเอกสาร')),
        data.docs.length ? h('div', { class: 'grid grid-4' }, data.docs.map(function (d) { return docCardWithActions(d, ctx); }))
          : emptyState('ยังไม่มีเอกสาร', h('button', { class: 'btn', onclick: function () { openDocForm(); } }, '+ เพิ่มเอกสารแรก'))));
    });
  },
});
