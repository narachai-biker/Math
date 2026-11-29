/* เรียกเซิร์ฟเวอร์: ทุกคำสั่งผ่าน api(action, payload) ของ Apps Script */
function callApi(action, payload) {
  return new Promise(function (resolve, reject) {
    google.script.run
      .withSuccessHandler(function (res) {
        if (!res) return reject(new Error('ไม่ได้รับข้อมูลจากเซิร์ฟเวอร์'));
        if (res.ok) resolve(res.data);
        else reject(new Error(res.error || 'เกิดข้อผิดพลาด'));
      })
      .withFailureHandler(function (err) {
        reject(new Error((err && err.message) || 'เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ'));
      })
      .api(action, payload || {});
  });
}
