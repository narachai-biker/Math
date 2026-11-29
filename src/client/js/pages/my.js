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
          c.appendChild(h('div', { class: 'card-actions', style: { marginTop: '10px' } },
            h('button', { class: 'btn btn-ghost btn-sm', onclick: function () { openJoinForm(t); } }, 'เปลี่ยนเกียรติบัตรของฉัน')));
          return c;
        })) : emptyState('ยังไม่มีการอบรมที่บันทึกไว้', h('button', { class: 'btn btn-accent', onclick: openTrainingForm }, '+ บันทึกการอบรมแรก'))));
      box.appendChild(h('div', { class: 'section' },
        h('div', { class: 'section-head' }, h('h2', null, 'เอกสารของฉัน (' + data.docs.length + ')'),
          h('button', { class: 'btn btn-sm', onclick: function () { openDocForm(); } }, '+ เพิ่มเอกสาร')),
        data.docs.length ? h('div', { class: 'grid grid-4' }, data.docs.map(function (d) { return docCardWithActions(d, ctx); }))
          : emptyState('ยังไม่มีเอกสาร', h('button', { class: 'btn', onclick: function () { openDocForm(); } }, '+ เพิ่มเอกสารแรก'))));
    });
  },
});
