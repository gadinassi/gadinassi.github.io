// התחברות עם Google. מציג כפתור בכל אלמנט עם class="gsi".
// ה-Worker הוא שבודק את האסימון ואת המייל המורשה; הדף רק מעביר אותו.
(function () {
  const KEY = 'maofIdToken';
  const listeners = [];
  let token = null;
  let failed = false;
  try { token = sessionStorage.getItem(KEY); } catch (e) {}

  function payload(jwt) {
    try {
      const b64 = jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(b64), c => c.charCodeAt(0))));
    } catch (e) { return null; }
  }
  function valid() {
    const data = token && payload(token);
    return data && data.exp * 1000 > Date.now() + 30000 ? data : null;
  }
  function store(value) {
    token = value;
    try { value ? sessionStorage.setItem(KEY, value) : sessionStorage.removeItem(KEY); } catch (e) {}
  }
  function paint() {
    const user = valid();
    document.querySelectorAll('.gsi').forEach(el => {
      el.textContent = '';
      if (user) {
        const label = document.createElement('span');
        label.textContent = 'מחובר: ' + user.email + ' ';
        const out = document.createElement('button');
        out.type = 'button';
        out.textContent = 'התנתק';
        out.onclick = () => { store(null); window.google?.accounts.id.disableAutoSelect(); paint(); };
        el.append(label, out);
      } else if (window.google?.accounts?.id) {
        const box = document.createElement('div');
        el.append(box);
        google.accounts.id.renderButton(box, { theme: 'outline', size: 'large', text: 'signin_with', locale: 'he' });
      } else {
        el.textContent = failed ? 'ההתחברות ל-Google לא נטענה.' : 'טוען התחברות…';
      }
    });
  }

  window.maofAuth = {
    token: () => (valid() ? token : null),
    onLogin: fn => listeners.push(fn),
    refresh: paint,
    forget: () => { store(null); paint(); },
  };

  const script = document.createElement('script');
  script.src = 'https://accounts.google.com/gsi/client';
  script.async = true;
  script.onload = () => {
    google.accounts.id.initialize({
      client_id: window.MAOF_GOOGLE_CLIENT_ID,
      callback: response => { store(response.credential); paint(); listeners.forEach(fn => fn()); },
    });
    paint();
  };
  script.onerror = () => { failed = true; paint(); };
  document.head.append(script);
  document.addEventListener('DOMContentLoaded', paint);
})();
