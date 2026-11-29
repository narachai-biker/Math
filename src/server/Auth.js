/**
 * ผู้ใช้ บทบาท และการมองเห็นรายการ
 * role: 'admin' | 'teacher' | 'public'
 */
function normEmail_(e) {
  return String(e || '').trim().toLowerCase();
}

function resolveUser(email, users) {
  var e = normEmail_(email);
  var row = e ? (users || []).filter(function (u) { return normEmail_(u.email) === e; })[0] : null;
  var role = 'public';
  if (row && String(row.role).trim() === CONFIG.ROLE.ADMIN) role = 'admin';
  else if (row && String(row.role).trim() === CONFIG.ROLE.TEACHER) role = 'teacher';
  return {
    email: e,
    name: row && row.name ? String(row.name) : (e ? e.split('@')[0] : 'บุคคลทั่วไป'),
    role: role,
    isAdmin: role === 'admin',
    isTeacher: role !== 'public',
    isSchool: /@/.test(e) && e.slice(-('@' + CONFIG.DOMAIN).length) === '@' + CONFIG.DOMAIN,
    duty: row && row.duty ? String(row.duty).split(',').map(function (s) { return s.trim(); }).filter(String) : [],
  };
}

function currentUser() {
  return resolveUser(Session.getActiveUser().getEmail(), dbList('USERS'));
}

function canView(user, item) {
  return item.visibility !== CONFIG.VIS.STAFF || !!user.isTeacher;
}

function canEdit(user, item, ownerField) {
  if (user.isAdmin) return true;
  if (!user.isTeacher) return false;
  return normEmail_(item[ownerField || 'owner']) === user.email;
}

function filterVisible(user, items) {
  return items.filter(function (it) { return canView(user, it); });
}

function hasDuty_(user, duty) {
  return (user.duty || []).indexOf(duty) >= 0;
}

/** หัวหน้ากลุ่มสาระ (หรือแอดมิน) */
function isHead(user) {
  return !!user.isAdmin || (user.isTeacher && hasDuty_(user, CONFIG.DUTY.HEAD));
}

/** เลขากลุ่มสาระ (หรือแอดมิน) */
function isSecretary(user) {
  return !!user.isAdmin || (user.isTeacher && hasDuty_(user, CONFIG.DUTY.SECRETARY));
}
