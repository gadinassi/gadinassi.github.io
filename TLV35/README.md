# TLV35 – אופציות חודשיות על מדד ת"א-35

אתר: https://gadinassi.github.io/TLV35/

GitHub Actions מושך את הנתונים מ-API של הבורסה (TASE Data Hub) ושומר אותם ב-`data/options.json`.
האתר קורא את הקובץ. מפתח ה-API נשמר כ-Secret ולא מגיע לדפדפן.

## הגדרה

1. נרשמים ב-TASE Data Hub, מפעילים מוצר נגזרים ומייצרים API Key.
2. ב-GitHub: Settings → Secrets and variables → Actions:
   - Secret בשם `TASE_API_KEY` – המפתח.
   - Variable בשם `TASE_OPTIONS_URL` – כתובת הבקשה המלאה מתוך "Try it out" בתיעוד המוצר.
     אם יש בה תאריך, מחליפים אותו ב-`{date}` (או `{year}`, `{month}`, `{day}`).
   - Variable בשם `TASE_KEY_HEADER` – רק אם שם הכותרת של המפתח אינו `apikey`.
3. בלשונית Actions בוחרים "TLV35 data update" ולוחצים Run workflow.

## חשוב לדעת

- **תנאי שימוש:** המאגר והאתר ציבוריים. לפני פרסום נתונים יש לוודא מול הבורסה שהמוצר שנרכש מתיר הפצה.
  מוצרים המוגדרים "לשימוש פנימי" אינם מתירים זאת.
- **מחירים:** ככל הנראה המוצר החינמי (Derivatives Basic) כולל פרטי סדרות בלבד, ללא מחירים.
  האתר מציג רק עמודות שקיבלו נתונים.
- **לא נבדק מול ה-API האמיתי:** שמות השדות זוהו לפי שמות נפוצים. אם ההרצה נכשלת,
  היומן מדפיס את שמות השדות שהתקבלו, ויש להתאים את `FIELDS` ב-`scripts/fetch_tase.py`.
- **סדרה חודשית:** מזוהה לפי האות M בשם הנגזר (למשל `T35-C004200M701`).

## בדיקות מקומיות

    python -I -m unittest discover -s TLV35/tests
    python -m http.server   # ואז http://localhost:8000/TLV35/
