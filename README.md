# מערכת תכנון ממ״ד · התקן עומר

אתר + שרת API למערכת תכנון ממ״ד. הממשק זהה 1:1 לעיצוב המאושר (`omer-mamad-planner`), והשרת כבר מוכן לחיבור לחברת סליקה, לשליחת דוא״ל ולהעלאת שרטוטי DWG.

## הרצה

```bash
npm install
npm run dev
```

- ממשק: http://localhost:5173
- API: http://localhost:8787/api/health

בלי קובץ `.env` המערכת רצה **במצב הדגמה**: תשלום מדומה שמאושר מיד, ומיילים שמודפסים ללוג השרת במקום להישלח.

בדיקות: `npm test`. הפירוט ב‑`tests/README.md`.

הפעלה מקומית של build: `npm run build && npm start`. השרת מגיש גם את האתר (מתוך `dist/`) וגם את ה‑API.

## העלאה ל‑Vercel

1. **Vercel**: Add New → Project → מייבאים את ה‑repo מ‑GitHub. ההגדרות מזוהות אוטומטית (`vercel.json`).
2. **Storage** בפרויקט: Create → **Neon** (מסד נתונים) ו‑Create → **Blob** (גישה **Private**), ומחברים את שניהם לפרויקט. `DATABASE_URL` ו‑`BLOB_READ_WRITE_TOKEN` נוספים אוטומטית. מריצים את `db/schema.sql` (גם אחרי עדכון שלו; בלי הטבלה `limits` אי אפשר להתחבר) ב‑SQL Editor של Neon.
3. **Environment Variables**: `AUTH_SECRET` (מחרוזת ארוכה ואקראית), `AUTH_DEMO=false`, `APP_URL` ו‑`API_PUBLIC_URL` = כתובת האתר, ושאר המשתנים מ‑`.env.example` (דוא״ל, סליקה, מחירים). אחרי הוספת משתנים צריך Redeploy.
4. **דומיין**: Project → Settings → Domains, ואז מעדכנים את `APP_URL` / `API_PUBLIC_URL` ואת כתובות ה‑webhook אצל חברת הסליקה.

האתר מוגש מה‑CDN של Vercel, וה‑API רץ כפונקציה אחת (`api/index.js` → `server/app.js`). קבצי DWG עולים ישירות מהדפדפן ל‑Vercel Blob פרטי (Vercel מגביל גוף בקשה ל‑4.5MB), והשרת בודק את חתימת ה‑DWG אחרי ההעלאה.

## הרצה על שרת אחד (Docker)

כל המערכת בשרת Linux רגיל, בלי Vercel: האתר, ה‑API, קריאת DWG/DXF/PDF והפקת הקבצים.

```
docker build -t omer .
docker run -d --name omer --restart unless-stopped -p 127.0.0.1:8787:8787 -v omer-data:/data --env-file omer.env omer
```

- `omer.env` נשאר בשרת בלבד, ובו לפחות `AUTH_SECRET` ארוך ואקראי. בלעדיו הכניסה חסומה.
- השרטוטים והחשבונות נשמרים ב‑volume ‏`omer-data`. בלי `DATABASE_URL` הנתונים נשמרים שם בקובץ: מספיק לבדיקה, לא ללקוחות משלמים.
- לפני הפתיחה לאינטרנט צריך כתובת HTTPS (reverse proxy).
- הפקת DWG דורשת את ODA File Converter, שלא כלול. בלעדיו מופקים DXF ו‑PDF.

## מבנה

```
src/
  screens/        מסכי המערכת (התחברות, הרשמה, פרויקטים, פתיחת פרויקט, זיהוי ממ״דים, שרטוט, הפקה, חיוב, תקן ובדיקות)
  app/OmerApp.jsx הלוגיקה של הממשק (מצב, ניווט, ולידציה, הצבה אוטומטית) + חיבור ל‑API
  app/catalog.js  קטלוג האלמנטים ותוכנית ההצבה
  services/api.js כל הקריאות לשרת עוברות דרך הקובץ הזה
  styles/         גופנים (מקומיים), סגנונות גלובליים ו‑hover מהעיצוב
server/
  routes.js       auth · payments · uploads · projects · exports · billing
  services/payments/  mock · grow · cardcom
  services/email/     console · smtp · resend + תבניות מייל בעברית
  services/drawings.js העלאת DWG בלבד (סיומת + חתימת קובץ + עד 80MB), ישירות ל‑Vercel Blob
  db.js           Postgres (Neon) כשמוגדר DATABASE_URL, אחרת קובץ JSON מקומי (data/db.json)
  app.js          אפליקציית Express (משותפת ל‑index.js המקומי ול‑api/index.js של Vercel)
api/index.js      נקודת הכניסה של Vercel
db/schema.sql     טבלאות, מריצים פעם אחת ב‑Neon
engine/           אב-טיפוס מנוע OREN (Python): קורא תוכנית PDF, מוצא את הסימונים של אורן ומציב עומר
```

## מנוע OREN (אב-טיפוס)

```bash
cd engine
pip install -r requirements.txt
python -X utf8 test_engine.py                       # בדיקה עצמית, מדפיס ok
python -X utf8 engine.py <תיקיית תוכניות> out        # OREN_*.pdf + comparaison.pdf + rapport.md
```

עדיין לא מחובר ל‑`POST /api/exports`. בחירת פינת הייחוס האוטומטית לא אמינה, ולכן ב‑MVP המשתמש מסמן אותה בקליק (ראו פרויקט התקן עומר ב‑Notion).

## זיהוי ממ״דים בשרטוט שהועלה

אחרי ההעלאה הדפדפן קורא ל‑`POST /api/uploads/:id/detect`, והשרת מפעיל את `api/detect.py`: המרת DWG ל‑DXF, זיהוי (`engine/rooms.py`) ותמונה של התוכנית (`GET /api/uploads/:id/plan.png`).

**אישור האדריכל** (`#/rooms`, ‏`src/screens/Rooms.jsx`): קודם קנה המידה (אישור, או מדידה וזיהוי מחדש עם `{scale}`), ואז כל ממ״ד: אישור, תיקון, דחייה או סימון ידני. החישובים ב‑`src/app/plan.js` (בדיקה: `node src/app/plan.check.js`), והתוצאה נשמרת ב‑`PUT /api/uploads/:id/plan`. קנה מידה אחד לכל קובץ. מסך השרטוט עובד על הממ״דים שאושרו (`src/app/scene.js`, בדיקה: `node src/app/scene.check.js`), והסימון, השטח והמרחקים הולכים לפי קו הקירות האמיתי גם בחדר שאינו מלבני (`engine/walls.py`, ‏`src/app/shape.js`, בדיקה: `node src/app/shape.check.js`); על קיר אלכסוני לא מוצע מיקום. ההצבות נשמרות ב‑`PUT /api/uploads/:id/placement`. ההפקה (`POST /api/uploads/:id/dxf`) כותבת אותן בשכבות `OMER-*` על השרטוט שהועלה, ביחידות ובקואורדינטות שלו, דרך `api/detect.py`; ממ״ד שנדחה לא נכנס לקובץ. סיכום ההזמנה של כל השרטוטים, עם טבלת אקסל, במסך הפרויקטים (`src/screens/Order.jsx`, ‏`src/app/order.js`, בדיקה: `node src/app/order.check.js`).

ההמרה היא `dwg2dxf` של LibreDWG 0.15 (GPLv3), שרץ כתוכנה נפרדת ו**לא נמצא בריפו**. מקומית מצביעים עליו ב‑`DWG2DXF`. ב‑Vercel הוא נטען מה‑Blob הפרטי, בשם `dwg2dxf-0.15`, ורץ רק אם ה‑SHA‑256 שלו תואם ל‑`TOOL_SHA256` שב‑`api/detect.py`. בלעדיו ההעלאה עובדת והזיהוי מחזיר שגיאה.

## חיבור סליקה

`PAYMENT_PROVIDER=grow` (או `cardcom`) ב‑`.env`, יחד עם פרטי המסוף. הזרימה:

1. הלקוח לוחץ "תשלום ואישור", והשרת יוצר הזמנה ופותח תהליך תשלום אצל חברת הסליקה.
2. הלקוח מועבר לדף התשלום המאובטח של חברת הסליקה. **פרטי אשראי לא עוברים בשרת שלנו.**
3. חברת הסליקה מעדכנת את `POST /api/payments/webhook/<provider>`, וההזמנה מסומנת כשולמה ונשלחת קבלה במייל.
4. הלקוח חוזר לאתר ורואה את מסך "התשלום התקבל".

> שדות כרטיס האשראי במסך ההרשמה הם חלק מהעיצוב בלבד. בחיבור אמיתי מחליפים אותם בדף/iframe של חברת הסליקה.
> יש לאמת את שמות השדות מול תיעוד ה‑API שחברת הסליקה מספקת עם פתיחת המסוף.

מחירי החבילות נקבעים ב‑`PLAN_PRICE_BASIC / PRO / OFFICE` (לפני מע״מ). כל עוד הם ריקים, המסך מציג "—" כמו בעיצוב.

## חיבור דוא״ל

`EMAIL_PROVIDER=smtp` (כל שרת SMTP, כולל Google Workspace ו‑Office 365) או `resend`. מיילים שנשלחים אוטומטית:

| אירוע | נמען |
|---|---|
| קוד אימות, בפתיחת חשבון (חובה: בלי שליחת דוא״ל אי אפשר לפתוח חשבון באתר החי) | הלקוח |
| פתיחת חשבון ניסיון | הלקוח |
| תשלום התקבל (קבלה) | הלקוח + `NOTIFY_EMAIL` |
| שאלון פרויקט נשלח | הלקוח (כתובת החשבון בלבד) + `NOTIFY_EMAIL` |

## מה עוד לא מחובר

- **מנוע ההצבה וההפקה** (קריאת שכבות DWG, הצבה אמיתית, יצירת DWG/PDF). ה‑endpoint `POST /api/exports` קיים ומחזיר `queued`, וכאן יתחבר המנוע.
- **מסך הכניסה** כבוי כרגע: במקומו מוצג עמוד פתיחה עם הסבר וכפתור "התחלת פרויקט", ופרטי המשרד ואיש הקשר הם השלב הראשון בשאלון. כל דפדפן מקבל לבד חשבון אורח פרטי ל‑90 יום, ומי שמנקה את הדפדפן מאבד את הגישה לשרטוטים שלו. `LOGIN_SCREEN=true` מחזיר את ההרשמה והכניסה (דורש שליחת דוא״ל).
- **הרשאות משתמשים**: כל מסך ונתון של לקוח דורש כניסה עם סיסמה, וכל לקוח רואה רק את השרטוטים שלו. `AUTH_DEMO=true` מבטל את בדיקת הסיסמה ומיועד להדגמה בלבד. ב‑production חובה `AUTH_SECRET` חדש ואקראי: בלעדיו הכניסה חסומה, והחלפתו מנתקת כניסות ישנות.
- **מסד נתונים וקבצים**: ב‑Vercel חובה Neon + Blob (מערכת הקבצים שם זמנית). בלי `DATABASE_URL` / `BLOB_READ_WRITE_TOKEN` המערכת משתמשת בקובץ JSON מקומי, להדגמה בלבד.

## לבירור עם אורן

- **תמחור**: לחייב לפי קומה טיפוסית או לפי ממ״ד (פגישה עם אורן, 32:16–33:13). השאלון כבר אוסף "מספר קומות טיפוסיות" ו"מספר ממ״דים בקומה", אבל החבילות עדיין לפי מספר שרטוטים והמחירים ריקים ("—"). להחליט איתו מה מתאים לו, ואז לעדכן את החבילות ואת `PLAN_PRICE_*`.
