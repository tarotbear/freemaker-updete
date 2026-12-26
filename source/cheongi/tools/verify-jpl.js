// 절기 순간을 JPL Horizons(지심 겉보기 황경, 역표 DE441)와 대조. 실행: node tools/verify-jpl.js
const AC = require(require('path').join(__dirname, '..', 'web', 'js', 'astro-calendar.js'));
const iso = ms => new Date(ms).toISOString().slice(0, 16).replace('T', ' ');
async function jpl(y, k) {
  const eng = AC.termUtcMs(y, k), target = (285 + 15 * k) % 360;
  const p = new URLSearchParams({ format: 'json', COMMAND: "'10'", CENTER: "'500@399'", MAKE_EPHEM: 'YES', EPHEM_TYPE: 'OBSERVER',
    START_TIME: `'${iso(eng - 6 * 60000)}'`, STOP_TIME: `'${iso(eng + 7 * 60000)}'`, STEP_SIZE: "'1 m'", QUANTITIES: "'31'", TIME_DIGITS: 'SECONDS', ANG_FORMAT: 'DEG', EXTRA_PREC: 'YES' });
  let r; for (let tr = 0; tr < 4; tr++) { try { r = JSON.parse(require('child_process').execFileSync('curl', ['-s', '--retry', '3', 'https://ssd.jpl.nasa.gov/api/horizons.api?' + p]).toString()); break; } catch (e) { require('child_process').execSync('sleep 3'); } }
  const rows = r.result.split('$$SOE')[1].split('$$EOE')[0].trim().split('\n').map(l => { const m = l.trim().match(/^(\S+ \d\d:\d\d(?::\d\d)?)\s+([\d.]+)\s+(-?[\d.]+)/); return { t: Date.parse(m[1].replace(/(\d{4})-(\w{3})-(\d{2})/, '$2 $3 $1') + ' UTC'), lon: +m[2] }; });
  for (let i = 1; i < rows.length; i++) {
    let a = rows[i - 1].lon - target, b = rows[i].lon - target;
    if (a > 180) a -= 360; if (b > 180) b -= 360; if (a < -180) a += 360; if (b < -180) b += 360;
    if (a <= 0 && b > 0) { const t = rows[i - 1].t + (rows[i].t - rows[i - 1].t) * (-a) / (b - a); return { y, k, jpl: t, eng }; }
  }
  return { y, k, err: r.result.slice(0, 300) };
}
(async () => {
  const cases = [[1912, 2], [1925, 6], [1960, 14], [1985, 20], [2005, 8], [2040, 3], [2090, 19], [2125, 9], [2180, 15], [1905, 2], [1930, 23], [1950, 5], [1975, 11], [1990, 2], [2000, 17], [2010, 23], [2024, 2], [2024, 23], [2033, 21], [2050, 11], [2075, 5], [2100, 2], [2150, 23], [2200, 11]];
  let se = 0, st = 0, n = 0, nt = 0;
  for (const c of cases) {
    const r = await jpl(...c); await new Promise(z => setTimeout(z, 600));
    if (r.err) { console.log(c, r.err); continue; }
    const de = (r.eng - r.jpl) / 1000;
    console.log(`${r.y} #${r.k} JPL ${new Date(r.jpl).toISOString().slice(0, 19)}  앱−JPL ${de.toFixed(0)}초`);
    se += Math.abs(de); n++;
  }
  console.log(`평균 |차이| ${(se / n).toFixed(1)}초 (2050년 이후는 미래 ΔT 추정 차이 포함)`);
})();
