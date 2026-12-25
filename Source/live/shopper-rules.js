// One rule for shoppers' emails and passwords, for the forms and for the server. A plain script: it fills
// globalThis.ShopperRules, so the page, the demo and the Worker all read this same file.
(function (g) {
  'use strict';
  var MIN = 8, MAX = 200, ROUNDS = 20000;
  // Passwords that stand at the top of every leaked list and would pass the length rule.
  var COMMON = ['password', 'password1', 'password12', 'password123', 'password1234', 'passw0rd', 'p@ssw0rd', 'p@ssword', 'qwerty12', 'qwerty123', 'qwerty1234', 'qwertyui', 'qwertyuiop', 'qwerty12345', '1q2w3e4r', '1q2w3e4r5t', '1qaz2wsx', 'q1w2e3r4', 'q1w2e3r4t5', 'zaq12wsx', 'abc12345', 'abcd1234', 'abcdefgh', 'a1b2c3d4', 'a1234567', 'a12345678', 'a123456789', 'aa123456', 'aa12345678', 'asdfghjk', 'asdfghjkl', 'asdf1234', 'zxcvbnm1', 'iloveyou', 'iloveyou1', 'iloveyou2', 'sunshine', 'princess', 'football', 'baseball', 'superman', 'starwars', 'welcome1', 'welcome123', 'letmein1', 'trustno1', 'dragon123', 'monkey123', 'whatever', 'computer', 'internet', 'samsung1', 'michelle', 'jennifer', 'jordan23', 'jordan123', 'jordan1234', 'amman123', 'amman1234', 'admin123', 'admin1234', 'admin12345', 'administrator', 'changeme', 'changeme123', 'test1234', 'test12345', 'master123', 'mohammad', 'mohammed', 'mohamed1', 'mohammad1', 'mohammad123', 'ahmad1234', 'ahmed123', 'ahmed1234', 'allah123', 'allahakbar', 'habibi123', 'hello123', 'hello1234', 'pakistan', 'liverpool', 'barcelona', 'realmadrid', 'chelsea1', 'arsenal1'];
  function passwordProblem(value) {
    var s = typeof value === 'string' ? value : '';
    if (Array.from(s).length < MIN) return 'short';
    if (s.length > MAX) return 'long';
    if (!/\p{L}/u.test(s)) return 'letter';
    if (COMMON.indexOf(s.toLowerCase()) > -1) return 'common';
    return '';
  }
  function emailOf(value) {
    var s = String(value === undefined || value === null ? '' : value).trim().toLowerCase();
    return s.length <= 254 && /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(s) ? s : '';
  }
  g.ShopperRules = { MIN: MIN, MAX: MAX, ROUNDS: ROUNDS, passwordProblem: passwordProblem, emailOf: emailOf };
})(globalThis);
