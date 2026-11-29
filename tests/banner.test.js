// Bug: BANNER_URL pasted as a Drive "view" link never displayed (it is a web page, not an image)
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadServer } = require('./helpers/gas');

function bannerFor(url) {
  const S = loadServer({ email: 'narachai@smschool.ac.th' });
  S.setup();
  S.setSetting('BANNER_URL', url);
  return S.api('bootstrap', {}).data.settings.bannerUrl;
}

test('Drive share links become a direct image url', () => {
  const want = 'https://drive.google.com/thumbnail?id=1YWJZOfQdS94yB86pbfevPR_z_DPlgR1_&sz=w2000';
  assert.equal(bannerFor('https://drive.google.com/file/d/1YWJZOfQdS94yB86pbfevPR_z_DPlgR1_/view?usp=sharing'), want);
  assert.equal(bannerFor('https://drive.google.com/file/d/1YWJZOfQdS94yB86pbfevPR_z_DPlgR1_/view?usp=drive_link'), want);
  assert.equal(bannerFor('https://drive.google.com/open?id=1YWJZOfQdS94yB86pbfevPR_z_DPlgR1_'), want);
  assert.equal(bannerFor('https://drive.google.com/uc?export=view&id=1YWJZOfQdS94yB86pbfevPR_z_DPlgR1_'), want);
});

test('other image urls and blanks pass through unchanged', () => {
  assert.equal(bannerFor('https://example.org/banner.png'), 'https://example.org/banner.png');
  assert.equal(bannerFor('https://drive.google.com/thumbnail?id=abcDEF123456&sz=w2000'), 'https://drive.google.com/thumbnail?id=abcDEF123456&sz=w2000');
  assert.equal(bannerFor(''), '');
});
