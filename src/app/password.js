// A password that is long enough can still be one of the first a machine tries. -> what is wrong with it, or ''
const COMMON = new Set(`password passw0rd password1 password123 p@ssw0rd qwerty123 qwertyuiop qwerty12345 1q2w3e4r 1q2w3e4r5t 1qaz2wsx zaq12wsx q1w2e3r4 asdfghjkl asdf1234
qwer1234 abcd1234 abc12345 a1b2c3d4 aa123456 a1234567 iloveyou sunshine princess football baseball superman starwars trustno1 welcome1 welcome123 letmein1 letmein123 admin123 admin1234
administrator changeme changeme123 test1234 testtest israel123 israel2023 israel2024 israel2025 israel2026 israel2027 israel1948 jerusalem shalom123 architect omer1234 mamad123`.split(/\s+/));
const RUNS = '01234567890123456789 98765432109876543210 abcdefghijklmnopqrstuvwxyz qwertyuiopasdfghjklzxcvbnm';

export function weakPassword(password, email = '') {
  const p = String(password || ''), low = p.toLowerCase();
  if (p.length < 8) return 'סיסמה — לפחות 8 תווים';
  if (p.length > 200) return 'הסיסמה ארוכה מדי';
  const guessable = COMMON.has(low) || new Set(low).size < 4 || RUNS.split(' ').some((r) => r.includes(low)) || (/^\d+$/.test(p) && p.length < 12)
    || low === email || low === email.split('@')[0];
  return guessable ? 'הסיסמה קלה מדי לניחוש. כדאי לשלב כמה מילים, או אותיות ומספרים' : '';
}
