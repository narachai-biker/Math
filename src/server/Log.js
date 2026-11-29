/** บันทึกประวัติการเพิ่ม/แก้/ลบ/นำเข้า ลงแท็บ "ประวัติ" */
function logAction(user, action, table, refId) {
  dbInsert('LOG', { at: new Date(), email: user.email, action: action, table: table, refId: refId || '' });
}
