/**
 * תוכן העזרה. אותו קובץ משמש את דף ההגדרות בטאבלט ואת דף המשפחה בטלפון.
 *
 * שלב יכול להיות טקסט, או אובייקט:
 *   text   מה עושים
 *   links  [[שם, כתובת], ...]
 *   copy   [[שם, טקסט להעתקה], ...]
 *   go     [[שם, פעולה], ...]  כפתור שפותח מסך בטאבלט. בדף המשפחה הוא לא מופיע.
 */
window.askalHelp = function (database) {
  'use strict';

  var project = (/^https:\/\/([a-z0-9-]+?)-default-rtdb\./.exec(database || '') || [])[1] || '';
  var cloud = 'https://console.cloud.google.com/';
  var inProject = project ? '?project=' + project : '';
  var firebase = 'https://console.firebase.google.com/project/' + (project || '_') + '/database';
  var site = 'https://gadinassi.github.io/askal-app.html';

  // זהה ל-web/firebase-rules.json
  var rules = JSON.stringify({
    rules: {
      '.read': false,
      '.write': false,
      boxes: {
        $box: {
          '.read': '$box.length === 40',
          '.write': '$box.length === 40',
          state: { '.validate': 'newData.isString() && newData.val().length < 2000000' },
          seen: { '.validate': 'newData.isString() && newData.val().length < 2000' },
          in: { $command: { '.validate': 'newData.isString() && newData.val().length < 2000000' } },
          $other: { '.validate': false }
        }
      }
    }
  }, null, 2);

  var createDatabase = [
    { text: 'יוצרים פרויקט חינמי ב-Firebase. אפשר לכבות את Gemini ואת Google Analytics.', links: [['יצירת פרויקט', 'https://console.firebase.google.com/']] },
    { text: 'במסד הנתונים לוחצים Create Database, בוחרים אזור קרוב ואז Locked mode.', links: [['Realtime Database', firebase]] },
    { text: 'בלשונית Rules מוחקים את הקיים, מדביקים את הכללים האלה ולוחצים Publish.', copy: [['הכללים', rules]] },
    { text: 'בלשונית Data מעתיקים את הכתובת שמסתיימת ב-firebasedatabase.app, מדביקים אותה באסקל תחת "ניהול מרחוק" ולוחצים "חיבור".' }
  ];
  var existingDatabase = [
    { text: 'בטאבלט: הגדרות ← ניהול מרחוק ← "חיבור". הכתובת כבר מולאה, ואם צריך אפשר להעתיק אותה מכאן.', copy: [['כתובת מסד הנתונים', database]] },
    { text: 'אם מופיע "מסד הנתונים דוחה את החיבור": פותחים את הכללים, מדביקים אותם מחדש ולוחצים Publish.', links: [['הכללים ב-Firebase', firebase + '/' + project + '-default-rtdb/rules']], copy: [['הכללים', rules]] }
  ];

  return [
    { id: 'whatsapp', title: 'חיבור WhatsApp בטאבלט', steps: [
      { text: 'מתקינים WhatsApp בטאבלט ופותחים. מופיע קוד QR.', links: [['WhatsApp בחנות Play', 'https://play.google.com/store/apps/details?id=com.whatsapp']] },
      { text: 'בטלפון עם אותו חשבון: WhatsApp ← שלוש הנקודות ← מכשירים מקושרים ← קישור מכשיר, וסורקים את הקוד.', links: [['איך מקשרים מכשיר', 'https://faq.whatsapp.com/1317564962315842/']] },
      { text: 'נותנים ל-WhatsApp בטאבלט הרשאה לאנשי הקשר: הגדרות הטאבלט ← אפליקציות ← WhatsApp ← הרשאות.', go: [['הגדרות הטאבלט', 'system']] },
      'פותחים את WhatsApp בטלפון הראשי לפחות פעם ב-14 יום, אחרת הטאבלט מתנתק.'
    ] },
    { id: 'people', title: 'הוספת אנשים וקבוצות', steps: [
      { text: 'איש קשר: "הוספה מרשימת WhatsApp", ובוחרים את השם. מי שלא ברשימה: "הכנסת מספר טלפון".', go: [['לשיחות וידאו', 'section:people']] },
      { text: 'קבוצה: ב-WhatsApp יוצרים קישור לשיחת וידאו, שולחים אותו לקבוצה ומדביקים באסקל. הקישור לא מצלצל אצל האחרים, ולכן כדאי לקבוע שעה.', links: [['איך יוצרים קישור לשיחה', 'https://faq.whatsapp.com/456694046556486/']] },
      { text: 'הודעה מוכנה לקבוצה, להעתקה. מוסיפים בסוף את הקישור:', copy: [['הודעה לקבוצה', 'משפחה, אפשר לדבר בווידאו עם כולם בקישור הזה. נקבע שעה ונכנסים יחד:']] },
      'תמונה: בעריכה של כל אדם, "בחירת תמונה".'
    ] },
    { id: 'dial', title: 'שיחה בלחיצה אחת', steps: [
      { text: 'פותחים את הגדרות הנגישות, בוחרים "אסקל – שיחות ונעילה" ומפעילים.', go: [['הגדרות הנגישות', 'accessibility']] },
      { text: 'אם מופיע "הגדרה מוגבלת": בפרטי האפליקציה לוחצים על שלוש הנקודות למעלה, מאשרים הגדרות מוגבלות וחוזרים לשלב הקודם.', go: [['פרטי האפליקציה', 'app']], links: [['ההסבר של גוגל', 'https://support.google.com/android/answer/12623953']] },
      { text: 'אם מופיע "השירות תקוע", מכבים אותו שם ומפעילים שוב.', go: [['הגדרות הנגישות', 'accessibility']] },
      { text: 'אם השיחה עדיין לא מתחילה, בהגדרות אסקל מופיע "מה קרה". לוחצים שם על "שליחה" כדי לשלוח את הפרטים למי שעוזר.', go: [['לשיחה בלחיצה אחת', 'section:dial']] }
    ] },
    { id: 'films', title: 'סרטים: מילות חיפוש או קישור', steps: [
      { text: 'לכל נושא כותבים מילות חיפוש. לדוגמה, להעתקה:', copy: [['שירים', 'אריק איינשטיין שירים'], ['מערכונים', 'הגשש החיוור מערכונים'], ['התעמלות', 'התעמלות בישיבה לגיל השלישי']] },
      { text: 'או מדביקים קישור לפלייליסט או לסרטון. הוא מתנגן בתוך אסקל גם בלי מפתח.', links: [['הפלייליסטים שלי', 'https://www.youtube.com/feed/playlists'], ['יצירת פלייליסט', 'https://support.google.com/youtube/answer/57792']] },
      { text: 'ליד הפלייליסט: שלוש הנקודות ← שיתוף ← העתקת קישור. הוא צריך להיות ציבורי או לא רשום.', links: [['איך משתפים פלייליסט', 'https://support.google.com/youtube/answer/57793']] },
      { text: 'מוסיפים נושא באסקל ומדביקים.', go: [['לסרטים', 'section:films']] }
    ] },
    { id: 'key', title: 'מפתח YouTube', steps: [
      'המפתח חינמי. איתו, לחיצה על נושא מתחילה סרט מיד בתוך אסקל. נוח יותר לעשות את זה במחשב או בטלפון.',
      project
        ? { text: 'נכנסים עם חשבון גוגל שבו נמצא הפרויקט ' + project + ' ולוחצים Enable.', links: [['הפעלת YouTube Data API', cloud + 'apis/library/youtube.googleapis.com' + inProject]] }
        : { text: 'נכנסים עם חשבון גוגל, יוצרים פרויקט אם אין, ולוחצים Enable.', links: [['יצירת פרויקט', cloud + 'projectcreate'], ['הפעלת YouTube Data API', cloud + 'apis/library/youtube.googleapis.com']] },
      { text: 'לוחצים Create credentials ובוחרים API key.', links: [['יצירת מפתח', cloud + 'apis/credentials' + inProject]] },
      { text: 'מגבילים את המפתח: תחת API restrictions בוחרים Restrict key, מחפשים את השם הזה, מסמנים ושומרים (Save).', copy: [['שם ה-API', 'YouTube Data API v3']] },
      { text: 'מעתיקים את המפתח ומדביקים אותו בהגדרות הטאבלט, או בדף המשפחה בטלפון. לא לפרסם אותו.', go: [['למפתח', 'section:key']] }
    ] },
    { id: 'photos', title: 'תמונות', steps: [
      { text: 'מצגת באסקל: "הוספה מ-Google Photos" ומסמנים כמה תמונות. אפשר לשלוח תמונות גם מדף המשפחה.', go: [['לתמונות', 'section:photos']] },
      { text: 'אלבום משותף: פותחים אלבום ← שיתוף ← יצירת קישור, ומדביקים בהגדרות הטאבלט.', links: [['האלבומים שלי', 'https://photos.google.com/albums'], ['איך משתפים אלבום', 'https://support.google.com/photos/answer/6131416']] }
    ] },
    { id: 'game', title: 'משחק', steps: [
      { text: 'כדאי להתחיל ב-3 זוגות ולהעלות רק אם קל.', go: [['למשחק', 'section:game']] },
      { text: 'כדי שהמשפחה תופיע על הכרטיסים, מוסיפים תמונה לכל איש קשר.', go: [['לשיחות וידאו', 'section:people']] }
    ] },
    { id: 'sync', title: 'ניהול מרחוק מהטלפון', steps: (project ? existingDatabase : createDatabase).concat([
      { text: 'סורקים בטלפון את קוד ה-QR שמופיע, או שולחים את הקישור ב-WhatsApp. בטלפון מוסיפים תמונות, סרטים ואנשים. שינוי מגיע תוך כדקה כשאסקל פתוח.', go: [['לניהול מרחוק', 'section:sync']] },
      'הקישור הוא המפתח. אם הגיע לאדם הלא נכון: "ניתוק וביטול הקישור" בטאבלט.'
    ]).concat(project ? [{ text: 'לצפייה במסד הנתונים. המידע בו מוצפן ולא קריא.', links: [['מסד הנתונים ב-Firebase', firebase]] }] : []) },
    { id: 'lock', title: 'נעילה על אסקל', steps: [
      { text: 'קובעים את אסקל כמסך הבית.', go: [['מסך הבית', 'home']] },
      { text: 'מפעילים את השירות "אסקל – שיחות ונעילה".', go: [['הגדרות הנגישות', 'accessibility']] },
      { text: 'לוחצים "נעילה" ובוחרים קוד. כדי להיכנס להגדרות: לחיצה של 2 שניות על גלגל השיניים, ואז הקוד.', go: [['לנעילה', 'section:lock']] },
      'שכחתם את הקוד? בדף המשפחה בטלפון לוחצים "שחרור הנעילה". לכן כדאי לחבר קודם את הניהול מרחוק.',
      { text: 'לנעילה מלאה, כמו במסעדות: רק בטאבלט בלי חשבונות, בדרך כלל אחרי איפוס שמוחק הכול. מחברים למחשב ומריצים:', links: [['Android Platform Tools', 'https://developer.android.com/tools/releases/platform-tools']], copy: [['הפקודה', 'adb shell dpm set-device-owner com.askal.tablet/.AdminReceiver']] }
    ] },
    { id: 'update', title: 'גרסה חדשה', steps: [
      { text: 'בהגדרות הטאבלט: "בדיקת גרסה חדשה", ואם יש, "הורדה והתקנה" ומאשרים. כל ההגדרות נשמרות.', go: [['לבדיקת גרסה', 'section:update']] },
      { text: 'בפעם הראשונה אנדרואיד עשוי לבקש לאשר לאסקל להתקין אפליקציות. מאשרים וחוזרים.', go: [['אישור התקנה', 'sources']] },
      { text: 'אם זה לא עובד, מורידים מהאתר ומתקינים מעל הקיימת. לא מסירים קודם, כי הסרה מוחקת את כל ההגדרות.', links: [['עמוד ההורדה', site + '#download']], copy: [['קישור לעמוד', site + '#download']] },
      { text: 'אם ההתקנה נחסמת: חנות Play ← תמונת הפרופיל ← Play Protect ← גלגל השיניים, מכבים את הסריקה, מתקינים ומפעילים אותה מיד שוב.', links: [['על Play Protect', 'https://support.google.com/googleplay/answer/2812853']] }
    ] }
  ];
};
