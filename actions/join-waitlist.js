/* ========================================
   Action: Join Waitlist
   Posts to CyVIP API server + local fallback
   ======================================== */

var WAITLIST_API = 'https://s82.app/cyvip/api/submit';

async function joinWaitlist(email, preference) {
  // Try server first
  try {
    var res = await fetch(WAITLIST_API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email, preference: preference })
    });
    if (res.ok) return;
  } catch (e) {
    // Server unavailable — fall through to local storage
  }

  // Local fallback
  if (!window.AgentBrowserStorage) return;

  var waitlist = [];
  try {
    waitlist = await AgentBrowserStorage.read('waitlist.json');
    if (!Array.isArray(waitlist)) waitlist = [];
  } catch (e) {
    waitlist = [];
  }

  waitlist.push({
    email: email,
    preference: preference,
    joinedAt: new Date().toISOString()
  });

  await AgentBrowserStorage.write('waitlist.json', waitlist);
}
